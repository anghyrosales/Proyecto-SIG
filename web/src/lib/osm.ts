// Mapa base del campus (edificios, senderos, áreas): tipos y conversión de los
// datos de OpenStreetMap / QGIS. Solo cálculos, sin descargas (eso está en
// servicios/mapaBase.ts), por eso se puede probar con Vitest.
import type { FeatureCollection, LineString, Polygon, Position } from 'geojson'
import { distancia, normalizar } from './geo'
import type { LonLat } from './tipos'

/** Área de descarga: Campus Universitario UAGRM y alrededores (sur, oeste, norte, este). */
export const BBOX: [number, number, number, number] = [-17.7880, -63.2060, -17.7640, -63.1780]
export const CENTRO: LonLat = [-63.1925, -17.7760]


export interface PropOsmEdificio {
  osm_id: string
  nombre: string | null
  tipo: string
  pisos: number
  altura: number
  area_m2: number
  facultad: string | null // código de la facultad que coincide por nombre (propuesta)
}
export interface PropOsmArea { osm_id: string; nombre: string | null; clase: 'cancha' | 'verde' | 'agua' | 'parqueo' | 'campus'; area_m2: number }
export interface PropOsmVia { osm_id: string; nombre: string | null; highway: string; superficie: string | null; accesible: boolean; peatonal: boolean; longitud_m: number }

export interface Base {
  fuente: 'qgis' | 'osm' | 'ninguna'
  /** 'foto' = archivo guardado en el proyecto; 'cache' = copia del navegador; 'vivo' = recién descargado. */
  origen?: 'foto' | 'cache' | 'vivo'
  descargado?: string
  edificios: FeatureCollection<Polygon, PropOsmEdificio>
  areas: FeatureCollection<Polygon, PropOsmArea>
  vias: FeatureCollection<LineString, PropOsmVia>
}

export const vacia = (): Base => ({
  fuente: 'ninguna',
  edificios: { type: 'FeatureCollection', features: [] },
  areas: { type: 'FeatureCollection', features: [] },
  vias: { type: 'FeatureCollection', features: [] },
})

/* ----------------------------- medidas ----------------------------------- */

/** Área geodésica aproximada (m²) de un anillo en WGS84. */
export function areaAnillo(anillo: Position[]): number {
  const R = 6_371_008.8
  let s = 0
  for (let i = 0; i < anillo.length - 1; i++) {
    const [x1, y1] = anillo[i]
    const [x2, y2] = anillo[i + 1]
    s += ((x2 - x1) * Math.PI) / 180 * (2 + Math.sin((y1 * Math.PI) / 180) + Math.sin((y2 * Math.PI) / 180))
  }
  return Math.abs((s * R * R) / 2)
}
export const largo = (c: Position[]) => c.slice(1).reduce((s, p, i) => s + distancia(c[i] as LonLat, p as LonLat), 0)
export const centroAnillo = (a: Position[]): LonLat => {
  const n = a.length - 1 || 1
  return [a.slice(0, n).reduce((s, p) => s + p[0], 0) / n, a.slice(0, n).reduce((s, p) => s + p[1], 0) / n]
}

/* ------------------------- clasificación OSM ----------------------------- */

export const PEATONAL = new Set(['footway', 'path', 'pedestrian', 'steps', 'living_street', 'service', 'track', 'cycleway', 'corridor'])
const VEHICULAR = new Set(['residential', 'tertiary', 'secondary', 'primary', 'unclassified', 'trunk', 'service'])

function claseArea(t: Record<string, string>): PropOsmArea['clase'] | null {
  if (t.leisure && /pitch|track|stadium|sports_centre/.test(t.leisure)) return 'cancha'
  if (t.natural === 'water' || t.leisure === 'swimming_pool' || t.water) return 'agua'
  if (t.amenity === 'parking') return 'parqueo'
  if (t.amenity === 'university' || t.amenity === 'college') return 'campus'
  if (t.leisure === 'park' || t.leisure === 'garden' || t.landuse === 'grass' || t.natural === 'wood' || t.landuse === 'forest' || t.natural === 'scrub') return 'verde'
  return null
}

/* --------------------- emparejar edificios ↔ facultades ------------------- */

export interface FacultadRef { codigo: string; sigla: string | null; nombre: string; alias: string[] }

/**
 * Propone qué facultad ocupa un edificio según su nombre en OSM/QGIS (o el nombre
 * y los alias de un edificio de la base). Gana la coincidencia MÁS LARGA: el nombre
 * completo de la facultad pesa más que un alias suelto como "Ingeniería".
 * Hay que verificarlo en campo.
 */
export function facultadDeNombre(nombre: string | null, facs: FacultadRef[]): string | null {
  if (!nombre) return null
  const n = ` ${normalizar(nombre).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ')} `
  let mejor: string | null = null
  let puntos = 0
  for (const f of facs) {
    const limpio = (t: string) => normalizar(t).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
    // sigla exacta como palabra: "Módulo 236 - FICCT"
    for (const s of [f.codigo, f.sigla].filter(Boolean).map((x) => limpio(x!))) {
      if (s.length >= 2 && n.includes(` ${s} `) && 1000 > puntos) { puntos = 1000; mejor = f.codigo }
    }
    // Nombre completo sin "Facultad de…". Si queda una sola palabra ("Norte", "Chiquitana",
    // en las Facultades Integrales), solo cuenta si el edificio dice "facultad": si no,
    // "Supermercado IC Norte" o "Torre Chiquitana" pasarían por facultades.
    const completo = limpio(f.nombre.replace(/^Facultad (de |Integral (de |del |de los )?)?/i, ''))
    const variasPalabras = completo.includes(' ')
    if (completo.length >= 5 && (variasPalabras || n.includes(' facultad ')) && n.includes(` ${completo} `) && 500 + completo.length > puntos) {
      puntos = 500 + completo.length; mejor = f.codigo
    }
    if (n.includes(' facultad ')) {
      for (const k of f.alias.map(limpio)) {
        if (k.length >= 5 && n.includes(` ${k} `) && k.length > puntos) { puntos = k.length; mejor = f.codigo }
      }
    }
  }
  return mejor
}

/* ------------------------------ Overpass --------------------------------- */

interface ElemOverpass {
  type: 'way' | 'relation' | 'node'
  id: number
  tags?: Record<string, string>
  geometry?: { lat: number; lon: number }[]
  members?: { type: string; role: string; geometry?: { lat: number; lon: number }[] }[]
}

export function consultaOverpass(b = BBOX) {
  const bb = b.join(',')
  return `[out:json][timeout:90];(
way["highway"](${bb});
way["building"](${bb});
relation["building"](${bb});
way["leisure"](${bb});
way["landuse"~"grass|forest"](${bb});
way["natural"~"water|wood|scrub"](${bb});
way["amenity"~"university|college|parking"](${bb});
relation["amenity"~"university|college"](${bb});
);out geom;`
}

/** Convierte la respuesta de Overpass (out geom) en las capas base. */
export function desdeOverpass(json: { elements: ElemOverpass[] }, facs: FacultadRef[]): Base {
  const base = vacia()
  base.fuente = 'osm'
  for (const e of json.elements) {
    const t = e.tags ?? {}
    const anillos: Position[][] = []
    if (e.type === 'way' && e.geometry) {
      const c = e.geometry.map((g) => [g.lon, g.lat])
      if (t.highway && !t.area) {
        if (c.length < 2) continue
        const hw = t.highway
        if (!PEATONAL.has(hw) && !VEHICULAR.has(hw)) continue
        base.vias.features.push({
          type: 'Feature', geometry: { type: 'LineString', coordinates: c },
          properties: {
            osm_id: `w${e.id}`, nombre: t.name ?? null, highway: hw, superficie: t.surface ?? null,
            accesible: hw !== 'steps' && t.wheelchair !== 'no', peatonal: PEATONAL.has(hw) && hw !== 'service', longitud_m: Math.round(largo(c) * 10) / 10,
          },
        })
        continue
      }
      const cerrado = c.length >= 4 && c[0][0] === c[c.length - 1][0] && c[0][1] === c[c.length - 1][1]
      if (!cerrado) continue
      anillos.push(c)
    } else if (e.type === 'relation' && e.members) {
      for (const m of e.members) {
        if (m.role === 'outer' && m.geometry && m.geometry.length >= 4) {
          const c = m.geometry.map((g) => [g.lon, g.lat])
          if (c[0][0] === c[c.length - 1][0] && c[0][1] === c[c.length - 1][1]) anillos.push(c)
        }
      }
    }
    for (const a of anillos) agregarPoligono(base, `${e.type[0]}${e.id}`, t, a, facs)
  }
  base.descargado = new Date().toISOString()
  return base
}

export function agregarPoligono(base: Base, id: string, t: Record<string, string>, a: Position[], facs: FacultadRef[]) {
  const area = Math.round(areaAnillo(a) * 10) / 10
  const nombre = t.name ?? t.NOMBRE ?? t.nombre ?? t['name:es'] ?? null
  if (t.building || t.BUILDING || t.edificio) {
    const niveles = Number(t['building:levels'] ?? t.pisos ?? t.PISOS ?? 0) || 0
    const pisos = niveles > 0 ? Math.round(niveles) : 2
    const altura = Number(t.height) || pisos * 3.6
    base.edificios.features.push({
      type: 'Feature', geometry: { type: 'Polygon', coordinates: [a] },
      properties: { osm_id: id, nombre, tipo: t.building ?? 'yes', pisos, altura, area_m2: area, facultad: facultadDeNombre(nombre, facs) },
    })
    return
  }
  const clase = claseArea(t)
  if (clase) base.areas.features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [a] }, properties: { osm_id: id, nombre, clase, area_m2: area } })
}

/** Redondea las coordenadas a 6 decimales (~10 cm): la foto fija ocupa menos sin perder precisión útil. */
export function compactar(b: Base): Base {
  const r = (c: Position): Position => [Math.round(c[0] * 1e6) / 1e6, Math.round(c[1] * 1e6) / 1e6]
  return {
    ...b,
    edificios: { ...b.edificios, features: b.edificios.features.map((f) => ({ ...f, geometry: { ...f.geometry, coordinates: f.geometry.coordinates.map((a) => a.map(r)) } })) },
    areas: { ...b.areas, features: b.areas.features.map((f) => ({ ...f, geometry: { ...f.geometry, coordinates: f.geometry.coordinates.map((a) => a.map(r)) } })) },
    vias: { ...b.vias, features: b.vias.features.map((f) => ({ ...f, geometry: { ...f.geometry, coordinates: f.geometry.coordinates.map(r) } })) },
  }
}

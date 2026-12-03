// Capa base REAL del campus.
//  1) Si existen archivos exportados de QGIS en public/datos/ (GeoJSON, EPSG:4326),
//     se usan esos: senderos.geojson, edificios.geojson, areas_verdes.geojson…
//  2) Si no, se descargan de OpenStreetMap (Overpass API) desde el navegador del
//     usuario — es la misma fuente que QuickOSM en QGIS — y se guardan en caché.
// Con los senderos se arma una red para calcular rutas en el navegador cuando la
// base de Supabase todavía no tiene vías cargadas.
import type { Feature, FeatureCollection, LineString, Polygon, Position } from 'geojson'
import { distancia, normalizar } from './geo'
import type { LonLat } from './tipos'

/** Área de descarga: Campus Universitario UAGRM y alrededores (sur, oeste, norte, este). */
export const BBOX: [number, number, number, number] = [-17.7880, -63.2060, -17.7640, -63.1780]
export const CENTRO: LonLat = [-63.1925, -17.7760]

const SERVIDORES = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
]
const CLAVE_CACHE = 'sig-uagrm-osm-v2'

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
  descargado?: string
  edificios: FeatureCollection<Polygon, PropOsmEdificio>
  areas: FeatureCollection<Polygon, PropOsmArea>
  vias: FeatureCollection<LineString, PropOsmVia>
}

const vacia = (): Base => ({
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
const largo = (c: Position[]) => c.slice(1).reduce((s, p, i) => s + distancia(c[i] as LonLat, p as LonLat), 0)
export const centroAnillo = (a: Position[]): LonLat => {
  const n = a.length - 1 || 1
  return [a.slice(0, n).reduce((s, p) => s + p[0], 0) / n, a.slice(0, n).reduce((s, p) => s + p[1], 0) / n]
}

/* ------------------------- clasificación OSM ----------------------------- */

const PEATONAL = new Set(['footway', 'path', 'pedestrian', 'steps', 'living_street', 'service', 'track', 'cycleway', 'corridor'])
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
    // nombre completo o alias (solo si el edificio dice "facultad" o es el nombre completo)
    const completo = limpio(f.nombre.replace(/^Facultad (de |Integral (de |del )?)?/i, ''))
    if (completo.length >= 5 && n.includes(` ${completo} `) && 500 + completo.length > puntos) { puntos = 500 + completo.length; mejor = f.codigo }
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

function agregarPoligono(base: Base, id: string, t: Record<string, string>, a: Position[], facs: FacultadRef[]) {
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

async function descargarOverpass(facs: FacultadRef[]): Promise<Base> {
  const cuerpo = 'data=' + encodeURIComponent(consultaOverpass())
  let ultimo: unknown = null
  for (const url of SERVIDORES) {
    try {
      const ctl = new AbortController()
      const t = setTimeout(() => ctl.abort(), 60000)
      const r = await fetch(url, { method: 'POST', body: cuerpo, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl.signal })
      clearTimeout(t)
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return desdeOverpass(await r.json(), facs)
    } catch (e) {
      ultimo = e
    }
  }
  throw new Error(`No se pudo descargar OpenStreetMap (${String((ultimo as Error)?.message ?? ultimo)})`)
}

/* ------------------------- GeoJSON exportado de QGIS ---------------------- */

async function leerGeojson(nombre: string): Promise<FeatureCollection | null> {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}datos/${nombre}.geojson`)
    if (!r.ok || !(r.headers.get('content-type') ?? '').match(/json|geo/)) return null
    return (await r.json()) as FeatureCollection
  } catch {
    return null
  }
}

/** Lee las capas exportadas de QGIS (Exportar → Guardar objetos como → GeoJSON, EPSG:4326). */
async function desdeQgis(facs: FacultadRef[]): Promise<Base | null> {
  const [send, edif, verdes, canchas, parqueos] = await Promise.all(
    ['senderos', 'edificios', 'areas_verdes', 'canchas', 'parqueos'].map(leerGeojson),
  )
  if (!send && !edif) return null
  const base = vacia()
  base.fuente = 'qgis'
  for (const f of send?.features ?? []) {
    const p = (f.properties ?? {}) as Record<string, string>
    const lineas = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : []
    for (const c of lineas) {
      const hw = p.highway ?? 'footway'
      base.vias.features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: c }, properties: {
        osm_id: String(p.fid ?? p.full_id ?? p.osm_id ?? ''), nombre: p.name ?? p.nombre ?? null, highway: hw, superficie: p.surface ?? null,
        accesible: hw !== 'steps' && p.accesible !== 'N', peatonal: PEATONAL.has(hw) && hw !== 'service', longitud_m: Number(p.longitud_m) || Math.round(largo(c) * 10) / 10,
      } })
    }
  }
  const poligonos = (fc: FeatureCollection | null, extra: Record<string, string>) => {
    for (const f of fc?.features ?? []) {
      const p = { ...(f.properties ?? {}), ...extra } as Record<string, string>
      const pols = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : []
      for (const pol of pols) agregarPoligono(base, String(p.fid ?? p.osm_id ?? ''), p, pol[0], facs)
    }
  }
  poligonos(edif, { building: 'yes' })
  poligonos(verdes, { leisure: 'park' })
  poligonos(canchas, { leisure: 'pitch' })
  poligonos(parqueos, { amenity: 'parking' })
  return base
}

/* ------------------------------- carga ----------------------------------- */

export async function cargarBase(facs: FacultadRef[], forzar = false): Promise<Base> {
  const qgis = await desdeQgis(facs)
  if (qgis) return qgis
  if (!forzar) {
    try {
      const c = localStorage.getItem(CLAVE_CACHE)
      if (c) {
        const b = JSON.parse(c) as Base
        // recalcula la facultad propuesta por si cambiaron las siglas
        for (const f of b.edificios.features) f.properties.facultad = facultadDeNombre(f.properties.nombre, facs)
        return b
      }
    } catch { /* caché dañada */ }
  }
  const b = await descargarOverpass(facs)
  try { localStorage.setItem(CLAVE_CACHE, JSON.stringify(b)) } catch { /* sin espacio: no se guarda */ }
  return b
}

export function descargarComoArchivo(base: Base) {
  for (const [nombre, fc] of [['senderos', base.vias], ['edificios', base.edificios], ['areas_verdes', base.areas]] as const) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(fc)], { type: 'application/geo+json' }))
    a.download = `${nombre}.geojson`
    a.click()
  }
}

/* --------------------------- red de rutas -------------------------------- */

/**
 * Red para rutas en el navegador. Cada vértice es un nodo (clave = coordenada
 * redondeada a ~10 cm), así los senderos de OSM/QGIS que comparten vértices en
 * los cruces quedan conectados, igual que via_nodo en la base.
 */
export class Red {
  private nodos = new Map<string, Position>()
  private ady = new Map<string, { a: string; costo: number; accesible: boolean }[]>()

  constructor(lineas: { c: Position[]; accesible: boolean }[]) {
    const k = (p: Position) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`
    for (const { c, accesible } of lineas) {
      for (let i = 0; i < c.length - 1; i++) {
        const a = k(c[i]); const b = k(c[i + 1])
        if (a === b) continue
        this.nodos.set(a, c[i]); this.nodos.set(b, c[i + 1])
        const costo = distancia(c[i] as LonLat, c[i + 1] as LonLat)
        if (!this.ady.has(a)) this.ady.set(a, [])
        if (!this.ady.has(b)) this.ady.set(b, [])
        this.ady.get(a)!.push({ a: b, costo, accesible })
        this.ady.get(b)!.push({ a, costo, accesible })
      }
    }
  }

  get vacia() { return this.nodos.size === 0 }

  private cercano(p: LonLat): string | null {
    let mejor: string | null = null
    let d = Infinity
    for (const [key, n] of this.nodos) {
      const dd = distancia(p, n as LonLat)
      if (dd < d) { d = dd; mejor = key }
    }
    return mejor
  }

  /** Dijkstra con montículo binario. Devuelve la línea (incluye los tramos a pie desde/hasta la red). */
  ruta(o: LonLat, d: LonLat, soloAccesible: boolean): { coords: Position[]; longitud: number } | null {
    const ini = this.cercano(o); const fin = this.cercano(d)
    if (!ini || !fin) return null
    const dist = new Map<string, number>([[ini, 0]])
    const prev = new Map<string, string>()
    const heap: [number, string][] = [[0, ini]]
    const push = (x: [number, string]) => {
      heap.push(x); let i = heap.length - 1
      while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p }
    }
    const pop = () => {
      const top = heap[0]; const last = heap.pop()!
      if (heap.length) {
        heap[0] = last; let i = 0
        for (;;) {
          const l = 2 * i + 1; const r = l + 1; let m = i
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r
          if (m === i) break
          ;[heap[m], heap[i]] = [heap[i], heap[m]]; i = m
        }
      }
      return top
    }
    while (heap.length) {
      const [du, u] = pop()
      if (u === fin) break
      if (du > (dist.get(u) ?? Infinity)) continue
      for (const e of this.ady.get(u) ?? []) {
        if (soloAccesible && !e.accesible) continue
        const nd = du + e.costo
        if (nd < (dist.get(e.a) ?? Infinity)) { dist.set(e.a, nd); prev.set(e.a, u); push([nd, e.a]) }
      }
    }
    if (!dist.has(fin)) return null
    const camino: Position[] = []
    for (let x: string | undefined = fin; x; x = prev.get(x)) camino.unshift(this.nodos.get(x)!)
    const coords = [o as Position, ...camino, d as Position]
    return { coords, longitud: dist.get(fin)! + distancia(o, camino[0] as LonLat) + distancia(d, camino[camino.length - 1] as LonLat) }
  }
}

export const redDeBase = (b: Base) => new Red(b.vias.features.map((f: Feature<LineString, PropOsmVia>) => ({ c: f.geometry.coordinates, accesible: f.properties.accesible })))

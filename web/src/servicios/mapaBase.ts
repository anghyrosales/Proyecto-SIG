// Carga del mapa base del campus. Orden de prioridad:
//  1) Capas exportadas de QGIS en public/datos/ (senderos.geojson, edificios.geojson…).
//  2) La "foto fija" guardada en el proyecto: public/datos/campus-base.json.
//  3) La copia guardada en este navegador (caché).
//  4) Descarga en vivo de OpenStreetMap (Overpass API), solo si no hay nada de lo anterior
//     o si el usuario pide actualizar.
import type { FeatureCollection } from 'geojson'
import {
  agregarPoligono, consultaOverpass, desdeOverpass, facultadDeNombre, largo, PEATONAL, vacia,
  type Base, type FacultadRef,
} from '../lib/osm'

const SERVIDORES = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
]
const CLAVE_CACHE = 'sig-uagrm-osm-v2'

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

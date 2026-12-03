// Capa de datos. Si hay VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY, todo sale
// de Supabase (PostGIS hace las consultas). Si no, la app arranca en MODO DEMO
// con public/demo/capas.json (ubicaciones ficticias) y calcula en el navegador.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { LineString } from 'geojson'
import {
  distancia, distanciaALinea, distanciaAPoligono, dentroDe, normalizar, rutaMasCorta,
} from './geo'
import type { Red } from './osm'
import type {
  Capas, Cercano, LonLat, ResultadoBusqueda, ResultadoEspacial, ResultadoRuta,
} from './tipos'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null
export const MODO_DEMO = supabase === null

export const GRUPO_ID = Number(import.meta.env.VITE_GRUPO_ID ?? 13)
export const GRUPO_CODIGO = (import.meta.env.VITE_GRUPO_CODIGO as string | undefined) ?? 'DTIC'

export function urlFoto(ruta: string | null): string | null {
  if (!ruta) return null
  if (!supabase) return null
  return supabase.storage.from('fotos').getPublicUrl(ruta).data.publicUrl
}

let cache: Capas | null = null

export async function cargarCapas(): Promise<Capas> {
  if (supabase) {
    const { data, error } = await supabase.rpc('mapa_capas')
    if (error) throw new Error(`Supabase: ${error.message}. ¿Ejecutaron la migración 20261202000000_app_facultades.sql?`)
    cache = data as Capas
  } else {
    const r = await fetch(`${import.meta.env.BASE_URL}demo/capas.json`)
    cache = (await r.json()) as Capas
  }
  return cache
}

/** "¿Dónde queda…?" — usa la función buscar() del modelo común. */
export async function buscar(q: string): Promise<ResultadoBusqueda[]> {
  if (q.trim().length < 2) return []
  if (supabase) {
    const { data, error } = await supabase.rpc('buscar', { q })
    if (error) throw error
    return data as ResultadoBusqueda[]
  }
  const c = cache!
  const p = normalizar(q.trim())
  const unidades = new Map(c.unidades.map((u) => [u.codigo, u]))
  const r: ResultadoBusqueda[] = []
  for (const f of c.ambientes.features) {
    const a = f.properties
    const u = a.unidad ? unidades.get(a.unidad) : undefined
    const texto = normalizar([a.nombre, ...a.alias, ...a.servicios, u?.nombre, u?.sigla, ...(u?.alias ?? []), ...(u?.servicios ?? [])].join(' '))
    if (texto.includes(p)) {
      r.push({ capa: 'ambiente', codigo: a.codigo, nombre: a.nombre, detalle: a.unidad_nombre ?? a.tipo_nombre, sede: a.sede,
        lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] })
    }
  }
  for (const f of c.edificios.features) {
    const e = f.properties
    if (normalizar([e.codigo, e.nombre, ...e.alias].join(' ')).includes(p)) {
      r.push({ capa: 'edificio', codigo: e.codigo, nombre: e.nombre, detalle: e.uso, sede: e.sede, lon: e.lon, lat: e.lat })
    }
  }
  return r.slice(0, 50)
}

/** Ambientes dentro del polígono de una sede o un edificio (ST_Contains en PostGIS). */
export async function consultaEspacial(p: {
  sede?: string; edificio?: string; categoria?: string; tipo?: string
}): Promise<ResultadoEspacial[]> {
  if (supabase) {
    const { data, error } = await supabase.rpc('consulta_espacial', {
      p_sede: p.sede || null, p_edificio: p.edificio || null, p_categoria: p.categoria || null, p_tipo: p.tipo || null,
    })
    if (error) throw error
    return data as ResultadoEspacial[]
  }
  const c = cache!
  const sede = p.sede ? c.sedes.features.find((s) => s.properties.codigo === p.sede) : undefined
  const edif = p.edificio ? c.edificios.features.find((e) => e.properties.codigo === p.edificio) : undefined
  return c.ambientes.features
    .filter((f) => {
      const a = f.properties
      const ll = f.geometry.coordinates as LonLat
      if (p.categoria && a.categoria !== p.categoria) return false
      if (p.tipo && a.tipo !== p.tipo) return false
      if (p.sede && (!sede || !dentroDe(ll, sede.geometry))) return false
      if (p.edificio && (!edif || distanciaAPoligono(ll, edif.geometry) > 10)) return false
      return true
    })
    .map((f) => ({
      codigo: f.properties.codigo, nombre: f.properties.nombre, tipo: f.properties.tipo, categoria: f.properties.categoria,
      unidad_nombre: f.properties.unidad_nombre, edificio: f.properties.edificio, sede: f.properties.sede,
      piso: f.properties.piso, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
    }))
}

/** Lo que hay a menos de radio metros de una coordenada. */
export async function cercanos(lon: number, lat: number, radio = 100): Promise<Cercano[]> {
  if (supabase) {
    const { data, error } = await supabase.rpc('cercanos', { lon, lat, radio_m: radio })
    if (error) throw error
    return data as Cercano[]
  }
  const c = cache!
  const yo: LonLat = [lon, lat]
  const r: Cercano[] = []
  for (const f of c.ambientes.features) {
    const d = distancia(yo, f.geometry.coordinates as LonLat)
    if (d <= radio) r.push({ capa: 'ambiente', codigo: f.properties.codigo, nombre: f.properties.nombre, tipo: f.properties.tipo,
      distancia_m: Math.round(d * 10) / 10, lon_obj: f.geometry.coordinates[0], lat_obj: f.geometry.coordinates[1] })
  }
  for (const f of c.edificios.features) {
    const d = distanciaAPoligono(yo, f.geometry)
    if (d <= radio) r.push({ capa: 'edificio', codigo: f.properties.codigo, nombre: f.properties.nombre, tipo: f.properties.uso,
      distancia_m: Math.round(d * 10) / 10, lon_obj: f.properties.lon, lat_obj: f.properties.lat })
  }
  for (const f of c.puntos.features) {
    const d = distancia(yo, f.geometry.coordinates as LonLat)
    if (d <= radio) r.push({ capa: 'punto_interes', codigo: f.properties.codigo, nombre: f.properties.nombre, tipo: f.properties.tipo,
      distancia_m: Math.round(d * 10) / 10, lon_obj: f.geometry.coordinates[0], lat_obj: f.geometry.coordinates[1] })
  }
  return r.sort((a, b) => a.distancia_m - b.distancia_m).slice(0, 100)
}

/**
 * Punto 22: ruta más corta + elementos de seguridad cercanos.
 * Si la base ya tiene vías, la calcula PostGIS/pgRouting (función ruta()).
 * Si todavía no, usa la red de senderos reales de la capa base (OSM / QGIS).
 */
export async function ruta(o: LonLat, d: LonLat, soloAccesible: boolean, red: Red | null, radio = 25): Promise<ResultadoRuta> {
  const c = cache!
  const conSeguridad = (coords: LineString['coordinates']) => c.puntos.features
    .filter((p) => p.properties.categoria === 'seguridad' && distanciaALinea(p.geometry.coordinates as LonLat, coords) <= radio)
    .map((p) => ({ codigo: p.properties.codigo, tipo: p.properties.tipo, nombre: p.properties.nombre, geom: p.geometry }))

  if (c.vias.features.length > 0) {
    if (supabase) {
      const { data, error } = await supabase.rpc('ruta', {
        o_lon: o[0], o_lat: o[1], d_lon: d[0], d_lat: d[1], solo_accesible: soloAccesible, radio_m: radio,
      })
      if (error) throw error
      return { ...(data as ResultadoRuta), fuente: 'Base de datos (pgRouting)' }
    }
    const r = rutaMasCorta(c.vias.features.map((f) => ({ geom: f.geometry, accesible: f.properties.accesible })), o, d, soloAccesible)
    if (!r) return { encontrada: false, motivo: 'Los puntos no están conectados por la red.' }
    return { encontrada: true, longitud_m: Math.round(r.longitud * 10) / 10, ruta: { type: 'LineString', coordinates: r.coords }, seguridad: conSeguridad(r.coords), fuente: 'Vías cargadas' }
  }
  if (!red || red.vacia) return { encontrada: false, motivo: 'Todavía no hay senderos: ni en la base ni en la capa base del mapa.' }
  const r = red.ruta(o, d, soloAccesible)
  if (!r) return { encontrada: false, motivo: 'Los puntos no están conectados por la red de senderos.' }
  const linea: LineString = { type: 'LineString', coordinates: r.coords }
  return { encontrada: true, longitud_m: Math.round(r.longitud * 10) / 10, ruta: linea, seguridad: conSeguridad(r.coords), fuente: 'Senderos reales de la capa base (OpenStreetMap / QGIS)' }
}

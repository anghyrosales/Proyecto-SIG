// Edición desde la web: inicio de sesión (Supabase Auth) y guardado por RPC.
// Las funciones guardar_* viven en la base (migración 20261202000002_edicion.sql)
// y aplican todas las reglas del modelo común; si algo no cumple, devuelven el
// mensaje de la base, que se muestra tal cual al usuario.
import type { Polygon } from 'geojson'
import { supabase } from './api'

export interface DatosAmbiente {
  codigo: string
  codigo_original?: string | null
  nombre: string
  tipo: string
  unidad: string | null
  edificio: string | null
  sede: string | null
  piso: number | null
  referencia: string
  encargado: string
  telefono: string
  horario: string
  servicios: string[]
  alias: string[]
  descripcion: string
  verificado_en: string | null
  lon: number
  lat: number
  grupo_id: number
}

export interface DatosEdificio {
  codigo: string
  codigo_original?: string | null
  nombre: string
  alias: string[]
  sede: string
  uso: string
  pisos: number
  ascensor: boolean
  descripcion: string
  geom?: Polygon | null
  grupo_id: number
}

export interface DatosUnidad {
  codigo: string
  nombre: string
  sigla: string
  alias: string[]
  responsable: string
  cargo_responsable: string
  descripcion: string
  servicios: string[]
  correo: string
  web: string
}

function mensaje(e: { message?: string; hint?: string | null } | null): string {
  if (!e) return 'Error desconocido'
  const m = e.message ?? String(e)
  if (/permission denied/i.test(m)) return 'No tiene permiso para guardar. ¿Inició sesión? ¿Ejecutó la migración 20261202000002_edicion.sql?'
  if (/Could not find the function/i.test(m)) return 'Falta ejecutar la migración 20261202000002_edicion.sql en Supabase.'
  return e.hint ? `${m}. ${e.hint}` : m
}

async function rpc(nombre: string, args: Record<string, unknown>): Promise<string> {
  if (!supabase) throw new Error('No hay base conectada (configure .env.local).')
  const { data, error } = await supabase.rpc(nombre, args)
  if (error) throw new Error(mensaje(error))
  return data as string
}

export const guardarAmbiente = (p: DatosAmbiente) => rpc('guardar_ambiente', { p })
export const borrarAmbiente = (codigo: string) => rpc('borrar_ambiente', { p_codigo: codigo })
export const guardarEdificio = (p: DatosEdificio) => rpc('guardar_edificio', { p })
export const guardarUnidad = (p: DatosUnidad) => rpc('guardar_unidad', { p })

export async function iniciarSesion(correo: string, clave: string): Promise<void> {
  if (!supabase) throw new Error('No hay base conectada (configure .env.local).')
  const { error } = await supabase.auth.signInWithPassword({ email: correo.trim(), password: clave })
  if (error) throw new Error(/invalid/i.test(error.message) ? 'Correo o contraseña incorrectos.' : error.message)
}

export async function cerrarSesion() {
  await supabase?.auth.signOut()
}

/** Convierte "a; b, c" en ["a","b","c"]. */
export const aLista = (t: string) => t.split(/[;,\n]/).map((x) => x.trim()).filter(Boolean)

/** Código válido del modelo: MAYÚSCULAS, números y guiones. */
export const limpiarCodigo = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
export const codigoValido = (t: string) => /^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(t)

// Sedes para los formularios. Con Supabase vienen de lista_sedes(); si esa
// función todavía no existe (migración sin ejecutar) o sin base, se usa esta lista.
import type { Capas, SedeInfo } from './tipos'

export const SEDES_POR_DEFECTO: SedeInfo[] = [
  { codigo: 'CAMPUS', nombre: 'Campus Universitario', tipo: 'campus', municipio: 'Santa Cruz de la Sierra' },
  { codigo: 'CU', nombre: 'Ciudad Universitaria', tipo: 'campus', municipio: 'Santa Cruz de la Sierra' },
  { codigo: 'VALLECITO', nombre: 'El Vallecito', tipo: 'instalacion_externa', municipio: 'Santa Cruz de la Sierra' },
  { codigo: 'MUSEO', nombre: 'Museo', tipo: 'instalacion_externa', municipio: 'Santa Cruz de la Sierra' },
  { codigo: 'CAMIRI', nombre: 'Sede Camiri (Facultad Integral del Chaco)', tipo: 'sede_provincial', municipio: 'Camiri' },
  { codigo: 'SAN_JULIAN', nombre: 'Sede San Julián (Facultad Integral del Nor-Este)', tipo: 'sede_provincial', municipio: 'San Julián' },
  { codigo: 'YAPACANI', nombre: 'Sede Yapacaní (Facultad Integral de Ichilo)', tipo: 'sede_provincial', municipio: 'Yapacaní' },
  { codigo: 'MONTERO', nombre: 'Sede Montero (Facultad Integral del Norte)', tipo: 'sede_provincial', municipio: 'Montero' },
  { codigo: 'VALLEGRANDE', nombre: 'Sede Vallegrande (Facultad Integral de los Valles Cruceños)', tipo: 'sede_provincial', municipio: 'Vallegrande' },
  { codigo: 'SAN_IGNACIO', nombre: 'Sede San Ignacio (Facultad Integral Chiquitana)', tipo: 'sede_provincial', municipio: 'San Ignacio de Velasco' },
]

/** Facultad Integral → sede de provincia donde funciona (ver seed 03). */
export const SEDE_DE_FACULTAD: Record<string, string> = {
  FICHACO: 'CAMIRI', FINE: 'SAN_JULIAN', FIICH: 'YAPACANI', FINOR: 'MONTERO', FIVC: 'VALLEGRANDE', FICHI: 'SAN_IGNACIO',
}

export function sedesDe(capas: Capas): SedeInfo[] {
  return capas.sedesLista?.length ? capas.sedesLista : SEDES_POR_DEFECTO
}

/** Sede sugerida para un lugar nuevo: la de su facultad integral si está fuera del campus. */
export function sedeSugerida(facultad: string | null, fuera: boolean, sedes: SedeInfo[]): string {
  const s = facultad ? SEDE_DE_FACULTAD[facultad] : undefined
  if (fuera && s && sedes.some((x) => x.codigo === s)) return s
  return 'CAMPUS'
}

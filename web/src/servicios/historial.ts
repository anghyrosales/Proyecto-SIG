// Historial de cambios (tabla historial, migración 20261203000000_historial.sql).
// Solo el equipo con sesión puede leerlo.
import { supabase } from '../config'

export interface Cambio {
  id: number
  tabla: 'ambiente' | 'edificio' | 'unidad'
  codigo: string
  accion: 'crear' | 'modificar' | 'borrar'
  antes: Record<string, unknown> | null
  despues: Record<string, unknown> | null
  usuario: string
  creado_en: string
}

export async function ultimosCambios(limite = 60): Promise<Cambio[]> {
  if (!supabase) return []
  const { data, error } = await supabase.from('historial').select('*').order('creado_en', { ascending: false }).limit(limite)
  if (error) {
    if (/does not exist|schema cache/i.test(error.message)) throw new Error('Falta ejecutar la migración 20261203000000_historial.sql en Supabase.')
    throw new Error(error.message)
  }
  return data as Cambio[]
}

/** Nombres de los campos que cambiaron entre "antes" y "después". */
export function camposCambiados(c: Cambio): string[] {
  if (!c.antes || !c.despues) return []
  const claves = new Set([...Object.keys(c.antes), ...Object.keys(c.despues)])
  return [...claves].filter((k) => k !== 'id' && JSON.stringify(c.antes![k]) !== JSON.stringify(c.despues![k]))
}

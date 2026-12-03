// Configuración de la app: grupo y conexión a Supabase.
// Si no hay VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (web/.env.local), la app
// arranca sin base: se ve el campus, pero no los lugares de la DTIC y los CPD.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null
export const MODO_DEMO = supabase === null

/** Número de grupo (punto del enunciado) y su código en el modelo común. */
export const GRUPO_ID = Number(import.meta.env.VITE_GRUPO_ID ?? 13)
export const GRUPO_CODIGO = (import.meta.env.VITE_GRUPO_CODIGO as string | undefined) ?? 'DTIC'

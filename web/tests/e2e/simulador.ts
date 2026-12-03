// Simula Supabase (inicio de sesión y funciones RPC) y OpenStreetMap (Overpass)
// para que las pruebas no dependan de internet ni de la base real.
// Los datos de tests/e2e/datos/ son FICTICIOS (un campus de prueba).
import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const leer = (archivo: string) => readFileSync(fileURLToPath(new URL(`./datos/${archivo}`, import.meta.url)), 'utf8')
const CAPAS = leer('capas.json')
const OVERPASS = leer('overpass.json')
const SUPABASE = 'https://supabase.e2e.test'
const USUARIO = { id: '00000000-0000-0000-0000-000000000013', aud: 'authenticated', role: 'authenticated', email: 'equipo@grupo13.test', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' }
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }

export interface LlamadaRpc { funcion: string; cuerpo: Record<string, unknown> }

/** Prepara la red simulada y devuelve la lista de llamadas RPC que hizo la app. */
export async function simular(page: Page): Promise<LlamadaRpc[]> {
  const llamadas: LlamadaRpc[] = []
  // Las pruebas usan sus propios datos ficticios: se ignora la foto fija real del campus.
  await page.route('**/datos/campus-base.json', (r) => r.fulfill({ status: 404, body: '' }))
  await page.route('**/api/interpreter', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: OVERPASS }))
  // Imágenes del mapa base: un PNG transparente de 1×1 (sin internet en las pruebas).
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
  for (const host of ['**/server.arcgisonline.com/**', '**/tile.openstreetmap.org/**', '**/*.basemaps.cartocdn.com/**']) {
    await page.route(host, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: png }))
  }
  await page.route(`${SUPABASE}/**`, async (route) => {
    const req = route.request()
    const url = req.url()
    const json = (cuerpo: unknown, status = 200) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(cuerpo) })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: CORS, body: '' })
    if (url.includes('/auth/v1/token')) {
      return json({ access_token: 'a.b.c', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user: USUARIO })
    }
    if (url.includes('/auth/v1/user')) return json(USUARIO)
    if (url.includes('/rest/v1/historial')) return json([])
    const rpc = url.match(/\/rest\/v1\/rpc\/([a-z_]+)/)?.[1]
    if (rpc) {
      const cuerpo = (req.postDataJSON() ?? {}) as Record<string, unknown>
      llamadas.push({ funcion: rpc, cuerpo })
      if (rpc === 'mapa_capas') return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: CAPAS })
      if (rpc === 'buscar') return json([])
      if (rpc === 'guardar_ambiente') return json(String((cuerpo.p as { codigo: string }).codigo))
      return json(null)
    }
    return json({ message: 'no simulado' }, 404)
  })
  return llamadas
}

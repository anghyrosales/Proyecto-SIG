// Leer coordenadas pegadas por el usuario (Google Maps, WhatsApp, GPS del celular).
// Se aceptan:
//   "-17.7760, -63.1925"                         (lat, lon: lo que copia Google Maps)
//   "-63.1925, -17.7760"                         (lon, lat: se detecta por los rangos de Bolivia)
//   "https://www.google.com/maps/@-17.776,-63.19,17z"  o  "...?q=-17.776,-63.19"
//   "17°46'33.6\"S 63°11'33.0\"W"                (grados, minutos, segundos)
import { BBOX } from './osm'
import type { LonLat } from './tipos'

// Bolivia, con margen: latitudes −9…−23, longitudes −57…−70.
const esLat = (v: number) => v <= -9 && v >= -23.5
const esLon = (v: number) => v <= -57 && v >= -70

function gms(t: string): number[] {
  const r = /(\d{1,3})\s*°\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*['′’])?\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:"|″|”|''))?\s*([NSEWO])/gi
  const out: number[] = []
  for (const m of t.matchAll(r)) {
    const n = (x?: string) => (x ? Number(x.replace(',', '.')) : 0)
    let v = n(m[1]) + n(m[2]) / 60 + n(m[3]) / 3600
    if (/[SWO]/i.test(m[4])) v = -v
    out.push(v)
  }
  return out
}

/** Devuelve [lon, lat] o null si el texto no tiene coordenadas de Bolivia. */
export function leerCoordenadas(texto: string): LonLat | null {
  const t = texto.trim()
  if (!t) return null
  let nums = gms(t)
  if (nums.length < 2) {
    // En un enlace de Google Maps vale lo que sigue a "@" o a "q=" / "ll=".
    const enlace = /(?:@|[?&](?:q|ll|query)=)(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/.exec(t)
    nums = enlace ? [Number(enlace[1]), Number(enlace[2])] : (t.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)
  }
  if (nums.length < 2) return null
  const [a, b] = nums
  if (esLat(a) && esLon(b)) return [b, a]
  if (esLon(a) && esLat(b)) return [a, b]
  return null
}

/** ¿El punto queda fuera del campus (zona del mapa base)? */
export function fueraDelCampus([lon, lat]: LonLat): boolean {
  const [s, o, n, e] = BBOX
  return lat < s || lat > n || lon < o || lon > e
}

export const formatoCoordenadas = ([lon, lat]: LonLat) => `${lat.toFixed(6)}, ${lon.toFixed(6)}`

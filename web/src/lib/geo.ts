// Utilidades geográficas en el navegador (WGS84). Se usan en el modo demo y
// en el modo "Apuntar con el celular". En modo Supabase los cálculos pesados
// (rutas, consultas espaciales) los hace PostGIS.
import type { LineString, MultiPolygon, Position } from 'geojson'
import type { LonLat } from './tipos'

const R = 6_371_008.8

const rad = (g: number) => (g * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

/** Distancia en metros (haversine). */
export function distancia(a: LonLat, b: LonLat): number {
  const dLat = rad(b[1] - a[1])
  const dLon = rad(b[0] - a[0])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** Rumbo de a hacia b, en grados desde el norte (0–360). */
export function rumbo(a: LonLat, b: LonLat): number {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]))
  const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]))
  return (deg(Math.atan2(y, x)) + 360) % 360
}

/** Diferencia angular mínima entre dos rumbos (0–180). */
export function difAngulo(a: number, b: number): number {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

/** Proyección local en metros alrededor de un origen (suficiente para un campus). */
function aMetros(o: LonLat, p: Position): [number, number] {
  return [rad(p[0] - o[0]) * R * Math.cos(rad(o[1])), rad(p[1] - o[1]) * R]
}

/** Distancia en metros de un punto a una polilínea. */
export function distanciaALinea(p: LonLat, linea: Position[]): number {
  let min = Infinity
  for (let i = 0; i < linea.length - 1; i++) {
    const a = aMetros(p, linea[i])
    const b = aMetros(p, linea[i + 1])
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const l2 = dx * dx + dy * dy
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / l2))
    min = Math.min(min, Math.hypot(a[0] + t * dx, a[1] + t * dy))
  }
  return min
}

function enAnillo(p: LonLat, anillo: Position[]): boolean {
  let dentro = false
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i]
    const [xj, yj] = anillo[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) dentro = !dentro
  }
  return dentro
}

/** ¿El punto está dentro del multipolígono? (equivale a ST_Contains) */
export function dentroDe(p: LonLat, mp: MultiPolygon): boolean {
  return mp.coordinates.some(
    (pol) => enAnillo(p, pol[0]) && !pol.slice(1).some((hueco) => enAnillo(p, hueco)),
  )
}

/** Distancia del punto al multipolígono (0 si está dentro). */
export function distanciaAPoligono(p: LonLat, mp: MultiPolygon): number {
  if (dentroDe(p, mp)) return 0
  return Math.min(...mp.coordinates.flatMap((pol) => pol.map((anillo) => distanciaALinea(p, anillo))))
}

export function centroide(mp: MultiPolygon): LonLat {
  const pts = mp.coordinates[0][0]
  const n = pts.length - 1
  let x = 0
  let y = 0
  for (let i = 0; i < n; i++) {
    x += pts[i][0]
    y += pts[i][1]
  }
  return [x / n, y / n]
}

export function longitudLinea(l: Position[]): number {
  let s = 0
  for (let i = 0; i < l.length - 1; i++) s += distancia(l[i] as LonLat, l[i + 1] as LonLat)
  return s
}

/**
 * Ruta más corta (Dijkstra) sobre los tramos de vía, igual que pgRouting en la
 * base: los extremos que coinciden (grilla ~10 cm) son el mismo nodo.
 */
export function rutaMasCorta(
  tramos: { geom: LineString; accesible: boolean | null }[],
  origen: LonLat,
  destino: LonLat,
  soloAccesible: boolean,
): { coords: Position[]; longitud: number } | null {
  const clave = (p: Position) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`
  const nodos = new Map<string, Position>()
  const ady = new Map<string, { a: string; coords: Position[]; costo: number }[]>()
  for (const t of tramos) {
    if (soloAccesible && t.accesible === false) continue
    const c = t.geom.coordinates
    const ka = clave(c[0])
    const kb = clave(c[c.length - 1])
    nodos.set(ka, c[0])
    nodos.set(kb, c[c.length - 1])
    const costo = longitudLinea(c)
    if (!ady.has(ka)) ady.set(ka, [])
    if (!ady.has(kb)) ady.set(kb, [])
    ady.get(ka)!.push({ a: kb, coords: c, costo })
    ady.get(kb)!.push({ a: ka, coords: [...c].reverse(), costo })
  }
  if (nodos.size === 0) return null
  const masCercano = (p: LonLat) => {
    let mejor = ''
    let d = Infinity
    for (const [k, n] of nodos) {
      const dd = distancia(p, n as LonLat)
      if (dd < d) {
        d = dd
        mejor = k
      }
    }
    return mejor
  }
  const ini = masCercano(origen)
  const fin = masCercano(destino)
  const dist = new Map<string, number>([[ini, 0]])
  const prev = new Map<string, { de: string; coords: Position[] }>()
  const pendientes = new Set(nodos.keys())
  while (pendientes.size) {
    let u = ''
    let du = Infinity
    for (const k of pendientes) {
      const d = dist.get(k) ?? Infinity
      if (d < du) {
        du = d
        u = k
      }
    }
    if (!u || u === fin) break
    pendientes.delete(u)
    for (const e of ady.get(u) ?? []) {
      const nd = du + e.costo
      if (nd < (dist.get(e.a) ?? Infinity)) {
        dist.set(e.a, nd)
        prev.set(e.a, { de: u, coords: e.coords })
      }
    }
  }
  if (!dist.has(fin)) return null
  const partes: Position[][] = []
  let k = fin
  while (k !== ini) {
    const p = prev.get(k)!
    partes.unshift(p.coords)
    k = p.de
  }
  const coords = partes.flatMap((c, i) => (i === 0 ? c : c.slice(1)))
  if (coords.length === 0) coords.push(nodos.get(ini)!)
  return { coords, longitud: dist.get(fin)! }
}

/** Quita tildes y pasa a minúsculas (como unaccent(lower()) en la base). */
export function normalizar(t: string | null | undefined): string {
  return (t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

// Red de senderos para calcular el camino más corto en el navegador (Dijkstra),
// cuando la base todavía no tiene vías cargadas. En la base lo hace pgRouting.
import type { Feature, LineString, Position } from 'geojson'
import { distancia } from './geo'
import type { Base, PropOsmVia } from './osm'
import type { LonLat } from './tipos'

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

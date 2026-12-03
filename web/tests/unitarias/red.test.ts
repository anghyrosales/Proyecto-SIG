import { describe, expect, it } from 'vitest'
import { Red } from '../../src/lib/red'
import { p } from './datos'

describe('Red (Dijkstra sobre los senderos)', () => {
  // Dos caminos de A (0,0) a B (100,100): por abajo y por la derecha (200 m),
  // o por arriba en diagonal (≈141 m) pero con gradas.
  const red = new Red([
    { c: [p(0, 0), p(100, 0), p(100, 100)], accesible: true },
    { c: [p(0, 0), p(100, 100)], accesible: false },
  ])

  it('elige el camino más corto', () => {
    const r = red.ruta(p(0, 0), p(100, 100), false)
    expect(r?.longitud).toBeCloseTo(141.4, 0)
  })
  it('sin gradas, toma el camino accesible aunque sea más largo', () => {
    expect(red.ruta(p(0, 0), p(100, 100), true)?.longitud).toBeCloseTo(200, 0)
  })
  it('suma el tramo a pie desde el punto pedido hasta la red', () => {
    expect(red.ruta(p(0, -10), p(100, 100), true)?.longitud).toBeCloseTo(210, 0)
  })
  it('una red vacía no da ruta', () => {
    const vacia = new Red([])
    expect(vacia.vacia).toBe(true)
    expect(vacia.ruta(p(0, 0), p(1, 1), false)).toBeNull()
  })
})

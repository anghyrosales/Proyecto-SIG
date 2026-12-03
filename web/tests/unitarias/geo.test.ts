import { describe, expect, it } from 'vitest'
import { dentroDe, distancia, distanciaALinea, distanciaAPoligono, normalizar, rutaMasCorta } from '../../src/lib/geo'
import { p, rect } from './datos'

describe('geo', () => {
  it('distancia en metros (haversine)', () => {
    expect(distancia(p(0, 0), p(100, 0))).toBeCloseTo(100, 0)
    expect(distancia(p(0, 0), p(30, 40))).toBeCloseTo(50, 0)
  })

  it('punto dentro / fuera de un polígono (como ST_Contains)', () => {
    const mp = { type: 'MultiPolygon' as const, coordinates: [[rect(0, 0, 20, 10)]] }
    expect(dentroDe(p(5, 5), mp)).toBe(true)
    expect(dentroDe(p(25, 0), mp)).toBe(false)
    expect(distanciaAPoligono(p(5, 5), mp)).toBe(0)
    expect(distanciaAPoligono(p(30, 0), mp)).toBeCloseTo(10, 0)
  })

  it('distancia de un punto a una línea', () => {
    expect(distanciaALinea(p(50, 8), [p(0, 0), p(100, 0)])).toBeCloseTo(8, 0)
  })

  it('normalizar quita tildes y mayúsculas (como unaccent)', () => {
    expect(normalizar('Computación ÑANDÚ')).toBe('computacion nandu')
    expect(normalizar(null)).toBe('')
  })

  it('camino más corto por tramos que comparten extremos', () => {
    const tramo = (a: [number, number], b: [number, number], accesible = true) => ({ geom: { type: 'LineString' as const, coordinates: [a, b] }, accesible })
    const tramos = [tramo(p(0, 0), p(100, 0)), tramo(p(100, 0), p(100, 100)), tramo(p(0, 0), p(0, 100), false), tramo(p(0, 100), p(100, 100))]
    const r = rutaMasCorta(tramos, p(0, 0), p(100, 100), false)
    expect(r?.longitud).toBeCloseTo(200, 0)
    const soloAccesible = rutaMasCorta(tramos, p(0, 0), p(0, 100), true)
    expect(soloAccesible?.longitud).toBeCloseTo(300, 0) // evita el tramo con gradas
  })
})

import { describe, expect, it } from 'vitest'
import { formatoCoordenadas, fueraDelCampus, leerCoordenadas } from '../../src/lib/coordenadas'
import { SEDES_POR_DEFECTO, sedeSugerida } from '../../src/lib/sedes'

describe('leerCoordenadas', () => {
  it('lee lo que copia Google Maps (lat, lon)', () => {
    expect(leerCoordenadas('-17.776, -63.1925')).toEqual([-63.1925, -17.776])
    expect(leerCoordenadas('  -16.1606,-62.0260 ')).toEqual([-62.026, -16.1606])
  })
  it('acepta el orden al revés (lon, lat) porque reconoce los rangos de Bolivia', () => {
    expect(leerCoordenadas('-63.1925, -17.776')).toEqual([-63.1925, -17.776])
  })
  it('lee enlaces de Google Maps', () => {
    expect(leerCoordenadas('https://www.google.com/maps/@-17.7760,-63.1925,17z')).toEqual([-63.1925, -17.776])
    expect(leerCoordenadas('https://maps.google.com/?q=-20.0333,-63.5167')).toEqual([-63.5167, -20.0333])
  })
  it('lee grados, minutos y segundos', () => {
    const ll = leerCoordenadas('17°46\'33.6"S 63°11\'33.0"W')!
    expect(ll[1]).toBeCloseTo(-17.776, 3)
    expect(ll[0]).toBeCloseTo(-63.1925, 3)
  })
  it('rechaza textos sin coordenadas o fuera de Bolivia', () => {
    expect(leerCoordenadas('')).toBeNull()
    expect(leerCoordenadas('módulo 236')).toBeNull()
    expect(leerCoordenadas('40.4168, -3.7038')).toBeNull() // Madrid
  })
  it('vuelve a escribirlas en el orden de Google (lat, lon)', () => {
    expect(formatoCoordenadas([-63.1925, -17.776])).toBe('-17.776000, -63.192500')
  })
})

describe('sedes de provincia', () => {
  it('distingue el campus de las provincias', () => {
    expect(fueraDelCampus([-63.1925, -17.776])).toBe(false)
    expect(fueraDelCampus([-63.5167, -20.0333])).toBe(true) // Camiri
  })
  it('sugiere la sede de la Facultad Integral solo si el punto está fuera del campus', () => {
    expect(sedeSugerida('FICHACO', true, SEDES_POR_DEFECTO)).toBe('CAMIRI')
    expect(sedeSugerida('FINE', true, SEDES_POR_DEFECTO)).toBe('SAN_JULIAN')
    expect(sedeSugerida('FINE', false, SEDES_POR_DEFECTO)).toBe('CAMPUS')
    expect(sedeSugerida('FICCT', true, SEDES_POR_DEFECTO)).toBe('CAMPUS')
  })
})

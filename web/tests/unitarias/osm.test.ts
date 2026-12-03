import { describe, expect, it } from 'vitest'
import { areaAnillo, compactar, desdeOverpass, facultadDeNombre, type FacultadRef } from '../../src/lib/osm'
import { p, rect, unidades } from './datos'

const facs: FacultadRef[] = unidades.filter((u) => u.tipo === 'facultad')

describe('facultadDeNombre', () => {
  it('reconoce la facultad por su nombre completo (caso real: no confundir FICCT con FCET)', () => {
    expect(facultadDeNombre('Facultad de Ingeniería en Ciencias de la Computación y Telecomunicaciones', facs)).toBe('FICCT')
    expect(facultadDeNombre('Facultad de Ciencias Exactas y Tecnología', facs)).toBe('FCET')
  })
  it('reconoce la sigla como palabra', () => {
    expect(facultadDeNombre('Módulo 236 - FICCT', facs)).toBe('FICCT')
  })
  it('error corregido: las Facultades Integrales no se confunden con nombres comunes', () => {
    const integrales: FacultadRef[] = [
      { codigo: 'FINOR', sigla: 'FINOR', nombre: 'Facultad Integral del Norte', alias: ['Norte'] },
      { codigo: 'FICHI', sigla: 'FICHI', nombre: 'Facultad Integral Chiquitana', alias: ['Chiquitana'] },
    ]
    // Casos reales del mapa base del campus:
    expect(facultadDeNombre('Supermercado IC Norte', integrales)).toBeNull()
    expect(facultadDeNombre('Torre Chiquitana', integrales)).toBeNull()
    // Pero sí cuando el edificio dice que es la facultad:
    expect(facultadDeNombre('Facultad Integral del Norte', integrales)).toBe('FINOR')
    expect(facultadDeNombre('Facultad Integral Chiquitana - Decanatura', integrales)).toBe('FICHI')
  })
  it('un alias suelto solo cuenta si el nombre dice "Facultad"', () => {
    expect(facultadDeNombre('Laboratorio de Ingeniería', facs)).toBeNull()
    expect(facultadDeNombre(null, facs)).toBeNull()
  })
})

describe('areaAnillo', () => {
  it('calcula el área en m² de un rectángulo de 40 × 30 m', () => {
    expect(areaAnillo(rect(0, 0, 20, 15))).toBeGreaterThan(1190)
    expect(areaAnillo(rect(0, 0, 20, 15))).toBeLessThan(1210)
  })
})

describe('desdeOverpass', () => {
  const g = (pts: [number, number][]) => pts.map(([lon, lat]) => ({ lon, lat }))
  const json = {
    elements: [
      { type: 'way' as const, id: 1, tags: { building: 'university', name: 'Facultad de Ciencias Exactas y Tecnología', 'building:levels': '3' }, geometry: g(rect(0, 0, 20, 15)) },
      { type: 'way' as const, id: 2, tags: { highway: 'footway' }, geometry: g([p(0, 20), p(50, 20)]) },
      { type: 'way' as const, id: 3, tags: { highway: 'steps' }, geometry: g([p(50, 20), p(50, 40)]) },
      { type: 'way' as const, id: 4, tags: { leisure: 'pitch' }, geometry: g(rect(100, 0, 30, 15)) },
      { type: 'way' as const, id: 5, tags: { highway: 'motorway' }, geometry: g([p(0, 0), p(1, 1)]) },
    ],
  }
  const b = desdeOverpass(json, facs)

  it('convierte edificios con pisos, altura, área y facultad propuesta', () => {
    expect(b.edificios.features).toHaveLength(1)
    const e = b.edificios.features[0].properties
    expect(e).toMatchObject({ osm_id: 'w1', pisos: 3, facultad: 'FCET' })
    expect(e.altura).toBeCloseTo(10.8)
    expect(e.area_m2).toBeGreaterThan(1190)
  })
  it('separa senderos peatonales; las gradas no son accesibles; ignora autopistas', () => {
    expect(b.vias.features.map((v) => v.properties.highway)).toEqual(['footway', 'steps'])
    expect(b.vias.features[1].properties.accesible).toBe(false)
    expect(b.vias.features[0].properties.longitud_m).toBeCloseTo(50, 0)
  })
  it('clasifica las áreas (cancha)', () => {
    expect(b.areas.features[0].properties.clase).toBe('cancha')
  })
  it('compactar redondea a 6 decimales', () => {
    const c = compactar(b).vias.features[0].geometry.coordinates[0]
    expect(c.every((n) => Math.abs(n * 1e6 - Math.round(n * 1e6)) < 1e-6)).toBe(true)
  })
})

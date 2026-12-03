import { describe, expect, it } from 'vitest'
import { aliasConUnidad, edificiosDe, lugaresDe, ubicacionDe } from '../../src/lib/unidades'
import { base, capas, unidades } from './datos'

const facs = unidades.filter((u) => u.tipo === 'facultad')
const u = (c: string) => unidades.find((x) => x.codigo === c)!

describe('unidades', () => {
  it('los lugares de la FICCT incluyen los de su CPD', () => {
    expect(lugaresDe(capas(), 'FICCT').map((f) => f.properties.codigo)).toEqual(['M236-CPD'])
  })
  it('edificios de cada unidad', () => {
    expect(edificiosDe(capas(), 'DTIC', facs).map((e) => e.properties.codigo)).toEqual(['DTIC'])
    expect(edificiosDe(capas(), 'FICCT', facs).map((e) => e.properties.codigo)).toEqual(['M236'])
  })
  it('ubicación: puntos para "Ver en el mapa" o la propuesta del mapa base', () => {
    expect(ubicacionDe(capas(), base(), 'DTIC', facs).puntos).toHaveLength(2)
    expect(ubicacionDe(capas(), base(), 'FCET', facs).propuestaOsm?.osmId).toBe('w1')
  })
  it('asignar un edificio reemplaza la unidad anterior y conserva los demás alias', () => {
    expect(aliasConUnidad(['FICCT', 'Edificio nuevo'], u('FCET'), unidades)).toEqual(['FCET', u('FCET').nombre, 'Edificio nuevo'])
    expect(aliasConUnidad(['DTIC', 'Edificio nuevo'], u('DTIC'), unidades, true)).toEqual(['Edificio nuevo'])
  })
})

import { describe, expect, it } from 'vitest'
import { edificioEsDe, etiquetaDe, indice, raizDe } from '../../src/lib/organigrama'
import { unidades } from './datos'

const idx = indice(unidades)
const facs = unidades.filter((u) => u.tipo === 'facultad')
const u = (c: string) => idx.get(c)!

describe('organigrama', () => {
  it('un CPD sube hasta su facultad; la DTIC es su propia raíz', () => {
    expect(raizDe('FICCT-CPD', idx)?.codigo).toBe('FICCT')
    expect(raizDe('DTIC', idx)?.codigo).toBe('DTIC')
    expect(raizDe(null, idx)).toBeNull()
  })
  it('etiqueta del mapa: "CPD FICCT" para el CPD, la sigla para el resto', () => {
    expect(etiquetaDe('FICCT-CPD', idx)).toBe('CPD FICCT')
    expect(etiquetaDe('DTIC', idx)).toBe('DTIC')
  })
  it('un edificio es de la DTIC si su nombre o alias dice DTIC', () => {
    expect(edificioEsDe({ nombre: 'DTIC', alias: [] }, u('DTIC'), facs)).toBe(true)
    expect(edificioEsDe({ nombre: 'Módulo 300', alias: ['DTIC'] }, u('DTIC'), facs)).toBe(true)
    expect(edificioEsDe({ nombre: 'Módulo 300', alias: [] }, u('DTIC'), facs)).toBe(false)
  })
  it('un edificio es de una facultad por su sigla o nombre', () => {
    expect(edificioEsDe({ nombre: 'Módulo 236', alias: ['FICCT'] }, u('FICCT'), facs)).toBe(true)
    expect(edificioEsDe({ nombre: 'Módulo 236', alias: ['FICCT'] }, u('FCET'), facs)).toBe(false)
  })
})

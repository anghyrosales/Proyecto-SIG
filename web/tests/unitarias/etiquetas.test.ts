import { describe, expect, it } from 'vitest'
import { calcularEtiquetas } from '../../src/lib/etiquetas'
import { base, capas, unidades } from './datos'

const facs = unidades.filter((u) => u.tipo === 'facultad')

describe('calcularEtiquetas', () => {
  const et = calcularEtiquetas(capas(), base(), facs)
  const textos = (clase: string) => et.filter((e) => e.clase === clase).map((e) => e.texto)

  it('un lugar cargado lleva su etiqueta ("CPD FICCT")', () => {
    expect(textos('lugar')).toContain('CPD FICCT')
  })
  it('error corregido: el edificio conserva su etiqueta aunque tenga un lugar adentro', () => {
    const m236 = et.find((e) => e.codigo === 'edif-M236')
    expect(m236).toMatchObject({ texto: 'FICCT', sub: 'M236', clase: 'edificio', elevar: true })
  })
  it('error corregido: un edificio de la DTIC (no facultad) también lleva etiqueta', () => {
    expect(et.find((e) => e.codigo === 'edif-DTIC')?.texto).toBe('DTIC')
  })
  it('propone el edificio del mapa base para la facultad que aún no tiene edificio', () => {
    expect(et.filter((e) => e.clase === 'propuesta').map((e) => e.texto)).toEqual(['FCET'])
  })
})

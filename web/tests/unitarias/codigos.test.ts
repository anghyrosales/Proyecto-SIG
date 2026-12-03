import { describe, expect, it } from 'vitest'
import { aLista, codigoValido, limpiarCodigo } from '../../src/lib/codigos'

describe('códigos del modelo común', () => {
  it('limpia a MAYÚSCULAS, números y guiones', () => {
    expect(limpiarCodigo('m236 cpd ficct')).toBe('M236-CPD-FICCT')
    expect(limpiarCodigo('Módulo–236')).toBe('MODULO-236')
  })
  it('valida el formato que acepta la base', () => {
    expect(codigoValido('CAMPUS-DTIC')).toBe(true)
    expect(codigoValido('campus-dtic')).toBe(false)
    expect(codigoValido('A--B')).toBe(false)
  })
  it('convierte "a; b, c" en lista', () => {
    expect(aLista(' Soporte; Red ,  Correo ')).toEqual(['Soporte', 'Red', 'Correo'])
  })
})

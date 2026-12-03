import { describe, expect, it } from 'vitest'
import { capaAmbiente, capaEdificio, csvUnidades, textoDbf } from '../../src/lib/plantilla'
import { capas } from './datos'

describe('plantilla de campos para ArcMap', () => {
  it('nombres de campo de hasta 10 caracteres', () => {
    for (const capa of [capaAmbiente(capas()), capaEdificio(capas())]) {
      for (const k of Object.keys(capa.features[0].properties)) expect(k.length).toBeLessThanOrEqual(10)
    }
  })
  it('booleanos S/N y listas con ";"', () => {
    expect(capaEdificio(capas()).features[0].properties.ASCENSOR).toBe('N')
    expect(textoDbf(['Soporte', 'Red'])).toBe('Soporte;Red')
  })
  it('textos en Latin-1: conserva tildes y reemplaza el guion largo', () => {
    expect(textoDbf('Lun–Vie 08:00–12:00 · Información')).toBe('Lun-Vie 08:00-12:00 · Información')
    expect(textoDbf('x'.repeat(300))).toHaveLength(254)
  })
  it('unidad.csv con la cabecera de la plantilla', () => {
    expect(csvUnidades(capas()).split('\r\n')[0]).toBe('﻿CODIGO,NOMBRE,SIGLA,ALIAS,TIPO,PADRE,RESPONSABL,CARGO,DESCRIP,SERVICIOS,CORREO,WEB,GRUPO')
  })
})

// Conversión de las capas a la PLANTILLA DE CAMPOS PARA ARCMAP del modelo común:
// nombres de hasta 10 caracteres, códigos (no ids), listas separadas por ";",
// booleanos S/N y textos de hasta 254 caracteres en Latin-1 (lo que guarda el .dbf).
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import type { Capas } from './tipos'

type Valor = string | number | null

/** Deja el texto en Latin-1 (Windows-1252): reemplaza guiones largos, comillas tipográficas, etc. */
export function textoDbf(v: unknown, max = 254): string {
  if (v == null) return ''
  const t = (Array.isArray(v) ? v.join(';') : String(v))
    .replace(/[–—−]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/[^\u0000-ÿ]/g, '')
  return t.length > max ? t.slice(0, max) : t
}

const sn = (b: boolean | null | undefined) => (b == null ? '' : b ? 'S' : 'N')
const num = (n: number | null | undefined): Valor => (n == null ? null : n)

function fc<G extends Geometry>(features: Feature<G, Record<string, Valor>>[]): FeatureCollection<G, Record<string, Valor>> {
  return { type: 'FeatureCollection', features }
}

/** ambiente (punto): CODIGO, NOMBRE, ALIAS, TIPO, UNIDAD, EDIFICIO, SEDE, PISO, REFERENCIA, ENCARGADO, TELEFONO, HORARIO, SERVICIOS, DESCRIP, VERIFICADO, GRUPO */
export function capaAmbiente(c: Capas) {
  return fc(c.ambientes.features.map((f) => {
    const a = f.properties
    return {
      type: 'Feature' as const, geometry: f.geometry,
      properties: {
        CODIGO: textoDbf(a.codigo), NOMBRE: textoDbf(a.nombre), ALIAS: textoDbf(a.alias), TIPO: textoDbf(a.tipo),
        UNIDAD: textoDbf(a.unidad), EDIFICIO: textoDbf(a.edificio), SEDE: textoDbf(a.sede), PISO: num(a.piso),
        REFERENCIA: textoDbf(a.referencia), ENCARGADO: textoDbf(a.encargado), TELEFONO: textoDbf(a.telefono),
        HORARIO: textoDbf(a.horario), SERVICIOS: textoDbf(a.servicios), DESCRIP: textoDbf(a.descripcion),
        VERIFICADO: textoDbf(a.verificado_en), GRUPO: num(a.grupo_id),
      },
    }
  }))
}

/** edificio (polígono): CODIGO, NOMBRE, ALIAS, SEDE, USO, PISOS, ASCENSOR, DESCRIP, GRUPO (+ AREA_M2 calculada) */
export function capaEdificio(c: Capas) {
  return fc(c.edificios.features.map((f) => {
    const e = f.properties
    return {
      type: 'Feature' as const, geometry: f.geometry,
      properties: {
        CODIGO: textoDbf(e.codigo), NOMBRE: textoDbf(e.nombre), ALIAS: textoDbf(e.alias), SEDE: textoDbf(e.sede),
        USO: textoDbf(e.uso), PISOS: num(e.pisos), ASCENSOR: sn(e.ascensor), DESCRIP: textoDbf(e.descripcion),
        GRUPO: num(e.grupo_id), AREA_M2: num(e.area_m2),
      },
    }
  }))
}

/** punto_interes (punto): CODIGO, TIPO, NOMBRE, EDIFICIO, SEDE, PISO, ACCESIBLE, NOTA, EXT_AGENTE, EXT_KG, EXT_VENCE, VERIFICADO, GRUPO */
export function capaPuntoInteres(c: Capas) {
  return fc(c.puntos.features.map((f) => {
    const p = f.properties
    return {
      type: 'Feature' as const, geometry: f.geometry,
      properties: {
        CODIGO: textoDbf(p.codigo), TIPO: textoDbf(p.tipo), NOMBRE: textoDbf(p.nombre), EDIFICIO: textoDbf(p.edificio),
        SEDE: textoDbf(p.sede), PISO: num(p.piso), ACCESIBLE: sn(p.accesible), NOTA: textoDbf(p.nota),
        EXT_AGENTE: textoDbf(p.extintor_agente), EXT_KG: num(p.extintor_kg), EXT_VENCE: textoDbf(p.extintor_vence),
        VERIFICADO: textoDbf(p.verificado_en), GRUPO: num(p.grupo_id),
      },
    }
  }))
}

/** via (línea): CODIGO, TIPO, NOMBRE, SUPERFICIE, TECHADO, ACCESIBLE, GRUPO (+ LONG_M calculada) */
export function capaVia(c: Capas) {
  return fc(c.vias.features.map((f) => {
    const v = f.properties
    return {
      type: 'Feature' as const, geometry: f.geometry,
      properties: {
        CODIGO: textoDbf(v.codigo), TIPO: textoDbf(v.tipo), NOMBRE: textoDbf(v.nombre), SUPERFICIE: textoDbf(v.superficie),
        TECHADO: sn(v.techado), ACCESIBLE: sn(v.accesible), GRUPO: num(v.grupo_id), LONG_M: num(v.longitud_m),
      },
    }
  }))
}

/** unidad (sin geometría, CSV): CODIGO, NOMBRE, SIGLA, ALIAS, TIPO, PADRE, RESPONSABL, CARGO, DESCRIP, SERVICIOS, CORREO, WEB, GRUPO */
export function csvUnidades(c: Capas): string {
  const cab = ['CODIGO', 'NOMBRE', 'SIGLA', 'ALIAS', 'TIPO', 'PADRE', 'RESPONSABL', 'CARGO', 'DESCRIP', 'SERVICIOS', 'CORREO', 'WEB', 'GRUPO']
  const celda = (v: unknown) => `"${(Array.isArray(v) ? v.join(';') : String(v ?? '')).replace(/"/g, '""')}"`
  const filas = c.unidades.map((u) => [u.codigo, u.nombre, u.sigla, u.alias, u.tipo, u.padre, u.responsable, u.cargo_responsable, u.descripcion, u.servicios, u.correo, u.web, u.grupo_id].map(celda).join(','))
  return '﻿' + [cab.join(','), ...filas].join('\r\n')
}

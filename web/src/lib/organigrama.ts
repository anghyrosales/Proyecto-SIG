// Ayudas para recorrer el organigrama (tabla unidad): un CPD cuelga de su
// facultad (FICCT-CPD → FICCT); la DTIC es una dirección de primer nivel.
import { normalizar } from './geo'
import { facultadDeNombre, type FacultadRef } from './osm'
import type { Unidad } from './tipos'

export function indice(unidades: Unidad[]) {
  return new Map(unidades.map((u) => [u.codigo, u]))
}

/** Sube por el organigrama hasta la facultad; si no hay facultad, hasta la unidad de primer nivel. */
export function raizDe(codigo: string | null, idx: Map<string, Unidad>): Unidad | null {
  let u = codigo ? idx.get(codigo) ?? null : null
  for (let i = 0; u && i < 6; i++) {
    if (u.tipo === 'facultad' || !u.padre) return u
    const p = idx.get(u.padre)
    if (!p) return u
    u = p
  }
  return u
}

/** Texto corto para la etiqueta del mapa: "DTIC", "CPD FICCT", "FICCT"… */
export function etiquetaDe(codigo: string | null, idx: Map<string, Unidad>): string | null {
  const u = codigo ? idx.get(codigo) : undefined
  if (!u) return null
  const raiz = raizDe(codigo, idx)
  if (raiz && raiz.codigo !== u.codigo && raiz.tipo === 'facultad') return `${u.sigla ?? u.codigo} ${raiz.sigla ?? raiz.codigo}`
  return u.sigla ?? u.codigo
}

/**
 * ¿El edificio de la base es de esta unidad? Se decide por su nombre y sus
 * "otros nombres" (alias): la sigla como palabra ("DTIC", "FICCT") o el nombre
 * completo de la unidad. Para las facultades se usa la misma regla que las
 * etiquetas (gana la coincidencia más larga).
 */
export function edificioEsDe(
  e: { nombre: string; alias: string[] },
  u: Unidad,
  facultades: FacultadRef[],
): boolean {
  const texto = [e.nombre, ...e.alias].join(' ')
  if (u.tipo === 'facultad') return facultadDeNombre(texto, facultades) === u.codigo
  const n = ` ${normalizar(texto).replace(/[^a-z0-9]+/g, ' ')} `
  const sigla = u.sigla ? normalizar(u.sigla) : ''
  if (sigla.length >= 3 && n.includes(` ${sigla} `)) return true
  const nom = normalizar(u.nombre).replace(/[^a-z0-9]+/g, ' ').trim()
  return nom.length >= 8 && n.includes(` ${nom} `)
}

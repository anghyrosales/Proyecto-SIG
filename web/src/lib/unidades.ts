// Dónde está una unidad (DTIC, facultad, CPD). En el modelo común una unidad no
// tiene coordenadas: su ubicación son sus LUGARES (ambientes, incluidos los de
// sus unidades hijas) y el EDIFICIO que ocupa (por su nombre o alias).
import { dentroDe } from './geo'
import { edificioEsDe, indice } from './organigrama'
import { centroAnillo, type Base } from './osm'
import type { Capas, LonLat, Unidad } from './tipos'

/** Lugares de la unidad y de sus hijas (FICCT incluye los de FICCT-CPD). */
export function lugaresDe(capas: Capas, codigo: string) {
  const idx = indice(capas.unidades)
  return capas.ambientes.features.filter((f) => {
    for (let c: string | null = f.properties.unidad, i = 0; c && i < 6; i++) {
      if (c === codigo) return true
      c = idx.get(c)?.padre ?? null
    }
    return false
  })
}

/** Edificios de la base que ocupa la unidad. */
export function edificiosDe(capas: Capas, codigo: string, facultades: Unidad[]) {
  const u = capas.unidades.find((x) => x.codigo === codigo)
  return u ? capas.edificios.features.filter((e) => edificioEsDe(e.properties, u, facultades)) : []
}

/** Unidades que pueden "ocupar" un edificio: facultades y unidades de primer nivel (DTIC). */
export const ocupantes = (unidades: Unidad[]) => unidades.filter((x) => x.tipo === 'facultad' || !x.padre)

/**
 * Alias de un edificio al asignarlo a una unidad (o al quitársela): se borran los
 * identificadores de cualquier otra unidad ocupante y se agregan la sigla y el nombre.
 */
export function aliasConUnidad(alias: string[], u: Unidad, unidades: Unidad[], quitar = false): string[] {
  const ids = new Set(ocupantes(unidades).flatMap((x) => [x.sigla, x.codigo, x.nombre].filter(Boolean) as string[]))
  const otros = alias.filter((a) => !ids.has(a))
  return quitar ? otros : [...new Set([u.sigla ?? u.codigo, u.nombre, ...otros])]
}

export interface Ubicacion {
  puntos: LonLat[]
  lugares: string[]
  edificios: string[]
  propuestaOsm: { osmId: string; ll: LonLat } | null
}

/** Todo lo necesario para "Ver en el mapa" una unidad. */
export function ubicacionDe(capas: Capas, base: Base | null, codigo: string, facultades: Unidad[]): Ubicacion {
  const lug = lugaresDe(capas, codigo)
  const edi = edificiosDe(capas, codigo, facultades)
  const prop = lug.length || edi.length ? null : base?.edificios.features.find((e) => e.properties.facultad === codigo)
  return {
    puntos: [...lug.map((f) => f.geometry.coordinates as LonLat), ...edi.map((e) => [e.properties.lon, e.properties.lat] as LonLat)],
    lugares: lug.map((f) => f.properties.codigo),
    edificios: edi.map((e) => e.properties.codigo),
    propuestaOsm: prop ? { osmId: prop.properties.osm_id, ll: centroAnillo(prop.geometry.coordinates[0]) } : null,
  }
}

/** Edificio del mapa base (OSM/QGIS) que contiene el punto. */
export function edificioBaseEn(base: Base | null, ll: LonLat) {
  return base?.edificios.features.find((e) => dentroDe(ll, { type: 'MultiPolygon', coordinates: [e.geometry.coordinates] })) ?? null
}

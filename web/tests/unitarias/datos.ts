// Datos mínimos (ficticios) para las pruebas: un campus con dos edificios,
// la DTIC, la FICCT con su CPD y una facultad sin nada cargado.
import type { Feature, MultiPolygon, Point } from 'geojson'
import type { Base } from '../../src/lib/osm'
import type { Capas, PropAmbiente, PropEdificio, Unidad } from '../../src/lib/tipos'

export const LON0 = -63.1925
export const LAT0 = -17.776
const M_LAT = 1 / 111_320
const M_LON = 1 / (111_320 * Math.cos((LAT0 * Math.PI) / 180))
/** Coordenada a x metros al este e y metros al norte del origen. */
export const p = (x: number, y: number): [number, number] => [LON0 + x * M_LON, LAT0 + y * M_LAT]
export const rect = (cx: number, cy: number, hw: number, hh: number) => [p(cx - hw, cy - hh), p(cx + hw, cy - hh), p(cx + hw, cy + hh), p(cx - hw, cy + hh), p(cx - hw, cy - hh)]

const unidad = (codigo: string, nombre: string, tipo: string, extra: Partial<Unidad> = {}): Unidad => ({
  codigo, nombre, sigla: codigo, alias: [], tipo, padre: null, responsable: null, cargo_responsable: null,
  descripcion: null, servicios: [], correo: null, web: null, grupo_id: 13, ...extra,
})

export const unidades: Unidad[] = [
  unidad('DTIC', 'Dirección de Tecnologías de Información y Comunicación', 'direccion'),
  unidad('FICCT', 'Facultad de Ingeniería en Ciencias de la Computación y Telecomunicaciones', 'facultad', { alias: ['Computación', 'Informática'], grupo_id: 9 }),
  unidad('FCET', 'Facultad de Ciencias Exactas y Tecnología', 'facultad', { alias: ['Tecnología', 'Ingeniería'], grupo_id: 9 }),
  unidad('FICCT-CPD', 'Centro de Procesamiento de Datos FICCT', 'centro', { sigla: 'CPD', padre: 'FICCT' }),
]

const edificio = (codigo: string, nombre: string, alias: string[], cx: number, cy: number): Feature<MultiPolygon, PropEdificio> => {
  const [lon, lat] = p(cx, cy)
  return {
    type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: [[rect(cx, cy, 20, 15)]] },
    properties: { codigo, nombre, alias, sede: 'CAMPUS', uso: 'academico', pisos: 3, ascensor: false, descripcion: null, area_m2: 1200, grupo_id: 13, lon, lat, foto: null },
  }
}

const ambiente = (codigo: string, nombre: string, unidadCod: string, edif: string | null, x: number, y: number): Feature<Point, PropAmbiente> => ({
  type: 'Feature', geometry: { type: 'Point', coordinates: p(x, y) },
  properties: {
    codigo, nombre, alias: [], tipo: 'CPD', tipo_nombre: 'CPD', categoria: 'tecnologia', color: '#2DA44E', icono: '',
    unidad: unidadCod, unidad_nombre: null, edificio: edif, edificio_nombre: null, sede: 'CAMPUS', piso: 0,
    referencia: null, encargado: null, telefono: null, horario: null, servicios: [], descripcion: null,
    verificado_en: null, llegada_sin_escaleras: true, grupo_id: 13, foto: null,
  },
})

export function capas(): Capas {
  const fc = <T>(features: T[]) => ({ type: 'FeatureCollection' as const, features })
  return {
    sedes: fc([]), areas: fc([]), vias: fc([]), puntos: fc([]), leyenda: [],
    edificios: fc([edificio('M236', 'Módulo 236', ['FICCT'], 0, 0), edificio('DTIC', 'DTIC', [], 100, 0)]),
    ambientes: fc([ambiente('M236-CPD', 'CPD FICCT', 'FICCT-CPD', 'M236', 2, 1), ambiente('DTIC-OF', 'Oficina DTIC', 'DTIC', 'DTIC', 100, 0)]),
    unidades,
  } as unknown as Capas
}

/** Mapa base con un edificio "de OpenStreetMap" cuyo nombre sugiere la FCET. */
export function base(): Base {
  return {
    fuente: 'osm',
    edificios: { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [rect(0, 100, 30, 20)] }, properties: { osm_id: 'w1', nombre: 'Facultad de Ciencias Exactas y Tecnología', tipo: 'university', pisos: 2, altura: 7.2, area_m2: 2400, facultad: 'FCET' } }] },
    areas: { type: 'FeatureCollection', features: [] },
    vias: { type: 'FeatureCollection', features: [] },
  }
}

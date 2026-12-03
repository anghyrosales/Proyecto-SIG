import type { Feature, FeatureCollection, LineString, MultiPolygon, Point } from 'geojson'

export type Prop = Record<string, unknown>

export interface PropAmbiente {
  codigo: string
  nombre: string
  alias: string[]
  tipo: string
  tipo_nombre: string
  categoria: string
  color: string
  icono: string
  unidad: string | null
  unidad_nombre: string | null
  edificio: string | null
  edificio_nombre: string | null
  sede: string
  piso: number | null
  referencia: string | null
  encargado: string | null
  telefono: string | null
  horario: string | null
  servicios: string[]
  descripcion: string | null
  verificado_en: string | null
  llegada_sin_escaleras: boolean | null
  grupo_id: number | null
  foto: string | null
}

export interface PropPunto {
  codigo: string
  nombre: string
  tipo: string
  tipo_nombre: string
  categoria: string
  color: string
  edificio: string | null
  sede: string
  piso: number | null
  accesible: boolean | null
  nota: string | null
  extintor_agente: string | null
  extintor_kg: number | null
  extintor_vence: string | null
  verificado_en: string | null
  llegada_sin_escaleras: boolean | null
  grupo_id: number | null
}

export interface PropEdificio {
  codigo: string
  nombre: string
  alias: string[]
  sede: string
  uso: string | null
  pisos: number | null
  ascensor: boolean | null
  descripcion: string | null
  area_m2: number | null
  grupo_id: number | null
  lon: number
  lat: number
  foto: string | null
}

export interface PropArea {
  codigo: string
  nombre: string
  tipo: string
  tipo_nombre: string
  categoria: string
  color: string
  material: string | null
  capacidad: number | null
  acceso: string
  nota: string | null
  area_m2: number | null
  grupo_id: number | null
}

export interface PropVia {
  codigo: string
  nombre: string | null
  tipo: string
  tipo_nombre: string
  categoria: string
  color: string
  superficie: string | null
  techado: boolean | null
  accesible: boolean | null
  longitud_m: number | null
  grupo_id: number | null
}

export interface PropSede {
  codigo: string
  nombre: string
  tipo: string
  municipio: string | null
  direccion: string | null
  area_m2: number | null
}

export interface Unidad {
  codigo: string
  nombre: string
  sigla: string | null
  alias: string[]
  tipo: string
  padre: string | null
  responsable: string | null
  cargo_responsable: string | null
  descripcion: string | null
  servicios: string[]
  correo: string | null
  web: string | null
  grupo_id: number | null
}

export interface ItemLeyenda {
  capa: 'ambiente' | 'punto_interes' | 'area' | 'via'
  categoria: string
  codigo: string
  nombre: string
  color: string
  icono: string
  orden: number
}

/** Una sede para los formularios (lista_sedes()), tenga o no polígono. */
export interface SedeInfo {
  codigo: string
  nombre: string
  tipo: string
  municipio: string | null
  lon?: number | null
  lat?: number | null
  lugares?: number
}

export interface Capas {
  sedes: FeatureCollection<MultiPolygon, PropSede>
  edificios: FeatureCollection<MultiPolygon, PropEdificio>
  areas: FeatureCollection<MultiPolygon, PropArea>
  vias: FeatureCollection<LineString, PropVia>
  ambientes: FeatureCollection<Point, PropAmbiente>
  puntos: FeatureCollection<Point, PropPunto>
  unidades: Unidad[]
  leyenda: ItemLeyenda[]
  /** Todas las sedes (también las de provincia sin polígono). La agrega cargarCapas(). */
  sedesLista?: SedeInfo[]
}

export type CapaSel = 'ambiente' | 'edificio' | 'punto_interes' | 'area' | 'via' | 'sede' | 'osm_edificio' | 'osm_area'

export interface Seleccion {
  capa: CapaSel
  codigo: string
}

export interface ResultadoBusqueda {
  capa: string
  codigo: string
  nombre: string
  detalle: string | null
  sede: string | null
  lon: number
  lat: number
}

export interface ResultadoEspacial {
  codigo: string
  nombre: string
  tipo: string
  categoria: string
  unidad_nombre: string | null
  edificio: string | null
  sede: string
  piso: number | null
  lon: number
  lat: number
}

export interface Cercano {
  capa: string
  codigo: string
  nombre: string
  tipo: string | null
  distancia_m: number
  lon_obj: number
  lat_obj: number
}

export interface ResultadoRuta {
  encontrada: boolean
  motivo?: string
  longitud_m?: number
  ruta?: LineString
  fuente?: string
}

export type LonLat = [number, number]
export type FeatureAmbiente = Feature<Point, PropAmbiente>

/* ---- Mapa ---- */

/** Pedido de "volar" a un punto; n cambia en cada pedido. */
export interface Foco { lon: number; lat: number; zoom?: number; n: number }
export interface Etiqueta {
  codigo: string
  texto: string
  sub?: string | null // código del edificio, en chico ("M236")
  lon: number
  lat: number
  sel: Seleccion
  propuesta: boolean
  clase: 'lugar' | 'edificio' | 'propuesta'
  elevar?: boolean // se sube un poco para no tapar la etiqueta de un lugar cercano
}
export type Estilo = 'noche' | 'satelite' | 'calles'

/** Qué está esperando el mapa que el usuario toque. */
export type ModoMapa = 'origen' | 'destino' | 'marcar' | 'edificio' | null

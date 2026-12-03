// Tipos mínimos de @mapbox/shp-write (la librería no trae los suyos).
declare module '@mapbox/shp-write' {
  import type { FeatureCollection } from 'geojson'
  interface Opciones {
    folder?: string
    filename?: string
    outputType?: 'blob' | 'arraybuffer' | 'base64' | 'uint8array' | 'nodebuffer'
    compression?: 'STORE' | 'DEFLATE'
    types?: { point?: string; polygon?: string; polyline?: string }
    prj?: string
  }
  const shpwrite: { zip(gj: FeatureCollection, opciones?: Opciones): Promise<unknown> }
  export default shpwrite
}

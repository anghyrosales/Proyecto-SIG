// Descarga de las capas en Shapefile para ArcMap / QGIS (un .zip con una capa
// por tabla del modelo común, en GCS_WGS_1984) y de las unidades en CSV.
import shpwrite from '@mapbox/shp-write'
import type { FeatureCollection } from 'geojson'
import JSZip from 'jszip'
import { GRUPO_CODIGO, GRUPO_ID } from '../config'
import { capaAmbiente, capaEdificio, capaPuntoInteres, capaVia, csvUnidades } from '../lib/plantilla'
import type { Capas } from '../lib/tipos'

const TIPOS = { point: 'x', polygon: 'x', polyline: 'x' }

async function agregarCapa(zip: JSZip, nombre: string, gj: FeatureCollection) {
  if (gj.features.length === 0) return 0
  const datos = await shpwrite.zip(gj, { outputType: 'arraybuffer', compression: 'STORE', types: TIPOS })
  const parcial = await JSZip.loadAsync(datos as ArrayBuffer)
  for (const [ruta, archivo] of Object.entries(parcial.files)) {
    if (archivo.dir) continue
    const ext = ruta.slice(ruta.lastIndexOf('.'))
    zip.file(`${nombre}${ext}`, await archivo.async('uint8array'))
  }
  // Los textos del .dbf van en Latin-1: el .cpg le dice a ArcMap/QGIS cómo leer las tildes.
  zip.file(`${nombre}.cpg`, '1252')
  return gj.features.length
}

function descargar(blob: Blob, nombre: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nombre
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

/** Genera y descarga el .zip. Devuelve cuántos elementos tiene cada capa. */
export async function exportarShapefiles(c: Capas): Promise<Record<string, number>> {
  const zip = new JSZip()
  const cuenta: Record<string, number> = {
    ambiente: await agregarCapa(zip, 'ambiente', capaAmbiente(c)),
    edificio: await agregarCapa(zip, 'edificio', capaEdificio(c)),
    punto_interes: await agregarCapa(zip, 'punto_interes', capaPuntoInteres(c)),
    via: await agregarCapa(zip, 'via', capaVia(c)),
  }
  zip.file('unidad.csv', csvUnidades(c))
  const fecha = new Date().toISOString().slice(0, 10)
  zip.file('LEEME.txt', [
    `SIG UAGRM - Grupo ${GRUPO_ID} (${GRUPO_CODIGO}) - exportado el ${fecha}`,
    '',
    'Capas con la plantilla de campos del modelo común (nombres de hasta 10 caracteres).',
    'Sistema de coordenadas: GCS_WGS_1984 (EPSG:4326). Codificación de textos: Windows-1252.',
    'Listas separadas por ";". Booleanos S/N. unidad.csv no tiene geometría.',
    '',
    ...Object.entries(cuenta).map(([k, n]) => `${k}: ${n} elemento(s)${n === 0 ? ' (no se incluye)' : ''}`),
  ].join('\r\n'))
  descargar(await zip.generateAsync({ type: 'blob' }), `sig-${GRUPO_CODIGO.toLowerCase()}-shapefiles-${fecha}.zip`)
  return cuenta
}

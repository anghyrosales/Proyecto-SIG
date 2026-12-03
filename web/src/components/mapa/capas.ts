// Estilo del mapa (MapLibre): mapas base y capas vectoriales en el orden en que
// se dibujan (áreas, senderos con brillo, edificios en 3D, ruta, puntos).
import maplibregl, { type MapGeoJSONFeature } from 'maplibre-gl'
import type { FeatureCollection } from 'geojson'
import { GRUPO_ID } from '../../config'
import type { Seleccion } from '../../lib/tipos'

export const VACIA: FeatureCollection = { type: 'FeatureCollection', features: [] }

export const ESTILO_BASE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    // Fuera de la ciudad (sedes de provincia) Esri no tiene fotos más allá del zoom 17 y
    // devuelve "Map data not yet available". Por eso hay dos fuentes con la misma imagen:
    // - esri: todo el mundo hasta el zoom 17; más cerca se amplía esa misma foto.
    // - esri-ciudad: solo Santa Cruz de la Sierra (bounds), con detalle hasta el zoom 19.
    esri: {
      type: 'raster', tileSize: 256, maxzoom: 17,
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      attribution: 'Imágenes © Esri, Maxar, Earthstar Geographics',
    },
    'esri-ciudad': {
      type: 'raster', tileSize: 256, minzoom: 17, maxzoom: 19,
      bounds: [-63.30, -17.90, -63.08, -17.70],
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
    },
    etiquetas: {
      type: 'raster', tileSize: 256,
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'],
      maxzoom: 16,
      attribution: 'Nombres © Esri',
    },
    osm: {
      type: 'raster', tileSize: 256, maxzoom: 19,
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      attribution: '© colaboradores de OpenStreetMap',
    },
  },
  layers: [
    { id: 'fondo', type: 'background', paint: { 'background-color': '#0b1220' } },
    { id: 'r-esri', type: 'raster', source: 'esri' },
    { id: 'r-esri-ciudad', type: 'raster', source: 'esri-ciudad', minzoom: 17 },
    { id: 'r-osm', type: 'raster', source: 'osm', layout: { visibility: 'none' } },
    { id: 'r-etiquetas', type: 'raster', source: 'etiquetas' },
  ],
}

const FUENTES = ['base-areas', 'base-vias', 'base-edif', 'db-sedes', 'db-areas', 'db-vias', 'db-edif', 'ruta', 'db-puntos', 'db-amb'] as const

export function agregarCapas(map: maplibregl.Map) {
  for (const f of FUENTES) map.addSource(f, { type: 'geojson', data: VACIA })

  // Áreas: canchas, áreas verdes, agua, parqueos
  map.addLayer({
    id: 'base-areas-fill', type: 'fill', source: 'base-areas', filter: ['!=', ['get', 'clase'], 'campus'],
    paint: {
      'fill-color': ['match', ['get', 'clase'], 'cancha', '#2f9e44', 'verde', '#2b8a3e', 'agua', '#22b8cf', 'parqueo', '#868e96', '#2b8a3e'],
      'fill-opacity': ['match', ['get', 'clase'], 'cancha', 0.85, 'agua', 0.85, 'parqueo', 0.35, 0.3],
    },
  })
  map.addLayer({
    id: 'base-campus', type: 'line', source: 'base-areas', filter: ['==', ['get', 'clase'], 'campus'],
    paint: { 'line-color': '#e9ecef', 'line-width': 1.5, 'line-dasharray': [3, 3], 'line-opacity': 0.6 },
  })
  map.addLayer({
    id: 'db-sedes-line', type: 'line', source: 'db-sedes',
    paint: { 'line-color': '#ffffff', 'line-width': 2, 'line-dasharray': [4, 3], 'line-opacity': 0.8 },
  })
  map.addLayer({
    id: 'db-areas-fill', type: 'fill', source: 'db-areas',
    paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.6, 'fill-outline-color': '#ffffff' },
  })

  // Calles (vehicular) tenues y senderos (peatonal) con brillo dorado
  map.addLayer({
    id: 'vias-vehic', type: 'line', source: 'base-vias', filter: ['!', ['get', 'peatonal']],
    paint: { 'line-color': '#ced4da', 'line-opacity': 0.28, 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 1, 19, 4] },
  })
  for (const fuente of ['base-vias', 'db-vias']) {
    const filtro: maplibregl.FilterSpecification = fuente === 'base-vias' ? ['==', ['get', 'peatonal'], true] : ['has', 'codigo']
    map.addLayer({
      id: `${fuente}-brillo`, type: 'line', source: fuente, filter: filtro,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ffa94d', 'line-opacity': 0.5, 'line-blur': 6, 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 4, 19, 16] },
    })
    map.addLayer({
      id: `${fuente}-nucleo`, type: 'line', source: fuente, filter: filtro,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': fuente === 'db-vias' ? ['get', 'color'] : '#ffd43b', 'line-opacity': 0.75, 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 0.8, 19, 2.5] },
    })
    map.addLayer({
      id: `${fuente}-puntos`, type: 'line', source: fuente, filter: filtro,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#fff3bf', 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 2, 19, 5], 'line-dasharray': [0, 3] },
    })
  }

  // Canchas con un leve relieve (se ven como en la imagen de referencia)
  map.addLayer({
    id: 'canchas-3d', type: 'fill-extrusion', source: 'base-areas', filter: ['==', ['get', 'clase'], 'cancha'],
    paint: { 'fill-extrusion-color': '#37b24d', 'fill-extrusion-height': 0.4, 'fill-extrusion-opacity': 0.9 },
  })

  // Edificios en 3D: altura = pisos × 3,6 m
  map.addLayer({
    id: 'base-edif-3d', type: 'fill-extrusion', source: 'base-edif',
    paint: {
      'fill-extrusion-color': ['case', ['get', '_sel'], '#fcc419', ['!=', ['get', 'facultad'], null], '#4c6ef5', '#5c677d'],
      'fill-extrusion-height': ['get', 'altura'],
      'fill-extrusion-opacity': 0.88,
      'fill-extrusion-vertical-gradient': true,
    },
  })
  map.addLayer({
    id: 'db-edif-3d', type: 'fill-extrusion', source: 'db-edif',
    paint: {
      'fill-extrusion-color': ['case', ['get', '_sel'], '#fcc419', ['==', ['get', 'grupo_id'], GRUPO_ID], '#1c7ed6', '#748ffc'],
      'fill-extrusion-height': ['*', ['coalesce', ['get', 'pisos'], 2], 3.6],
      'fill-extrusion-opacity': 0.92,
    },
  })

  // Ruta (punto 22)
  map.addLayer({
    id: 'ruta-brillo', type: 'line', source: 'ruta', layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#22d3ee', 'line-width': 16, 'line-blur': 8, 'line-opacity': 0.6 },
  })
  map.addLayer({
    id: 'ruta-nucleo', type: 'line', source: 'ruta', layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#e3fafc', 'line-width': 4 },
  })

  // Puntos de interés y ambientes
  map.addLayer({
    id: 'db-puntos', type: 'circle', source: 'db-puntos',
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 15, ['case', ['get', '_res'], 7, 3], 19, ['case', ['get', '_res'], 11, 7]],
      'circle-color': ['match', ['get', 'tipo'], 'ENTRADA', '#1f2937', ['get', 'color']],
      'circle-stroke-color': ['case', ['get', '_res'], '#fcc419', '#ffffff'],
      'circle-stroke-width': ['case', ['get', '_res'], 3, 2],
    },
  })
  map.addLayer({
    id: 'db-amb-halo', type: 'circle', source: 'db-amb',
    paint: { 'circle-radius': ['case', ['get', '_sel'], 22, ['get', '_res'], 18, 12], 'circle-color': ['get', 'color'], 'circle-opacity': 0.3, 'circle-blur': 0.6 },
  })
  map.addLayer({
    id: 'db-amb', type: 'circle', source: 'db-amb',
    paint: {
      'circle-radius': ['case', ['get', '_sel'], 10, ['get', '_res'], 9, ['==', ['get', 'grupo_id'], GRUPO_ID], 7, 5],
      'circle-color': ['get', 'color'],
      'circle-stroke-color': ['case', ['any', ['get', '_sel'], ['get', '_res']], '#fcc419', '#ffffff'],
      'circle-stroke-width': ['case', ['any', ['get', '_sel'], ['get', '_res']], 3, 2],
    },
  })
}

export const CAPAS_CLIC = ['db-amb', 'db-puntos', 'db-edif-3d', 'base-edif-3d', 'db-areas-fill', 'base-areas-fill']

export function seleccionDe(f: MapGeoJSONFeature): Seleccion | null {
  const p = f.properties as Record<string, string>
  switch (f.layer.id) {
    case 'db-amb': return { capa: 'ambiente', codigo: p.codigo }
    case 'db-puntos': return { capa: 'punto_interes', codigo: p.codigo }
    case 'db-edif-3d': return { capa: 'edificio', codigo: p.codigo }
    case 'db-areas-fill': return { capa: 'area', codigo: p.codigo }
    case 'base-edif-3d': return { capa: 'osm_edificio', codigo: p.osm_id }
    case 'base-areas-fill': return { capa: 'osm_area', codigo: p.osm_id }
  }
  return null
}

export function nombreDe(f: MapGeoJSONFeature): string {
  const p = f.properties as Record<string, string>
  if (f.layer.id === 'base-edif-3d') return p.nombre && p.nombre !== 'null' ? p.nombre : 'Edificio (sin nombre en el mapa base)'
  if (f.layer.id === 'base-areas-fill') {
    const c: Record<string, string> = { cancha: 'Cancha', verde: 'Área verde', agua: 'Agua', parqueo: 'Parqueo' }
    return p.nombre && p.nombre !== 'null' ? p.nombre : c[p.clase] ?? 'Área'
  }
  return p.nombre ?? p.codigo
}

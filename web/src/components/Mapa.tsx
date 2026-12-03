// Mapa 3D con MapLibre GL: imagen satelital real (Esri), estilo noche, edificios
// extruidos según sus pisos, senderos con brillo y etiquetas de facultad.
import maplibregl, { type GeoJSONSource, type MapGeoJSONFeature } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Feature, FeatureCollection } from 'geojson'
import { useEffect, useMemo, useRef, useState } from 'react'
import { GRUPO_ID } from '../lib/api'
import { CENTRO, type Base } from '../lib/osm'
import type { Capas, LonLat, ResultadoRuta, Seleccion } from '../lib/tipos'

export const EMOJI_PUNTO: Record<string, string> = {
  ENTRADA: '🚪', RAMPA: '♿', GRADAS: '🪜', EXTINTOR: '🧯', BOTIQUIN: '⛑️', SALIDA_EMERGENCIA: '🏃',
  PUNTO_ENCUENTRO: '🟢', SANITARIO: '🚻', BEBEDERO: '🚰',
}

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

interface Props {
  capas: Capas
  base: Base | null
  etiquetas: Etiqueta[]
  seleccion: Seleccion | null
  onSeleccion: (s: Seleccion) => void
  foco: Foco | null
  resaltados: Set<string>
  rutaRes: ResultadoRuta | null
  origen: LonLat | null
  destino: LonLat | null
  eligiendo: 'origen' | 'destino' | 'marcar' | 'edificio' | null
  onElegir: (p: LonLat) => void
  borrador: LonLat | null
  onMoverBorrador: (p: LonLat) => void
  soloGrupo: boolean
  yo: LonLat | null
}

const VACIA: FeatureCollection = { type: 'FeatureCollection', features: [] }

const ESTILO_BASE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    esri: {
      type: 'raster', tileSize: 256, maxzoom: 19,
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      attribution: 'Imágenes © Esri, Maxar, Earthstar Geographics',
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
    { id: 'r-osm', type: 'raster', source: 'osm', layout: { visibility: 'none' } },
    { id: 'r-etiquetas', type: 'raster', source: 'etiquetas' },
  ],
}

const FUENTES = ['base-areas', 'base-vias', 'base-edif', 'db-sedes', 'db-areas', 'db-vias', 'db-edif', 'ruta', 'db-puntos', 'db-amb'] as const

function agregarCapas(map: maplibregl.Map) {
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

const CAPAS_CLIC = ['db-amb', 'db-puntos', 'db-edif-3d', 'base-edif-3d', 'db-areas-fill', 'base-areas-fill']

function seleccionDe(f: MapGeoJSONFeature): Seleccion | null {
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

function nombreDe(f: MapGeoJSONFeature): string {
  const p = f.properties as Record<string, string>
  if (f.layer.id === 'base-edif-3d') return p.nombre && p.nombre !== 'null' ? p.nombre : 'Edificio (sin nombre en el mapa base)'
  if (f.layer.id === 'base-areas-fill') {
    const c: Record<string, string> = { cancha: 'Cancha', verde: 'Área verde', agua: 'Agua', parqueo: 'Parqueo' }
    return p.nombre && p.nombre !== 'null' ? p.nombre : c[p.clase] ?? 'Área'
  }
  return p.nombre ?? p.codigo
}

const marcador = (clase: string, html = '') => {
  const el = document.createElement('div')
  el.className = clase
  el.innerHTML = html
  return el
}

export default function Mapa(p: Props) {
  const div = useRef<HTMLDivElement>(null)
  const mapa = useRef<maplibregl.Map | null>(null)
  const [listo, setListo] = useState(false)
  const [estilo, setEstilo] = useState<Estilo>('noche')
  const [tresD, setTresD] = useState(true)
  const cb = useRef(p)
  cb.current = p

  // Crear el mapa una sola vez
  useEffect(() => {
    const map = new maplibregl.Map({
      container: div.current!, style: ESTILO_BASE, center: CENTRO, zoom: 16.4, pitch: 58, bearing: -18,
      maxPitch: 75, maxZoom: 20.5, attributionControl: { compact: true },
    })
    mapa.current = map
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')
    // 'style.load' no espera a las teselas: si alguna falla (sin internet), las capas igual se agregan.
    let hecho = false
    const iniciar = () => {
      if (hecho) return
      try { agregarCapas(map) } catch { return } // el estilo aún no está listo: se reintenta en el próximo evento
      hecho = true
      setListo(true)
    }
    map.on('style.load', iniciar)
    map.on('styledata', iniciar)
    map.on('load', iniciar)
    map.on('idle', iniciar)
    map.on('sourcedata', iniciar)
    const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'popup-hover', offset: 12 })
    map.on('mousemove', (e) => {
      if (!hecho) return
      const f = map.queryRenderedFeatures(e.point, { layers: CAPAS_CLIC })[0]
      map.getCanvas().style.cursor = cb.current.eligiendo ? 'crosshair' : f ? 'pointer' : ''
      if (f) popup.setLngLat(e.lngLat).setText(nombreDe(f)).addTo(map)
      else popup.remove()
    })
    map.on('click', (e) => {
      popup.remove()
      if (cb.current.eligiendo) {
        cb.current.onElegir([e.lngLat.lng, e.lngLat.lat])
        return
      }
      const f = map.queryRenderedFeatures(e.point, { layers: CAPAS_CLIC })[0]
      const s = f && seleccionDe(f)
      if (s) cb.current.onSeleccion(s)
    })
    return () => map.remove()
  }, [])

  const setData = (fuente: string, data: FeatureCollection) => {
    const s = mapa.current?.getSource(fuente) as GeoJSONSource | undefined
    s?.setData(data)
  }
  const selCod = p.seleccion?.codigo

  // Capa base real (OSM / QGIS)
  useEffect(() => {
    if (!listo) return
    setData('base-areas', p.base?.areas ?? VACIA)
    setData('base-vias', p.base?.vias ?? VACIA)
  }, [listo, p.base])
  useEffect(() => {
    if (!listo) return
    setData('base-edif', {
      type: 'FeatureCollection',
      features: (p.base?.edificios.features ?? []).map((f) => ({ ...f, properties: { ...f.properties, _sel: f.properties.osm_id === selCod } })),
    })
  }, [listo, p.base, selCod])

  // Datos del modelo común (Supabase)
  useEffect(() => {
    if (!listo) return
    const marca = <T extends Feature>(fc: { features: T[] }, filtro: (f: T) => boolean = () => true): FeatureCollection => ({
      type: 'FeatureCollection',
      features: fc.features.filter(filtro).map((f) => {
        const cod = (f.properties as { codigo: string }).codigo
        return { ...f, properties: { ...f.properties, _sel: cod === selCod, _res: p.resaltados.has(cod) } }
      }),
    })
    setData('db-sedes', p.capas.sedes)
    setData('db-areas', p.capas.areas)
    setData('db-vias', p.capas.vias)
    setData('db-edif', marca(p.capas.edificios))
    setData('db-puntos', marca(p.capas.puntos))
    setData('db-amb', marca(p.capas.ambientes, (f) => !p.soloGrupo || f.properties.grupo_id === GRUPO_ID))
  }, [listo, p.capas, selCod, p.resaltados, p.soloGrupo])

  useEffect(() => {
    if (!listo) return
    setData('ruta', p.rutaRes?.ruta ? { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: p.rutaRes.ruta, properties: {} }] } : VACIA)
  }, [listo, p.rutaRes])

  // Encuadre inicial: lo que haya en la base o, si no, el campus
  const encuadrado = useRef(false)
  useEffect(() => {
    const map = mapa.current
    if (!listo || !map || encuadrado.current) return
    const pts = p.capas.ambientes.features.map((f) => f.geometry.coordinates as LonLat)
    if (pts.length >= 2) {
      const b = new maplibregl.LngLatBounds(pts[0], pts[0])
      pts.forEach((x) => b.extend(x))
      map.fitBounds(b, { padding: 80, maxZoom: 18, pitch: 58, bearing: -18, duration: 0 })
    }
    encuadrado.current = true
  }, [listo, p.capas])

  // Volar a un objeto
  useEffect(() => {
    if (p.foco) mapa.current?.flyTo({ center: [p.foco.lon, p.foco.lat], zoom: p.foco.zoom ?? 18.3, pitch: tresD ? 60 : 0, speed: 1.2 })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.foco])

  // Estilo del mapa base
  useEffect(() => {
    const map = mapa.current
    if (!listo || !map) return
    map.setLayoutProperty('r-esri', 'visibility', estilo === 'calles' ? 'none' : 'visible')
    map.setLayoutProperty('r-osm', 'visibility', estilo === 'calles' ? 'visible' : 'none')
    map.setLayoutProperty('r-etiquetas', 'visibility', estilo === 'noche' ? 'visible' : 'none')
    map.setPaintProperty('r-esri', 'raster-brightness-max', estilo === 'noche' ? 0.42 : 1)
    map.setPaintProperty('r-esri', 'raster-saturation', estilo === 'noche' ? -0.45 : 0)
    map.setPaintProperty('r-esri', 'raster-contrast', estilo === 'noche' ? 0.15 : 0)
  }, [listo, estilo])

  useEffect(() => {
    mapa.current?.easeTo({ pitch: tresD ? 58 : 0, bearing: tresD ? -18 : 0, duration: 600 })
  }, [tresD])

  // Etiquetas de facultad (como "píldoras" sobre el edificio)
  useEffect(() => {
    const map = mapa.current
    if (!map) return
    const ms = p.etiquetas.map((e) => {
      const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
      const el = marcador(`pildora ${e.clase}`, `<span>${esc(e.texto)}${e.sub ? `<small>${esc(e.sub)}</small>` : ''}</span><i></i>`)
      el.title = e.propuesta ? 'Ubicación propuesta según el nombre del edificio en el mapa base: verificar en campo' : ''
      el.addEventListener('click', (ev) => { ev.stopPropagation(); cb.current.onSeleccion(e.sel); mapa.current?.flyTo({ center: [e.lon, e.lat], zoom: 18.3, pitch: 60 }) })
      return new maplibregl.Marker({ element: el, anchor: 'bottom', offset: e.elevar ? [0, -34] : [0, 0] }).setLngLat([e.lon, e.lat]).addTo(map)
    })
    return () => ms.forEach((m) => m.remove())
  }, [p.etiquetas])

  // Marcadores A, B y "usted está aquí"
  const puntosRuta = useMemo(() => [
    p.origen && { ll: p.origen, el: () => marcador('pin-ruta origen', 'A') },
    p.destino && { ll: p.destino, el: () => marcador('pin-ruta destino', 'B') },
    p.yo && { ll: p.yo, el: () => marcador('pin-yo', '<span></span>') },
  ].filter(Boolean) as { ll: LonLat; el: () => HTMLElement }[], [p.origen, p.destino, p.yo])
  useEffect(() => {
    const map = mapa.current
    if (!map) return
    const ms = puntosRuta.map((x) => new maplibregl.Marker({ element: x.el(), anchor: 'bottom' }).setLngLat(x.ll).addTo(map))
    return () => ms.forEach((m) => m.remove())
  }, [puntosRuta])

  // Punto en edición: marcador arrastrable para ajustarlo a la puerta del lugar
  const ultimoBorrador = useRef<maplibregl.Marker | null>(null)
  useEffect(() => {
    const map = mapa.current
    if (!map) return
    if (!p.borrador) {
      ultimoBorrador.current?.remove()
      ultimoBorrador.current = null
      return
    }
    if (!ultimoBorrador.current) {
      const m = new maplibregl.Marker({ element: marcador('pin-borrador', '<span>✚</span>'), anchor: 'center', draggable: true })
        .setLngLat(p.borrador).addTo(map)
      m.on('dragend', () => { const ll = m.getLngLat(); cb.current.onMoverBorrador([ll.lng, ll.lat]) })
      ultimoBorrador.current = m
    } else {
      ultimoBorrador.current.setLngLat(p.borrador)
    }
  }, [p.borrador])
  useEffect(() => () => { ultimoBorrador.current?.remove() }, [])

  return (
    <>
      <div ref={div} className="mapa" />
      <div className="selector-estilo">
        {([['noche', '🌙 Noche'], ['satelite', '🛰️ Satélite'], ['calles', '🗺️ Calles']] as const).map(([k, t]) => (
          <button key={k} className={estilo === k ? 'on' : ''} onClick={() => setEstilo(k)}>{t}</button>
        ))}
        <button className={tresD ? 'on' : ''} onClick={() => setTresD(!tresD)}>{tresD ? '3D' : '2D'}</button>
      </div>
    </>
  )
}

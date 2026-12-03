// Mapa 3D con MapLibre GL: imagen satelital real (Esri), estilo noche, edificios
// extruidos según sus pisos, senderos con brillo y etiquetas de las unidades.
import maplibregl, { type GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Feature, FeatureCollection } from 'geojson'
import { useEffect, useMemo, useRef, useState } from 'react'
import { GRUPO_ID } from '../../config'
import { CENTRO, type Base } from '../../lib/osm'
import type { Capas, Estilo, Etiqueta, Foco, LonLat, ModoMapa, ResultadoRuta, Seleccion } from '../../lib/tipos'
import { agregarCapas, CAPAS_CLIC, ESTILO_BASE, nombreDe, seleccionDe, VACIA } from './capas'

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
  eligiendo: ModoMapa
  onElegir: (p: LonLat) => void
  borrador: LonLat | null
  onMoverBorrador: (p: LonLat) => void
  soloGrupo: boolean
  yo: LonLat | null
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
    for (const id of ['r-esri', 'r-esri-ciudad']) map.setLayoutProperty(id, 'visibility', estilo === 'calles' ? 'none' : 'visible')
    map.setLayoutProperty('r-osm', 'visibility', estilo === 'calles' ? 'visible' : 'none')
    map.setLayoutProperty('r-etiquetas', 'visibility', estilo === 'noche' ? 'visible' : 'none')
    for (const id of ['r-esri', 'r-esri-ciudad']) {
      map.setPaintProperty(id, 'raster-brightness-max', estilo === 'noche' ? 0.42 : 1)
      map.setPaintProperty(id, 'raster-saturation', estilo === 'noche' ? -0.45 : 0)
      map.setPaintProperty(id, 'raster-contrast', estilo === 'noche' ? 0.15 : 0)
    }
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

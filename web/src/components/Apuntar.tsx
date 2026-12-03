// Punto 21: "apuntar con el celular". Con el GPS (dónde estoy) y la brújula
// (hacia dónde apunto) se busca el edificio u oficina que está en esa dirección
// y se muestra su información, como las apps para turistas.
import { useEffect, useMemo, useRef, useState } from 'react'
import { centroide, difAngulo, distancia, rumbo } from '../lib/geo'
import { CENTRO, centroAnillo, type Base } from '../lib/osm'
import type { Capas, LonLat, Seleccion } from '../lib/tipos'

const ALCANCE_M = 150
const CONO = 20 // grados a cada lado

type EventoBrujula = DeviceOrientationEvent & { webkitCompassHeading?: number }
type ConPermiso = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> }

export default function Apuntar(p: {
  capas: Capas
  base: Base | null
  onCerrar: () => void
  onIr: (s: Seleccion, ll: LonLat) => void
  onYo: (ll: LonLat) => void
}) {
  const [yo, setYo] = useState<LonLat | null>(null)
  const [precision, setPrecision] = useState<number | null>(null)
  const [rumboCel, setRumboCel] = useState<number | null>(null)
  const [simulado, setSimulado] = useState(false)
  const [rumboManual, setRumboManual] = useState(0)
  const [aviso, setAviso] = useState('Buscando GPS…')
  const vigia = useRef<number | null>(null)

  // Posición de respaldo para probar en la PC: el centro de lo cargado.
  const centroDatos = useMemo<LonLat>(() => {
    const s = p.capas.sedes.features[0]
    if (s) return centroide(s.geometry)
    const e = p.capas.edificios.features[0]
    return e ? [e.properties.lon, e.properties.lat] : CENTRO
  }, [p.capas])

  useEffect(() => {
    if (!navigator.geolocation) {
      setAviso('Sin GPS: modo simulación')
      setSimulado(true)
      return
    }
    vigia.current = navigator.geolocation.watchPosition(
      (pos) => {
        const ll: LonLat = [pos.coords.longitude, pos.coords.latitude]
        setYo(ll)
        setPrecision(pos.coords.accuracy)
        p.onYo(ll)
        setAviso('')
      },
      () => { setAviso('No hay GPS (o se negó el permiso): modo simulación'); setSimulado(true) },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 },
    )
    return () => { if (vigia.current != null) navigator.geolocation.clearWatch(vigia.current) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const manejar = (e: Event) => {
      const ev = e as EventoBrujula
      if (typeof ev.webkitCompassHeading === 'number') setRumboCel(ev.webkitCompassHeading)
      else if (ev.absolute && ev.alpha != null) setRumboCel((360 - ev.alpha) % 360)
    }
    window.addEventListener('deviceorientationabsolute', manejar)
    window.addEventListener('deviceorientation', manejar)
    return () => {
      window.removeEventListener('deviceorientationabsolute', manejar)
      window.removeEventListener('deviceorientation', manejar)
    }
  }, [])

  async function activarBrujula() {
    const D = window.DeviceOrientationEvent as ConPermiso | undefined
    if (D?.requestPermission) {
      try { if ((await D.requestPermission()) !== 'granted') setAviso('Se negó el permiso de la brújula') } catch { /* nada */ }
    }
  }

  const origen = simulado || !yo ? centroDatos : yo
  const r = simulado || rumboCel == null ? rumboManual : rumboCel

  const objetivo = useMemo(() => {
    const cands: { sel: Seleccion; ll: LonLat; nombre: string; detalle: string; d: number; dif: number }[] = []
    for (const f of p.capas.edificios.features) {
      const ll: LonLat = [f.properties.lon, f.properties.lat]
      cands.push({ sel: { capa: 'edificio', codigo: f.properties.codigo }, ll, nombre: f.properties.nombre, detalle: `Edificio ${f.properties.codigo}`, d: distancia(origen, ll), dif: difAngulo(r, rumbo(origen, ll)) })
    }
    for (const f of p.base?.edificios.features ?? []) {
      if (!f.properties.nombre) continue
      const ll = centroAnillo(f.geometry.coordinates[0])
      cands.push({ sel: { capa: 'osm_edificio', codigo: f.properties.osm_id }, ll, nombre: f.properties.nombre, detalle: 'Edificio (mapa base)', d: distancia(origen, ll), dif: difAngulo(r, rumbo(origen, ll)) })
    }
    for (const f of p.capas.ambientes.features) {
      const ll = f.geometry.coordinates as LonLat
      const a = f.properties
      cands.push({ sel: { capa: 'ambiente', codigo: a.codigo }, ll, nombre: a.nombre, detalle: [a.unidad_nombre ?? a.tipo_nombre, a.horario].filter(Boolean).join(' · '), d: distancia(origen, ll), dif: difAngulo(r, rumbo(origen, ll)) })
    }
    return cands
      .filter((c) => c.d <= ALCANCE_M && c.d > 2 && c.dif <= CONO)
      .sort((a, b) => a.dif + a.d / 8 - (b.dif + b.d / 8))
      .slice(0, 3)
  }, [p.capas, p.base, origen, r])

  const puntos = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']

  return (
    <div className="apuntar">
      <div className="apuntar-caja">
        <header>
          <h2>📱 Apunte con el celular</h2>
          <button className="cerrar" onClick={p.onCerrar} aria-label="Cerrar">×</button>
        </header>
        <div className="brujula">
          <div className="rosa" style={{ transform: `rotate(${-r}deg)` }}>
            {puntos.map((t, i) => <span key={t} style={{ transform: `rotate(${i * 45}deg) translateY(-62px) rotate(${-i * 45 + 0}deg)` }}>{t}</span>)}
          </div>
          <div className="aguja" />
          <div className="grados">{Math.round(r)}°</div>
        </div>
        <p className="ayuda">
          {aviso || (precision ? `GPS ±${Math.round(precision)} m.` : '')}{' '}
          {simulado || rumboCel == null
            ? 'Mueva el control para simular hacia dónde apunta.'
            : 'Gire el celular hacia un edificio u oficina.'}
        </p>
        {(simulado || rumboCel == null) && (
          <>
            <input type="range" min={0} max={359} value={rumboManual} onChange={(e) => setRumboManual(Number(e.target.value))} className="rango" />
            {!simulado && <button className="sec" onClick={activarBrujula}>Activar brújula (iPhone)</button>}
          </>
        )}
        {objetivo.length === 0 ? (
          <p className="vacio">No hay nada registrado en esa dirección (hasta {ALCANCE_M} m).</p>
        ) : (
          <ul className="objetivos">
            {objetivo.map((o, i) => (
              <li key={o.sel.codigo} className={i === 0 ? 'primero' : ''}>
                <div>
                  <b>{o.nombre}</b>
                  <small>{o.detalle}</small>
                </div>
                <span className="dist">{Math.round(o.d)} m</span>
                <button onClick={() => { p.onIr(o.sel, o.ll); p.onCerrar() }}>Ver</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

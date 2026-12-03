import { useMemo } from 'react'
import { centroAnillo, type Base } from '../../lib/osm'
import type { Capas, LonLat, ModoMapa, ResultadoRuta } from '../../lib/tipos'

/* -------------------------------------------------------------------------- */
/* Ruta del visitante (punto 22)                                              */
/* -------------------------------------------------------------------------- */
export default function PanelRuta(p: {
  capas: Capas
  base: Base | null
  origen: LonLat | null
  destino: LonLat | null
  destinoNombre: string
  setOrigen: (ll: LonLat | null) => void
  setDestino: (ll: LonLat | null, nombre: string) => void
  eligiendo: ModoMapa
  setEligiendo: (e: ModoMapa) => void
  accesible: boolean
  setAccesible: (b: boolean) => void
  rutaRes: ResultadoRuta | null
  calcular: () => void
  limpiar: () => void
  cargando: boolean
}) {
  const destinos = useMemo(() => [
    ...p.capas.ambientes.features.map((f) => ({ cod: f.properties.codigo, nom: f.properties.nombre, ll: f.geometry.coordinates as LonLat, grupo: 'Oficinas y ambientes' })),
    ...p.capas.edificios.features.map((f) => ({ cod: f.properties.codigo, nom: `${f.properties.codigo} · ${f.properties.nombre}`, ll: [f.properties.lon, f.properties.lat] as LonLat, grupo: 'Edificios' })),
    ...p.capas.puntos.features.filter((f) => f.properties.tipo === 'ENTRADA').map((f) => ({ cod: f.properties.codigo, nom: f.properties.nombre, ll: f.geometry.coordinates as LonLat, grupo: 'Entradas' })),
    ...(p.base?.edificios.features ?? []).filter((f) => f.properties.nombre).map((f) => ({ cod: f.properties.osm_id, nom: f.properties.nombre!, ll: centroAnillo(f.geometry.coordinates[0]), grupo: 'Edificios' })),
  ].sort((a, b) => a.nom.localeCompare(b.nom)), [p.capas, p.base])

  function usarGps() {
    navigator.geolocation?.getCurrentPosition(
      (pos) => p.setOrigen([pos.coords.longitude, pos.coords.latitude]),
      (e) => alert(`No se pudo obtener la ubicación: ${e.message}`),
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }

  const fmt = (ll: LonLat | null) => (ll ? `${ll[1].toFixed(5)}, ${ll[0].toFixed(5)}` : 'sin elegir')
  const minutos = p.rutaRes?.longitud_m ? Math.max(1, Math.round(p.rutaRes.longitud_m / 1.2 / 60)) : 0

  return (
    <section className="panel">
      <p className="ayuda">Camino más corto a pie por los senderos del campus (algoritmo de Dijkstra; en la base, con pgRouting).</p>

      <h3><span className="pin origen">A</span> Desde</h3>
      <p className="coord">{fmt(p.origen)}</p>
      <div className="fila2">
        <button className="sec" onClick={usarGps}>📍 Mi ubicación</button>
        <button className={`sec ${p.eligiendo === 'origen' ? 'activo' : ''}`} onClick={() => p.setEligiendo(p.eligiendo === 'origen' ? null : 'origen')}>
          {p.eligiendo === 'origen' ? 'Toque el mapa…' : '🖱️ Elegir en el mapa'}
        </button>
      </div>
      <select className="campo" value="" onChange={(e) => { const d = destinos.find((x) => x.cod === e.target.value); if (d) p.setOrigen(d.ll) }}>
        <option value="">…o partir desde un lugar</option>
        {['Entradas', 'Edificios', 'Oficinas y ambientes'].map((g) => (
          <optgroup key={g} label={g}>{destinos.filter((d) => d.grupo === g).map((d) => <option key={d.cod} value={d.cod}>{d.nom}</option>)}</optgroup>
        ))}
      </select>

      <h3><span className="pin destino">B</span> Hasta</h3>
      <p className="coord">{p.destinoNombre || fmt(p.destino)}</p>
      <select className="campo" value="" onChange={(e) => { const d = destinos.find((x) => x.cod === e.target.value); if (d) p.setDestino(d.ll, d.nom) }}>
        <option value="">Elegir destino…</option>
        {['Oficinas y ambientes', 'Edificios', 'Entradas'].map((g) => (
          <optgroup key={g} label={g}>{destinos.filter((d) => d.grupo === g).map((d) => <option key={d.cod} value={d.cod}>{d.nom}</option>)}</optgroup>
        ))}
      </select>
      <button className={`sec ${p.eligiendo === 'destino' ? 'activo' : ''}`} onClick={() => p.setEligiendo(p.eligiendo === 'destino' ? null : 'destino')}>
        {p.eligiendo === 'destino' ? 'Toque el mapa…' : '🖱️ Elegir destino en el mapa'}
      </button>

      <label className="check">
        <input type="checkbox" checked={p.accesible} onChange={(e) => p.setAccesible(e.target.checked)} />
        ♿ Solo caminos sin gradas (silla de ruedas)
      </label>
      <div className="fila2">
        <button className="principal" disabled={!p.origen || !p.destino || p.cargando} onClick={p.calcular}>Calcular ruta</button>
        <button className="sec" onClick={p.limpiar}>Limpiar</button>
      </div>

      {p.rutaRes && !p.rutaRes.encontrada && <p className="alerta">{p.rutaRes.motivo}</p>}
      {p.rutaRes?.encontrada && (
        <div className="res-ruta">
          <p className="grande">{p.rutaRes.longitud_m} m <small>· ~{minutos} min a pie</small></p>
          {p.rutaRes.fuente && <p className="ayuda">Red usada: {p.rutaRes.fuente}</p>}
        </div>
      )}
    </section>
  )
}

import { useState } from 'react'
import { pisoCorto } from '../../lib/formato'
import { EMOJI_PUNTO } from '../../lib/iconos'
import type { Capas, Cercano, LonLat, ResultadoEspacial, Seleccion } from '../../lib/tipos'
import { cercanos, consultaEspacial } from '../../servicios/datos'

/* -------------------------------------------------------------------------- */
/* Consultas espaciales                                                        */
/* -------------------------------------------------------------------------- */
const CATEGORIAS: Record<string, string> = {
  administrativo: 'Oficinas administrativas', academico: 'Académico', investigacion_extension: 'Investigación y extensión',
  tecnologia: 'Tecnología', servicios: 'Servicios (kioscos, comedores…)', salud_seguridad: 'Salud',
}

export default function PanelConsultas(p: {
  capas: Capas
  onIr: (s: Seleccion, ll: LonLat) => void
  onResaltar: (codigos: string[]) => void
  onYo: (ll: LonLat) => void
}) {
  const [ambito, setAmbito] = useState<'sede' | 'edificio'>('sede')
  const [sede, setSede] = useState(p.capas.sedes.features[0]?.properties.codigo ?? '')
  const [edif, setEdif] = useState(p.capas.edificios.features[0]?.properties.codigo ?? '')
  const [cat, setCat] = useState('administrativo')
  const [tipo, setTipo] = useState('')
  const [res, setRes] = useState<ResultadoEspacial[] | null>(null)
  const [cerca, setCerca] = useState<Cercano[] | null>(null)
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)

  const tipos = p.capas.leyenda.filter((l) => l.capa === 'ambiente' && (!cat || l.categoria === cat))

  async function ejecutar() {
    setError('')
    setCargando(true)
    try {
      const r = await consultaEspacial({
        sede: ambito === 'sede' ? sede : undefined, edificio: ambito === 'edificio' ? edif : undefined,
        categoria: cat || undefined, tipo: tipo || undefined,
      })
      setRes(r)
      p.onResaltar(r.map((x) => x.codigo))
    } catch (e) {
      setError(String((e as Error).message ?? e))
    } finally {
      setCargando(false)
    }
  }

  function queHayCerca() {
    setError('')
    if (!navigator.geolocation) return setError('Este navegador no da la ubicación.')
    setCargando(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const ll: LonLat = [pos.coords.longitude, pos.coords.latitude]
        p.onYo(ll)
        const r = await cercanos(ll[0], ll[1], 80)
        setCerca(r)
        p.onResaltar(r.map((x) => x.codigo))
        setCargando(false)
      },
      (e) => { setError(`GPS: ${e.message}`); setCargando(false) },
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }

  const sinPoligonos = ambito === 'sede' ? p.capas.sedes.features.length === 0 : p.capas.edificios.features.length === 0

  return (
    <section className="panel">
      <h3>¿Qué hay dentro de…?</h3>
      <p className="ayuda">Consulta espacial: busca los ambientes que caen <b>dentro del polígono</b> (ST_Contains en PostGIS).</p>
      <div className="segmentado">
        <button className={ambito === 'sede' ? 'on' : ''} onClick={() => setAmbito('sede')}>una sede</button>
        <button className={ambito === 'edificio' ? 'on' : ''} onClick={() => setAmbito('edificio')}>un edificio</button>
      </div>
      {ambito === 'sede' ? (
        <select className="campo" value={sede} onChange={(e) => setSede(e.target.value)}>
          {p.capas.sedes.features.map((s) => <option key={s.properties.codigo} value={s.properties.codigo}>{s.properties.nombre}</option>)}
        </select>
      ) : (
        <select className="campo" value={edif} onChange={(e) => setEdif(e.target.value)}>
          {p.capas.edificios.features.map((s) => <option key={s.properties.codigo} value={s.properties.codigo}>{s.properties.codigo} · {s.properties.nombre}</option>)}
        </select>
      )}
      {sinPoligonos && <p className="alerta">Todavía no hay polígonos de {ambito} cargados.</p>}
      <div className="fila2">
        <select className="campo" value={cat} onChange={(e) => { setCat(e.target.value); setTipo('') }}>
          <option value="">Cualquier categoría</option>
          {Object.entries(CATEGORIAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className="campo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="">Cualquier tipo</option>
          {tipos.map((t) => <option key={t.codigo} value={t.codigo}>{t.nombre}</option>)}
        </select>
      </div>
      <button className="principal" onClick={ejecutar} disabled={cargando || sinPoligonos}>Consultar</button>
      {res && (
        <>
          <p className="resumen">{res.length} resultado(s)</p>
          <ul className="resultados">
            {res.map((r) => (
              <li key={r.codigo}>
                <button className="item" onClick={() => p.onIr({ capa: 'ambiente', codigo: r.codigo }, [r.lon, r.lat])}>
                  <span>{r.nombre}</span>
                  <small>{r.edificio ?? r.sede} {pisoCorto(r.piso)}</small>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3>¿Qué hay cerca de mí?</h3>
      <p className="ayuda">Usa el GPS del celular y busca a menos de 80 m (ST_DWithin).</p>
      <button className="sec" onClick={queHayCerca} disabled={cargando}>📍 Buscar cerca de mi ubicación</button>
      {cerca && (
        <ul className="resultados">
          {cerca.length === 0 && <li className="ayuda">No hay nada cargado a menos de 80 m.</li>}
          {cerca.map((r) => (
            <li key={r.capa + r.codigo}>
              <button className="item" onClick={() => p.onIr({ capa: r.capa as Seleccion['capa'], codigo: r.codigo }, [r.lon_obj, r.lat_obj])}>
                <span>{r.capa === 'punto_interes' ? `${EMOJI_PUNTO[r.tipo ?? ''] ?? ''} ` : ''}{r.nombre}</span>
                <small>{Math.round(r.distancia_m)} m</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="alerta">{error}</p>}
    </section>
  )
}

import { useMemo, useState } from 'react'
import { consultaEspacial, cercanos, GRUPO_ID } from '../lib/api'
import { normalizar } from '../lib/geo'
import { edificioEsDe, indice, raizDe } from '../lib/organigrama'
import { centroAnillo, type Base } from '../lib/osm'
import type { Capas, Cercano, FeatureAmbiente, LonLat, ResultadoEspacial, ResultadoRuta, Seleccion } from '../lib/tipos'
import { EMOJI_PUNTO } from './Mapa'

const piso = (p: number | null) => (p == null ? '' : p === 0 ? 'PB' : `P${p}`)

/* -------------------------------------------------------------------------- */
/* DTIC y facultades → sus CPD y salas de cómputo                            */
/* -------------------------------------------------------------------------- */
export function PanelFacultades(p: {
  capas: Capas
  base: Base | null
  sesion: boolean
  onEditarUnidad: (codigo: string) => void
  onUbicar: (codigo: string) => void
  onMarcar: (codigo: string) => void
  onElegirEdificio: (codigo: string) => void
  onMoverLugar: (codigo: string) => void
  onIr: (s: Seleccion, ll: LonLat) => void
  soloGrupo: boolean
  setSoloGrupo: (b: boolean) => void
}) {
  const [filtro, setFiltro] = useState('')
  const [abierta, setAbierta] = useState<string | null>(null)

  // Raíces del panel: las unidades propias del grupo que no son de una facultad
  // (DTIC) y las 18 facultades. Cada ambiente se agrupa en su raíz subiendo por
  // el organigrama (FICCT-CPD → FICCT).
  const facultades = useMemo(() => {
    const idx = indice(p.capas.unidades)
    const porRaiz = new Map<string, FeatureAmbiente[]>()
    for (const f of p.capas.ambientes.features) {
      const r = raizDe(f.properties.unidad, idx)
      if (!r) continue
      if (!porRaiz.has(r.codigo)) porRaiz.set(r.codigo, [])
      porRaiz.get(r.codigo)!.push(f)
    }
    const q = normalizar(filtro)
    const propias = p.capas.unidades.filter((u) => u.tipo !== 'facultad' && !u.padre && (u.grupo_id === GRUPO_ID || porRaiz.has(u.codigo)))
    const facs = p.capas.unidades.filter((u) => u.tipo === 'facultad')
    const facsRef = facs
    return [...propias, ...facs]
      .filter((u) => !q || normalizar([u.nombre, u.sigla, ...u.alias].join(' ')).includes(q))
      .map((u) => ({
        u,
        fija: u.tipo !== 'facultad',
        hijos: p.capas.unidades.filter((h) => h.padre === u.codigo),
        oficinas: (porRaiz.get(u.codigo) ?? []).sort((a, b) => (a.properties.piso ?? 0) - (b.properties.piso ?? 0)),
        edificios: (p.base?.edificios.features ?? []).filter((e) => e.properties.facultad === u.codigo),
        propios: p.capas.edificios.features.filter((e) => edificioEsDe(e.properties, u, facsRef)),
      }))
      .sort((a, b) => Number(b.fija) - Number(a.fija) || b.oficinas.length - a.oficinas.length || b.propios.length - a.propios.length || b.edificios.length - a.edificios.length || a.u.nombre.localeCompare(b.u.nombre))
  }, [p.capas, p.base, filtro])

  const conDatos = facultades.filter((f) => f.oficinas.length).length

  return (
    <section className="panel">
      <p className="ayuda">
        <b>DTIC</b> y los <b>Centros de Procesamiento de Datos (CPD)</b> de cada facultad, con sus salas de cómputo.
        {' '}{conDatos} de {facultades.length} unidades con lugares en el mapa.
      </p>
      <input className="campo" placeholder="Filtrar (ej. DTIC, Computación, FCET)…" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
      <label className="check">
        <input type="checkbox" checked={p.soloGrupo} onChange={(e) => p.setSoloGrupo(e.target.checked)} />
        En el mapa, mostrar solo lo levantado por el grupo {GRUPO_ID}
      </label>
      <ul className="lista-fac">
        {facultades.map(({ u, hijos, oficinas, edificios, propios }) => (
          <li key={u.codigo} className={abierta === u.codigo ? 'abierta' : ''}>
            <button className="fac" onClick={() => setAbierta(abierta === u.codigo ? null : u.codigo)}>
              <span className="sigla">{u.sigla ?? u.codigo}</span>
              <span className="nom">{u.nombre.replace(/^Facultad (de |Integral )?/, '')}</span>
              <span className={`cuenta ${oficinas.length || propios.length ? '' : edificios.length ? 'osm' : 'vacia'}`}
                title={oficinas.length ? 'Lugares cargados' : propios.length ? 'Edificio en su base' : edificios.length ? 'Edificios propuestos (mapa base)' : 'Sin ubicación'}>
                {oficinas.length || (propios.length ? `${propios.length}🏢` : edificios.length ? `${edificios.length}🏢` : '—')}
              </span>
            </button>
            {abierta === u.codigo && (
              <div className="detalle-fac">
                <div className="botones-ubicar">
                  <button className="sec mini" onClick={() => p.onUbicar(u.codigo)} disabled={!oficinas.length && !propios.length && !edificios.length}>📍 Ver en el mapa</button>
                  {p.sesion && <button className="sec mini" onClick={() => p.onMarcar(u.codigo)}>➕ Marcar lugar</button>}
                  {p.sesion && <button className="sec mini" onClick={() => p.onElegirEdificio(u.codigo)}>🏢 Asignar edificio</button>}
                </div>
                {u.responsable && <p><b>{u.cargo_responsable ?? 'Responsable'}:</b> {u.responsable}</p>}
                {hijos.filter((h) => h.responsable || h.correo).map((h) => (
                  <p key={h.codigo}><b>{h.nombre}:</b> {[h.responsable, h.correo].filter(Boolean).join(' · ')}</p>
                ))}
                {p.sesion && (
                  <div className="botones-edicion">
                    <button className="sec mini" onClick={() => p.onEditarUnidad(u.codigo)}>✏️ {u.sigla ?? u.codigo}</button>
                    {hijos.map((h) => <button key={h.codigo} className="sec mini" onClick={() => p.onEditarUnidad(h.codigo)}>✏️ {h.sigla ?? h.codigo}</button>)}
                  </div>
                )}
                {u.descripcion && <p>{u.descripcion}</p>}
                {propios.length > 0 && (
                  <>
                    <p className="subtitulo">Edificio{propios.length > 1 ? 's' : ''}</p>
                    <ul>
                      {propios.map((e) => (
                        <li key={e.properties.codigo}>
                          <button className="item" onClick={() => p.onIr({ capa: 'edificio', codigo: e.properties.codigo }, [e.properties.lon, e.properties.lat])}>
                            <i style={{ background: '#1c7ed6', borderRadius: 2 }} />
                            <span>{e.properties.nombre}</span>
                            <small>{e.properties.codigo}</small>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {oficinas.length > 0 && <p className="subtitulo">Lugares</p>}
                {oficinas.length === 0 && (
                  <p className="ayuda">
                    {propios.length ? 'Tiene edificio, pero todavía no se marcó ningún lugar adentro (oficina, CPD, sala…).' : 'Todavía no tiene ubicación.'}
                    {p.sesion && <> Use <b>➕ Marcar lugar</b>.</>}
                  </p>
                )}
                <ul>
                  {oficinas.map((f) => (
                    <li key={f.properties.codigo} className="fila-lugar">
                      <button className="item" onClick={() => p.onIr({ capa: 'ambiente', codigo: f.properties.codigo }, f.geometry.coordinates as LonLat)}>
                        <i style={{ background: f.properties.color }} />
                        <span>{f.properties.nombre}</span>
                        <small>{f.properties.edificio ?? f.properties.sede} {piso(f.properties.piso)}</small>
                      </button>
                      {p.sesion && <button className="sec mini" title="Mover o editar" onClick={() => p.onMoverLugar(f.properties.codigo)}>✥</button>}
                    </li>
                  ))}
                </ul>
                {edificios.length > 0 && propios.length === 0 && (
                  <>
                    <p className="ayuda">Edificios del mapa base cuyo nombre coincide (verificar en campo):</p>
                    <ul>
                      {edificios.map((e) => (
                        <li key={e.properties.osm_id}>
                          <button className="item" onClick={() => p.onIr({ capa: 'osm_edificio', codigo: e.properties.osm_id }, centroAnillo(e.geometry.coordinates[0]))}>
                            <i style={{ background: '#4c6ef5' }} />
                            <span>{e.properties.nombre}</span>
                            <small>{Math.round(e.properties.area_m2)} m²</small>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/* Consultas espaciales                                                        */
/* -------------------------------------------------------------------------- */
const CATEGORIAS: Record<string, string> = {
  administrativo: 'Oficinas administrativas', academico: 'Académico', investigacion_extension: 'Investigación y extensión',
  tecnologia: 'Tecnología', servicios: 'Servicios (kioscos, comedores…)', salud_seguridad: 'Salud',
}

export function PanelConsultas(p: {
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
                  <small>{r.edificio ?? r.sede} {piso(r.piso)}</small>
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

/* -------------------------------------------------------------------------- */
/* Ruta del visitante (punto 22)                                              */
/* -------------------------------------------------------------------------- */
export function PanelRuta(p: {
  capas: Capas
  base: Base | null
  origen: LonLat | null
  destino: LonLat | null
  destinoNombre: string
  setOrigen: (ll: LonLat | null) => void
  setDestino: (ll: LonLat | null, nombre: string) => void
  eligiendo: 'origen' | 'destino' | 'marcar' | 'edificio' | null
  setEligiendo: (e: 'origen' | 'destino' | null) => void
  accesible: boolean
  setAccesible: (b: boolean) => void
  rutaRes: ResultadoRuta | null
  calcular: () => void
  limpiar: () => void
  cargando: boolean
  guiando: boolean
  setGuiando: (b: boolean) => void
  desvio: number | null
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
      <p className="ayuda">Camino más corto por los senderos (Dijkstra con pgRouting) y los <b>extintores, botiquines y salidas</b> que hay a lo largo del camino.</p>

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
          {p.rutaRes.seguridad && p.rutaRes.seguridad.length > 0 ? (
            <>
              <p><b>En el camino (a menos de 25 m):</b></p>
              <ul>{p.rutaRes.seguridad.map((s) => <li key={s.codigo}>{EMOJI_PUNTO[s.tipo] ?? '•'} {s.nombre}</li>)}</ul>
            </>
          ) : <p className="ayuda">No hay extintores ni botiquines cargados junto a este camino.</p>}
          <label className="check">
            <input type="checkbox" checked={p.guiando} onChange={(e) => p.setGuiando(e.target.checked)} />
            🔔 Modo guía: avisar (vibración y sonido) si me salgo más de 15 m del camino
          </label>
          {p.guiando && p.desvio != null && (
            <p className={p.desvio > 15 ? 'alerta' : 'ok'}>
              {p.desvio > 15 ? `⚠ Se salió del camino: ${Math.round(p.desvio)} m` : `En el camino (a ${Math.round(p.desvio)} m)`}
            </p>
          )}
        </div>
      )}
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/* Tabla de infraestructura (producto final del enunciado)                     */
/* -------------------------------------------------------------------------- */
export function PanelTabla(p: { capas: Capas; base: Base | null; onIr: (s: Seleccion, ll: LonLat) => void }) {
  const [vista, setVista] = useState<'ambientes' | 'edificios' | 'areas' | 'resumen' | 'base'>(p.capas.ambientes.features.length ? 'ambientes' : 'base')
  const c = p.capas

  const resumen = useMemo(() => {
    const porTipo = new Map<string, { n: number; color: string }>()
    for (const f of c.ambientes.features) {
      const k = f.properties.tipo_nombre
      porTipo.set(k, { n: (porTipo.get(k)?.n ?? 0) + 1, color: f.properties.color })
    }
    for (const f of c.puntos.features) {
      const k = f.properties.tipo_nombre
      porTipo.set(k, { n: (porTipo.get(k)?.n ?? 0) + 1, color: f.properties.color })
    }
    return {
      porTipo: [...porTipo.entries()].sort((a, b) => b[1].n - a[1].n),
      areaEdif: c.edificios.features.reduce((s, f) => s + (f.properties.area_m2 ?? 0), 0),
      areaAreas: c.areas.features.reduce((s, f) => s + (f.properties.area_m2 ?? 0), 0),
      longVias: c.vias.features.reduce((s, f) => s + (f.properties.longitud_m ?? 0), 0),
    }
  }, [c])

  function csv() {
    const filas: (string | number | null)[][] = [['codigo', 'nombre', 'tipo', 'unidad', 'edificio', 'piso', 'sede', 'lon', 'lat', 'grupo']]
    for (const f of c.ambientes.features) {
      const a = f.properties
      filas.push([a.codigo, a.nombre, a.tipo, a.unidad, a.edificio, a.piso, a.sede, f.geometry.coordinates[0], f.geometry.coordinates[1], a.grupo_id])
    }
    const txt = '﻿' + filas.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv' }))
    a.download = 'infraestructura-ambientes.csv'
    a.click()
  }

  const m2 = (n: number | null) => (n == null ? '—' : n.toLocaleString('es-BO', { maximumFractionDigits: 1 }))

  return (
    <section className="panel">
      <div className="segmentado">
        {(['ambientes', 'edificios', 'areas', 'resumen', 'base'] as const).map((v) => (
          <button key={v} className={vista === v ? 'on' : ''} onClick={() => setVista(v)}>{v === 'base' ? 'mapa base' : v}</button>
        ))}
      </div>
      <div className="tabla-wrap">
        {vista === 'ambientes' && (
          <table>
            <thead><tr><th>Código</th><th>Nombre</th><th>Tipo</th><th>Edif.</th><th>Piso</th></tr></thead>
            <tbody>
              {c.ambientes.features.map((f) => (
                <tr key={f.properties.codigo} className={f.properties.grupo_id === GRUPO_ID ? 'mio' : ''}
                  onClick={() => p.onIr({ capa: 'ambiente', codigo: f.properties.codigo }, f.geometry.coordinates as LonLat)}>
                  <td><code>{f.properties.codigo}</code></td><td>{f.properties.nombre}</td>
                  <td><i className="punto" style={{ background: f.properties.color }} />{f.properties.tipo_nombre}</td>
                  <td>{f.properties.edificio ?? '—'}</td><td>{piso(f.properties.piso)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {vista === 'edificios' && (
          <table>
            <thead><tr><th>Código</th><th>Nombre</th><th>Uso</th><th>Plantas</th><th>Área m²</th></tr></thead>
            <tbody>
              {c.edificios.features.map((f) => (
                <tr key={f.properties.codigo} onClick={() => p.onIr({ capa: 'edificio', codigo: f.properties.codigo }, [f.properties.lon, f.properties.lat])}>
                  <td><code>{f.properties.codigo}</code></td><td>{f.properties.nombre}</td><td>{f.properties.uso}</td>
                  <td>{f.properties.pisos}</td><td className="num">{m2(f.properties.area_m2)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={4}>Total construido (huella)</td><td className="num">{m2(resumen.areaEdif)}</td></tr></tfoot>
          </table>
        )}
        {vista === 'areas' && (
          <table>
            <thead><tr><th>Código</th><th>Nombre</th><th>Tipo</th><th>Área m²</th></tr></thead>
            <tbody>
              {c.areas.features.map((f) => (
                <tr key={f.properties.codigo}>
                  <td><code>{f.properties.codigo}</code></td><td>{f.properties.nombre}</td>
                  <td><i className="punto" style={{ background: f.properties.color }} />{f.properties.tipo_nombre}</td>
                  <td className="num">{m2(f.properties.area_m2)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={3}>Total</td><td className="num">{m2(resumen.areaAreas)}</td></tr></tfoot>
          </table>
        )}
        {vista === 'base' && (() => {
          const ed = p.base?.edificios.features ?? []
          const ar = p.base?.areas.features ?? []
          const vi = p.base?.vias.features ?? []
          const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0)
          const clases = ['cancha', 'verde', 'agua', 'parqueo'] as const
          const nom = { cancha: 'Canchas / campos deportivos', verde: 'Áreas verdes', agua: 'Agua', parqueo: 'Parqueos' }
          return (
            <table>
              <thead><tr><th>Capa base ({p.base?.fuente === 'qgis' ? 'QGIS' : 'OpenStreetMap'})</th><th>Cant.</th><th>Medida</th></tr></thead>
              <tbody>
                <tr><td>Edificios (huella)</td><td className="num">{ed.length}</td><td className="num">{m2(sum(ed, (e) => e.properties.area_m2))} m²</td></tr>
                <tr><td>Edificios con facultad propuesta</td><td className="num">{ed.filter((e) => e.properties.facultad).length}</td><td /></tr>
                {clases.map((c) => {
                  const xs = ar.filter((a) => a.properties.clase === c)
                  return <tr key={c}><td>{nom[c]}</td><td className="num">{xs.length}</td><td className="num">{m2(sum(xs, (a) => a.properties.area_m2))} m²</td></tr>
                })}
                <tr><td>Senderos peatonales</td><td className="num">{vi.filter((v) => v.properties.peatonal).length}</td><td className="num">{m2(sum(vi.filter((v) => v.properties.peatonal), (v) => v.properties.longitud_m))} m</td></tr>
                <tr><td>Calles y vías vehiculares</td><td className="num">{vi.filter((v) => !v.properties.peatonal).length}</td><td className="num">{m2(sum(vi.filter((v) => !v.properties.peatonal), (v) => v.properties.longitud_m))} m</td></tr>
              </tbody>
            </table>
          )
        })()}
        {vista === 'resumen' && (
          <table>
            <thead><tr><th>Elemento</th><th>Cantidad</th></tr></thead>
            <tbody>
              {resumen.porTipo.map(([k, v]) => (
                <tr key={k}><td><i className="punto" style={{ background: v.color }} />{k}</td><td className="num">{v.n}</td></tr>
              ))}
              <tr><td>Edificios</td><td className="num">{c.edificios.features.length}</td></tr>
              <tr><td>Senderos y vías (m)</td><td className="num">{m2(resumen.longVias)}</td></tr>
              <tr><td>Superficie construida (m²)</td><td className="num">{m2(resumen.areaEdif)}</td></tr>
              <tr><td>Canchas, jardines y parqueos (m²)</td><td className="num">{m2(resumen.areaAreas)}</td></tr>
            </tbody>
          </table>
        )}
      </div>
      <button className="sec" onClick={csv}>⬇ Descargar ambientes (CSV)</button>
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/* Leyenda (sale de v_leyenda: cada categoría, un color)                       */
/* -------------------------------------------------------------------------- */
const CAPAS_LEY: Record<string, string> = { ambiente: 'Ambientes', punto_interes: 'Puntos de interés', area: 'Áreas', via: 'Vías' }

export function Leyenda({ capas }: { capas: Capas }) {
  const [abierta, setAbierta] = useState(false)
  const grupos = useMemo(() => {
    const m = new Map<string, Map<string, { color: string; tipos: string[]; codigos: string[] }>>()
    for (const l of capas.leyenda) {
      if (!m.has(l.capa)) m.set(l.capa, new Map())
      const g = m.get(l.capa)!
      if (!g.has(l.categoria)) g.set(l.categoria, { color: l.color, tipos: [], codigos: [] })
      g.get(l.categoria)!.tipos.push(l.nombre)
      g.get(l.categoria)!.codigos.push(l.codigo)
    }
    return m
  }, [capas])

  return (
    <div className={`leyenda ${abierta ? '' : 'cerrada'}`}>
      <button className="titulo" onClick={() => setAbierta(!abierta)}>Leyenda {abierta ? '▾' : '▸'}</button>
      {abierta && (
        <div className="cuerpo">
          <div className="grupo">
            <b>Edificios</b>
            <div><i className="cuadro" style={{ background: '#1F6FEB' }} />Levantado por el grupo {GRUPO_ID}</div>
            <div><i className="cuadro" style={{ background: '#94A3B8' }} />Otros grupos</div>
          </div>
          {[...grupos.entries()].map(([capa, cats]) => (
            <div className="grupo" key={capa}>
              <b>{CAPAS_LEY[capa]}</b>
              {[...cats.entries()].map(([cat, v]) => (
                <div key={cat} title={v.tipos.join(', ')}>
                  {capa === 'punto_interes'
                    ? <span className="emojis">{v.codigos.map((c) => EMOJI_PUNTO[c]).join('')}</span>
                    : <i className={capa === 'via' ? 'linea' : capa === 'area' ? 'cuadro' : 'punto'} style={{ background: v.color }} />}
                  <span className="cat">{cat.replace('_', ' ')}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

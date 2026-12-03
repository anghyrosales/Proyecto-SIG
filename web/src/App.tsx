import { useEffect, useMemo, useRef, useState } from 'react'
import './index.css'
import Apuntar from './components/Apuntar'
import { FormAmbiente, FormEdificio, FormUnidad, ModalSesion } from './components/Editor'
import Ficha from './components/Ficha'
import Mapa, { type Etiqueta, type Foco } from './components/Mapa'
import { Leyenda, PanelConsultas, PanelFacultades, PanelRuta, PanelTabla } from './components/Paneles'
import { buscar, cargarCapas, GRUPO_CODIGO, GRUPO_ID, MODO_DEMO, ruta, supabase } from './lib/api'
import { cerrarSesion, guardarEdificio } from './lib/edicion'
import { dentroDe, distancia, distanciaALinea, distanciaAPoligono, normalizar } from './lib/geo'
import { edificioEsDe, etiquetaDe, indice, raizDe } from './lib/organigrama'
import { cargarBase, centroAnillo, descargarComoArchivo, facultadDeNombre, redDeBase, type Base } from './lib/osm'
import type { Capas, LonLat, ResultadoBusqueda, ResultadoRuta, Seleccion } from './lib/tipos'

type Pestana = 'facultades' | 'consultas' | 'ruta' | 'tabla'

function pitido() {
  try {
    const ctx = new AudioContext()
    const o = ctx.createOscillator()
    o.frequency.value = 880
    o.connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + 0.25)
  } catch { /* sin audio */ }
}

export default function App() {
  const [capas, setCapas] = useState<Capas | null>(null)
  const [base, setBase] = useState<Base | null>(null)
  const [estadoBase, setEstadoBase] = useState<'cargando' | 'ok' | 'error'>('cargando')
  const [errorBase, setErrorBase] = useState('')
  const [error, setError] = useState('')
  const [pestana, setPestana] = useState<Pestana>('facultades')
  const [panelAbierto, setPanelAbierto] = useState(() => window.innerWidth >= 800)
  const [sel, setSel] = useState<Seleccion | null>(null)
  const [foco, setFoco] = useState<Foco | null>(null)
  const [resaltados, setResaltados] = useState<Set<string>>(new Set())
  const [soloGrupo, setSoloGrupo] = useState(false)
  const [yo, setYo] = useState<LonLat | null>(null)
  const [apuntando, setApuntando] = useState(false)

  // búsqueda
  const [q, setQ] = useState('')
  const [resBusq, setResBusq] = useState<ResultadoBusqueda[] | null>(null)

  // ruta
  const [origen, setOrigen] = useState<LonLat | null>(null)
  const [destino, setDestinoLL] = useState<LonLat | null>(null)
  const [destinoNombre, setDestinoNombre] = useState('')
  const [eligiendo, setEligiendo] = useState<'origen' | 'destino' | 'marcar' | 'edificio' | null>(null)
  const [unidadPendiente, setUnidadPendiente] = useState<string | null>(null)

  // edición (solo con sesión)
  const [usuario, setUsuario] = useState<string | null>(null)
  const [verSesion, setVerSesion] = useState(false)
  type Editor =
    | { tipo: 'ambiente'; codigo: string | null }
    | { tipo: 'edificio'; codigo: string | null; osmId: string | null; unidad?: string | null }
    | { tipo: 'unidad'; codigo: string }
  const [editor, setEditor] = useState<Editor | null>(null)
  const [borrador, setBorrador] = useState<LonLat | null>(null)
  const [aviso, setAviso] = useState('')
  const [accesible, setAccesible] = useState(false)
  const [rutaRes, setRutaRes] = useState<ResultadoRuta | null>(null)
  const [cargandoRuta, setCargandoRuta] = useState(false)
  const [guiando, setGuiando] = useState(false)
  const [desvio, setDesvio] = useState<number | null>(null)
  const ultimoAviso = useRef(0)

  useEffect(() => {
    cargarCapas().then(setCapas).catch((e) => setError(String(e.message ?? e)))
  }, [])

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setUsuario(data.session?.user.email ?? null))
    const { data } = supabase.auth.onAuthStateChange((_e, ses) => setUsuario(ses?.user.email ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  const sesion = !!usuario

  function avisar(t: string) {
    setAviso(t)
    setTimeout(() => setAviso(''), 3500)
  }
  async function recargar() {
    setCapas(await cargarCapas())
  }
  function cerrarEditor() {
    setEditor(null)
    setBorrador(null)
    setUnidadPendiente(null)
    if (eligiendo === 'marcar' || eligiendo === 'edificio') setEligiendo(null)
  }

  // ---- Ubicación de una unidad (DTIC, facultad, CPD) ----
  function lugaresDe(codigo: string) {
    if (!capas) return []
    const idx = indice(capas.unidades)
    return capas.ambientes.features.filter((f) => {
      for (let c: string | null = f.properties.unidad, i = 0; c && i < 6; i++) {
        if (c === codigo) return true
        c = idx.get(c)?.padre ?? null
      }
      return false
    })
  }
  function edificiosDe(codigo: string) {
    if (!capas) return []
    const u = capas.unidades.find((x) => x.codigo === codigo)
    return u ? capas.edificios.features.filter((e) => edificioEsDe(e.properties, u, facultades)) : []
  }
  function ubicar(codigo: string) {
    const lug = lugaresDe(codigo)
    const edi = edificiosDe(codigo)
    const pts: LonLat[] = [
      ...lug.map((f) => f.geometry.coordinates as LonLat),
      ...edi.map((e) => [e.properties.lon, e.properties.lat] as LonLat),
    ]
    if (pts.length === 0) {
      const prop = baseVisible?.edificios.features.find((e) => e.properties.facultad === codigo)
      if (prop) { ir({ capa: 'osm_edificio', codigo: prop.properties.osm_id }, centroAnillo(prop.geometry.coordinates[0])); return }
      avisar('Esta unidad todavía no tiene ubicación: use ➕ Marcar lugar o 🏢 Asignar edificio.')
      return
    }
    setResaltados(new Set(lug.map((f) => f.properties.codigo)))
    const lon = pts.reduce((a, p) => a + p[0], 0) / pts.length
    const lat = pts.reduce((a, p) => a + p[1], 0) / pts.length
    if (lug.length) setSel({ capa: 'ambiente', codigo: lug[0].properties.codigo })
    else setSel({ capa: 'edificio', codigo: edi[0].properties.codigo })
    setFoco({ lon, lat, zoom: pts.length > 1 ? 17.6 : 18.5, n: Date.now() })
    if (window.innerWidth < 800) setPanelAbierto(false)
  }
  function marcarPara(codigo: string) {
    setEditor(null); setSel(null); setBorrador(null)
    setUnidadPendiente(codigo)
    setEligiendo('marcar')
    if (window.innerWidth < 800) setPanelAbierto(false)
  }
  function elegirEdificioPara(codigo: string) {
    setEditor(null); setSel(null); setBorrador(null)
    setUnidadPendiente(codigo)
    setEligiendo('edificio')
    if (window.innerWidth < 800) setPanelAbierto(false)
  }
  function moverLugar(codigo: string) {
    const f = capas?.ambientes.features.find((x) => x.properties.codigo === codigo)
    if (!f) return
    setSel(null)
    setBorrador(f.geometry.coordinates as LonLat)
    setEditor({ tipo: 'ambiente', codigo })
    setFoco({ lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], zoom: 19, n: Date.now() })
  }
  /** Vincula la unidad al edificio tocado. Si es del mapa base, primero hay que guardarlo. */
  async function asignarEdificio(ll: LonLat, codigoUnidad: string) {
    if (!capas) return
    const u = capas.unidades.find((x) => x.codigo === codigoUnidad)
    if (!u) return
    const propio = capas.edificios.features
      .map((e) => ({ e, d: distanciaAPoligono(ll, e.geometry) }))
      .filter((x) => x.d <= 3).sort((a, b) => a.d - b.d)[0]?.e
    if (!propio) {
      const osm = baseVisible?.edificios.features.find((e) => dentroDe(ll, { type: 'MultiPolygon', coordinates: [e.geometry.coordinates] }))
      if (osm) { setEditor({ tipo: 'edificio', codigo: null, osmId: osm.properties.osm_id, unidad: codigoUnidad }); return }
      avisar('Toque dentro de un edificio.')
      setEligiendo('edificio')
      return
    }
    // Identificadores de unidades que "ocupan" edificios (para quitar el anterior y poner el nuevo).
    const ocupantes = capas.unidades.filter((x) => x.tipo === 'facultad' || !x.padre)
    const ids = new Set(ocupantes.flatMap((x) => [x.sigla, x.codigo, x.nombre].filter(Boolean) as string[]))
    const conUnidad = (alias: string[], quitar: boolean) => {
      const otros = alias.filter((a) => !ids.has(a))
      return quitar ? otros : [...new Set([u.sigla ?? u.codigo, u.nombre, ...otros])]
    }
    const guardar = (e: typeof propio, alias: string[]) => guardarEdificio({
      codigo: e.properties.codigo, codigo_original: e.properties.codigo, nombre: e.properties.nombre, alias,
      sede: e.properties.sede, uso: e.properties.uso ?? 'academico', pisos: e.properties.pisos ?? 1,
      ascensor: e.properties.ascensor ?? false, descripcion: e.properties.descripcion ?? '', geom: null,
      grupo_id: e.properties.grupo_id ?? GRUPO_ID,
    })
    const actual = ocupantes.find((x) => x.codigo !== u.codigo && edificioEsDe(propio.properties, x, facultades))
    if (actual && !window.confirm(`${propio.properties.nombre} está asignado a ${actual.sigla ?? actual.nombre}. ¿Cambiarlo a ${u.sigla ?? u.nombre}?`)) return
    try {
      // Una dirección (DTIC) ocupa un edificio: al cambiarlo, se desvincula del anterior.
      // Una facultad puede tener varios: se agrega sin quitar los otros.
      if (u.tipo !== 'facultad') {
        for (const viejo of edificiosDe(codigoUnidad)) {
          if (viejo.properties.codigo !== propio.properties.codigo) await guardar(viejo, conUnidad(viejo.properties.alias, true))
        }
      }
      await guardar(propio, conUnidad(propio.properties.alias, false))
      await recargar()
      setSel({ capa: 'edificio', codigo: propio.properties.codigo })
      avisar(`✓ ${u.sigla ?? u.nombre} ahora está en ${propio.properties.nombre}`)
    } catch (e) {
      avisar(`⚠ ${(e as Error).message}`)
    }
  }
  function usarGps() {
    navigator.geolocation?.getCurrentPosition(
      (pos) => {
        const ll: LonLat = [pos.coords.longitude, pos.coords.latitude]
        setBorrador(ll)
        setFoco({ lon: ll[0], lat: ll[1], zoom: 19, n: Date.now() })
        avisar(`GPS: precisión ±${Math.round(pos.coords.accuracy)} m. Ajuste el marcador si hace falta.`)
      },
      (e) => avisar(`No se pudo usar el GPS: ${e.message}`),
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }

  const facultades = useMemo(() => (capas?.unidades ?? []).filter((u) => u.tipo === 'facultad'), [capas])

  function traerBase(forzar = false) {
    setEstadoBase('cargando')
    cargarBase(facultades, forzar)
      .then((b) => { setBase(b); setEstadoBase('ok') })
      .catch((e) => { setErrorBase(String(e.message ?? e)); setEstadoBase('error') })
  }
  useEffect(() => {
    if (capas) traerBase()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capas])

  const red = useMemo(() => (base ? redDeBase(base) : null), [base])

  // Los edificios que ya están en su base (tabla edificio) reemplazan a los del
  // mapa base: se ocultan los de OSM/QGIS cuyo centro cae dentro de uno de la base.
  const baseVisible = useMemo<Base | null>(() => {
    if (!base || !capas || capas.edificios.features.length === 0) return base
    const propios = capas.edificios.features
    return {
      ...base,
      edificios: {
        ...base.edificios,
        features: base.edificios.features.filter((e) => !propios.some((p) => dentroDe(centroAnillo(e.geometry.coordinates[0]), p.geometry))),
      },
    }
  }, [base, capas])

  // Etiquetas del mapa: una por edificio donde hay un lugar cargado ("DTIC",
  // "CPD FICCT"…). Para las facultades que aún no tienen nada cargado, se
  // propone su edificio según el nombre en el mapa base (borde punteado).
  const etiquetas = useMemo<Etiqueta[]>(() => {
    if (!capas) return []
    const idx = indice(capas.unidades)
    const r: Etiqueta[] = []
    const vistos = new Set<string>()
    const conLugar = new Set<string>()
    for (const a of capas.ambientes.features) {
      const texto = etiquetaDe(a.properties.unidad, idx)
      if (!texto) continue
      const raiz = raizDe(a.properties.unidad, idx)
      if (raiz) conLugar.add(raiz.codigo)
      const [lon, lat] = a.geometry.coordinates
      const clave = `${texto}|${a.properties.edificio ?? a.properties.codigo}`
      // una etiqueta por edificio; sin edificio, una por grupo de lugares a menos de 40 m
      if (vistos.has(clave) || r.some((e) => e.texto === texto && distancia([e.lon, e.lat], [lon, lat]) < 40)) continue
      vistos.add(clave)
      r.push({ codigo: clave, texto, lon, lat, sel: { capa: 'ambiente', codigo: a.properties.codigo }, propuesta: false, clase: 'lugar' })
    }
    // Edificios guardados en su base: TODOS llevan etiqueta. El texto es la
    // facultad (por su nombre o alias, "FICCT"), o una unidad propia que figure en
    // sus alias ("DTIC"), o si no su código ("M236"). Se muestran siempre, aunque
    // el edificio ya tenga lugares cargados adentro (esas etiquetas van aparte).
    const conEdificio = new Set<string>()
    const propias = capas.unidades.filter((x) => x.tipo !== 'facultad')
    for (const e of capas.edificios.features) {
      const ep = e.properties
      const textoEdif = [ep.nombre, ...ep.alias].join(' ')
      const fac = facultadDeNombre(textoEdif, facultades)
      const u = fac ? facultades.find((x) => x.codigo === fac) : null
      if (u) conEdificio.add(u.codigo)
      const palabras = ` ${normalizar(textoEdif).replace(/[^a-z0-9]+/g, ' ')} `
      const unidadPropia = !u ? propias.find((x) => x.sigla && palabras.includes(` ${normalizar(x.sigla)} `) && x.sigla.length >= 3) : null
      const texto = u ? u.sigla ?? u.codigo : unidadPropia ? unidadPropia.sigla! : ep.codigo
      const cerca = r.some((x) => x.clase === 'lugar' && distancia([x.lon, x.lat], [ep.lon, ep.lat]) < 35)
      r.push({
        codigo: `edif-${ep.codigo}`, texto, sub: texto === ep.codigo ? null : ep.codigo, lon: ep.lon, lat: ep.lat,
        sel: { capa: 'edificio', codigo: ep.codigo }, propuesta: false, clase: 'edificio', elevar: cerca,
      })
    }
    // Propuestas del mapa base (borde punteado): solo para facultades que aún no
    // tienen un edificio guardado en su base.
    for (const u of facultades) {
      if (conEdificio.has(u.codigo)) continue
      for (const e of baseVisible?.edificios.features ?? []) {
        if (e.properties.facultad !== u.codigo) continue
        const [lon, lat] = centroAnillo(e.geometry.coordinates[0])
        r.push({ codigo: `${u.codigo}-${e.properties.osm_id}`, texto: u.sigla ?? u.codigo, lon, lat, sel: { capa: 'osm_edificio', codigo: e.properties.osm_id }, propuesta: true, clase: 'propuesta' })
      }
    }
    return r
  }, [capas, baseVisible, facultades])

  // Búsqueda con espera corta mientras se escribe.
  useEffect(() => {
    if (q.trim().length < 2) { setResBusq(null); return }
    const t = setTimeout(() => {
      const n = normalizar(q.trim())
      const deBase: ResultadoBusqueda[] = (baseVisible?.edificios.features ?? [])
        .filter((e) => e.properties.nombre && normalizar(e.properties.nombre).includes(n))
        .slice(0, 15)
        .map((e) => {
          const [lon, lat] = centroAnillo(e.geometry.coordinates[0])
          return { capa: 'osm_edificio', codigo: e.properties.osm_id, nombre: e.properties.nombre!, detalle: 'Edificio · mapa base', sede: null, lon, lat }
        })
      buscar(q).then((r) => setResBusq([...r, ...deBase])).catch(() => setResBusq(deBase))
    }, 250)
    return () => clearTimeout(t)
  }, [q, baseVisible])

  // Modo guía (punto 22, opción 2): alarma si se sale del camino.
  useEffect(() => {
    if (!guiando || !rutaRes?.ruta || !navigator.geolocation) return
    const id = navigator.geolocation.watchPosition((pos) => {
      const ll: LonLat = [pos.coords.longitude, pos.coords.latitude]
      setYo(ll)
      const d = distanciaALinea(ll, rutaRes.ruta!.coordinates)
      setDesvio(d)
      if (d > 15 && Date.now() - ultimoAviso.current > 5000) {
        ultimoAviso.current = Date.now()
        navigator.vibrate?.([300, 100, 300])
        pitido()
      }
    }, undefined, { enableHighAccuracy: true, maximumAge: 1000 })
    return () => navigator.geolocation.clearWatch(id)
  }, [guiando, rutaRes])

  function ir(s: Seleccion, ll: LonLat) {
    setSel(s)
    setFoco({ lon: ll[0], lat: ll[1], n: Date.now() })
    if (window.innerWidth < 800) setPanelAbierto(false)
  }

  function comoLlegar(d: LonLat, nombre: string) {
    setDestinoLL(d)
    setDestinoNombre(nombre)
    setRutaRes(null)
    setSel(null)
    setPestana('ruta')
    setPanelAbierto(true)
  }

  async function calcular() {
    if (!origen || !destino) return
    setCargandoRuta(true)
    try {
      const r = await ruta(origen, destino, accesible, red)
      setRutaRes(r)
    } catch (e) {
      setRutaRes({ encontrada: false, motivo: String((e as Error).message ?? e) })
    } finally {
      setCargandoRuta(false)
    }
  }

  function elegir(ll: LonLat) {
    if (eligiendo === 'edificio') {
      setEligiendo(null)
      if (unidadPendiente) asignarEdificio(ll, unidadPendiente)
      return
    }
    if (eligiendo === 'marcar') {
      setBorrador(ll)
      setEditor({ tipo: 'ambiente', codigo: null })
      setSel(null)
      setEligiendo(null)
      return
    }
    if (eligiendo === 'origen') setOrigen(ll)
    else if (eligiendo === 'destino') { setDestinoLL(ll); setDestinoNombre('') }
    setEligiendo(null)
    setRutaRes(null)
  }

  if (error) {
    return (
      <div className="pantalla-error">
        <h1>No se pudieron cargar los datos</h1>
        <p>{error}</p>
      </div>
    )
  }
  if (!capas) return <div className="pantalla-error"><p>Cargando mapa…</p></div>

  return (
    <div className={`app ${panelAbierto ? '' : 'panel-cerrado'}`}>
      <header className="barra">
        <button className="menu" onClick={() => setPanelAbierto(!panelAbierto)} aria-label="Panel">☰</button>
        <div className="marca">
          <b>SIG UAGRM</b>
          <span>DTIC y CPD facultativos · Grupo {GRUPO_ID} ({GRUPO_CODIGO})</span>
        </div>
        {!MODO_DEMO && (
          usuario
            ? <button className="boton-sesion on" onClick={() => { if (window.confirm(`¿Cerrar la sesión de ${usuario}?`)) { cerrarSesion(); cerrarEditor() } }} title={usuario}>✏️ <span>{usuario.split('@')[0]}</span></button>
            : <button className="boton-sesion" onClick={() => setVerSesion(true)}>🔐 <span>Ingresar</span></button>
        )}
        <div className="buscador">
          <input
            placeholder="¿Dónde queda…? DTIC, CPD FICCT, sala de cómputo, M236…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {resBusq && (
            <ul className="desplegable">
              {resBusq.length === 0 && <li className="vacio">Sin resultados para “{q}”.</li>}
              {resBusq.map((r) => (
                <li key={r.capa + r.codigo}>
                  <button onClick={() => { ir({ capa: r.capa as Seleccion['capa'], codigo: r.codigo }, [r.lon, r.lat]); setQ(''); setResBusq(null) }}>
                    <b>{r.nombre}</b>
                    <small>{[r.detalle, r.sede].filter(Boolean).join(' · ')}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </header>

      {MODO_DEMO && (
        <div className="banda-demo">
          Sin base conectada: se ve el campus real, pero sin los lugares de la DTIC y los CPD. Configure <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code> para ver sus datos.
        </div>
      )}

      <aside className="lateral">
        <nav className="pestanas">
          {([
            ['facultades', '🖥️', 'DTIC y CPD'],
            ['consultas', '🔎', 'Consultas'],
            ['ruta', '🧭', 'Ruta'],
            ['tabla', '📋', 'Tabla'],
          ] as const).map(([k, ic, t]) => (
            <button key={k} className={pestana === k ? 'on' : ''} onClick={() => setPestana(k)}>
              <span>{ic}</span>{t}
            </button>
          ))}
        </nav>
        <div className="contenido">
          {pestana === 'facultades' && <PanelFacultades capas={capas} base={baseVisible} sesion={sesion} onEditarUnidad={(c) => setEditor({ tipo: 'unidad', codigo: c })} onUbicar={ubicar} onMarcar={marcarPara} onElegirEdificio={elegirEdificioPara} onMoverLugar={moverLugar} onIr={ir} soloGrupo={soloGrupo} setSoloGrupo={setSoloGrupo} />}
          {pestana === 'consultas' && <PanelConsultas capas={capas} onIr={ir} onResaltar={(c) => setResaltados(new Set(c))} onYo={setYo} />}
          {pestana === 'ruta' && (
            <PanelRuta
              capas={capas} base={baseVisible} origen={origen} destino={destino} destinoNombre={destinoNombre}
              setOrigen={(ll) => { setOrigen(ll); setRutaRes(null) }}
              setDestino={(ll, n) => { setDestinoLL(ll); setDestinoNombre(n); setRutaRes(null) }}
              eligiendo={eligiendo} setEligiendo={setEligiendo} accesible={accesible} setAccesible={setAccesible}
              rutaRes={rutaRes} calcular={calcular} cargando={cargandoRuta}
              limpiar={() => { setOrigen(null); setDestinoLL(null); setDestinoNombre(''); setRutaRes(null); setGuiando(false) }}
              guiando={guiando} setGuiando={setGuiando} desvio={desvio}
            />
          )}
          {pestana === 'tabla' && <PanelTabla capas={capas} base={baseVisible} onIr={ir} />}
        </div>
      </aside>

      <main className="zona-mapa">
        <Mapa
          capas={capas} base={baseVisible} etiquetas={etiquetas} seleccion={sel} onSeleccion={setSel} foco={foco} resaltados={resaltados}
          rutaRes={rutaRes} origen={origen} destino={destino} eligiendo={eligiendo} onElegir={elegir}
          soloGrupo={soloGrupo} yo={yo} borrador={borrador} onMoverBorrador={setBorrador}
        />
        <Leyenda capas={capas} />
        <div className={`estado-base ${estadoBase}`}>
          {estadoBase === 'cargando' && <>⏳ Descargando el campus real de OpenStreetMap…</>}
          {estadoBase === 'error' && <>⚠ {errorBase} <button onClick={() => traerBase(true)}>Reintentar</button></>}
          {estadoBase === 'ok' && base && (
            <>
              Mapa base: <b>{base.fuente === 'qgis' ? 'capas de QGIS' : 'OpenStreetMap'}</b> · {base.edificios.features.length} edificios · {base.vias.features.filter((v) => v.properties.peatonal).length} senderos
              {base.fuente === 'osm' && <>
                <button onClick={() => traerBase(true)} title="Volver a descargar">↻</button>
                <button onClick={() => descargarComoArchivo(base)} title="Guardar como GeoJSON">⬇</button>
              </>}
            </>
          )}
        </div>
        {eligiendo && (
          <div className="aviso-elegir">
            {eligiendo === 'edificio' ? <>Toque el <b>edificio</b> de {capas.unidades.find((x) => x.codigo === unidadPendiente)?.sigla ?? 'la unidad'} · <button className="enlace" onClick={() => { setEligiendo(null); setUnidadPendiente(null) }}>cancelar</button></>
              : eligiendo === 'marcar' ? <>Toque el mapa donde está la <b>puerta</b>{unidadPendiente ? <> de <b>{capas.unidades.find((x) => x.codigo === unidadPendiente)?.sigla ?? unidadPendiente}</b></> : ' del lugar'} · <button className="enlace" onClick={() => { usarGps(); setEditor({ tipo: 'ambiente', codigo: null }); setEligiendo(null) }}>usar mi GPS</button> · <button className="enlace" onClick={() => { setEligiendo(null); setUnidadPendiente(null) }}>cancelar</button></>
              : <>Toque el mapa para elegir el {eligiendo === 'origen' ? 'punto de partida (A)' : 'destino (B)'}</>}
          </div>
        )}
        {sesion && !editor && (
          <button className={`boton-marcar ${eligiendo === 'marcar' ? 'activo' : ''}`} onClick={() => setEligiendo(eligiendo === 'marcar' ? null : 'marcar')}>➕ Marcar lugar</button>
        )}
        {aviso && <div className="toast">{aviso}</div>}
        <button className="boton-apuntar" onClick={() => setApuntando(true)}>📱 Apuntar</button>
        {resaltados.size > 0 && (
          <button className="boton-limpiar" onClick={() => setResaltados(new Set())}>Quitar resaltado ({resaltados.size})</button>
        )}
        {editor?.tipo === 'ambiente' && borrador && (() => {
          const ini = editor.codigo ? capas.ambientes.features.find((f) => f.properties.codigo === editor.codigo)?.properties ?? null : null
          return (
            <FormAmbiente
              key={editor.codigo ?? 'nuevo'} capas={capas} base={baseVisible} punto={borrador} inicial={ini} unidadInicial={unidadPendiente} onUsarGps={usarGps}
              onCancelar={cerrarEditor}
              onGuardado={async (cod, ll) => { cerrarEditor(); await recargar(); setSel({ capa: 'ambiente', codigo: cod }); setFoco({ lon: ll[0], lat: ll[1], n: Date.now() }); avisar(`✓ Guardado: ${cod}`) }}
              onBorrado={async () => { cerrarEditor(); setSel(null); await recargar(); avisar('✓ Lugar borrado') }}
            />
          )
        })()}
        {editor?.tipo === 'ambiente' && !borrador && <div className="toast">Obteniendo la ubicación del GPS… <button className="enlace" onClick={cerrarEditor}>cancelar</button></div>}
        {editor?.tipo === 'edificio' && (
          <FormEdificio
            key={editor.codigo ?? editor.osmId} capas={capas}
            inicial={editor.codigo ? capas.edificios.features.find((f) => f.properties.codigo === editor.codigo)?.properties ?? null : null}
            osm={editor.osmId ? baseVisible?.edificios.features.find((f) => f.properties.osm_id === editor.osmId) ?? null : null}
            unidadInicial={editor.unidad ?? null}
            onCancelar={cerrarEditor}
            onGuardado={async (cod) => { cerrarEditor(); await recargar(); setSel({ capa: 'edificio', codigo: cod }); avisar(`✓ Edificio guardado: ${cod}`) }}
          />
        )}
        {editor?.tipo === 'unidad' && (
          <FormUnidad
            key={editor.codigo} capas={capas} codigo={editor.codigo} onCancelar={cerrarEditor}
            onUbicar={() => ubicar(editor.codigo)} onMarcar={() => marcarPara(editor.codigo)}
            onElegirEdificio={() => elegirEdificioPara(editor.codigo)} onMoverLugar={moverLugar}
            onGuardado={async () => { cerrarEditor(); await recargar(); avisar('✓ Unidad actualizada') }}
          />
        )}
        {sel && !editor && (
          <Ficha
            capas={capas} base={baseVisible} sel={sel} onCerrar={() => setSel(null)} onComoLlegar={comoLlegar}
            sesion={sesion}
            onEditarAmbiente={(c) => {
              const f = capas.ambientes.features.find((x) => x.properties.codigo === c)
              if (f) { setBorrador(f.geometry.coordinates as LonLat); setEditor({ tipo: 'ambiente', codigo: c }) }
            }}
            onEditarEdificio={(c) => setEditor({ tipo: 'edificio', codigo: c, osmId: null })}
            onGuardarOsm={(id) => setEditor({ tipo: 'edificio', codigo: null, osmId: id })}
            onCentrar={(ll) => setFoco({ lon: ll[0], lat: ll[1], n: Date.now() })}
          />
        )}
      </main>

      {verSesion && <ModalSesion onCerrar={() => setVerSesion(false)} />}
      {apuntando && <Apuntar capas={capas} base={baseVisible} onCerrar={() => setApuntando(false)} onIr={ir} onYo={setYo} />}
    </div>
  )
}

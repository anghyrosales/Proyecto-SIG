// Pantalla principal: barra superior, panel lateral con pestañas y mapa.
// El estado vive en los hooks (hooks/); aquí solo se conectan las piezas.
import { useMemo, useState } from 'react'
import AvisoModo from './components/AvisoModo'
import ModalSesion from './components/edicion/ModalSesion'
import PanelEdicion from './components/edicion/PanelEdicion'
import Encabezado from './components/Encabezado'
import EstadoBase from './components/EstadoBase'
import Ficha from './components/Ficha'
import Leyenda from './components/Leyenda'
import Mapa from './components/mapa/Mapa'
import PanelConsultas from './components/paneles/PanelConsultas'
import PanelRuta from './components/paneles/PanelRuta'
import PanelTabla from './components/paneles/PanelTabla'
import PanelUnidades from './components/paneles/PanelUnidades'
import { MODO_DEMO } from './config'
import { useAviso } from './hooks/useAviso'
import { useBusqueda } from './hooks/useBusqueda'
import { useDatos } from './hooks/useDatos'
import { useEdicion } from './hooks/useEdicion'
import { useRuta } from './hooks/useRuta'
import { useSesion } from './hooks/useSesion'
import { calcularEtiquetas } from './lib/etiquetas'
import type { Foco, LonLat, ModoMapa, Seleccion } from './lib/tipos'
import { ubicacionDe } from './lib/unidades'

type Pestana = 'unidades' | 'consultas' | 'ruta' | 'tabla'
const PESTANAS: [Pestana, string, string][] = [
  ['unidades', '🖥️', 'DTIC y CPD'],
  ['consultas', '🔎', 'Consultas'],
  ['ruta', '🧭', 'Ruta'],
  ['tabla', '📋', 'Tabla'],
]
const esCelular = () => window.innerWidth < 800

export default function App() {
  const datos = useDatos()
  const { capas, baseVisible, facultades } = datos
  const { usuario, sesion, salir } = useSesion()
  const { aviso, avisar } = useAviso()
  const busqueda = useBusqueda(baseVisible)
  const rutaA = useRuta(datos.red)

  const [pestana, setPestana] = useState<Pestana>('unidades')
  const [panelAbierto, setPanelAbierto] = useState(() => !esCelular())
  const [sel, setSel] = useState<Seleccion | null>(null)
  const [foco, setFoco] = useState<Foco | null>(null)
  const [resaltados, setResaltados] = useState<Set<string>>(new Set())
  const [soloGrupo, setSoloGrupo] = useState(false)
  const [yo, setYo] = useState<LonLat | null>(null)
  const [modo, setModo] = useState<ModoMapa>(null)
  const [verSesion, setVerSesion] = useState(false)

  const cerrarPanelEnCelular = () => { if (esCelular()) setPanelAbierto(false) }

  const edicion = useEdicion({
    capas, base: baseVisible, facultades, recargar: datos.recargar, avisar,
    modo, setModo, setSel, setFoco, alAbrirEnCelular: cerrarPanelEnCelular,
  })

  const etiquetas = useMemo(() => (capas ? calcularEtiquetas(capas, baseVisible, facultades) : []), [capas, baseVisible, facultades])

  function ir(s: Seleccion, ll: LonLat) {
    setSel(s)
    setFoco({ lon: ll[0], lat: ll[1], n: Date.now() })
    cerrarPanelEnCelular()
  }

  /** "Ver en el mapa" una unidad: sus lugares y edificios, o la propuesta del mapa base. */
  function ubicar(codigo: string) {
    if (!capas) return
    const u = ubicacionDe(capas, baseVisible, codigo, facultades)
    if (u.puntos.length === 0) {
      if (u.propuestaOsm) ir({ capa: 'osm_edificio', codigo: u.propuestaOsm.osmId }, u.propuestaOsm.ll)
      else avisar('Esta unidad todavía no tiene ubicación: use ➕ Marcar lugar o 🏢 Asignar edificio.')
      return
    }
    setResaltados(new Set(u.lugares))
    setSel(u.lugares.length ? { capa: 'ambiente', codigo: u.lugares[0] } : { capa: 'edificio', codigo: u.edificios[0] })
    const lon = u.puntos.reduce((a, p) => a + p[0], 0) / u.puntos.length
    const lat = u.puntos.reduce((a, p) => a + p[1], 0) / u.puntos.length
    setFoco({ lon, lat, zoom: u.puntos.length > 1 ? 17.6 : 18.5, n: Date.now() })
    cerrarPanelEnCelular()
  }

  function comoLlegar(d: LonLat, nombre: string) {
    rutaA.setDestino(d, nombre)
    setSel(null)
    setPestana('ruta')
    setPanelAbierto(true)
  }

  function tocarMapa(ll: LonLat) {
    if (edicion.alTocarMapa(ll)) return
    if (modo === 'origen') rutaA.setOrigen(ll)
    else if (modo === 'destino') rutaA.setDestino(ll)
    setModo(null)
  }

  async function tras(accion: () => Promise<void> | void, mensaje: string) {
    edicion.cerrar()
    await datos.recargar()
    await accion()
    avisar(mensaje)
  }

  if (datos.error) {
    return (
      <div className="pantalla-error">
        <h1>No se pudieron cargar los datos</h1>
        <p>{datos.error}</p>
      </div>
    )
  }
  if (!capas) return <div className="pantalla-error"><p>Cargando mapa…</p></div>

  const siglaPendiente = edicion.unidadPendiente
    ? capas.unidades.find((x) => x.codigo === edicion.unidadPendiente)?.sigla ?? edicion.unidadPendiente
    : null

  return (
    <div className={`app ${panelAbierto ? '' : 'panel-cerrado'}`}>
      <Encabezado
        onMenu={() => setPanelAbierto(!panelAbierto)}
        usuario={usuario} onIngresar={() => setVerSesion(true)} onSalir={() => { salir(); edicion.cerrar() }}
        q={busqueda.q} setQ={busqueda.setQ} resultados={busqueda.resultados}
        onElegir={(s, ll) => { ir(s, ll); busqueda.limpiar() }}
      />

      {MODO_DEMO && (
        <div className="banda-demo">
          Sin base conectada: se ve el campus real, pero sin los lugares de la DTIC y los CPD. Configure <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code> para ver sus datos.
        </div>
      )}

      <aside className="lateral">
        <nav className="pestanas">
          {PESTANAS.map(([k, icono, texto]) => (
            <button key={k} className={pestana === k ? 'on' : ''} onClick={() => setPestana(k)}>
              <span>{icono}</span>{texto}
            </button>
          ))}
        </nav>
        <div className="contenido">
          {pestana === 'unidades' && (
            <PanelUnidades
              capas={capas} base={baseVisible} sesion={sesion} onIr={ir} soloGrupo={soloGrupo} setSoloGrupo={setSoloGrupo}
              onUbicar={ubicar} onMarcar={edicion.marcarLugar} onElegirEdificio={edicion.elegirEdificio}
              onMoverLugar={edicion.editarLugar} onEditarUnidad={(c) => edicion.setEditor({ tipo: 'unidad', codigo: c })}
            />
          )}
          {pestana === 'consultas' && <PanelConsultas capas={capas} onIr={ir} onResaltar={(c) => setResaltados(new Set(c))} onYo={setYo} />}
          {pestana === 'ruta' && (
            <PanelRuta
              capas={capas} base={baseVisible} origen={rutaA.origen} destino={rutaA.destino} destinoNombre={rutaA.destinoNombre}
              setOrigen={rutaA.setOrigen} setDestino={rutaA.setDestino}
              eligiendo={modo} setEligiendo={setModo} accesible={rutaA.accesible} setAccesible={rutaA.setAccesible}
              rutaRes={rutaA.resultado} calcular={rutaA.calcular} cargando={rutaA.cargando} limpiar={rutaA.limpiar}
            />
          )}
          {pestana === 'tabla' && <PanelTabla capas={capas} base={baseVisible} sesion={sesion} onIr={ir} />}
        </div>
      </aside>

      <main className="zona-mapa">
        <Mapa
          capas={capas} base={baseVisible} etiquetas={etiquetas} seleccion={sel} onSeleccion={setSel} foco={foco}
          resaltados={resaltados} rutaRes={rutaA.resultado} origen={rutaA.origen} destino={rutaA.destino}
          eligiendo={modo} onElegir={tocarMapa} soloGrupo={soloGrupo} yo={yo}
          borrador={edicion.borrador} onMoverBorrador={edicion.setBorrador}
        />
        <Leyenda capas={capas} />
        <EstadoBase estado={datos.estadoBase} error={datos.errorBase} base={datos.base} onActualizar={() => datos.traerBase(true)} avisar={avisar} />
        <AvisoModo
          modo={modo} sigla={siglaPendiente} onGps={edicion.marcarConGps} onCoordenadas={edicion.marcarEnCoordenadas}
          onCancelar={() => { setModo(null); edicion.setUnidadPendiente(null) }}
        />
        {sesion && !edicion.editor && (
          <button className={`boton-marcar ${modo === 'marcar' ? 'activo' : ''}`} onClick={() => (modo === 'marcar' ? setModo(null) : edicion.marcarLugar())}>
            ➕ Marcar lugar
          </button>
        )}
        {aviso && <div className="toast">{aviso}</div>}
        {resaltados.size > 0 && (
          <button className="boton-limpiar" onClick={() => setResaltados(new Set())}>Quitar resaltado ({resaltados.size})</button>
        )}

        {edicion.editor && (
          <PanelEdicion
            capas={capas} base={baseVisible} editor={edicion.editor} borrador={edicion.borrador}
            unidadPendiente={edicion.unidadPendiente} onUsarGps={edicion.usarGps} onMoverBorrador={edicion.irAPunto} onCerrar={edicion.cerrar}
            onLugarGuardado={(cod, ll) => tras(() => { setSel({ capa: 'ambiente', codigo: cod }); setFoco({ lon: ll[0], lat: ll[1], n: Date.now() }) }, `✓ Guardado: ${cod}`)}
            onLugarBorrado={() => tras(() => setSel(null), '✓ Lugar borrado')}
            onEdificioGuardado={(cod) => tras(() => setSel({ capa: 'edificio', codigo: cod }), `✓ Edificio guardado: ${cod}`)}
            onUnidadGuardada={() => tras(() => undefined, '✓ Unidad actualizada')}
            onUbicarUnidad={ubicar} onMarcarLugar={edicion.marcarLugar} onElegirEdificio={edicion.elegirEdificio}
            onEditarLugar={edicion.editarLugar}
          />
        )}
        {sel && !edicion.editor && (
          <Ficha
            capas={capas} base={baseVisible} sel={sel} sesion={sesion}
            onCerrar={() => setSel(null)} onComoLlegar={comoLlegar}
            onCentrar={(ll) => setFoco({ lon: ll[0], lat: ll[1], n: Date.now() })}
            onEditarAmbiente={edicion.editarLugar}
            onEditarEdificio={(c) => edicion.setEditor({ tipo: 'edificio', codigo: c, osmId: null })}
            onGuardarOsm={(id) => edicion.setEditor({ tipo: 'edificio', codigo: null, osmId: id })}
          />
        )}
      </main>

      {verSesion && <ModalSesion onCerrar={() => setVerSesion(false)} />}
    </div>
  )
}

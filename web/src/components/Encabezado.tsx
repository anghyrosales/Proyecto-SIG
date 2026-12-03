// Barra superior: menú, nombre del proyecto, sesión del equipo y buscador.
import { GRUPO_CODIGO, GRUPO_ID, MODO_DEMO } from '../config'
import type { ResultadoBusqueda, Seleccion } from '../lib/tipos'

interface Props {
  onMenu: () => void
  usuario: string | null
  onIngresar: () => void
  onSalir: () => void
  q: string
  setQ: (q: string) => void
  resultados: ResultadoBusqueda[] | null
  onElegir: (s: Seleccion, ll: [number, number]) => void
}

export default function Encabezado(p: Props) {
  return (
    <header className="barra">
      <button className="menu" onClick={p.onMenu} aria-label="Mostrar u ocultar el panel">☰</button>
      <div className="marca">
        <b>SIG UAGRM</b>
        <span>DTIC y CPD facultativos · Grupo {GRUPO_ID} ({GRUPO_CODIGO})</span>
      </div>
      {!MODO_DEMO && (
        p.usuario
          ? <button className="boton-sesion on" onClick={() => { if (window.confirm(`¿Cerrar la sesión de ${p.usuario}?`)) p.onSalir() }} title={p.usuario}>✏️ <span>{p.usuario.split('@')[0]}</span></button>
          : <button className="boton-sesion" onClick={p.onIngresar}>🔐 <span>Ingresar</span></button>
      )}
      <div className="buscador">
        <input
          type="search"
          aria-label="Buscar en el mapa"
          placeholder="¿Dónde queda…? DTIC, CPD FICCT, sala de cómputo, M236…"
          value={p.q}
          onChange={(e) => p.setQ(e.target.value)}
        />
        {p.resultados && (
          <ul className="desplegable">
            {p.resultados.length === 0 && <li className="vacio">Sin resultados para “{p.q}”.</li>}
            {p.resultados.map((r) => (
              <li key={r.capa + r.codigo}>
                <button onClick={() => p.onElegir({ capa: r.capa as Seleccion['capa'], codigo: r.codigo }, [r.lon, r.lat])}>
                  <b>{r.nombre}</b>
                  <small>{[r.detalle, r.sede].filter(Boolean).join(' · ')}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </header>
  )
}

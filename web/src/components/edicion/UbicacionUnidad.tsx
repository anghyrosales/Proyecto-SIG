import { edificioEsDe, indice } from '../../lib/organigrama'
import type { Capas } from '../../lib/tipos'

/** Dónde está la unidad: sus lugares (ambientes) y su edificio, con atajos para cambiarlos en el mapa. */
export default function UbicacionUnidad(p: {
  capas: Capas
  codigo: string
  onUbicar: () => void
  onMarcar: () => void
  onElegirEdificio: () => void
  onMoverLugar: (codigo: string) => void
}) {
  const idx = indice(p.capas.unidades)
  const u = idx.get(p.codigo)!
  const facultades = p.capas.unidades.filter((x) => x.tipo === 'facultad')
  const lugares = p.capas.ambientes.features.filter((f) => {
    for (let c: string | null = f.properties.unidad, i = 0; c && i < 6; i++) {
      if (c === p.codigo) return true
      c = idx.get(c)?.padre ?? null
    }
    return false
  })
  const edificios = p.capas.edificios.features.filter((e) => edificioEsDe(e.properties, u, facultades))
  return (
    <section className="ubicacion-unidad">
      <p className="subtitulo">📍 Ubicación en el mapa</p>
      <p className="ayuda">Una unidad no es un punto: su ubicación son sus <b>lugares</b> (oficina, CPD, sala…) y el <b>edificio</b> que ocupa.</p>
      {edificios.map((e) => <p key={e.properties.codigo} className="dato">🏢 {e.properties.nombre} <code>{e.properties.codigo}</code></p>)}
      {lugares.map((l) => (
        <div key={l.properties.codigo} className="dato fila-lugar">
          <span>🟢 {l.properties.nombre} <code>{l.properties.codigo}</code></span>
          <button className="sec mini" onClick={() => p.onMoverLugar(l.properties.codigo)}>✥ Mover</button>
        </div>
      ))}
      {!edificios.length && !lugares.length && <p className="dato">Sin ubicación todavía.</p>}
      <div className="botones-ubicar">
        <button className="sec mini" onClick={p.onMarcar}>➕ Marcar lugar</button>
        <button className="sec mini" onClick={p.onElegirEdificio}>🏢 {edificios.length ? 'Cambiar edificio' : 'Asignar edificio'}</button>
        {(edificios.length > 0 || lugares.length > 0) && <button className="sec mini" onClick={p.onUbicar}>Ver</button>}
      </div>
    </section>
  )
}

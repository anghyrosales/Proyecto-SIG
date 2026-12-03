// Indicación arriba del mapa cuando se espera que el usuario toque un punto.
// En "marcar" también se pueden pegar coordenadas (lugares fuera del campus,
// como los CPD de las Facultades Integrales en provincia).
import { useState } from 'react'
import { leerCoordenadas } from '../lib/coordenadas'
import type { LonLat, ModoMapa } from '../lib/tipos'

interface Props {
  modo: ModoMapa
  sigla: string | null
  onGps: () => void
  onCoordenadas: (ll: LonLat) => void
  onCancelar: () => void
}

export default function AvisoModo({ modo, sigla, onGps, onCoordenadas, onCancelar }: Props) {
  const [texto, setTexto] = useState('')
  const [mal, setMal] = useState(false)
  if (!modo) return null

  function ir() {
    const ll = leerCoordenadas(texto)
    setMal(!ll)
    if (ll) { setTexto(''); onCoordenadas(ll) }
  }

  return (
    <div className="aviso-elegir" role="status">
      {modo === 'edificio' && <>Toque el <b>edificio</b> de {sigla ?? 'la unidad'} · <button className="enlace" onClick={onCancelar}>cancelar</button></>}
      {modo === 'marcar' && <>
        Toque el mapa donde está la <b>puerta</b>{sigla ? <> de <b>{sigla}</b></> : ' del lugar'}
        {' '}· <button className="enlace" onClick={onGps}>usar mi GPS</button> · <button className="enlace" onClick={onCancelar}>cancelar</button>
        <form className="aviso-coord" onSubmit={(e) => { e.preventDefault(); ir() }}>
          <input
            className={`campo mono ${mal ? 'invalido' : ''}`} value={texto} aria-label="Pegar coordenadas"
            onChange={(e) => { setTexto(e.target.value); setMal(false) }}
            placeholder="o pegue coordenadas: -17.776, -63.1925"
          />
          <button className="sec" type="submit" disabled={!texto.trim()}>Ir</button>
        </form>
        {mal && <div className="aviso-error">No reconozco esas coordenadas (deben estar en Bolivia).</div>}
      </>}
      {(modo === 'origen' || modo === 'destino') && <>Toque el mapa para elegir el {modo === 'origen' ? 'punto de partida (A)' : 'destino (B)'} · <button className="enlace" onClick={onCancelar}>cancelar</button></>}
    </div>
  )
}

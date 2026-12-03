// Indicación arriba del mapa cuando se espera que el usuario toque un punto.
import type { ModoMapa } from '../lib/tipos'

interface Props {
  modo: ModoMapa
  sigla: string | null
  onGps: () => void
  onCancelar: () => void
}

export default function AvisoModo({ modo, sigla, onGps, onCancelar }: Props) {
  if (!modo) return null
  return (
    <div className="aviso-elegir" role="status">
      {modo === 'edificio' && <>Toque el <b>edificio</b> de {sigla ?? 'la unidad'} · <button className="enlace" onClick={onCancelar}>cancelar</button></>}
      {modo === 'marcar' && <>
        Toque el mapa donde está la <b>puerta</b>{sigla ? <> de <b>{sigla}</b></> : ' del lugar'}
        {' '}· <button className="enlace" onClick={onGps}>usar mi GPS</button> · <button className="enlace" onClick={onCancelar}>cancelar</button>
      </>}
      {(modo === 'origen' || modo === 'destino') && <>Toque el mapa para elegir el {modo === 'origen' ? 'punto de partida (A)' : 'destino (B)'} · <button className="enlace" onClick={onCancelar}>cancelar</button></>}
    </div>
  )
}

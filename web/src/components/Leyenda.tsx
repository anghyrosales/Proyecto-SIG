import { useMemo, useState } from 'react'
import { GRUPO_ID } from '../config'
import { EMOJI_PUNTO } from '../lib/iconos'
import type { Capas } from '../lib/tipos'

/* -------------------------------------------------------------------------- */
/* Leyenda (sale de v_leyenda: cada categoría, un color)                       */
/* -------------------------------------------------------------------------- */
const CAPAS_LEY: Record<string, string> = { ambiente: 'Ambientes', punto_interes: 'Puntos de interés', area: 'Áreas', via: 'Vías' }

export default function Leyenda({ capas }: { capas: Capas }) {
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

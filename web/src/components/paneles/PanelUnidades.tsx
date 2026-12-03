import { useMemo, useState } from 'react'
import { GRUPO_ID } from '../../config'
import { pisoCorto } from '../../lib/formato'
import { normalizar } from '../../lib/geo'
import { edificioEsDe, indice, raizDe } from '../../lib/organigrama'
import { centroAnillo, type Base } from '../../lib/osm'
import type { Capas, FeatureAmbiente, LonLat, Seleccion } from '../../lib/tipos'

/* -------------------------------------------------------------------------- */
/* DTIC y facultades → sus CPD y salas de cómputo                            */
/* -------------------------------------------------------------------------- */
export default function PanelUnidades(p: {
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
                        <small>{f.properties.edificio ?? f.properties.sede} {pisoCorto(f.properties.piso)}</small>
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

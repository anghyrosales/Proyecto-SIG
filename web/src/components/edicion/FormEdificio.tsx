// Formulario de un edificio: corregir uno de la base o guardar uno del mapa base (OSM/QGIS).
import type { Feature, Polygon } from 'geojson'
import { useState } from 'react'
import { GRUPO_ID } from '../../config'
import { aLista, codigoValido } from '../../lib/codigos'
import { edificioEsDe } from '../../lib/organigrama'
import { sedesDe } from '../../lib/sedes'
import type { PropOsmEdificio } from '../../lib/osm'
import type { Capas, PropEdificio } from '../../lib/tipos'
import { guardarEdificio } from '../../servicios/edicion'

export default function FormEdificio(p: {
  capas: Capas
  inicial: PropEdificio | null
  osm: Feature<Polygon, PropOsmEdificio> | null
  unidadInicial?: string | null
  onGuardado: (codigo: string) => void
  onCancelar: () => void
}) {
  const ini = p.inicial
  const o = p.osm?.properties
  const facultades = p.capas.unidades.filter((u) => u.tipo === 'facultad')
  // Unidades que pueden "ocupar" un edificio: las de primer nivel (DTIC…) y las facultades.
  const facs = [...p.capas.unidades.filter((u) => u.tipo !== 'facultad' && !u.padre), ...facultades]
  const num = o?.nombre?.match(/m[oó]dulo\s*(\d+)/i)?.[1]
  const facInicial = p.unidadInicial
    ?? (ini ? facs.find((f) => edificioEsDe(ini, f, facultades))?.codigo ?? '' : o?.facultad ?? '')

  const [codigo, setCodigo] = useState(ini?.codigo ?? (num ? `M${num}` : ''))
  const [nombre, setNombre] = useState(ini?.nombre ?? (num ? `Módulo ${num}` : o?.nombre ?? ''))
  const [fac, setFac] = useState(facInicial)
  const [pisos, setPisos] = useState(ini?.pisos ?? o?.pisos ?? 2)
  const [ascensor, setAscensor] = useState(ini?.ascensor ?? false)
  const [uso, setUso] = useState(ini?.uso ?? 'academico')
  const [sede, setSede] = useState(ini?.sede ?? 'CAMPUS')
  const [otrosNombres, setOtrosNombres] = useState(
    (ini?.alias ?? [o?.nombre && o.nombre !== nombre ? o.nombre : null]).filter((a) => a && !facs.some((f) => f.sigla === a || f.codigo === a || f.nombre === a)).join('; '),
  )
  const [descripcion, setDescripcion] = useState(ini?.descripcion ?? '')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function guardar() {
    setError('')
    if (!codigoValido(codigo)) return setError('El código va en MAYÚSCULAS, números y guiones (ej. M236).')
    const f = facs.find((x) => x.codigo === fac)
    // La facultad se guarda en los alias (sigla y nombre): así la reconoce la búsqueda y la etiqueta del mapa.
    const alias = [...new Set([f?.sigla ?? f?.codigo, f?.nombre, ...aLista(otrosNombres)].filter(Boolean) as string[])]
    setGuardando(true)
    try {
      const cod = await guardarEdificio({
        codigo, codigo_original: ini?.codigo ?? null, nombre, alias, sede, uso, pisos: Math.max(1, pisos), ascensor,
        descripcion, geom: p.osm?.geometry ?? null, grupo_id: ini?.grupo_id ?? GRUPO_ID,
      })
      p.onGuardado(cod)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <article className="editor">
      <header>
        <div>
          <small>{ini ? 'Editar edificio' : 'Guardar edificio en mi base'}</small>
          <h2>{nombre || 'Edificio'}</h2>
        </div>
        <button className="cerrar" onClick={p.onCancelar} aria-label="Cerrar">×</button>
      </header>
      {p.osm && <p className="ayuda">Se guarda con el polígono real del mapa base ({o?.area_m2.toLocaleString('es-BO')} m²). Después reemplaza al edificio del mapa base.</p>}
      <div className="fila2">
        <label className="etq">Código<input className="campo mono" value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} placeholder="M236" /></label>
        <label className="etq">Plantas<input className="campo" type="number" min={1} max={30} value={pisos} onChange={(e) => setPisos(Number(e.target.value))} /></label>
      </div>
      <label className="etq">Nombre<input className="campo" value={nombre} onChange={(e) => setNombre(e.target.value)} /></label>
      <label className="etq">Unidad que lo ocupa
        <select className="campo" value={fac} onChange={(e) => setFac(e.target.value)}>
          <option value="">— Ninguna —</option>
          <optgroup label="Direcciones y otras unidades">
            {facs.filter((x) => x.tipo !== 'facultad').map((x) => <option key={x.codigo} value={x.codigo}>{x.sigla ?? x.codigo} · {x.nombre}</option>)}
          </optgroup>
          <optgroup label="Facultades">
            {facs.filter((x) => x.tipo === 'facultad').map((x) => <option key={x.codigo} value={x.codigo}>{x.sigla ?? x.codigo} · {x.nombre.replace(/^Facultad (de )?/, '')}</option>)}
          </optgroup>
        </select>
      </label>
      <div className="fila2">
        <label className="etq">Uso
          <select className="campo" value={uso} onChange={(e) => setUso(e.target.value)}>
            {['academico', 'administrativo', 'servicios', 'deportivo', 'mixto'].map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
        <label className="etq">Sede
          <select className="campo" value={sede} onChange={(e) => setSede(e.target.value)}>
            {sedesDe(p.capas).map((x) => <option key={x.codigo} value={x.codigo}>{x.codigo}{x.municipio && x.tipo === 'sede_provincial' ? ` · ${x.municipio}` : ''}</option>)}
          </select>
        </label>
      </div>
      <label className="etq">Otros nombres (separados por ;)<input className="campo" value={otrosNombres} onChange={(e) => setOtrosNombres(e.target.value)} placeholder="Edificio de Sistemas; Módulo nuevo" /></label>
      <label className="etq">Descripción<textarea className="campo" rows={2} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} /></label>
      <label className="check"><input type="checkbox" checked={ascensor} onChange={(e) => setAscensor(e.target.checked)} /> Tiene ascensor</label>
      {error && <p className="alerta">{error}</p>}
      <div className="fila2">
        <button className="principal" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : '💾 Guardar'}</button>
        <button className="sec" onClick={p.onCancelar}>Cancelar</button>
      </div>
    </article>
  )
}

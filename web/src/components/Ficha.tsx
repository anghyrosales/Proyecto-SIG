import { useState, type ReactNode } from 'react'
import { GRUPO_ID, urlFoto } from '../lib/api'
import { centroAnillo, type Base } from '../lib/osm'
import type { Feature, Polygon } from 'geojson'
import type { PropOsmEdificio } from '../lib/osm'
import type { Capas, LonLat, Seleccion } from '../lib/tipos'
import { EMOJI_PUNTO } from './Mapa'

interface Props {
  capas: Capas
  base: Base | null
  sesion: boolean
  onEditarAmbiente: (codigo: string) => void
  onEditarEdificio: (codigo: string) => void
  onGuardarOsm: (osmId: string) => void
  sel: Seleccion
  onCerrar: () => void
  onComoLlegar: (destino: LonLat, nombre: string) => void
  onCentrar: (p: LonLat) => void
}

const piso = (p: number | null) => (p == null ? null : p === 0 ? 'Planta baja' : p < 0 ? `Sótano ${-p}` : `Piso ${p}`)
const sn = (b: boolean | null) => (b == null ? null : b ? 'Sí' : 'No')

function Fila({ k, v }: { k: string; v: ReactNode }) {
  if (v == null || v === '' || (Array.isArray(v) && v.length === 0)) return null
  return (
    <>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </>
  )
}

export default function Ficha({ capas, base, sesion, onEditarAmbiente, onEditarEdificio, onGuardarOsm, sel, onCerrar, onComoLlegar, onCentrar }: Props) {
  let titulo = ''
  let subtitulo = ''
  let color = '#64748B'
  let foto: string | null = null
  let pos: LonLat | null = null
  let cuerpo: ReactNode = null
  let extra: ReactNode = null

  if (sel.capa === 'ambiente') {
    const f = capas.ambientes.features.find((x) => x.properties.codigo === sel.codigo)
    if (!f) return null
    const a = f.properties
    const u = capas.unidades.find((x) => x.codigo === a.unidad)
    titulo = a.nombre
    subtitulo = a.tipo_nombre
    color = a.color
    foto = urlFoto(a.foto)
    pos = f.geometry.coordinates as LonLat
    cuerpo = (
      <dl>
        <Fila k="Unidad" v={u ? `${u.nombre}${u.sigla ? ` (${u.sigla})` : ''}` : a.unidad_nombre} />
        <Fila k={u?.cargo_responsable ?? 'Responsable'} v={u?.responsable} />
        <Fila k="Encargado" v={a.encargado} />
        <Fila k="Edificio" v={a.edificio ? `${a.edificio} · ${a.edificio_nombre}` : null} />
        <Fila k="Piso" v={piso(a.piso)} />
        <Fila k="Cómo encontrarla" v={a.referencia} />
        <Fila k="Horario" v={a.horario} />
        <Fila k="Teléfono" v={a.telefono} />
        <Fila k="Servicios" v={a.servicios.length ? <ul>{a.servicios.map((s) => <li key={s}>{s}</li>)}</ul> : null} />
        <Fila k="Qué hace" v={a.descripcion ?? u?.descripcion} />
        <Fila k="Correo" v={u?.correo} />
        <Fila k="Llegada sin escaleras" v={a.llegada_sin_escaleras == null ? 'Sin dato' : sn(a.llegada_sin_escaleras)} />
        <Fila k="Sede" v={a.sede} />
        <Fila k="Código" v={<code>{a.codigo}</code>} />
        <Fila k="Verificado en campo" v={a.verificado_en ?? 'Pendiente'} />
        <Fila k="Levantado por" v={a.grupo_id ? `Grupo ${a.grupo_id}` : null} />
      </dl>
    )
    if (sesion) extra = <button className="sec corregir" onClick={() => onEditarAmbiente(a.codigo)}>✏️ Editar, mover o borrar</button>
  } else if (sel.capa === 'edificio') {
    const f = capas.edificios.features.find((x) => x.properties.codigo === sel.codigo)
    if (!f) return null
    const e = f.properties
    const dentro = capas.ambientes.features.filter((a) => a.properties.edificio === e.codigo)
    titulo = e.nombre
    subtitulo = `Edificio ${e.codigo}`
    color = '#1F6FEB'
    foto = urlFoto(e.foto)
    pos = [e.lon, e.lat]
    cuerpo = (
      <dl>
        <Fila k="Uso" v={e.uso} />
        <Fila k="Plantas" v={e.pisos} />
        <Fila k="Ascensor" v={sn(e.ascensor)} />
        <Fila k="Superficie" v={e.area_m2 != null ? `${e.area_m2.toLocaleString('es-BO')} m²` : null} />
        <Fila k="También conocido como" v={e.alias.join(', ')} />
        <Fila k="Descripción" v={e.descripcion} />
        <Fila k="Sede" v={e.sede} />
        <Fila k="Código" v={<code>{e.codigo}</code>} />
        <Fila k={`Ambientes (${dentro.length})`} v={dentro.length ? (
          <ul>{dentro.map((a) => <li key={a.properties.codigo}>{a.properties.nombre} · {piso(a.properties.piso)}</li>)}</ul>
        ) : null} />
      </dl>
    )
    if (sesion) extra = <button className="sec corregir" onClick={() => onEditarEdificio(e.codigo)}>✏️ Editar edificio</button>
  } else if (sel.capa === 'punto_interes') {
    const f = capas.puntos.features.find((x) => x.properties.codigo === sel.codigo)
    if (!f) return null
    const p = f.properties
    titulo = `${EMOJI_PUNTO[p.tipo] ?? ''} ${p.nombre}`
    subtitulo = p.tipo_nombre
    color = p.color
    pos = f.geometry.coordinates as LonLat
    const vencido = p.extintor_vence ? new Date(p.extintor_vence) < new Date() : false
    cuerpo = (
      <dl>
        <Fila k="Edificio" v={p.edificio} />
        <Fila k="Piso" v={piso(p.piso)} />
        <Fila k="Adaptado (accesible)" v={sn(p.accesible)} />
        <Fila k="Llegada sin escaleras" v={sn(p.llegada_sin_escaleras)} />
        <Fila k="Agente" v={p.extintor_agente} />
        <Fila k="Capacidad" v={p.extintor_kg ? `${p.extintor_kg} kg` : null} />
        <Fila k="Vence" v={p.extintor_vence ? <span className={vencido ? 'alerta' : ''}>{p.extintor_vence}{vencido ? ' · VENCIDO' : ''}</span> : null} />
        <Fila k="Nota" v={p.nota} />
        <Fila k="Código" v={<code>{p.codigo}</code>} />
      </dl>
    )
  } else if (sel.capa === 'area') {
    const f = capas.areas.features.find((x) => x.properties.codigo === sel.codigo)
    if (!f) return null
    const a = f.properties
    titulo = a.nombre
    subtitulo = a.tipo_nombre
    color = a.color
    cuerpo = (
      <dl>
        <Fila k="Superficie" v={a.area_m2 != null ? `${a.area_m2.toLocaleString('es-BO')} m²` : null} />
        <Fila k="Material" v={a.material?.replace('_', ' ')} />
        <Fila k="Capacidad" v={a.capacidad} />
        <Fila k="Acceso" v={a.acceso} />
        <Fila k="Nota" v={a.nota} />
        <Fila k="Código" v={<code>{a.codigo}</code>} />
      </dl>
    )
  } else if (sel.capa === 'via') {
    const f = capas.vias.features.find((x) => x.properties.codigo === sel.codigo)
    if (!f) return null
    const v = f.properties
    titulo = v.nombre ?? v.tipo_nombre
    subtitulo = v.tipo_nombre
    color = v.color
    cuerpo = (
      <dl>
        <Fila k="Longitud" v={`${v.longitud_m} m`} />
        <Fila k="Superficie" v={v.superficie} />
        <Fila k="Techado" v={sn(v.techado)} />
        <Fila k="Apta silla de ruedas" v={sn(v.accesible)} />
        <Fila k="Código" v={<code>{v.codigo}</code>} />
      </dl>
    )
  } else if (sel.capa === 'osm_edificio') {
    const f = base?.edificios.features.find((x) => x.properties.osm_id === sel.codigo)
    if (!f) return null
    const e = f.properties
    const fac = e.facultad ? capas.unidades.find((u) => u.codigo === e.facultad) : null
    const dentro = capas.ambientes.features.filter((a) => a.properties.edificio && e.nombre && a.properties.edificio_nombre === e.nombre)
    titulo = e.nombre ?? 'Edificio sin nombre'
    subtitulo = base?.fuente === 'qgis' ? 'Edificio · capa de QGIS' : 'Edificio · OpenStreetMap'
    color = fac ? '#4c6ef5' : '#5c677d'
    pos = centroAnillo(f.geometry.coordinates[0])
    cuerpo = (
      <dl>
        <Fila k="Facultad (propuesta)" v={fac ? <>{fac.nombre} <em className="nota">· según el nombre del edificio, verificar en campo</em></> : null} />
        <Fila k="Superficie (huella)" v={`${e.area_m2.toLocaleString('es-BO')} m²`} />
        <Fila k="Altura en el mapa" v={`${e.pisos} planta(s) · ${Math.round(e.altura)} m`} />
        <Fila k="Oficinas cargadas" v={dentro.length ? <ul>{dentro.map((a) => <li key={a.properties.codigo}>{a.properties.nombre}</li>)}</ul> : null} />
        <Fila k="Id en el mapa base" v={<code>{e.osm_id}</code>} />
      </dl>
    )
    extra = sesion
      ? <button className="sec corregir" onClick={() => onGuardarOsm(e.osm_id)}>💾 Corregir nombre o facultad y guardar en mi base</button>
      : <GuardarEdificio key={e.osm_id} f={f} capas={capas} />
  } else if (sel.capa === 'osm_area') {
    const f = base?.areas.features.find((x) => x.properties.osm_id === sel.codigo)
    if (!f) return null
    const a = f.properties
    const nombres = { cancha: 'Cancha / campo deportivo', verde: 'Área verde / jardín', agua: 'Agua', parqueo: 'Parqueo', campus: 'Campus' }
    titulo = a.nombre ?? nombres[a.clase]
    subtitulo = nombres[a.clase]
    color = a.clase === 'agua' ? '#22b8cf' : a.clase === 'parqueo' ? '#868e96' : '#2f9e44'
    cuerpo = (
      <dl>
        <Fila k="Superficie" v={`${a.area_m2.toLocaleString('es-BO')} m²`} />
        <Fila k="Fuente" v={base?.fuente === 'qgis' ? 'Capa de QGIS' : 'OpenStreetMap'} />
      </dl>
    )
  } else {
    const f = capas.sedes.features.find((x) => x.properties.codigo === sel.codigo)
    if (!f) return null
    const s = f.properties
    titulo = s.nombre
    subtitulo = `Sede ${s.codigo}`
    cuerpo = (
      <dl>
        <Fila k="Tipo" v={s.tipo.replace('_', ' ')} />
        <Fila k="Municipio" v={s.municipio} />
        <Fila k="Dirección" v={s.direccion} />
        <Fila k="Superficie" v={s.area_m2 != null ? `${(s.area_m2 / 10000).toFixed(2)} ha` : null} />
      </dl>
    )
  }

  return (
    <article className="ficha" style={{ borderTopColor: color }}>
      <header>
        <div>
          <small style={{ color }}>{subtitulo}</small>
          <h2>{titulo}</h2>
        </div>
        <button className="cerrar" onClick={onCerrar} aria-label="Cerrar">×</button>
      </header>
      {foto && <img src={foto} alt={titulo} className="foto" />}
      {cuerpo}
      {extra}
      {pos && (
        <div className="acciones">
          <button onClick={() => onComoLlegar(pos!, titulo)}>🧭 Cómo llegar</button>
          <button className="sec" onClick={() => onCentrar(pos!)}>Centrar</button>
        </div>
      )}
    </article>
  )
}

/**
 * Corrige un edificio del mapa base (nombre, código, facultad, pisos) y genera
 * el SQL para guardarlo en la tabla edificio de su base, con el polígono real.
 * Así la corrección queda guardada y la ven todos los que usan la app.
 */
function GuardarEdificio({ f, capas }: { f: Feature<Polygon, PropOsmEdificio>; capas: Capas }) {
  const e = f.properties
  const facs = capas.unidades.filter((u) => u.tipo === 'facultad')
  const num = e.nombre?.match(/m[oó]dulo\s*(\d+)/i)?.[1]
  const [abierto, setAbierto] = useState(false)
  const [codigo, setCodigo] = useState(num ? `M${num}` : '')
  const [nombre, setNombre] = useState(num ? `Módulo ${num}` : e.nombre ?? '')
  const [fac, setFac] = useState(e.facultad ?? '')
  const [pisos, setPisos] = useState(e.pisos)
  const [ascensor, setAscensor] = useState(false)
  const [uso, setUso] = useState('academico')
  const [sede, setSede] = useState('CAMPUS')
  const [copiado, setCopiado] = useState(false)

  const q = (t: string) => `'${t.replace(/'/g, "''")}'`
  const u = facs.find((x) => x.codigo === fac)
  const alias = [...new Set([u?.sigla ?? u?.codigo, u?.nombre, e.nombre && e.nombre !== nombre ? e.nombre : null].filter(Boolean) as string[])]
  const wkt = `POLYGON((${f.geometry.coordinates[0].map((c) => `${c[0].toFixed(7)} ${c[1].toFixed(7)}`).join(',')}))`
  const codigoOk = /^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(codigo)
  const sql = `insert into public.edificio (codigo, nombre, alias, sede_id, uso, pisos, ascensor, geom, grupo_id)
values (
  ${q(codigo)}, ${q(nombre)},
  array[${alias.map(q).join(', ')}]::text[],
  (select id from public.sede where codigo = ${q(sede)}),
  ${q(uso)}, ${Math.max(1, pisos)}, ${ascensor},
  ST_Multi(ST_MakeValid(ST_GeomFromText('${wkt}', 4326))),
  ${GRUPO_ID}
)
on conflict (codigo) do update set
  nombre = excluded.nombre, alias = excluded.alias, sede_id = excluded.sede_id, uso = excluded.uso,
  pisos = excluded.pisos, ascensor = excluded.ascensor, geom = excluded.geom;`

  if (!abierto) {
    return <button className="sec corregir" onClick={() => setAbierto(true)}>✏️ Corregir nombre o facultad y guardar en mi base</button>
  }
  return (
    <div className="corregir-caja">
      <p className="ayuda">Esto genera el SQL para guardar el edificio en su base (tabla <code>edificio</code>) con el polígono real. Péguelo en Supabase → SQL Editor → Run y recargue la página.</p>
      <div className="fila2">
        <label>Código<input className="campo" value={codigo} onChange={(x) => setCodigo(x.target.value.toUpperCase())} placeholder="M236" /></label>
        <label>Plantas<input className="campo" type="number" min={1} value={pisos} onChange={(x) => setPisos(Number(x.target.value))} /></label>
      </div>
      <label>Nombre<input className="campo" value={nombre} onChange={(x) => setNombre(x.target.value)} /></label>
      <label>Facultad que lo ocupa
        <select className="campo" value={fac} onChange={(x) => setFac(x.target.value)}>
          <option value="">— Ninguna / no es de una facultad —</option>
          {facs.map((x) => <option key={x.codigo} value={x.codigo}>{x.sigla ?? x.codigo} · {x.nombre.replace(/^Facultad (de )?/, '')}</option>)}
        </select>
      </label>
      <div className="fila2">
        <label>Uso
          <select className="campo" value={uso} onChange={(x) => setUso(x.target.value)}>
            {['academico', 'administrativo', 'servicios', 'deportivo', 'mixto'].map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
        <label>Sede
          <select className="campo" value={sede} onChange={(x) => setSede(x.target.value)}>
            {['CAMPUS', 'CU', 'VALLECITO', 'MUSEO'].map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
      </div>
      <label className="check"><input type="checkbox" checked={ascensor} onChange={(x) => setAscensor(x.target.checked)} /> Tiene ascensor</label>
      {!codigoOk && <p className="alerta">El código va en MAYÚSCULAS, números y guiones (ej. M236).</p>}
      <button className="principal" disabled={!codigoOk || !nombre} onClick={async () => {
        try { await navigator.clipboard.writeText(sql); setCopiado(true) } catch { setCopiado(false) }
      }}>{copiado ? '✓ SQL copiado' : '📋 Copiar SQL'}</button>
      <textarea className="campo sql" readOnly value={sql} rows={6} onFocus={(x) => x.target.select()} />
    </div>
  )
}

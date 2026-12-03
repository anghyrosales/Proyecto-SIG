// Ficha de información del objeto elegido en el mapa (lugar, edificio, punto,
// área, vía o sede), con los atajos para llegar y, con sesión, para editar.
import type { ReactNode } from 'react'
import { MODO_DEMO } from '../config'
import { pisoLargo as piso, siNo as sn } from '../lib/formato'
import { EMOJI_PUNTO } from '../lib/iconos'
import { centroAnillo, type Base } from '../lib/osm'
import type { Capas, LonLat, Seleccion } from '../lib/tipos'
import { urlFoto } from '../servicios/datos'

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
      ? <button className="sec corregir" onClick={() => onGuardarOsm(e.osm_id)}>💾 Corregir nombre o unidad y guardar en mi base</button>
      : !MODO_DEMO ? <p className="nota-caja">¿El nombre o la unidad están mal? Ingrese con 🔐 para corregirlo y guardarlo en la base.</p> : null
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


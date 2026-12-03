// Formularios de edición (solo con sesión iniciada): lugares (ambientes),
// edificios y unidades. Todo se guarda directo en Supabase.
import type { Feature, Polygon } from 'geojson'
import { useMemo, useState } from 'react'
import { GRUPO_ID } from '../lib/api'
import {
  aLista, borrarAmbiente, codigoValido, guardarAmbiente, guardarEdificio, guardarUnidad, iniciarSesion,
  limpiarCodigo,
} from '../lib/edicion'
import { dentroDe, distanciaAPoligono } from '../lib/geo'
import type { Base, PropOsmEdificio } from '../lib/osm'
import { edificioEsDe, indice, raizDe } from '../lib/organigrama'
import type { Capas, LonLat, PropAmbiente, PropEdificio } from '../lib/tipos'

/* -------------------------------------------------------------------------- */
/* Inicio de sesión                                                           */
/* -------------------------------------------------------------------------- */
export function ModalSesion({ onCerrar }: { onCerrar: () => void }) {
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)
  async function entrar(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setCargando(true)
    try {
      await iniciarSesion(correo, clave)
      onCerrar()
    } catch (x) {
      setError((x as Error).message)
    } finally {
      setCargando(false)
    }
  }
  return (
    <div className="apuntar" onClick={onCerrar}>
      <form className="apuntar-caja" onClick={(e) => e.stopPropagation()} onSubmit={entrar}>
        <header>
          <h2>🔐 Ingresar para editar</h2>
          <button type="button" className="cerrar" onClick={onCerrar} aria-label="Cerrar">×</button>
        </header>
        <p className="ayuda">Solo el equipo puede modificar datos. Las cuentas se crean en Supabase → Authentication → Users → Add user.</p>
        <label className="etq">Correo<input className="campo" type="email" autoComplete="username" value={correo} onChange={(e) => setCorreo(e.target.value)} required /></label>
        <label className="etq">Contraseña<input className="campo" type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} required /></label>
        {error && <p className="alerta">{error}</p>}
        <button className="principal" disabled={cargando}>{cargando ? 'Ingresando…' : 'Ingresar'}</button>
      </form>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Lugar (ambiente): oficina de la DTIC, CPD, sala de cómputo…                 */
/* -------------------------------------------------------------------------- */
const ABREV: Record<string, string> = { CPD: 'CPD', SALA_COMPUTO: 'SC', OFICINA: 'OF', SECRETARIA: 'SEC', LABORATORIO: 'LAB' }

export function FormAmbiente(p: {
  capas: Capas
  base: Base | null
  punto: LonLat
  inicial: PropAmbiente | null
  unidadInicial?: string | null
  onUsarGps: () => void
  onGuardado: (codigo: string, ll: LonLat) => void
  onBorrado: () => void
  onCancelar: () => void
}) {
  const ini = p.inicial
  const idx = useMemo(() => indice(p.capas.unidades), [p.capas])
  const tipos = p.capas.leyenda.filter((l) => l.capa === 'ambiente')

  // Unidades: primero las del grupo (DTIC y CPD), después el resto.
  const unidades = useMemo(() => {
    const propias = p.capas.unidades.filter((u) => u.grupo_id === GRUPO_ID)
    const otras = p.capas.unidades.filter((u) => u.grupo_id !== GRUPO_ID)
    return { propias, otras }
  }, [p.capas])

  // Edificio de la base que contiene el punto (o a menos de 10 m: tolerancia GPS del modelo).
  const edifDetectado = useMemo(() => {
    let mejor: { codigo: string; d: number } | null = null
    for (const e of p.capas.edificios.features) {
      const d = distanciaAPoligono(p.punto, e.geometry)
      if (d <= 10 && (!mejor || d < mejor.d)) mejor = { codigo: e.properties.codigo, d }
    }
    return mejor?.codigo ?? null
  }, [p.capas, p.punto])
  const edifBaseSinGuardar = useMemo(
    () => (edifDetectado ? null : p.base?.edificios.features.find((e) => dentroDe(p.punto, { type: 'MultiPolygon', coordinates: [e.geometry.coordinates] })) ?? null),
    [p.base, p.punto, edifDetectado],
  )

  const uIni = p.unidadInicial ? idx.get(p.unidadInicial) : undefined
  const [tipo, setTipo] = useState(ini?.tipo ?? (uIni && uIni.tipo !== 'centro' ? 'OFICINA' : 'CPD'))
  const [unidad, setUnidad] = useState(ini?.unidad ?? p.unidadInicial ?? '')
  const [edificio, setEdificio] = useState<string>(ini ? ini.edificio ?? '' : edifDetectado ?? '')
  const [sede, setSede] = useState(ini?.sede ?? 'CAMPUS')
  const [piso, setPiso] = useState<string>(ini?.piso != null ? String(ini.piso) : '0')
  const [nombre, setNombre] = useState(ini?.nombre ?? '')
  const [nombreTocado, setNombreTocado] = useState(!!ini)
  const [codigo, setCodigo] = useState(ini?.codigo ?? '')
  const [codigoTocado, setCodigoTocado] = useState(!!ini)
  const [referencia, setReferencia] = useState(ini?.referencia ?? '')
  const [encargado, setEncargado] = useState(ini?.encargado ?? '')
  const [telefono, setTelefono] = useState(ini?.telefono ?? '')
  const [horario, setHorario] = useState(ini?.horario ?? 'Lun–Vie 08:00–12:00 y 14:30–18:30')
  const [servicios, setServicios] = useState((ini?.servicios ?? []).join('; '))
  const [descripcion, setDescripcion] = useState(ini?.descripcion ?? '')
  const [verificado, setVerificado] = useState(!!ini?.verificado_en)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  // Al mover el punto a otro edificio, se actualiza el edificio sugerido.
  const [ultimoDetectado, setUltimoDetectado] = useState(edifDetectado)
  if (!ini && edifDetectado !== ultimoDetectado) {
    setUltimoDetectado(edifDetectado)
    setEdificio(edifDetectado ?? '')
  }

  // Sugerencias de nombre y código (hasta que el usuario los escriba a mano).
  const u = unidad ? idx.get(unidad) : undefined
  const raiz = raizDe(unidad || null, idx)
  const siglaFac = raiz && raiz.codigo !== u?.codigo ? raiz.sigla ?? raiz.codigo : null
  const nombreTipo = tipos.find((t) => t.codigo === tipo)?.nombre ?? tipo
  const codigosUsados = new Set(p.capas.ambientes.features.map((f) => f.properties.codigo).filter((c) => c !== ini?.codigo))
  const sugerencia = (() => {
    const prefijo = edificio || sede || 'CAMPUS'
    const siglaU = u ? limpiarCodigo(u.sigla ?? u.codigo) : ''
    // "DTIC-OF" en vez de "DTIC-DTIC" cuando el edificio ya se llama como la unidad
    const parte2 = tipo === 'OFICINA' && siglaU && !prefijo.split('-').includes(siglaU) ? siglaU : ABREV[tipo] ?? tipo.slice(0, 4)
    const partes = [prefijo, parte2]
    if (siglaFac && tipo !== 'OFICINA') partes.push(siglaFac)
    let c = limpiarCodigo(partes.join('-'))
    for (let n = 2; codigosUsados.has(c); n++) c = limpiarCodigo(`${partes.join('-')}-${n}`)
    return c
  })()
  const nombreSugerido = [tipo === 'CPD' ? 'CPD' : nombreTipo, siglaFac ?? (tipo === 'OFICINA' && u ? u.sigla ?? u.nombre : null)].filter(Boolean).join(' ')
  const codigoFinal = codigoTocado ? codigo : sugerencia
  const nombreFinal = nombreTocado ? nombre : nombreSugerido
  const pisosEdif = p.capas.edificios.features.find((e) => e.properties.codigo === edificio)?.properties.pisos ?? null

  async function guardar() {
    setError('')
    if (!codigoValido(codigoFinal)) return setError('El código va en MAYÚSCULAS, números y guiones (ej. M236-CPD).')
    if (!nombreFinal.trim()) return setError('Falta el nombre.')
    setGuardando(true)
    try {
      const cod = await guardarAmbiente({
        codigo: codigoFinal, codigo_original: ini?.codigo ?? null, nombre: nombreFinal, tipo,
        unidad: unidad || null, edificio: edificio || null, sede: edificio ? null : sede,
        piso: piso === '' ? null : Number(piso), referencia, encargado, telefono, horario,
        servicios: aLista(servicios), alias: ini?.alias ?? [], descripcion,
        verificado_en: verificado ? (ini?.verificado_en ?? new Date().toISOString().slice(0, 10)) : null,
        lon: p.punto[0], lat: p.punto[1], grupo_id: ini?.grupo_id ?? GRUPO_ID,
      })
      p.onGuardado(cod, p.punto)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setGuardando(false)
    }
  }

  async function borrar() {
    if (!ini) return
    if (!window.confirm(`¿Borrar "${ini.nombre}" (${ini.codigo})? No se puede deshacer.`)) return
    setGuardando(true)
    try {
      await borrarAmbiente(ini.codigo)
      p.onBorrado()
    } catch (e) {
      setError((e as Error).message)
      setGuardando(false)
    }
  }

  return (
    <article className="editor">
      <header>
        <div>
          <small>{ini ? 'Editar lugar' : 'Nuevo lugar'}</small>
          <h2>{nombreFinal || 'Sin nombre'}</h2>
        </div>
        <button className="cerrar" onClick={p.onCancelar} aria-label="Cerrar">×</button>
      </header>
      <p className="coord">📍 {p.punto[1].toFixed(6)}, {p.punto[0].toFixed(6)} · <button className="enlace" onClick={p.onUsarGps}>usar mi GPS</button></p>
      <p className="ayuda">Arrastre el marcador ✚ del mapa hasta la puerta del lugar.</p>

      <div className="fila2">
        <label className="etq">Tipo
          <select className="campo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {tipos.map((t) => <option key={t.codigo} value={t.codigo}>{t.nombre}</option>)}
          </select>
        </label>
        <label className="etq">Piso
          <select className="campo" value={piso} onChange={(e) => setPiso(e.target.value)}>
            <option value="">Sin dato</option>
            <option value="-1">Sótano</option>
            {Array.from({ length: Math.max(1, pisosEdif ?? 6) }, (_, i) => <option key={i} value={i}>{i === 0 ? 'Planta baja' : `Piso ${i}`}</option>)}
          </select>
        </label>
      </div>
      <label className="etq">Unidad (de quién es)
        <select className="campo" value={unidad} onChange={(e) => setUnidad(e.target.value)}>
          <option value="">— Ninguna —</option>
          <optgroup label={`Grupo ${GRUPO_ID}`}>
            {unidades.propias.map((x) => <option key={x.codigo} value={x.codigo}>{x.nombre}</option>)}
          </optgroup>
          <optgroup label="Otras unidades">
            {unidades.otras.map((x) => <option key={x.codigo} value={x.codigo}>{x.nombre}</option>)}
          </optgroup>
        </select>
      </label>
      <div className="fila2">
        <label className="etq">Edificio
          <select className="campo" value={edificio} onChange={(e) => setEdificio(e.target.value)}>
            <option value="">— Al aire libre / sin edificio —</option>
            {p.capas.edificios.features.map((e) => <option key={e.properties.codigo} value={e.properties.codigo}>{e.properties.codigo} · {e.properties.nombre}</option>)}
          </select>
        </label>
        {!edificio && (
          <label className="etq">Sede
            <select className="campo" value={sede} onChange={(e) => setSede(e.target.value)}>
              {['CAMPUS', 'CU', 'VALLECITO', 'MUSEO'].map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
        )}
      </div>
      {edifBaseSinGuardar && (
        <p className="nota-caja">El punto está dentro de <b>{edifBaseSinGuardar.properties.nombre ?? 'un edificio del mapa base'}</b>, que todavía no está en su base. Si quiere vincularlo, cierre este formulario, haga clic en ese edificio y use <b>“Guardar en mi base”</b>. Si no, se guarda con la sede.</p>
      )}
      <label className="etq">Nombre
        <input className="campo" value={nombreFinal} onChange={(e) => { setNombre(e.target.value); setNombreTocado(true) }} placeholder="CPD FICCT" />
      </label>
      <label className="etq">Código
        <input className="campo mono" value={codigoFinal} onChange={(e) => { setCodigo(e.target.value.toUpperCase()); setCodigoTocado(true) }} />
      </label>
      <label className="etq">Cómo encontrarlo
        <input className="campo" value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="Planta baja, al fondo del pasillo" />
      </label>
      <div className="fila2">
        <label className="etq">Encargado<input className="campo" value={encargado} onChange={(e) => setEncargado(e.target.value)} /></label>
        <label className="etq">Teléfono<input className="campo" value={telefono} onChange={(e) => setTelefono(e.target.value)} /></label>
      </div>
      <label className="etq">Horario<input className="campo" value={horario} onChange={(e) => setHorario(e.target.value)} /></label>
      <label className="etq">Servicios (separados por ;)
        <input className="campo" value={servicios} onChange={(e) => setServicios(e.target.value)} placeholder="Soporte técnico; Préstamo de laboratorio" />
      </label>
      <label className="etq">Descripción<textarea className="campo" rows={2} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} /></label>
      <label className="check"><input type="checkbox" checked={verificado} onChange={(e) => setVerificado(e.target.checked)} /> Verificado en campo (estuve en el lugar)</label>

      {error && <p className="alerta">{error}</p>}
      <div className="fila2">
        <button className="principal" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : '💾 Guardar'}</button>
        {ini ? <button className="sec peligro" onClick={borrar} disabled={guardando}>🗑️ Borrar</button>
          : <button className="sec" onClick={p.onCancelar}>Cancelar</button>}
      </div>
    </article>
  )
}

/* -------------------------------------------------------------------------- */
/* Edificio: corregir uno de la base o guardar uno del mapa base (OSM/QGIS)     */
/* -------------------------------------------------------------------------- */
export function FormEdificio(p: {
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
            {['CAMPUS', 'CU', 'VALLECITO', 'MUSEO'].map((x) => <option key={x}>{x}</option>)}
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

/* -------------------------------------------------------------------------- */
/* Unidad: nombre, sigla y responsable de una facultad, un CPD o la DTIC        */
/* -------------------------------------------------------------------------- */
export function FormUnidad(p: {
  capas: Capas
  codigo: string
  onGuardado: () => void
  onCancelar: () => void
  onUbicar: () => void
  onMarcar: () => void
  onElegirEdificio: () => void
  onMoverLugar: (codigo: string) => void
}) {
  const u = p.capas.unidades.find((x) => x.codigo === p.codigo)
  const [nombre, setNombre] = useState(u?.nombre ?? '')
  const [sigla, setSigla] = useState(u?.sigla ?? '')
  const [responsable, setResponsable] = useState(u?.responsable ?? '')
  const [cargo, setCargo] = useState(u?.cargo_responsable ?? '')
  const [correo, setCorreo] = useState(u?.correo ?? '')
  const [web, setWeb] = useState(u?.web ?? '')
  const [alias, setAlias] = useState((u?.alias ?? []).join('; '))
  const [servicios, setServicios] = useState((u?.servicios ?? []).join('; '))
  const [descripcion, setDescripcion] = useState(u?.descripcion ?? '')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  if (!u) return null

  async function guardar() {
    setError('')
    setGuardando(true)
    try {
      await guardarUnidad({
        codigo: p.codigo, nombre, sigla, alias: aLista(alias), responsable, cargo_responsable: cargo,
        descripcion, servicios: aLista(servicios), correo, web,
      })
      p.onGuardado()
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
          <small>Editar unidad · <code>{u.codigo}</code></small>
          <h2>{nombre}</h2>
        </div>
        <button className="cerrar" onClick={p.onCancelar} aria-label="Cerrar">×</button>
      </header>
      <UbicacionUnidad {...p} />
      <label className="etq">Nombre<input className="campo" value={nombre} onChange={(e) => setNombre(e.target.value)} /></label>
      <div className="fila2">
        <label className="etq">Sigla<input className="campo" value={sigla} onChange={(e) => setSigla(e.target.value)} /></label>
        <label className="etq">Cargo<input className="campo" value={cargo} onChange={(e) => setCargo(e.target.value)} placeholder="Decano(a)" /></label>
      </div>
      <label className="etq">Responsable<input className="campo" value={responsable} onChange={(e) => setResponsable(e.target.value)} /></label>
      <div className="fila2">
        <label className="etq">Correo<input className="campo" value={correo} onChange={(e) => setCorreo(e.target.value)} /></label>
        <label className="etq">Web<input className="campo" value={web} onChange={(e) => setWeb(e.target.value)} /></label>
      </div>
      <label className="etq">Otros nombres (;)<input className="campo" value={alias} onChange={(e) => setAlias(e.target.value)} /></label>
      <label className="etq">Servicios (;)<input className="campo" value={servicios} onChange={(e) => setServicios(e.target.value)} /></label>
      <label className="etq">Qué hace<textarea className="campo" rows={2} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} /></label>
      <p className="ayuda">El código ({u.codigo}) no se cambia aquí: es el que une los datos de los 22 grupos.</p>
      {error && <p className="alerta">{error}</p>}
      <div className="fila2">
        <button className="principal" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : '💾 Guardar'}</button>
        <button className="sec" onClick={p.onCancelar}>Cancelar</button>
      </div>
    </article>
  )
}

/** Dónde está la unidad: sus lugares (ambientes) y su edificio, con atajos para cambiarlos en el mapa. */
function UbicacionUnidad(p: {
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

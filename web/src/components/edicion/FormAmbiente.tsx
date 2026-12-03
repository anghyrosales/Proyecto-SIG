// Formulario de un lugar (ambiente): oficina de la DTIC, CPD, sala de cómputo…
import { useMemo, useState } from 'react'
import { GRUPO_ID } from '../../config'
import { aLista, codigoValido, limpiarCodigo } from '../../lib/codigos'
import { formatoCoordenadas, fueraDelCampus, leerCoordenadas } from '../../lib/coordenadas'
import { dentroDe, distanciaAPoligono } from '../../lib/geo'
import { indice, raizDe } from '../../lib/organigrama'
import type { Base } from '../../lib/osm'
import { sedeSugerida, sedesDe } from '../../lib/sedes'
import type { Capas, LonLat, PropAmbiente } from '../../lib/tipos'
import { borrarAmbiente, guardarAmbiente } from '../../servicios/edicion'

const ABREV: Record<string, string> = { CPD: 'CPD', SALA_COMPUTO: 'SC', OFICINA: 'OF', SECRETARIA: 'SEC', LABORATORIO: 'LAB' }

export default function FormAmbiente(p: {
  capas: Capas
  base: Base | null
  punto: LonLat
  inicial: PropAmbiente | null
  unidadInicial?: string | null
  onUsarGps: () => void
  onMoverPunto: (ll: LonLat) => void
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
  const [sede, setSede] = useState<string | null>(ini?.sede ?? null) // null = usar la sugerida
  const [coordTxt, setCoordTxt] = useState<string | null>(null)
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
  const sedes = sedesDe(p.capas)
  const fuera = fueraDelCampus(p.punto)
  const sedeFinal = sede ?? sedeSugerida(raiz?.codigo ?? null, fuera, sedes)
  const coordMal = coordTxt !== null && coordTxt.trim() !== '' && !leerCoordenadas(coordTxt)
  function pegarCoordenadas(t: string) {
    setCoordTxt(t)
    const ll = leerCoordenadas(t)
    if (ll) { p.onMoverPunto(ll); setCoordTxt(null) }
  }
  const siglaFac = raiz && raiz.codigo !== u?.codigo ? raiz.sigla ?? raiz.codigo : null
  const nombreTipo = tipos.find((t) => t.codigo === tipo)?.nombre ?? tipo
  const codigosUsados = new Set(p.capas.ambientes.features.map((f) => f.properties.codigo).filter((c) => c !== ini?.codigo))
  const sugerencia = (() => {
    const prefijo = edificio || sedeFinal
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
        unidad: unidad || null, edificio: edificio || null, sede: edificio ? null : sedeFinal,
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
            <select className="campo" value={sedeFinal} onChange={(e) => setSede(e.target.value)} aria-label="Sede">
              {sedes.map((x) => <option key={x.codigo} value={x.codigo}>{x.codigo}{x.municipio && x.tipo === 'sede_provincial' ? ` · ${x.municipio}` : ''}</option>)}
            </select>
          </label>
        )}
      </div>
      <label className="etq">Coordenadas (lat, lon) — puede pegar las de Google Maps
        <input
          className={`campo mono ${coordMal ? 'invalido' : ''}`} value={coordTxt ?? formatoCoordenadas(p.punto)}
          onChange={(e) => pegarCoordenadas(e.target.value)} onBlur={() => setCoordTxt(null)} aria-label="Coordenadas"
        />
      </label>
      {coordMal && <p className="alerta">No reconozco esas coordenadas. Ejemplo: -17.776, -63.1925</p>}
      {fuera && !edificio && (
        <p className="nota-caja">El punto está <b>fuera del campus</b> (sin mapa base). Revise que la sede sea la de provincia correcta{sedeFinal === 'CAMPUS' ? ' — ahora dice CAMPUS' : ''}.</p>
      )}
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

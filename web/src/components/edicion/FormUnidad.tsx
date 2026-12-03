// Formulario de una unidad (facultad, CPD, DTIC): nombre, sigla, responsable y su ubicación.
import { useState } from 'react'
import { aLista } from '../../lib/codigos'
import type { Capas } from '../../lib/tipos'
import { guardarUnidad } from '../../servicios/edicion'
import UbicacionUnidad from './UbicacionUnidad'

export default function FormUnidad(p: {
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

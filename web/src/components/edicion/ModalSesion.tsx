// Inicio de sesión del equipo (Supabase Auth). Las cuentas se crean en el panel de Supabase.
import { useState } from 'react'
import { iniciarSesion } from '../../servicios/edicion'

export default function ModalSesion({ onCerrar }: { onCerrar: () => void }) {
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
    <div className="modal" onClick={onCerrar}>
      <form className="modal-caja" onClick={(e) => e.stopPropagation()} onSubmit={entrar}>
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

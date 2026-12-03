// Sesión del equipo (Supabase Auth). Sin base conectada no hay sesión posible.
import { useEffect, useState } from 'react'
import { supabase } from '../config'
import { cerrarSesion } from '../servicios/edicion'

export function useSesion() {
  const [usuario, setUsuario] = useState<string | null>(null)
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setUsuario(data.session?.user.email ?? null))
    const { data } = supabase.auth.onAuthStateChange((_e, ses) => setUsuario(ses?.user.email ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  return { usuario, sesion: !!usuario, salir: cerrarSesion }
}

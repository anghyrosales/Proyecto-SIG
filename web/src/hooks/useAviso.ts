// Mensaje corto que aparece arriba del mapa y se va solo ("✓ Guardado…").
import { useCallback, useRef, useState } from 'react'

export function useAviso(duracionMs = 3500) {
  const [aviso, setAviso] = useState('')
  const timer = useRef<number | undefined>(undefined)
  const avisar = useCallback((texto: string) => {
    setAviso(texto)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setAviso(''), duracionMs)
  }, [duracionMs])
  return { aviso, avisar }
}

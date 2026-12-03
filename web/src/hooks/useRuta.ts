// Camino más corto entre un origen (A) y un destino (B).
import { useState } from 'react'
import type { Red } from '../lib/red'
import type { LonLat, ResultadoRuta } from '../lib/tipos'
import { ruta } from '../servicios/datos'

export function useRuta(red: Red | null) {
  const [origen, setOrigenLL] = useState<LonLat | null>(null)
  const [destino, setDestinoLL] = useState<LonLat | null>(null)
  const [destinoNombre, setDestinoNombre] = useState('')
  const [accesible, setAccesible] = useState(false)
  const [resultado, setResultado] = useState<ResultadoRuta | null>(null)
  const [cargando, setCargando] = useState(false)

  const setOrigen = (ll: LonLat | null) => { setOrigenLL(ll); setResultado(null) }
  const setDestino = (ll: LonLat | null, nombre = '') => { setDestinoLL(ll); setDestinoNombre(nombre); setResultado(null) }

  async function calcular() {
    if (!origen || !destino) return
    setCargando(true)
    try {
      setResultado(await ruta(origen, destino, accesible, red))
    } catch (e) {
      setResultado({ encontrada: false, motivo: String((e as Error).message ?? e) })
    } finally {
      setCargando(false)
    }
  }

  function limpiar() {
    setOrigenLL(null); setDestinoLL(null); setDestinoNombre(''); setResultado(null)
  }

  return { origen, setOrigen, destino, destinoNombre, setDestino, accesible, setAccesible, resultado, cargando, calcular, limpiar }
}

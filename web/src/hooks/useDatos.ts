// Datos de la app: capas del modelo común (Supabase o demo) y mapa base del campus.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { dentroDe } from '../lib/geo'
import { centroAnillo, type Base } from '../lib/osm'
import { redDeBase } from '../lib/red'
import type { Capas } from '../lib/tipos'
import { cargarCapas } from '../servicios/datos'
import { cargarBase } from '../servicios/mapaBase'

export type EstadoBase = 'cargando' | 'ok' | 'error'

export function useDatos() {
  const [capas, setCapas] = useState<Capas | null>(null)
  const [error, setError] = useState('')
  const [base, setBase] = useState<Base | null>(null)
  const [estadoBase, setEstadoBase] = useState<EstadoBase>('cargando')
  const [errorBase, setErrorBase] = useState('')

  useEffect(() => {
    cargarCapas().then(setCapas).catch((e) => setError(String(e.message ?? e)))
  }, [])

  const recargar = useCallback(async () => setCapas(await cargarCapas()), [])

  const facultades = useMemo(() => (capas?.unidades ?? []).filter((u) => u.tipo === 'facultad'), [capas])

  /** forzar = volver a descargar de OpenStreetMap aunque haya foto fija o caché. */
  const traerBase = useCallback((forzar = false) => {
    setEstadoBase('cargando')
    cargarBase(facultades, forzar)
      .then((b) => { setBase(b); setEstadoBase('ok') })
      .catch((e) => { setErrorBase(String(e.message ?? e)); setEstadoBase('error') })
  }, [facultades])

  // El mapa base se carga una vez que se conocen las facultades (para proponer sus edificios).
  const [baseIniciada, setBaseIniciada] = useState(false)
  useEffect(() => {
    if (capas && !baseIniciada) { setBaseIniciada(true); traerBase() }
  }, [capas, baseIniciada, traerBase])

  // Los edificios guardados en la base reemplazan a los del mapa base: se ocultan
  // los de OSM/QGIS cuyo centro cae dentro de uno de la base.
  const baseVisible = useMemo<Base | null>(() => {
    if (!base || !capas || capas.edificios.features.length === 0) return base
    const propios = capas.edificios.features
    return {
      ...base,
      edificios: {
        ...base.edificios,
        features: base.edificios.features.filter((e) => !propios.some((p) => dentroDe(centroAnillo(e.geometry.coordinates[0]), p.geometry))),
      },
    }
  }, [base, capas])

  const red = useMemo(() => (base ? redDeBase(base) : null), [base])

  return { capas, error, recargar, facultades, base, baseVisible, estadoBase, errorBase, traerBase, red }
}

// Buscador "¿Dónde queda…?": busca en la base (función buscar) y en los nombres
// de los edificios del mapa base, con una espera corta mientras se escribe.
import { useEffect, useState } from 'react'
import { normalizar } from '../lib/geo'
import { centroAnillo, type Base } from '../lib/osm'
import type { ResultadoBusqueda } from '../lib/tipos'
import { buscar } from '../servicios/datos'

export function useBusqueda(base: Base | null) {
  const [q, setQ] = useState('')
  const [resultados, setResultados] = useState<ResultadoBusqueda[] | null>(null)

  useEffect(() => {
    if (q.trim().length < 2) { setResultados(null); return }
    const t = setTimeout(() => {
      const n = normalizar(q.trim())
      const deBase: ResultadoBusqueda[] = (base?.edificios.features ?? [])
        .filter((e) => e.properties.nombre && normalizar(e.properties.nombre).includes(n))
        .slice(0, 15)
        .map((e) => {
          const [lon, lat] = centroAnillo(e.geometry.coordinates[0])
          return { capa: 'osm_edificio', codigo: e.properties.osm_id, nombre: e.properties.nombre!, detalle: 'Edificio · mapa base', sede: null, lon, lat }
        })
      buscar(q).then((r) => setResultados([...r, ...deBase])).catch(() => setResultados(deBase))
    }, 250)
    return () => clearTimeout(t)
  }, [q, base])

  return { q, setQ, resultados, limpiar: () => { setQ(''); setResultados(null) } }
}

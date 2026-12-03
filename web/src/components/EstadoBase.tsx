// Barra inferior con el origen del mapa base: capas de QGIS, foto fija del
// proyecto u OpenStreetMap (caché del navegador o recién descargado).
import { useState } from 'react'
import type { EstadoBase as Estado } from '../hooks/useDatos'
import type { Base } from '../lib/osm'
import { descargarComoArchivo, guardarFotoFija } from '../servicios/mapaBase'

const fecha = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('es-BO') : '')

export default function EstadoBase(p: { estado: Estado; error: string; base: Base | null; onActualizar: () => void; avisar: (t: string) => void }) {
  const { estado, base } = p
  const [guardando, setGuardando] = useState(false)

  async function guardarFoto() {
    if (!base) return
    setGuardando(true)
    try {
      const archivo = await guardarFotoFija(base)
      p.avisar(`✓ Mapa base guardado en ${archivo}. Súbalo con Git.`)
    } catch (e) {
      p.avisar(`⚠ ${(e as Error).message}`)
    } finally {
      setGuardando(false)
    }
  }

  const origen = base?.fuente === 'qgis' ? 'capas de QGIS'
    : base?.origen === 'foto' ? `foto fija de OpenStreetMap${base.descargado ? ` (${fecha(base.descargado)})` : ''}`
      : 'OpenStreetMap en vivo'
  // La foto fija solo se puede guardar con "npm run dev" y si no viene ya de un archivo.
  const puedeGuardar = import.meta.env.DEV && base?.fuente === 'osm' && base.origen !== 'foto'

  return (
    <div className={`estado-base ${estado}`}>
      {estado === 'cargando' && <>⏳ Cargando el mapa base del campus…</>}
      {estado === 'error' && <>⚠ {p.error} <button onClick={p.onActualizar}>Reintentar</button></>}
      {estado === 'ok' && base && (
        <>
          Mapa base: <b>{origen}</b>
          {' '}· {base.edificios.features.length} edificios · {base.vias.features.filter((v) => v.properties.peatonal).length} senderos
          {base.fuente === 'osm' && <>
            <button onClick={p.onActualizar} title="Volver a descargar de OpenStreetMap">↻</button>
            <button onClick={() => descargarComoArchivo(base)} title="Descargar como GeoJSON (para QGIS)">⬇</button>
          </>}
          {puedeGuardar && (
            <button className="destacado" onClick={guardarFoto} disabled={guardando} title="Guardar en web/public/datos/campus-base.json">
              {guardando ? 'Guardando…' : '📌 Guardar como foto fija'}
            </button>
          )}
        </>
      )}
    </div>
  )
}

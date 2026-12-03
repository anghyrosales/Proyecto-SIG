// Barra inferior con el origen del mapa base (QGIS, foto fija u OpenStreetMap).
import type { EstadoBase as Estado } from '../hooks/useDatos'
import type { Base } from '../lib/osm'
import { descargarComoArchivo } from '../servicios/mapaBase'

export default function EstadoBase(p: { estado: Estado; error: string; base: Base | null; onActualizar: () => void }) {
  const { estado, base } = p
  return (
    <div className={`estado-base ${estado}`}>
      {estado === 'cargando' && <>⏳ Cargando el mapa base del campus…</>}
      {estado === 'error' && <>⚠ {p.error} <button onClick={p.onActualizar}>Reintentar</button></>}
      {estado === 'ok' && base && (
        <>
          Mapa base: <b>{base.fuente === 'qgis' ? 'capas de QGIS' : 'OpenStreetMap'}</b>
          {' '}· {base.edificios.features.length} edificios · {base.vias.features.filter((v) => v.properties.peatonal).length} senderos
          {base.fuente === 'osm' && <>
            <button onClick={p.onActualizar} title="Volver a descargar de OpenStreetMap">↻</button>
            <button onClick={() => descargarComoArchivo(base)} title="Guardar como GeoJSON">⬇</button>
          </>}
        </>
      )}
    </div>
  )
}

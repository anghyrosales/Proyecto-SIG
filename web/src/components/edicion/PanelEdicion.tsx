// Muestra el formulario de edición que corresponda (lugar, edificio o unidad).
import type { Editor } from '../../hooks/useEdicion'
import type { Base } from '../../lib/osm'
import type { Capas, LonLat } from '../../lib/tipos'
import FormAmbiente from './FormAmbiente'
import FormEdificio from './FormEdificio'
import FormUnidad from './FormUnidad'

interface Props {
  capas: Capas
  base: Base | null
  editor: Editor
  borrador: LonLat | null
  unidadPendiente: string | null
  onUsarGps: () => void
  onMoverBorrador: (ll: LonLat) => void
  onCerrar: () => void
  onLugarGuardado: (codigo: string, ll: LonLat) => void
  onLugarBorrado: () => void
  onEdificioGuardado: (codigo: string) => void
  onUnidadGuardada: () => void
  onUbicarUnidad: (codigo: string) => void
  onMarcarLugar: (unidad: string) => void
  onElegirEdificio: (unidad: string) => void
  onEditarLugar: (codigo: string) => void
}

export default function PanelEdicion(p: Props) {
  const { capas, editor } = p
  if (editor.tipo === 'ambiente') {
    if (!p.borrador) {
      return <div className="toast">Obteniendo la ubicación del GPS… <button className="enlace" onClick={p.onCerrar}>cancelar</button></div>
    }
    const ini = editor.codigo ? capas.ambientes.features.find((f) => f.properties.codigo === editor.codigo)?.properties ?? null : null
    return (
      <FormAmbiente
        key={editor.codigo ?? 'nuevo'} capas={capas} base={p.base} punto={p.borrador} inicial={ini}
        unidadInicial={p.unidadPendiente} onUsarGps={p.onUsarGps} onMoverPunto={p.onMoverBorrador} onCancelar={p.onCerrar}
        onGuardado={p.onLugarGuardado} onBorrado={p.onLugarBorrado}
      />
    )
  }
  if (editor.tipo === 'edificio') {
    return (
      <FormEdificio
        key={editor.codigo ?? editor.osmId} capas={capas}
        inicial={editor.codigo ? capas.edificios.features.find((f) => f.properties.codigo === editor.codigo)?.properties ?? null : null}
        osm={editor.osmId ? p.base?.edificios.features.find((f) => f.properties.osm_id === editor.osmId) ?? null : null}
        unidadInicial={editor.unidad ?? null}
        onCancelar={p.onCerrar} onGuardado={p.onEdificioGuardado}
      />
    )
  }
  return (
    <FormUnidad
      key={editor.codigo} capas={capas} codigo={editor.codigo} onCancelar={p.onCerrar} onGuardado={p.onUnidadGuardada}
      onUbicar={() => p.onUbicarUnidad(editor.codigo)} onMarcar={() => p.onMarcarLugar(editor.codigo)}
      onElegirEdificio={() => p.onElegirEdificio(editor.codigo)} onMoverLugar={p.onEditarLugar}
    />
  )
}

// Estado de la edición (solo con sesión): qué formulario está abierto, el punto
// que se está marcando (marcador arrastrable) y las acciones sobre unidades.
import { useState } from 'react'
import { GRUPO_ID } from '../config'
import { distanciaAPoligono } from '../lib/geo'
import { edificioEsDe } from '../lib/organigrama'
import type { Base } from '../lib/osm'
import type { Capas, Foco, LonLat, ModoMapa, Seleccion, Unidad } from '../lib/tipos'
import { aliasConUnidad, edificioBaseEn, edificiosDe, ocupantes } from '../lib/unidades'
import { guardarEdificio } from '../servicios/edicion'

export type Editor =
  | { tipo: 'ambiente'; codigo: string | null }
  | { tipo: 'edificio'; codigo: string | null; osmId: string | null; unidad?: string | null }
  | { tipo: 'unidad'; codigo: string }

interface Deps {
  capas: Capas | null
  base: Base | null
  facultades: Unidad[]
  recargar: () => Promise<void>
  avisar: (t: string) => void
  modo: ModoMapa
  setModo: (m: ModoMapa) => void
  setSel: (s: Seleccion | null) => void
  setFoco: (f: Foco) => void
  alAbrirEnCelular: () => void
}

export function useEdicion(d: Deps) {
  const [editor, setEditor] = useState<Editor | null>(null)
  const [borrador, setBorrador] = useState<LonLat | null>(null)
  const [unidadPendiente, setUnidadPendiente] = useState<string | null>(null)

  function cerrar() {
    setEditor(null)
    setBorrador(null)
    setUnidadPendiente(null)
    if (d.modo === 'marcar' || d.modo === 'edificio') d.setModo(null)
  }

  function prepararModo(modo: 'marcar' | 'edificio', unidad: string | null) {
    setEditor(null); d.setSel(null); setBorrador(null)
    setUnidadPendiente(unidad)
    d.setModo(modo)
    d.alAbrirEnCelular()
  }
  const marcarLugar = (unidad: string | null = null) => prepararModo('marcar', unidad)
  const elegirEdificio = (unidad: string) => prepararModo('edificio', unidad)

  function editarLugar(codigo: string) {
    const f = d.capas?.ambientes.features.find((x) => x.properties.codigo === codigo)
    if (!f) return
    d.setSel(null)
    setBorrador(f.geometry.coordinates as LonLat)
    setEditor({ tipo: 'ambiente', codigo })
    d.setFoco({ lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], zoom: 19, n: Date.now() })
  }

  function usarGps() {
    navigator.geolocation?.getCurrentPosition(
      (pos) => {
        const ll: LonLat = [pos.coords.longitude, pos.coords.latitude]
        setBorrador(ll)
        d.setFoco({ lon: ll[0], lat: ll[1], zoom: 19, n: Date.now() })
        d.avisar(`GPS: precisión ±${Math.round(pos.coords.accuracy)} m. Ajuste el marcador si hace falta.`)
      },
      (e) => d.avisar(`No se pudo usar el GPS: ${e.message}`),
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }
  /** Mueve el punto que se está marcando a unas coordenadas escritas o pegadas. */
  function irAPunto(ll: LonLat) {
    setBorrador(ll)
    d.setFoco({ lon: ll[0], lat: ll[1], zoom: 18, n: Date.now() })
  }
  /** En modo "marcar": abre el formulario en las coordenadas pegadas (lugares fuera del campus). */
  function marcarEnCoordenadas(ll: LonLat) {
    irAPunto(ll)
    setEditor({ tipo: 'ambiente', codigo: null })
    d.setSel(null)
    d.setModo(null)
  }
  function marcarConGps() {
    usarGps()
    setEditor({ tipo: 'ambiente', codigo: null })
    d.setModo(null)
  }

  /** Vincula la unidad al edificio tocado. Si es del mapa base, primero se abre el formulario para guardarlo. */
  async function asignarEdificio(ll: LonLat, codigoUnidad: string) {
    const capas = d.capas
    if (!capas) return
    const u = capas.unidades.find((x) => x.codigo === codigoUnidad)
    if (!u) return
    const propio = capas.edificios.features
      .map((e) => ({ e, dist: distanciaAPoligono(ll, e.geometry) }))
      .filter((x) => x.dist <= 3).sort((a, b) => a.dist - b.dist)[0]?.e
    if (!propio) {
      const osm = edificioBaseEn(d.base, ll)
      if (osm) { setEditor({ tipo: 'edificio', codigo: null, osmId: osm.properties.osm_id, unidad: codigoUnidad }); return }
      d.avisar('Toque dentro de un edificio.')
      d.setModo('edificio')
      return
    }
    const actual = ocupantes(capas.unidades).find((x) => x.codigo !== u.codigo && edificioEsDe(propio.properties, x, d.facultades))
    if (actual && !window.confirm(`${propio.properties.nombre} está asignado a ${actual.sigla ?? actual.nombre}. ¿Cambiarlo a ${u.sigla ?? u.nombre}?`)) return
    const guardar = (e: typeof propio, alias: string[]) => guardarEdificio({
      codigo: e.properties.codigo, codigo_original: e.properties.codigo, nombre: e.properties.nombre, alias,
      sede: e.properties.sede, uso: e.properties.uso ?? 'academico', pisos: e.properties.pisos ?? 1,
      ascensor: e.properties.ascensor ?? false, descripcion: e.properties.descripcion ?? '', geom: null,
      grupo_id: e.properties.grupo_id ?? GRUPO_ID,
    })
    try {
      // Una dirección (DTIC) ocupa un edificio: al cambiarlo, se desvincula del anterior.
      // Una facultad puede tener varios: se agrega sin quitar los otros.
      if (u.tipo !== 'facultad') {
        for (const viejo of edificiosDe(capas, codigoUnidad, d.facultades)) {
          if (viejo.properties.codigo !== propio.properties.codigo) await guardar(viejo, aliasConUnidad(viejo.properties.alias, u, capas.unidades, true))
        }
      }
      await guardar(propio, aliasConUnidad(propio.properties.alias, u, capas.unidades))
      await d.recargar()
      d.setSel({ capa: 'edificio', codigo: propio.properties.codigo })
      d.avisar(`✓ ${u.sigla ?? u.nombre} ahora está en ${propio.properties.nombre}`)
    } catch (e) {
      d.avisar(`⚠ ${(e as Error).message}`)
    }
  }

  /** Clic en el mapa mientras se marca un lugar o se elige un edificio. Devuelve true si lo atendió. */
  function alTocarMapa(ll: LonLat): boolean {
    if (d.modo === 'edificio') {
      d.setModo(null)
      if (unidadPendiente) asignarEdificio(ll, unidadPendiente)
      return true
    }
    if (d.modo === 'marcar') {
      setBorrador(ll)
      setEditor({ tipo: 'ambiente', codigo: null })
      d.setSel(null)
      d.setModo(null)
      return true
    }
    return false
  }

  return {
    editor, setEditor, borrador, setBorrador, unidadPendiente, setUnidadPendiente,
    cerrar, marcarLugar, elegirEdificio, editarLugar, usarGps, marcarConGps, alTocarMapa, irAPunto, marcarEnCoordenadas,
  }
}

import { useEffect, useMemo, useState } from 'react'
import { GRUPO_ID } from '../../config'
import { pisoCorto } from '../../lib/formato'
import type { Base } from '../../lib/osm'
import type { Capas, LonLat, Seleccion } from '../../lib/tipos'
import { exportarShapefiles } from '../../servicios/exportar'
import { camposCambiados, ultimosCambios, type Cambio } from '../../servicios/historial'

/* -------------------------------------------------------------------------- */
/* Tabla de infraestructura (producto final del enunciado)                     */
/* -------------------------------------------------------------------------- */
type Vista = 'ambientes' | 'edificios' | 'areas' | 'resumen' | 'base' | 'cambios'
const ICONO_ACCION = { crear: '➕', modificar: '✏️', borrar: '🗑️' }

export default function PanelTabla(p: { capas: Capas; base: Base | null; sesion: boolean; onIr: (s: Seleccion, ll: LonLat) => void }) {
  const [vista, setVista] = useState<Vista>(p.capas.ambientes.features.length ? 'ambientes' : 'base')
  const [exportando, setExportando] = useState('')
  const [cambios, setCambios] = useState<Cambio[] | null>(null)
  const [errorCambios, setErrorCambios] = useState('')

  useEffect(() => {
    if (vista !== 'cambios' || !p.sesion) return
    ultimosCambios().then(setCambios).catch((e) => setErrorCambios((e as Error).message))
  }, [vista, p.sesion, p.capas])

  async function shapefiles() {
    setExportando('Generando…')
    try {
      const n = await exportarShapefiles(p.capas)
      setExportando(`✓ ${n.ambiente} lugares, ${n.edificio} edificios`)
    } catch (e) {
      setExportando(`⚠ ${(e as Error).message}`)
    }
  }

  function irA(tabla: Cambio['tabla'], codigo: string) {
    if (tabla === 'ambiente') {
      const f = p.capas.ambientes.features.find((x) => x.properties.codigo === codigo)
      if (f) p.onIr({ capa: 'ambiente', codigo }, f.geometry.coordinates as LonLat)
    } else if (tabla === 'edificio') {
      const e = p.capas.edificios.features.find((x) => x.properties.codigo === codigo)
      if (e) p.onIr({ capa: 'edificio', codigo }, [e.properties.lon, e.properties.lat])
    }
  }
  const c = p.capas

  const resumen = useMemo(() => {
    const porTipo = new Map<string, { n: number; color: string }>()
    for (const f of c.ambientes.features) {
      const k = f.properties.tipo_nombre
      porTipo.set(k, { n: (porTipo.get(k)?.n ?? 0) + 1, color: f.properties.color })
    }
    for (const f of c.puntos.features) {
      const k = f.properties.tipo_nombre
      porTipo.set(k, { n: (porTipo.get(k)?.n ?? 0) + 1, color: f.properties.color })
    }
    return {
      porTipo: [...porTipo.entries()].sort((a, b) => b[1].n - a[1].n),
      areaEdif: c.edificios.features.reduce((s, f) => s + (f.properties.area_m2 ?? 0), 0),
      areaAreas: c.areas.features.reduce((s, f) => s + (f.properties.area_m2 ?? 0), 0),
      longVias: c.vias.features.reduce((s, f) => s + (f.properties.longitud_m ?? 0), 0),
    }
  }, [c])

  function csv() {
    const filas: (string | number | null)[][] = [['codigo', 'nombre', 'tipo', 'unidad', 'edificio', 'piso', 'sede', 'lon', 'lat', 'grupo']]
    for (const f of c.ambientes.features) {
      const a = f.properties
      filas.push([a.codigo, a.nombre, a.tipo, a.unidad, a.edificio, a.piso, a.sede, f.geometry.coordinates[0], f.geometry.coordinates[1], a.grupo_id])
    }
    const txt = '﻿' + filas.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv' }))
    a.download = 'infraestructura-ambientes.csv'
    a.click()
  }

  const m2 = (n: number | null) => (n == null ? '—' : n.toLocaleString('es-BO', { maximumFractionDigits: 1 }))

  return (
    <section className="panel">
      <div className="segmentado">
        {(['ambientes', 'edificios', 'areas', 'resumen', 'base', ...(p.sesion ? ['cambios'] as const : [])] as const).map((v) => (
          <button key={v} className={vista === v ? 'on' : ''} onClick={() => setVista(v)}>{v === 'base' ? 'mapa base' : v}</button>
        ))}
      </div>
      <div className="tabla-wrap">
        {vista === 'ambientes' && (
          <table>
            <thead><tr><th>Código</th><th>Nombre</th><th>Tipo</th><th>Edif.</th><th>Piso</th></tr></thead>
            <tbody>
              {c.ambientes.features.map((f) => (
                <tr key={f.properties.codigo} className={f.properties.grupo_id === GRUPO_ID ? 'mio' : ''}
                  onClick={() => p.onIr({ capa: 'ambiente', codigo: f.properties.codigo }, f.geometry.coordinates as LonLat)}>
                  <td><code>{f.properties.codigo}</code></td><td>{f.properties.nombre}</td>
                  <td><i className="punto" style={{ background: f.properties.color }} />{f.properties.tipo_nombre}</td>
                  <td>{f.properties.edificio ?? '—'}</td><td>{pisoCorto(f.properties.piso)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {vista === 'edificios' && (
          <table>
            <thead><tr><th>Código</th><th>Nombre</th><th>Uso</th><th>Plantas</th><th>Área m²</th></tr></thead>
            <tbody>
              {c.edificios.features.map((f) => (
                <tr key={f.properties.codigo} onClick={() => p.onIr({ capa: 'edificio', codigo: f.properties.codigo }, [f.properties.lon, f.properties.lat])}>
                  <td><code>{f.properties.codigo}</code></td><td>{f.properties.nombre}</td><td>{f.properties.uso}</td>
                  <td>{f.properties.pisos}</td><td className="num">{m2(f.properties.area_m2)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={4}>Total construido (huella)</td><td className="num">{m2(resumen.areaEdif)}</td></tr></tfoot>
          </table>
        )}
        {vista === 'areas' && (
          <table>
            <thead><tr><th>Código</th><th>Nombre</th><th>Tipo</th><th>Área m²</th></tr></thead>
            <tbody>
              {c.areas.features.map((f) => (
                <tr key={f.properties.codigo}>
                  <td><code>{f.properties.codigo}</code></td><td>{f.properties.nombre}</td>
                  <td><i className="punto" style={{ background: f.properties.color }} />{f.properties.tipo_nombre}</td>
                  <td className="num">{m2(f.properties.area_m2)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={3}>Total</td><td className="num">{m2(resumen.areaAreas)}</td></tr></tfoot>
          </table>
        )}
        {vista === 'base' && (() => {
          const ed = p.base?.edificios.features ?? []
          const ar = p.base?.areas.features ?? []
          const vi = p.base?.vias.features ?? []
          const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0)
          const clases = ['cancha', 'verde', 'agua', 'parqueo'] as const
          const nom = { cancha: 'Canchas / campos deportivos', verde: 'Áreas verdes', agua: 'Agua', parqueo: 'Parqueos' }
          return (
            <table>
              <thead><tr><th>Capa base ({p.base?.fuente === 'qgis' ? 'QGIS' : 'OpenStreetMap'})</th><th>Cant.</th><th>Medida</th></tr></thead>
              <tbody>
                <tr><td>Edificios (huella)</td><td className="num">{ed.length}</td><td className="num">{m2(sum(ed, (e) => e.properties.area_m2))} m²</td></tr>
                <tr><td>Edificios con facultad propuesta</td><td className="num">{ed.filter((e) => e.properties.facultad).length}</td><td /></tr>
                {clases.map((c) => {
                  const xs = ar.filter((a) => a.properties.clase === c)
                  return <tr key={c}><td>{nom[c]}</td><td className="num">{xs.length}</td><td className="num">{m2(sum(xs, (a) => a.properties.area_m2))} m²</td></tr>
                })}
                <tr><td>Senderos peatonales</td><td className="num">{vi.filter((v) => v.properties.peatonal).length}</td><td className="num">{m2(sum(vi.filter((v) => v.properties.peatonal), (v) => v.properties.longitud_m))} m</td></tr>
                <tr><td>Calles y vías vehiculares</td><td className="num">{vi.filter((v) => !v.properties.peatonal).length}</td><td className="num">{m2(sum(vi.filter((v) => !v.properties.peatonal), (v) => v.properties.longitud_m))} m</td></tr>
              </tbody>
            </table>
          )
        })()}
        {vista === 'cambios' && (
          errorCambios ? <p className="alerta">{errorCambios}</p>
            : !cambios ? <p className="ayuda">Cargando…</p>
              : cambios.length === 0 ? <p className="ayuda">Todavía no hay cambios registrados.</p>
                : (
                  <table>
                    <thead><tr><th>Fecha</th><th>Quién</th><th>Qué</th></tr></thead>
                    <tbody>
                      {cambios.map((c) => {
                        const campos = camposCambiados(c)
                        return (
                          <tr key={c.id} onClick={() => irA(c.tabla, c.codigo)} title={campos.length ? `Cambió: ${campos.join(', ')}` : ''}>
                            <td>{new Date(c.creado_en).toLocaleString('es-BO', { dateStyle: 'short', timeStyle: 'short' })}</td>
                            <td>{c.usuario.split('@')[0]}</td>
                            <td>
                              {ICONO_ACCION[c.accion]} {c.tabla} <code>{c.codigo}</code>
                              {campos.length > 0 && <small className="campos"> · {campos.slice(0, 4).join(', ')}{campos.length > 4 ? '…' : ''}</small>}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )
        )}
        {vista === 'resumen' && (
          <table>
            <thead><tr><th>Elemento</th><th>Cantidad</th></tr></thead>
            <tbody>
              {resumen.porTipo.map(([k, v]) => (
                <tr key={k}><td><i className="punto" style={{ background: v.color }} />{k}</td><td className="num">{v.n}</td></tr>
              ))}
              <tr><td>Edificios</td><td className="num">{c.edificios.features.length}</td></tr>
              <tr><td>Senderos y vías (m)</td><td className="num">{m2(resumen.longVias)}</td></tr>
              <tr><td>Superficie construida (m²)</td><td className="num">{m2(resumen.areaEdif)}</td></tr>
              <tr><td>Canchas, jardines y parqueos (m²)</td><td className="num">{m2(resumen.areaAreas)}</td></tr>
            </tbody>
          </table>
        )}
      </div>
      <div className="fila2">
        <button className="sec" onClick={csv}>⬇ Lugares (CSV)</button>
        <button className="sec" onClick={shapefiles} title="Capas con la plantilla de campos del modelo común, para ArcMap o QGIS">⬇ Shapefiles (ArcMap)</button>
      </div>
      {exportando && <p className="ayuda">{exportando}</p>}
    </section>
  )
}

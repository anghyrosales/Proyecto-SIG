// Etiquetas del mapa ("píldoras"). Tres clases:
//  - lugar:     un lugar cargado (CPD FICCT, DTIC…), en verde.
//  - edificio:  un edificio guardado en la base, con su sigla y su código (FICCT · M236).
//  - propuesta: edificio del mapa base cuyo nombre sugiere una facultad (borde punteado).
// Es una función pura: recibe los datos y devuelve la lista, así se puede probar.
import { distancia, normalizar } from './geo'
import { etiquetaDe, indice } from './organigrama'
import { centroAnillo, facultadDeNombre, type Base } from './osm'
import type { Capas, Etiqueta, Unidad } from './tipos'

export function calcularEtiquetas(capas: Capas, base: Base | null, facultades: Unidad[]): Etiqueta[] {
  const idx = indice(capas.unidades)
  const r: Etiqueta[] = []
  const vistos = new Set<string>()

  // 1) Lugares: una etiqueta por edificio; sin edificio, una por grupo de lugares a menos de 40 m.
  for (const a of capas.ambientes.features) {
    const texto = etiquetaDe(a.properties.unidad, idx)
    if (!texto) continue
    const [lon, lat] = a.geometry.coordinates
    const clave = `${texto}|${a.properties.edificio ?? a.properties.codigo}`
    if (vistos.has(clave) || r.some((e) => e.texto === texto && distancia([e.lon, e.lat], [lon, lat]) < 40)) continue
    vistos.add(clave)
    r.push({ codigo: clave, texto, lon, lat, sel: { capa: 'ambiente', codigo: a.properties.codigo }, propuesta: false, clase: 'lugar' })
  }

  // 2) Edificios de la base: TODOS llevan etiqueta, aunque tengan lugares adentro.
  //    Texto: la facultad (por nombre o alias), una unidad propia en sus alias ("DTIC") o su código.
  const conEdificio = new Set<string>()
  const propias = capas.unidades.filter((x) => x.tipo !== 'facultad')
  for (const e of capas.edificios.features) {
    const ep = e.properties
    const textoEdif = [ep.nombre, ...ep.alias].join(' ')
    const fac = facultadDeNombre(textoEdif, facultades)
    const u = fac ? facultades.find((x) => x.codigo === fac) : null
    if (u) conEdificio.add(u.codigo)
    const palabras = ` ${normalizar(textoEdif).replace(/[^a-z0-9]+/g, ' ')} `
    const unidadPropia = !u ? propias.find((x) => x.sigla && x.sigla.length >= 3 && palabras.includes(` ${normalizar(x.sigla)} `)) : null
    const texto = u ? u.sigla ?? u.codigo : unidadPropia ? unidadPropia.sigla! : ep.codigo
    const cerca = r.some((x) => x.clase === 'lugar' && distancia([x.lon, x.lat], [ep.lon, ep.lat]) < 35)
    r.push({
      codigo: `edif-${ep.codigo}`, texto, sub: texto === ep.codigo ? null : ep.codigo, lon: ep.lon, lat: ep.lat,
      sel: { capa: 'edificio', codigo: ep.codigo }, propuesta: false, clase: 'edificio', elevar: cerca,
    })
  }

  // 3) Propuestas del mapa base: solo para facultades que aún no tienen edificio en la base.
  for (const u of facultades) {
    if (conEdificio.has(u.codigo)) continue
    for (const e of base?.edificios.features ?? []) {
      if (e.properties.facultad !== u.codigo) continue
      const [lon, lat] = centroAnillo(e.geometry.coordinates[0])
      r.push({
        codigo: `${u.codigo}-${e.properties.osm_id}`, texto: u.sigla ?? u.codigo, lon, lat,
        sel: { capa: 'osm_edificio', codigo: e.properties.osm_id }, propuesta: true, clase: 'propuesta',
      })
    }
  }
  return r
}

# Datos y fuentes

## Qué viene de dónde

| Dato | Fuente | Confianza |
|---|---|---|
| Modelo, catálogos, colores de la leyenda | Modelo común del grupo Rectorado (2) | Acordado entre grupos. |
| Facultades (nombres y siglas) | `supabase/seed/01_facultades.sql` | **Siglas por verificar** (marcadas en el archivo). |
| DTIC y CPD | `supabase/seed/02_dtic_cpd.sql` | Estructura propuesta; nombres oficiales por verificar. |
| Sedes de provincia | `supabase/seed/03_sedes_provinciales.sql` | Camiri (Chaco), San Julián (Nor-Este) y Yapacaní (Ichilo) según publicaciones de la UAGRM y prensa; **Montero, Vallegrande y San Ignacio por verificar**. |
| Lugares (oficinas, CPD, salas) | Levantamiento del grupo 13 | `verificado_en` vacío = todavía no se confirmó en el lugar. |
| Edificios guardados en la base | Polígono del mapa base, corregido por el equipo | El polígono viene de OSM/QGIS; el nombre y la unidad, del equipo. |
| Mapa base (edificios, senderos, áreas) | OpenStreetMap o capas de QGIS | Bueno para ubicar y calcular rutas; los pisos de OSM pueden faltar (se asumen 2). |
| Imagen satelital | Esri World Imagery | Solo visual. |

## Mapa base: orden de carga

1. **Capas de QGIS** en `web/public/datos/` (`senderos.geojson`, `edificios.geojson`, `areas_verdes.geojson`…),
   exportadas en GeoJSON y EPSG:4326.
2. **Foto fija** `web/public/datos/campus-base.json`, guardada desde la app con **📌 Guardar como foto fija**
   (solo con `npm run dev`) y versionada con Git. Así el proyecto no depende de OpenStreetMap en vivo.
3. Copia en el navegador.
4. Descarga en vivo de OpenStreetMap (Overpass), solo si no hay nada de lo anterior o con el botón ↻.

La barra de abajo del mapa indica cuál se está usando y la fecha de la foto fija.

## Facultades Integrales (provincia)

Seis facultades funcionan fuera de la ciudad: Chaco (Camiri), Nor-Este (San Julián), Ichilo (Yapacaní),
Norte, Valles Cruceños y Chiquitana. El mapa base solo cubre el campus, así que **no tienen edificios
propuestos**: su CPD se registra con **➕ Marcar lugar → pegar coordenadas** (copiadas de Google Maps o
tomadas con el GPS en el lugar). El formulario sugiere la sede de provincia de la facultad y guarda el
lugar sin edificio. La imagen satelital sí cubre las provincias.

## Propuestas y verificación

- Las etiquetas con **borde punteado** son **propuestas**: la facultad sale del nombre del edificio en
  OpenStreetMap. Desaparecen cuando el equipo guarda ese edificio en la base con su unidad.
- Un lugar con `verificado_en` vacío se muestra como **"Verificado en campo: Pendiente"**. Al marcar la
  casilla "Verificado en campo" se guarda la fecha.
- La base rechaza un lugar a más de 10 m de su edificio (tolerancia del GPS del modelo común).

## Intercambio con ArcMap y otros grupos

- **Exportar**: pestaña Tabla → **⬇ Shapefiles (ArcMap)**: `ambiente`, `edificio`, `punto_interes` y `via`
  con la plantilla de campos del modelo común (GCS_WGS_1984, textos en Windows-1252 con `.cpg`), más `unidad.csv`.
- **Importar**: `scripts/etl/` carga a la base los shapefiles digitalizados en ArcMap con esa misma plantilla.

## Licencias

- OpenStreetMap: © colaboradores de OpenStreetMap, licencia **ODbL**. Si se publica el mapa, hay que mantener
  la atribución (ya aparece en el mapa).
- Imágenes: © Esri, Maxar, Earthstar Geographics (uso de visualización).

# SIG UAGRM — DTIC y CPD facultativos (grupo 13 · DTIC)

Proyecto de **Sistemas de Información Geográfica (INF442-SA)**, 2026-2.
Plataforma web con un **mapa real** (satélite / calles, en 3D) de la UAGRM donde se ubican la **DTIC**
(Dirección de Tecnologías de Información y Comunicación) y los **Centros de Procesamiento de Datos (CPD)**
de cada facultad, con sus salas de cómputo.

Usa el **modelo de datos común** propuesto por el grupo Rectorado (2)
([repo guía](https://github.com/MatiusProg/sig-uagrm-rectorado-2)): mismas tablas, mismos códigos,
`grupo_id = 13` en cada dato. Así, si un día se juntan los 22 grupos, nuestros datos entran sin choques.

Cómo se modela (según el modelo común):
- **DTIC** → `unidad` tipo `direccion`, código `DTIC`.
- **Cada CPD** → `unidad` tipo `centro`, hija de su facultad: `FICCT-CPD`, `FCET-CPD`…
- **Los lugares** (oficina de la DTIC, sala de servidores del CPD, salas de cómputo) → `ambiente` con tipo
  `OFICINA`, `CPD` o `SALA_COMPUTO` y un punto GPS en la puerta. En el mapa salen en verde (categoría tecnología).
- Las 18 facultades se cargan solo como padres de los CPD (quedan con `grupo_id = 9`, que es el grupo de facultades).

## Qué hace la app

| Pestaña / botón | Qué muestra | Requisito del enunciado |
|---|---|---|
| 🖥️ **DTIC y CPD** | La DTIC y las 18 facultades; en cada una, su CPD y sus salas de cómputo. Clic → vuela al punto y abre la ficha | Ubicar la DTIC y los CPD |
| 🔎 **Buscador** (arriba) | "¿Dónde queda…?": busca por nombre, sigla, alias y servicios, sin importar tildes. Responde con texto **y** marca el punto | Consulta alfanumérica |
| 🔎 **Consultas** | "¿Qué oficinas hay dentro de la sede X / el edificio Y?" (`ST_Contains`) y "¿Qué hay cerca de mí?" (`ST_DWithin`, GPS) | Consultas espaciales |
| Ficha | Unidad, responsable, edificio, piso, cómo encontrarla, horario, teléfono, servicios, foto, llegada sin escaleras | Información alfanumérica completa |
| 🧭 **Ruta** | Camino más corto (Dijkstra / pgRouting) desde mi ubicación, un punto del mapa o una entrada hasta la oficina; lista los extintores y botiquines del camino; opción solo sin gradas; **modo guía** que vibra si te sales 15 m | Punto 22 |
| 📱 **Apuntar** | Con GPS + brújula del celular muestra la oficina o edificio al que se apunta (en la PC se simula con un control) | Punto 21 |
| 📋 **Tabla** | Tabla de infraestructura: ambientes, edificios y áreas con superficies (m²), resumen y descarga CSV | Producto final |
| Leyenda | Sale de `v_leyenda` (un color por categoría) | Leyenda del plano |

### Mapa real en 3D
El mapa usa **MapLibre GL**: imagen satelital real (Esri) con modo **Noche** (como la referencia), **Satélite** y
**Calles**, botón **3D/2D**, edificios **extruidos según sus pisos**, senderos con **brillo dorado** y una etiqueta
por facultad sobre su edificio. Todo en **WGS84 (EPSG:4326)**.

La **capa base del campus** (edificios, senderos, canchas, áreas verdes, agua y parqueos) sale de:
1. **Sus capas de QGIS**, si las exportan a `web/public/datos/` (tienen prioridad), o
2. **OpenStreetMap**, que la app descarga sola desde el navegador (Overpass API: la misma fuente que
   QuickOSM en QGIS) y guarda en caché. Botón ↻ para volver a descargar y ⬇ para guardarla como GeoJSON.

Mientras su base de Supabase no tenga vías, **la ruta se calcula sobre esos senderos reales**. Cuando
carguen sus vías, la calcula pgRouting en la base.

Las etiquetas con **borde punteado** son una *propuesta* de dónde está cada facultad: salen del nombre
del edificio en OSM/QGIS ("Facultad de Ciencias Exactas…" → FCET). Cuando carguen el CPD real, aparece
su etiqueta ("CPD FCET") en ese lugar.

#### Usar sus capas de QGIS (las de la imagen de senderos)
En QGIS, clic derecho en la capa → **Exportar → Guardar objetos como…**
- Formato: **GeoJSON** · SRC: **EPSG:4326 - WGS 84** (aunque el proyecto esté en 32720)
- Nombre del archivo (exacto), dentro de `web/public/datos/`:

| Capa en QGIS | Archivo |
|---|---|
| senderos / sendeross | `senderos.geojson` |
| edificios | `edificios.geojson` |
| areas_verdes | `areas_verdes.geojson` |
| canchas (si la tienen) | `canchas.geojson` |
| parqueos (si la tienen) | `parqueos.geojson` |

Campos que se aprovechan si existen: `name`/`nombre`, `highway`, `surface`, `longitud_m`,
`building:levels`/`pisos`. Las gradas (`highway = steps`) se excluyen de la ruta accesible.

## Estructura

```
├── supabase/
│   ├── migrations/
│   │   ├── 20261113000000_infraestructura.sql   ← del repo guía (PostGIS + ping)
│   │   ├── 20261119000000_modelo_datos.sql      ← MODELO COMÚN, sin cambios
│   │   └── 20261202000000_app_facultades.sql    ← NUESTRO: funciones de lectura para la app
│   └── seed/
│       ├── 01_facultades.sql                    ← las 18 facultades (padres de los CPD)
│       └── 02_dtic_cpd.sql                      ← DTIC + un CPD por facultad (grupo 13) + ejemplo de lugar
├── scripts/
│   ├── etl/cargar_capas.sql + README.md         ← shapefiles de ArcMap → tablas del modelo
├── datos/fichas/fichas-dtic-cpd.csv             ← ficha de campo (campos de la plantilla)
├── web/public/datos/                            ← aquí van sus GeoJSON exportados de QGIS
└── web/                                         ← React + Vite + TypeScript + MapLibre GL
```

## Paso a paso

### 1. Probar ya, sin base (modo demo)
```bash
cd web
npm install
npm run dev          # http://localhost:5173
```
Sin `.env.local` la app muestra el **campus real** (capa base de OSM o de sus GeoJSON de QGIS) con las
18 facultades, pero todavía sin oficinas: esas salen de su base de Supabase.

### 2. Crear la base en Supabase
1. Crear un proyecto propio en Supabase (gratis).
2. **SQL Editor**, en este orden:
   1. `create extension if not exists postgis with schema extensions;`
   2. `supabase/migrations/20261119000000_modelo_datos.sql` (el modelo común, completo)
   3. `supabase/migrations/20261202000000_app_facultades.sql` (nuestras funciones)
   4. `supabase/seed/01_facultades.sql` (revisen antes las siglas marcadas "verificar")
   5. `supabase/seed/02_dtic_cpd.sql` (la DTIC y un CPD por facultad)
3. **Authentication → Sign In / Providers**: desactivar *Allow new users to sign up*. Crear las cuentas del
   equipo por invitación.
4. `web/.env.local` (copiar de `.env.example`) con la URL y la **anon key**. La clave `service_role` y la
   contraseña de la base **nunca** van al repo.

### 3. Levantar en campo y cargar
1. Por cada oficina: **un punto GPS en la puerta** (SW Maps, WGS84), foto de la puerta y la fachada, y la ficha
   (`datos/fichas/fichas-dtic-cpd.csv`): nombre, unidad, edificio, piso, referencia, encargado, horario, teléfono, servicios.
2. Códigos (convención del modelo): `<EDIFICIO>-<SIGLA>` → `M236-CPD`, `M236-SC1`; sin edificio, `CAMPUS-<SIGLA>`.
   `TIPO = CPD`, `SALA_COMPUTO` u `OFICINA`; `UNIDAD = FICCT-CPD` o `DTIC`; `GRUPO = 13`.
3. Digitalizar en ArcMap con la plantilla de campos y exportar a shapefile (GCS_WGS_1984).
4. Cargar con `scripts/etl/` (ver su README). La base rechaza puntos a más de 10 m de su edificio.
5. Fotos: bucket `fotos`, ruta `DTIC/<CODIGO>/puerta.jpg`, y una fila en la tabla `foto`.

> Los polígonos de **edificios y sedes** los comparte Rectorado (2) como capa base. Si su edificio
> no está, lo dibujan ustedes con el código del modelo (`M` + número).

### 4. Publicar
`npm run build` y subir `web/dist` a **Cloudflare Pages** / Vercel / Netlify (con las variables `VITE_*`).
Debe ser **HTTPS**: el celular no da GPS ni brújula sin HTTPS.

## Probar la base localmente (opcional)
Todo el SQL se probó en PostgreSQL 16 + PostGIS 3 + pgRouting: el modelo común, nuestras funciones,
el seed de facultades y el demo (ruta, búsqueda, consultas espaciales y controles sin errores).

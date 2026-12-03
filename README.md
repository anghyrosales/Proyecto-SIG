# SIG UAGRM — DTIC y CPD facultativos (grupo 13 · DTIC)

Proyecto de **Sistemas de Información Geográfica (INF442-SA)**, UAGRM 2026-2.

Plataforma web con un **mapa real en 3D** de la UAGRM para ubicar la **DTIC** (Dirección de Tecnologías
de Información y Comunicación) y los **Centros de Procesamiento de Datos (CPD)** de cada facultad, con sus
salas de cómputo. Usa el **modelo de datos común** del grupo Rectorado (2)
([repo guía](https://github.com/MatiusProg/sig-uagrm-rectorado-2)): mismas tablas y códigos, y
`grupo_id = 13` en cada dato, para que los aportes de los 22 grupos se puedan juntar sin choques.

## Qué hace

| | |
|---|---|
| 🖥️ **DTIC y CPD** | La DTIC y las 18 facultades con su CPD, sus salas, su edificio y su responsable. **Ver en el mapa** cualquier unidad. |
| 🔎 **Buscador** | "¿Dónde queda…?" por nombre, sigla o servicio, sin importar tildes. |
| 🔎 **Consultas** | Qué hay **dentro** de una sede o un edificio (`ST_Contains`) y qué hay **cerca de mí** (`ST_DWithin`). |
| 🧭 **Ruta** | Camino más corto a pie (Dijkstra / pgRouting), con opción **sin gradas**. |
| 📋 **Tabla** | Infraestructura con superficies (m²) y longitudes, descarga **CSV** y **Shapefile para ArcMap**; con sesión, el **historial de cambios**. |
| ✏️ **Edición** (con sesión) | Marcar lugares en el mapa o con el GPS, moverlos arrastrando, corregir edificios y unidades. La base valida todo. |
| 🗺️ **Mapa** | Satélite real (modo noche, satélite o calles), edificios en 3D según sus pisos, senderos y leyenda del modelo común. |

## Empezar

Requisitos: **Node.js 22+** y una cuenta gratuita de Supabase.

```bash
npm install        # en la carpeta principal (instala también web/)
npm run dev        # http://localhost:5173
```

Sin base conectada se ve el campus, pero no los lugares. Para conectar Supabase (migraciones en orden,
permisos, cuentas del equipo y `web/.env.local`) seguir **[docs/instalacion.md](docs/instalacion.md)**.

## Comandos

| Comando | Para qué |
|---|---|
| `npm run dev` | La web en modo desarrollo. |
| `npm run build` | Versión para publicar (`web/dist`). |
| `npm run check` | Revisa los tipos de TypeScript. |
| `npm test` | Pruebas unitarias (Vitest). |
| `npm run test:e2e` | Pruebas de punta a punta en el navegador (Playwright). La primera vez: `npx playwright install chromium` dentro de `web/`. |
| `npm run test:db` | Pruebas de la base (necesita `DATABASE_URL`); o pegar `supabase/tests/pruebas.sql` en el SQL Editor. |

GitHub corre todas las pruebas en cada `push` (pestaña **Actions**). Detalle en **[docs/pruebas.md](docs/pruebas.md)**.

## Cómo está organizado

```
├── supabase/
│   ├── migrations/   ← modelo común (sin cambios) + nuestras funciones, permisos, edición e historial
│   ├── seed/         ← las 18 facultades, la DTIC y un CPD por facultad
│   └── tests/        ← pruebas SQL (se deshacen solas)
├── web/
│   ├── src/
│   │   ├── App.tsx        ← arma la pantalla
│   │   ├── hooks/         ← estado: datos, sesión, búsqueda, ruta, edición
│   │   ├── servicios/     ← lo que habla con Supabase y OpenStreetMap
│   │   ├── lib/           ← cálculos puros (con pruebas)
│   │   ├── components/    ← mapa/, paneles/, edicion/ y piezas sueltas
│   │   └── styles/        ← CSS por zona
│   ├── public/datos/      ← mapa base del campus (foto fija o capas de QGIS)
│   └── tests/             ← unitarias/ y e2e/
├── scripts/etl/      ← cargar shapefiles de ArcMap a la base
├── datos/fichas/     ← ficha de campo (plantilla de campos)
└── docs/             ← instalación, arquitectura, datos y pruebas
```

Por qué está así y cómo fluyen los datos: **[docs/arquitectura.md](docs/arquitectura.md)**.
De dónde sale cada dato y cuánto se puede confiar en él: **[docs/datos-y-fuentes.md](docs/datos-y-fuentes.md)**.

## Seguridad

- La clave `anon` / `publishable` es pública por diseño: la seguridad la dan las políticas RLS y los permisos.
- Los visitantes solo leen. Solo el equipo, con sesión, guarda; el registro público está desactivado.
- `web/.env.local`, la contraseña de la base y la clave `service_role` / `secret` **nunca** se suben a GitHub.

## Créditos

Modelo de datos común: grupo Rectorado (2). Mapa base: © colaboradores de OpenStreetMap (ODbL).
Imágenes satelitales: © Esri, Maxar, Earthstar Geographics.

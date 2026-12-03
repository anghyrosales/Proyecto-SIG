# Arquitectura

## Visión general

```
 Navegador (React + MapLibre)                          Supabase
 ┌──────────────────────────────┐   supabase-js   ┌───────────────────────────────┐
 │ components/  (pantalla)      │ ──────────────▶ │ PostgREST (API automática)    │
 │ hooks/       (estado)        │   RPC / Auth    │ Auth (cuentas del equipo)     │
 │ servicios/   (E/S) ──────────┼───────────────▶ │ PostgreSQL + PostGIS          │
 │ lib/         (cálculos)      │                 │   + pgRouting                 │
 └──────────────┬───────────────┘                 │ modelo común + funciones app  │
                │ Overpass (solo si no hay        └───────────────────────────────┘
                ▼ foto fija)
        OpenStreetMap
```

**No hay un servidor propio** (Express, Spring…): el backend es Supabase. La lógica de negocio y las reglas
viven en la base, como funciones SQL y triggers. Las razones:

- Es **lo que pide el modelo común**: todos los grupos usan la misma base, y las reglas (sede automática,
  pisos, 10 m al edificio, códigos) están en el SQL compartido. Si la app las repitiera, podrían diferir.
- **Lo espacial lo hace PostGIS**: `ST_Contains`, `ST_DWithin`, áreas en metros reales, rutas con pgRouting.
  Es el corazón de la materia.
- **Seguridad en un solo lugar**: RLS y permisos por rol (`anon` lee, `authenticated` escribe).

## Capas del frontend (`web/src`)

| Carpeta | Contiene | Regla |
|---|---|---|
| `components/` | Lo que se ve: `mapa/`, `paneles/`, `edicion/`, `Ficha`, `Encabezado`… | Sin acceso directo a la red. |
| `hooks/` | Estado de la pantalla: `useDatos`, `useSesion`, `useBusqueda`, `useRuta`, `useEdicion`, `useAviso`. | Combinan servicios y lib. |
| `servicios/` | Entrada/salida: `datos` (lecturas y RPC), `edicion` (guardar), `mapaBase` (OSM/foto fija), `historial`, `exportar`. | Únicos que hablan con Supabase u OSM. |
| `lib/` | Cálculos puros: `geo`, `osm`, `red`, `etiquetas`, `unidades`, `organigrama`, `plantilla`, `codigos`, `formato`. | Sin red ni React → **con pruebas unitarias**. |
| `config.ts` | Grupo y cliente de Supabase (desde `.env.local`). | |
| `styles/` | CSS por zona, importado en orden desde `styles/index.css`. | |

## Base de datos (`supabase/`)

| Migración | Tipo | Contenido |
|---|---|---|
| `20261119000000_modelo_datos.sql` | Común | Tablas, catálogos, vistas, `buscar()`, `ruta()`, triggers y RLS. **No se modifica**. |
| `20261202000000_app_facultades.sql` | Propia | `mapa_capas()` (todo en GeoJSON en una llamada), `consulta_espacial()`, `cercanos()`. Solo lectura. |
| `20261202000001_permisos.sql` | Propia | Permisos que los proyectos nuevos de Supabase ya no dan solos. |
| `20261202000002_edicion.sql` | Propia | `guardar_ambiente`, `borrar_ambiente`, `guardar_edificio`, `guardar_unidad`: reciben códigos y coordenadas; solo con sesión. |
| `20261203000000_historial.sql` | Propia | Tabla `historial` llenada por triggers (quién, qué, antes y después). |

Nuestras migraciones **no cambian ninguna tabla del modelo común**: agregan funciones y una tabla propia
(`historial`), así los datos siguen siendo integrables con los otros 21 grupos.

## Cómo se modela el tema del grupo 13

- **DTIC** → `unidad` tipo `direccion`, código `DTIC`.
- **CPD de cada facultad** → `unidad` tipo `centro`, hija de su facultad (`FICCT-CPD` → `FICCT`).
- **Lugares** (oficina de la DTIC, sala de servidores, salas de cómputo) → `ambiente` con tipo `OFICINA`,
  `CPD` o `SALA_COMPUTO`, un punto en la puerta y, si se sabe, el `edificio`.
- **Edificio ocupado** por una unidad → `edificio` con la sigla de la unidad en `alias`.
- Una unidad **no tiene coordenadas**: su ubicación son sus lugares y su edificio.

## Flujo de una edición

1. El usuario marca un punto (clic o GPS) y completa el formulario (`components/edicion/FormAmbiente`).
2. `servicios/edicion.guardarAmbiente` llama a la RPC `guardar_ambiente` con su sesión.
3. La base valida (tipo, unidad, edificio, piso, 10 m, código único), guarda y el trigger escribe el historial.
4. Si algo no cumple, el mensaje de la base se muestra tal cual en el formulario.
5. `useDatos.recargar()` vuelve a pedir `mapa_capas()` y el mapa se actualiza.

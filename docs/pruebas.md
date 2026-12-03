# Pruebas

| Tipo | Dónde | Cómo correr | Qué cubre |
|---|---|---|---|
| Unitarias | `web/tests/unitarias/` | `npm test` | Cálculos de `lib/`: distancias, polígonos, rutas, conversión de OpenStreetMap, facultad por nombre, etiquetas, unidades, códigos y plantilla de ArcMap. |
| Base de datos | `supabase/tests/pruebas.sql` | SQL Editor de Supabase, o `npm run test:db` | Reglas del modelo y funciones propias: área automática, sede automática, pisos, 10 m, códigos repetidos, consultas, búsqueda, rutas con y sin gradas, historial y permisos. |
| Punta a punta | `web/tests/e2e/` | `npm run test:e2e` | En el navegador: carga, búsqueda, ruta, iniciar sesión y marcar un lugar con GPS, exportar shapefiles. |

## Detalles

- **Las pruebas de la base no dejan datos**: todo corre dentro de una transacción que se deshace (`rollback`).
  Se pueden correr sobre la base real sin miedo.
- **Las de punta a punta no tocan la base ni internet**: `tests/e2e/simulador.ts` simula Supabase y
  OpenStreetMap con los datos ficticios de `tests/e2e/datos/`. Usan el modo `e2e` de Vite (`.env.e2e`).
- La primera vez que se corren las de punta a punta: `cd web && npx playwright install chromium`.
- `npm run test:db` necesita `DATABASE_URL` en `web/.env.local` (ver [instalacion.md](instalacion.md)).

## Integración continua

`.github/workflows/pruebas.yml` corre en GitHub, en cada `push` a `main`:

1. **Web**: tipos, unitarias, build y punta a punta.
2. **Base de datos**: instala PostgreSQL 16 + PostGIS + pgRouting, aplica **todas las migraciones y seeds en
   orden** sobre una base vacía (`supabase/tests/preparar-ci.sql` crea lo que Supabase trae de fábrica)
   y corre `pruebas.sql`. Así se comprueba también que las migraciones funcionan desde cero.

El resultado se ve en la pestaña **Actions** del repositorio.

## Agregar una prueba

- De un cálculo: un `it(...)` en el archivo de `tests/unitarias/` correspondiente.
- De una regla de la base: una línea `select pg_temp.afirmar(<condición>, '<descripción>');`
  (o `pg_temp.debe_fallar(...)` si tiene que dar error) en `supabase/tests/pruebas.sql`, antes del `rollback`.

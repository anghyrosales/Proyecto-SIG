# Instalación y conexión a Supabase

## 1. La web en tu computadora

```bash
npm install          # en la carpeta principal
npm run dev          # abre http://localhost:5173
```

## 2. Crear la base en Supabase

1. Crear un proyecto en [supabase.com](https://supabase.com) (plan gratis).
2. En **SQL Editor**, ejecutar **en este orden** (New query → pegar el archivo → Run):

| # | Archivo | Qué hace |
|---|---|---|
| 1 | `create extension if not exists postgis with schema extensions;` | Activa PostGIS. |
| 2 | `supabase/migrations/20261113000000_infraestructura.sql` | Del repo guía (función de prueba). |
| 3 | `supabase/migrations/20261119000000_modelo_datos.sql` | **Modelo común**, sin cambios. |
| 4 | `supabase/migrations/20261202000000_app_facultades.sql` | Funciones de lectura de la app (mapa, consultas). |
| 5 | `supabase/migrations/20261202000001_permisos.sql` | Permisos de lectura para visitantes y de escritura para el equipo. |
| 6 | `supabase/migrations/20261202000002_edicion.sql` | Funciones para guardar desde la web. |
| 7 | `supabase/migrations/20261203000000_historial.sql` | Historial de cambios. |
| 7b | `supabase/migrations/20261203000001_lista_sedes.sql` | Lista de todas las sedes (también las de provincia). |
| 8 | `supabase/seed/01_facultades.sql` | Las 18 facultades (revisar las siglas marcadas "verificar"). |
| 9 | `supabase/seed/02_dtic_cpd.sql` | La DTIC y un CPD por facultad. |
| 10 | `supabase/seed/03_sedes_provinciales.sql` | Sedes de provincia de las Facultades Integrales (Camiri, San Julián, Yapacaní…). |

Todos se pueden volver a ejecutar sin romper nada. Para comprobar que quedó bien, pegar
`supabase/tests/pruebas.sql` y ejecutarlo: debe terminar con **"OK: todas las pruebas pasaron"**.

## 3. Cuentas del equipo

- **Authentication → Sign In / Providers**: desactivar **Allow new users to sign up**.
- **Authentication → Users → Add user → Create new user**: correo y contraseña de cada integrante,
  con **Auto Confirm User** marcado.

## 4. Conectar la web

Copiar `web/.env.example` como **`web/.env.local`** (con punto, sin espacios) y completar:

```
VITE_SUPABASE_URL=https://<código-del-proyecto>.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...      # Project Settings → API Keys → Publishable key
VITE_GRUPO_ID=13
VITE_GRUPO_CODIGO=DTIC
```

El código del proyecto es el que aparece en la dirección del panel:
`supabase.com/dashboard/project/<código>`. Después de cambiar el archivo, reiniciar `npm run dev`.

Opcional, para `npm run test:db`: agregar en el mismo archivo
`DATABASE_URL=postgresql://postgres.<código>:<contraseña>@aws-0-<región>.pooler.supabase.com:5432/postgres`
(**Connect → Session pooler**). Esa contraseña nunca se sube a GitHub (`.env.local` está en `.gitignore`).

## 5. Mapa base del campus

La primera vez, la web descarga el campus de OpenStreetMap. Para que no dependa de internet:
con `npm run dev`, pulsar **📌 Guardar como foto fija** (abajo del mapa) y subir con Git el archivo
`web/public/datos/campus-base.json`. Ver [datos-y-fuentes.md](datos-y-fuentes.md).

## 6. Publicar

`npm run build` y subir `web/dist` a Cloudflare Pages, Vercel o Netlify, con las mismas variables
`VITE_*` (sin `DATABASE_URL`). Debe ser **HTTPS**: el navegador no da el GPS sin HTTPS.

## Problemas frecuentes

| Mensaje | Causa |
|---|---|
| `permission denied for view v_ambiente` | Falta la migración 5 (permisos). |
| `Could not find the function guardar_ambiente` | Falta la migración 6 (edición). |
| "Sin base conectada" aunque existe el archivo | El archivo no se llama exactamente `.env.local`, o no se reinició `npm run dev`. |
| `npm error enoent … package.json` | La terminal no está en la carpeta del proyecto. |

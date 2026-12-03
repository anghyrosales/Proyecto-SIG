-- =============================================================================
-- Permisos para la API de Supabase (anon = visitantes, authenticated = equipo).
--
-- Los proyectos nuevos de Supabase ya NO dan permisos automáticos sobre las
-- tablas que uno crea, y sin esto la app muestra:
--   "permission denied for view v_ambiente".
-- La seguridad real la siguen dando las políticas RLS del modelo común:
-- cualquiera lee, solo usuarios con sesión escriben.
-- Ejecutar DESPUÉS de las otras migraciones. Se puede ejecutar varias veces.
-- =============================================================================

grant usage on schema public     to anon, authenticated;
grant usage on schema extensions to anon, authenticated;

-- Lectura para todos (tablas y vistas)
grant select on all tables in schema public to anon, authenticated;

-- Escritura solo para el equipo (con sesión iniciada)
grant insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Funciones de la app: mapa_capas, buscar, ruta, consulta_espacial, cercanos
grant execute on all functions in schema public to anon, authenticated;

-- Lo que se cree más adelante en public recibe los mismos permisos
alter default privileges in schema public grant select on tables to anon, authenticated;
alter default privileges in schema public grant insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;

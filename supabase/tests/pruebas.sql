-- =============================================================================
-- Pruebas de la base de datos (grupo 13).
--
-- Comprueban las reglas del modelo común y las funciones de la app: guardar,
-- validar pisos y distancias, consultas espaciales, búsqueda, rutas, permisos
-- e historial. Todo corre dentro de una transacción que se DESHACE al final:
-- no deja datos de prueba en la base.
--
-- Cómo ejecutarlas:
--   a) En Supabase → SQL Editor: pegar este archivo y Run. Si todo está bien,
--      el resultado final dice "OK: todas las pruebas pasaron". Si algo falla,
--      se ve un error "PRUEBA FALLIDA: …" con el motivo.
--   b) Desde la terminal: cd web && npm run test:db  (ver docs/pruebas.md).
-- Requiere haber ejecutado todas las migraciones y los seeds 01 y 02.
-- =============================================================================

begin;
set local search_path = public, extensions;

create function pg_temp.afirmar(condicion boolean, descripcion text) returns void language plpgsql as $$
begin
  if condicion is not true then raise exception 'PRUEBA FALLIDA: %', descripcion; end if;
  raise notice '✓ %', descripcion;
end $$;

-- Ejecuta un SQL que DEBE fallar y comprueba que el mensaje contenga un texto.
create function pg_temp.debe_fallar(sql text, contiene text, descripcion text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if position(lower(contiene) in lower(sqlerrm)) > 0 then
      raise notice '✓ %', descripcion;
      return;
    end if;
    raise exception 'PRUEBA FALLIDA: % (falló con otro mensaje: %)', descripcion, sqlerrm;
  end;
  raise exception 'PRUEBA FALLIDA: % (no dio error)', descripcion;
end $$;

-- Simula una sesión del equipo (como la que manda Supabase Auth).
select set_config('request.jwt.claims', '{"email":"pruebas@grupo13.test","role":"authenticated"}', true);

-- ---------------------------------------------------------------- instalación
select pg_temp.afirmar((select count(*) = 3 from pg_extension where extname in ('postgis', 'pgrouting', 'unaccent')), 'extensiones postgis, pgrouting y unaccent instaladas');
select pg_temp.afirmar(exists (select 1 from grupo where id = 13 and codigo = 'DTIC'), 'el grupo 13 es DTIC');
select pg_temp.afirmar(exists (select 1 from unidad where codigo = 'DTIC' and tipo = 'direccion'), 'seed: existe la unidad DTIC');
select pg_temp.afirmar(
  (select count(*) from unidad c join unidad f on f.id = c.padre_id where c.tipo = 'centro' and f.tipo = 'facultad' and c.codigo = f.codigo || '-CPD')
  = (select count(*) from unidad where tipo = 'facultad'),
  'seed: cada facultad tiene su CPD (FICCT-CPD → FICCT)');

-- ----------------------------------------------------------------- edificios
-- Un rectángulo de unos 90 × 60 m en el campus (coordenadas de prueba).
select guardar_edificio(jsonb_build_object(
  'codigo', 'PRUEBA-E1', 'nombre', 'Edificio de prueba', 'alias', jsonb_build_array('DTIC'), 'sede', 'CAMPUS',
  'uso', 'administrativo', 'pisos', 2, 'ascensor', false, 'grupo_id', 13,
  'geom', jsonb_build_object('type', 'Polygon', 'coordinates', jsonb_build_array(jsonb_build_array(
    jsonb_build_array(-63.19600, -17.79000), jsonb_build_array(-63.19515, -17.79000), jsonb_build_array(-63.19515, -17.78946),
    jsonb_build_array(-63.19600, -17.78946), jsonb_build_array(-63.19600, -17.79000))))));
select pg_temp.afirmar((select area_m2 between 5000 and 6000 from edificio where codigo = 'PRUEBA-E1'), 'el área del edificio se calcula sola (≈5400 m²)');
select pg_temp.afirmar((select st_contains(geom, centro) from edificio where codigo = 'PRUEBA-E1'), 'el centro del edificio cae dentro del polígono');

-- ------------------------------------------------------------ lugares (ambientes)
select guardar_ambiente('{"codigo":"prueba-e1-cpd","nombre":"CPD de prueba","tipo":"CPD","unidad":"DTIC","edificio":"PRUEBA-E1","piso":1,"servicios":["Soporte"],"lon":-63.19557,"lat":-17.78973,"grupo_id":13}');
select pg_temp.afirmar(exists (select 1 from ambiente where codigo = 'PRUEBA-E1-CPD'), 'el código se guarda en MAYÚSCULAS');
select pg_temp.afirmar((select s.codigo = 'CAMPUS' from ambiente a join sede s on s.id = a.sede_id where a.codigo = 'PRUEBA-E1-CPD'), 'la sede se completa sola con la del edificio');

select pg_temp.debe_fallar($$select guardar_ambiente('{"codigo":"PRUEBA-X1","nombre":"x","tipo":"CPD","edificio":"PRUEBA-E1","piso":5,"lon":-63.19557,"lat":-17.78973}')$$,
  'piso', 'rechaza un piso mayor al último del edificio');
select pg_temp.debe_fallar($$select guardar_ambiente('{"codigo":"PRUEBA-X2","nombre":"x","tipo":"CPD","edificio":"PRUEBA-E1","piso":0,"lon":-63.19000,"lat":-17.78973}')$$,
  ' m ', 'rechaza un punto a más de 10 m de su edificio');
select pg_temp.debe_fallar($$select guardar_ambiente('{"codigo":"PRUEBA-E1-CPD","nombre":"x","tipo":"CPD","sede":"CAMPUS","lon":-63.19557,"lat":-17.78973}')$$,
  'ya existe', 'rechaza un código repetido');
select pg_temp.debe_fallar($$select guardar_ambiente('{"codigo":"PRUEBA-X3","nombre":"x","tipo":"NO_EXISTE","sede":"CAMPUS","lon":-63.19557,"lat":-17.78973}')$$,
  'desconocido', 'rechaza un tipo de lugar que no está en el catálogo');

-- Mover el lugar (dentro de la tolerancia) y cambiarle el nombre.
select guardar_ambiente('{"codigo_original":"PRUEBA-E1-CPD","codigo":"PRUEBA-E1-CPD","nombre":"CPD de prueba Información","tipo":"CPD","unidad":"DTIC","edificio":"PRUEBA-E1","piso":0,"lon":-63.19560,"lat":-17.78975,"grupo_id":13}');
select pg_temp.afirmar((select nombre = 'CPD de prueba Información' and st_x(geom) = -63.19560 from ambiente where codigo = 'PRUEBA-E1-CPD'), 'editar y mover un lugar');

-- ---------------------------------------------------------- consultas para la app
select pg_temp.afirmar((select count(*) = 1 from consulta_espacial(null, 'PRUEBA-E1', null, null)), 'consulta espacial: el lugar está dentro del edificio');
select pg_temp.afirmar(exists (select 1 from cercanos(-63.19560, -17.78975, 30) where codigo = 'PRUEBA-E1-CPD'), 'cercanos: encuentra el lugar a menos de 30 m');
select pg_temp.afirmar(exists (select 1 from buscar('PRUEBA INFORMACION') where codigo = 'PRUEBA-E1-CPD'), 'buscar: encuentra el lugar sin importar tildes ni mayúsculas');
select pg_temp.afirmar((select (mapa_capas() -> 'ambientes' -> 'features') @> '[{"id":"PRUEBA-E1-CPD"}]'::jsonb), 'mapa_capas: el lugar aparece en el GeoJSON del mapa');
select guardar_unidad('{"codigo":"DTIC","nombre":"Dirección de Tecnologías de Información y Comunicación","sigla":"DTIC","responsable":"Responsable de prueba"}');
select pg_temp.afirmar((select responsable = 'Responsable de prueba' from unidad where codigo = 'DTIC'), 'editar los datos de una unidad');

-- ------------------------------------------------------------------------ rutas
-- Dos tramos conectados en L (≈100 m + ≈100 m) y uno con gradas que acorta.
insert into via (codigo, tipo_via_id, accesible, geom, grupo_id) values
  ('PRUEBA-V1', (select id from tipo_via where codigo = 'SENDERO'), true,  st_geomfromtext('LINESTRING(-63.2000 -17.7950, -63.19906 -17.7950)', 4326), 13),
  ('PRUEBA-V2', (select id from tipo_via where codigo = 'SENDERO'), true,  st_geomfromtext('LINESTRING(-63.19906 -17.7950, -63.19906 -17.79410)', 4326), 13),
  ('PRUEBA-V3', (select id from tipo_via where codigo = 'SENDERO'), false, st_geomfromtext('LINESTRING(-63.2000 -17.7950, -63.19906 -17.79410)', 4326), 13);
select pg_temp.afirmar((select (ruta(-63.2000, -17.7950, -63.19906, -17.79410, false, 0) ->> 'longitud_m')::numeric between 130 and 145), 'ruta: toma el camino más corto (≈137 m, con gradas)');
select pg_temp.afirmar((select (ruta(-63.2000, -17.7950, -63.19906, -17.79410, true, 0) ->> 'longitud_m')::numeric between 190 and 205), 'ruta sin gradas: toma el camino accesible (≈199 m)');

-- ---------------------------------------------------------------- historial
select pg_temp.afirmar((select count(*) >= 2 from historial where codigo = 'PRUEBA-E1-CPD' and usuario = 'pruebas@grupo13.test'), 'historial: registra crear y modificar con el correo de la sesión');
select borrar_ambiente('PRUEBA-E1-CPD');
select pg_temp.afirmar(not exists (select 1 from ambiente where codigo = 'PRUEBA-E1-CPD'), 'borrar un lugar');
select pg_temp.afirmar(exists (select 1 from historial where codigo = 'PRUEBA-E1-CPD' and accion = 'borrar' and antes ->> 'nombre' = 'CPD de prueba Información'), 'historial: guarda cómo era el lugar antes de borrarlo');

-- ---------------------------------------------------------- sedes de provincia
select pg_temp.afirmar((select count(*) = 6 from lista_sedes() where tipo = 'sede_provincial'), 'lista_sedes: trae las 6 sedes de provincia aunque no tengan polígono');
select guardar_ambiente('{"codigo":"PRUEBA-SJ-CPD","nombre":"CPD de prueba FINE","tipo":"CPD","unidad":"FINE-CPD","sede":"SAN_JULIAN","lon":-62.6178,"lat":-16.9078}');
select pg_temp.afirmar((select s.codigo = 'SAN_JULIAN' and a.edificio_id is null from ambiente a join sede s on s.id = a.sede_id where a.codigo = 'PRUEBA-SJ-CPD'), 'guardar un CPD en provincia: queda con su sede y sin edificio');
select pg_temp.afirmar((select lugares = 1 and round(lat::numeric, 4) = -16.9078 from lista_sedes() where codigo = 'SAN_JULIAN'), 'lista_sedes: la sede sin polígono toma la ubicación de sus lugares');

-- ---------------------------------------------------------------- permisos
select pg_temp.afirmar(has_table_privilege('anon', 'public.v_ambiente', 'select'), 'permisos: los visitantes pueden leer el mapa');
select pg_temp.afirmar(has_function_privilege('anon', 'public.mapa_capas()', 'execute'), 'permisos: los visitantes pueden cargar las capas');
select pg_temp.afirmar(has_function_privilege('anon', 'public.lista_sedes()', 'execute'), 'permisos: los visitantes pueden ver la lista de sedes');
select pg_temp.afirmar(not has_function_privilege('anon', 'public.guardar_ambiente(jsonb)', 'execute'), 'permisos: los visitantes NO pueden guardar lugares');
select pg_temp.afirmar(not has_function_privilege('anon', 'public.borrar_ambiente(text)', 'execute'), 'permisos: los visitantes NO pueden borrar');
select pg_temp.afirmar(not has_table_privilege('anon', 'public.historial', 'select'), 'permisos: los visitantes NO ven el historial');
select pg_temp.afirmar(has_function_privilege('authenticated', 'public.guardar_ambiente(jsonb)', 'execute'), 'permisos: el equipo con sesión sí puede guardar');

rollback;

select 'OK: todas las pruebas pasaron (la transacción se deshizo, no quedaron datos de prueba)' as resultado;

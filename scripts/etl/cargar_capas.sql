-- =============================================================================
-- ETL: de los shapefiles de ArcMap (plantilla del modelo común) a las tablas.
--
-- 1) Subir cada shapefile a una tabla de paso en el esquema "carga" (ver
--    README.md de esta carpeta: ogr2ogr o QGIS). ogr2ogr deja los nombres de
--    campo en minúscula: codigo, nombre, tipo, edificio, sede, piso…
-- 2) Ejecutar este archivo en el SQL Editor de Supabase. Es "recargable":
--    si el código ya existe, actualiza la fila (on conflict … do update).
--    Corran solo los bloques de las capas que subieron.
--
-- Reglas de la plantilla: se escriben CÓDIGOS (no ids), listas separadas por
-- ";", booleanos S/N, fechas AAAA-MM-DD, coordenadas GCS_WGS_1984.
-- =============================================================================

create schema if not exists carga;

-- Funciones de ayuda (solo para la carga).
create or replace function carga.lista(t text) returns text[] language sql immutable as $$
  select coalesce(array(select trim(x) from unnest(string_to_array(t, ';')) x where trim(x) <> ''), '{}');
$$;
create or replace function carga.sn(t text) returns boolean language sql immutable as $$
  select case upper(trim(t)) when 'S' then true when 'N' then false end;
$$;
create or replace function carga.nulo(t text) returns text language sql immutable as $$
  select nullif(trim(t), '');
$$;

-- -----------------------------------------------------------------------------
-- EDIFICIO (polígono) — solo si su grupo digitalizó edificios que no tiene la
-- capa base de Rectorado (2).
-- -----------------------------------------------------------------------------
insert into public.edificio (codigo, nombre, alias, sede_id, uso, pisos, ascensor, descripcion, geom, grupo_id)
select upper(trim(c.codigo)), c.nombre, carga.lista(c.alias),
       (select id from public.sede where codigo = upper(trim(c.sede))),
       carga.nulo(c.uso), nullif(c.pisos, 0)::smallint, carga.sn(c.ascensor), carga.nulo(c.descrip),
       st_multi(st_makevalid(st_force2d(c.geom)))::geometry(MultiPolygon, 4326), coalesce(c.grupo, 13)::smallint
from carga.edificio c
on conflict (codigo) do update set
  nombre = excluded.nombre, alias = excluded.alias, sede_id = excluded.sede_id, uso = excluded.uso,
  pisos = excluded.pisos, ascensor = excluded.ascensor, descripcion = excluded.descripcion,
  geom = excluded.geom, grupo_id = excluded.grupo_id;

-- -----------------------------------------------------------------------------
-- AMBIENTE (punto) — oficina de la DTIC, CPD de cada facultad, salas de cómputo…
-- Ejemplo de fila: CODIGO = M236-CPD, NOMBRE = CPD FICCT, TIPO = CPD,
-- UNIDAD = FICCT-CPD, EDIFICIO = M236, PISO = 0, GRUPO = 13
-- -----------------------------------------------------------------------------
insert into public.ambiente (codigo, nombre, alias, tipo_ambiente_id, unidad_id, edificio_id, sede_id, piso,
                             referencia, encargado, telefono, horario, servicios, descripcion, verificado_en,
                             geom, grupo_id)
select upper(trim(c.codigo)), c.nombre, carga.lista(c.alias),
       (select id from public.tipo_ambiente where codigo = upper(trim(c.tipo))),
       (select id from public.unidad   where codigo = upper(trim(c.unidad))),
       (select id from public.edificio where codigo = upper(trim(c.edificio))),
       (select id from public.sede     where codigo = upper(trim(c.sede))),   -- vacío: lo completa la base
       c.piso::smallint, carga.nulo(c.referencia), carga.nulo(c.encargado), carga.nulo(c.telefono),
       carga.nulo(c.horario), carga.lista(c.servicios), carga.nulo(c.descrip),
       nullif(trim(c.verificado::text), '')::date,
       st_force2d(c.geom)::geometry(Point, 4326), coalesce(c.grupo, 13)::smallint
from carga.ambiente c
on conflict (codigo) do update set
  nombre = excluded.nombre, alias = excluded.alias, tipo_ambiente_id = excluded.tipo_ambiente_id,
  unidad_id = excluded.unidad_id, edificio_id = excluded.edificio_id, piso = excluded.piso,
  referencia = excluded.referencia, encargado = excluded.encargado, telefono = excluded.telefono,
  horario = excluded.horario, servicios = excluded.servicios, descripcion = excluded.descripcion,
  verificado_en = excluded.verificado_en, geom = excluded.geom, grupo_id = excluded.grupo_id;

-- -----------------------------------------------------------------------------
-- PUNTO_INTERES (punto) — entradas, extintores, botiquines, sanitarios…
-- -----------------------------------------------------------------------------
insert into public.punto_interes (codigo, tipo_punto_id, nombre, edificio_id, sede_id, piso, accesible, nota,
                                  extintor_agente, extintor_kg, extintor_vence, verificado_en, geom, grupo_id)
select upper(trim(c.codigo)),
       (select id from public.tipo_punto where codigo = upper(trim(c.tipo))),
       carga.nulo(c.nombre),
       (select id from public.edificio where codigo = upper(trim(c.edificio))),
       (select id from public.sede     where codigo = upper(trim(c.sede))),
       c.piso::smallint, carga.sn(c.accesible), carga.nulo(c.nota),
       carga.nulo(upper(c.ext_agente)), nullif(c.ext_kg, 0), nullif(trim(c.ext_vence::text), '')::date,
       nullif(trim(c.verificado::text), '')::date,
       st_force2d(c.geom)::geometry(Point, 4326), coalesce(c.grupo, 13)::smallint
from carga.punto_interes c
on conflict (codigo) do update set
  tipo_punto_id = excluded.tipo_punto_id, nombre = excluded.nombre, edificio_id = excluded.edificio_id,
  piso = excluded.piso, accesible = excluded.accesible, nota = excluded.nota,
  extintor_agente = excluded.extintor_agente, extintor_kg = excluded.extintor_kg,
  extintor_vence = excluded.extintor_vence, verificado_en = excluded.verificado_en,
  geom = excluded.geom, grupo_id = excluded.grupo_id;

-- -----------------------------------------------------------------------------
-- VIA (línea) — senderos desde la entrada de la sede hasta sus edificios.
-- Recuerden: snapping, cortar en cada cruce, cada ENTRADA toca un sendero.
-- (st_dump separa las multilíneas: el modelo pide un tramo por fila.)
-- -----------------------------------------------------------------------------
insert into public.via (codigo, tipo_via_id, nombre, sede_id, superficie, techado, accesible, verificado_en, geom, grupo_id)
select case when d.n = 1 then upper(trim(c.codigo)) else upper(trim(c.codigo)) || '-' || d.path[1] end,
       (select id from public.tipo_via where codigo = upper(trim(c.tipo))),
       carga.nulo(c.nombre), (select id from public.sede where codigo = upper(trim(c.sede))),
       carga.nulo(lower(c.superficie)), carga.sn(c.techado), carga.sn(c.accesible),
       nullif(trim(c.verificado::text), '')::date,
       st_force2d(d.geom)::geometry(LineString, 4326), coalesce(c.grupo, 13)::smallint
from carga.via c
cross join lateral (select g.path, g.geom, count(*) over () as n from st_dump(c.geom) g) d
on conflict (codigo) do update set
  tipo_via_id = excluded.tipo_via_id, nombre = excluded.nombre, superficie = excluded.superficie,
  techado = excluded.techado, accesible = excluded.accesible, verificado_en = excluded.verificado_en,
  geom = excluded.geom, grupo_id = excluded.grupo_id;

-- -----------------------------------------------------------------------------
-- Controles después de cargar (deberían devolver 0 filas)
-- -----------------------------------------------------------------------------
-- select * from public.v_ambiente_fuera_de_edificio;  -- puntos a <10 m pero fuera del polígono
-- select * from public.v_via_desconectada;            -- tramos sueltos
-- select * from public.v_entrada_sin_via;             -- entradas que la ruta no alcanza

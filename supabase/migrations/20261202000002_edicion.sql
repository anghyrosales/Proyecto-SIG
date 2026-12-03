-- =============================================================================
-- Migración 4: edición desde la web (solo usuarios con sesión iniciada).
--
-- Funciones que la app llama por RPC para guardar lo que el equipo marca o
-- corrige en el mapa. Reciben CÓDIGOS (no ids) y coordenadas, y respetan todas
-- las reglas del modelo común (sede automática, piso válido, tolerancia de 10 m
-- al edificio, códigos en mayúsculas…): si algo no cumple, la base devuelve el
-- mensaje de error y la app lo muestra.
--
-- No cambia ninguna tabla. Ejecutar DESPUÉS de 20261202000001_permisos.sql.
-- =============================================================================

set search_path = public, extensions;

create or replace function public.texto_a_lista(j jsonb) returns text[]
language sql immutable as $$
  select coalesce(array(
    select trim(x) from jsonb_array_elements_text(coalesce(j, '[]'::jsonb)) x where trim(x) <> ''
  ), '{}');
$$;

-- -----------------------------------------------------------------------------
-- guardar_ambiente: crea o actualiza un lugar (oficina, CPD, sala de cómputo…).
-- p = { codigo, codigo_original?, nombre, tipo, unidad?, edificio?, sede?, piso?,
--       referencia?, encargado?, telefono?, horario?, servicios[], alias[],
--       descripcion?, verificado_en?, lon, lat, grupo_id }
-- -----------------------------------------------------------------------------
create or replace function public.guardar_ambiente(p jsonb)
returns text
language plpgsql
security invoker
set search_path = public, extensions
as $$
declare
  v_cod   text := upper(trim(coalesce(p->>'codigo', '')));
  v_orig  text := nullif(upper(trim(coalesce(p->>'codigo_original', ''))), '');
  v_tipo  smallint;
  v_uni   integer;
  v_edif  integer;
  v_sede  smallint;
  v_geom  geometry(Point, 4326);
begin
  if v_cod = '' then raise exception 'Falta el código del lugar'; end if;
  if coalesce(trim(p->>'nombre'), '') = '' then raise exception 'Falta el nombre del lugar'; end if;

  select id into v_tipo from tipo_ambiente where codigo = upper(p->>'tipo');
  if v_tipo is null then raise exception 'Tipo de lugar desconocido: %', p->>'tipo'; end if;

  if nullif(p->>'unidad', '') is not null then
    select id into v_uni from unidad where codigo = p->>'unidad';
    if v_uni is null then raise exception 'No existe la unidad %', p->>'unidad'; end if;
  end if;
  if nullif(p->>'edificio', '') is not null then
    select id into v_edif from edificio where codigo = p->>'edificio';
    if v_edif is null then raise exception 'No existe el edificio %', p->>'edificio'; end if;
  end if;
  if v_edif is null and nullif(p->>'sede', '') is not null then
    select id into v_sede from sede where codigo = p->>'sede';
  end if;

  if p->>'lon' is null or p->>'lat' is null then raise exception 'Falta la ubicación (marque el punto en el mapa)'; end if;
  v_geom := st_setsrid(st_makepoint((p->>'lon')::float8, (p->>'lat')::float8), 4326);

  if v_orig is not null then
    update ambiente set
      codigo = v_cod, nombre = trim(p->>'nombre'), alias = texto_a_lista(p->'alias'),
      tipo_ambiente_id = v_tipo, unidad_id = v_uni, edificio_id = v_edif,
      sede_id = case when v_edif is null then coalesce(v_sede, sede_id) else null end,
      piso = nullif(p->>'piso', '')::smallint,
      referencia = nullif(trim(p->>'referencia'), ''), encargado = nullif(trim(p->>'encargado'), ''),
      telefono = nullif(trim(p->>'telefono'), ''), horario = nullif(trim(p->>'horario'), ''),
      servicios = texto_a_lista(p->'servicios'), descripcion = nullif(trim(p->>'descripcion'), ''),
      verificado_en = nullif(p->>'verificado_en', '')::date, geom = v_geom
    where codigo = v_orig;
    if not found then raise exception 'No existe el lugar %', v_orig; end if;
  else
    if exists (select 1 from ambiente where codigo = v_cod) then
      raise exception 'Ya existe un lugar con el código %', v_cod using hint = 'Use otro código (por ejemplo agregue un número al final).';
    end if;
    insert into ambiente (codigo, nombre, alias, tipo_ambiente_id, unidad_id, edificio_id, sede_id, piso,
                          referencia, encargado, telefono, horario, servicios, descripcion, verificado_en,
                          geom, grupo_id)
    values (v_cod, trim(p->>'nombre'), texto_a_lista(p->'alias'), v_tipo, v_uni, v_edif, v_sede,
            nullif(p->>'piso', '')::smallint,
            nullif(trim(p->>'referencia'), ''), nullif(trim(p->>'encargado'), ''), nullif(trim(p->>'telefono'), ''),
            nullif(trim(p->>'horario'), ''), texto_a_lista(p->'servicios'), nullif(trim(p->>'descripcion'), ''),
            nullif(p->>'verificado_en', '')::date, v_geom, nullif(p->>'grupo_id', '')::smallint);
  end if;
  return v_cod;
end;
$$;

create or replace function public.borrar_ambiente(p_codigo text)
returns void
language plpgsql
security invoker
set search_path = public, extensions
as $$
begin
  delete from ambiente where codigo = p_codigo;
  if not found then raise exception 'No existe el lugar %', p_codigo; end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- guardar_edificio: crea o corrige un edificio. geom = geometría GeoJSON
-- (Polygon o MultiPolygon, WGS84); al actualizar se puede omitir.
-- -----------------------------------------------------------------------------
create or replace function public.guardar_edificio(p jsonb)
returns text
language plpgsql
security invoker
set search_path = public, extensions
as $$
declare
  v_cod  text := upper(trim(coalesce(p->>'codigo', '')));
  v_orig text := nullif(upper(trim(coalesce(p->>'codigo_original', ''))), '');
  v_sede smallint;
  v_geom geometry(MultiPolygon, 4326);
begin
  if v_cod = '' then raise exception 'Falta el código del edificio'; end if;
  if coalesce(trim(p->>'nombre'), '') = '' then raise exception 'Falta el nombre del edificio'; end if;
  select id into v_sede from sede where codigo = coalesce(nullif(p->>'sede', ''), 'CAMPUS');
  if v_sede is null then raise exception 'No existe la sede %', p->>'sede'; end if;
  if p->'geom' is not null and jsonb_typeof(p->'geom') = 'object' then
    v_geom := st_multi(st_collectionextract(st_makevalid(st_setsrid(st_geomfromgeojson((p->'geom')::text), 4326)), 3));
  end if;

  if v_orig is not null then
    update edificio set
      codigo = v_cod, nombre = trim(p->>'nombre'), alias = texto_a_lista(p->'alias'), sede_id = v_sede,
      uso = nullif(p->>'uso', ''), pisos = nullif(p->>'pisos', '')::smallint,
      ascensor = (p->>'ascensor')::boolean, descripcion = nullif(trim(p->>'descripcion'), ''),
      geom = coalesce(v_geom, geom)
    where codigo = v_orig;
    if not found then raise exception 'No existe el edificio %', v_orig; end if;
  else
    if exists (select 1 from edificio where codigo = v_cod) then
      raise exception 'Ya existe un edificio con el código %', v_cod;
    end if;
    insert into edificio (codigo, nombre, alias, sede_id, uso, pisos, ascensor, descripcion, geom, grupo_id)
    values (v_cod, trim(p->>'nombre'), texto_a_lista(p->'alias'), v_sede, nullif(p->>'uso', ''),
            nullif(p->>'pisos', '')::smallint, (p->>'ascensor')::boolean, nullif(trim(p->>'descripcion'), ''),
            v_geom, nullif(p->>'grupo_id', '')::smallint);
  end if;
  return v_cod;
end;
$$;

-- -----------------------------------------------------------------------------
-- guardar_unidad: corrige los datos de una unidad existente (facultad, CPD, DTIC).
-- -----------------------------------------------------------------------------
create or replace function public.guardar_unidad(p jsonb)
returns text
language plpgsql
security invoker
set search_path = public, extensions
as $$
begin
  if coalesce(trim(p->>'nombre'), '') = '' then raise exception 'Falta el nombre'; end if;
  update unidad set
    nombre = trim(p->>'nombre'), sigla = nullif(trim(p->>'sigla'), ''), alias = texto_a_lista(p->'alias'),
    responsable = nullif(trim(p->>'responsable'), ''), cargo_responsable = nullif(trim(p->>'cargo_responsable'), ''),
    descripcion = nullif(trim(p->>'descripcion'), ''), servicios = texto_a_lista(p->'servicios'),
    correo = nullif(trim(p->>'correo'), ''), web = nullif(trim(p->>'web'), '')
  where codigo = p->>'codigo';
  if not found then raise exception 'No existe la unidad %', p->>'codigo'; end if;
  return p->>'codigo';
end;
$$;

-- Solo el equipo (con sesión) puede usar estas funciones; los visitantes no.
revoke execute on function public.guardar_ambiente(jsonb) from public, anon;
revoke execute on function public.borrar_ambiente(text)   from public, anon;
revoke execute on function public.guardar_edificio(jsonb) from public, anon;
revoke execute on function public.guardar_unidad(jsonb)   from public, anon;
grant  execute on function public.guardar_ambiente(jsonb) to authenticated;
grant  execute on function public.borrar_ambiente(text)   to authenticated;
grant  execute on function public.guardar_edificio(jsonb) to authenticated;
grant  execute on function public.guardar_unidad(jsonb)   to authenticated;

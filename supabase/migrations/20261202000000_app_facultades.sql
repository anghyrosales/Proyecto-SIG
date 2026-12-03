-- =============================================================================
-- Migración 2: funciones de la app del grupo 13 (DTIC — DTIC y CPD facultativos)
--
-- NO cambia ninguna tabla del modelo común: solo agrega funciones de LECTURA
-- que la app web llama por RPC. Se puede borrar sin afectar los datos.
-- Ejecutar DESPUÉS de 20261119000000_modelo_datos.sql.
-- =============================================================================

set search_path = public, extensions;

-- -----------------------------------------------------------------------------
-- mapa_capas(): todas las capas en GeoJSON listas para Leaflet, en una sola
-- llamada. Las propiedades ya vienen con tipo, color, unidad, edificio y sede.
-- -----------------------------------------------------------------------------
create or replace function public.mapa_capas()
returns jsonb
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select jsonb_build_object(
    'sedes', (
      select jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(jsonb_build_object(
        'type', 'Feature', 'id', s.codigo, 'geometry', st_asgeojson(s.geom, 7)::jsonb,
        'properties', jsonb_build_object('codigo', s.codigo, 'nombre', s.nombre, 'tipo', s.tipo,
                                         'municipio', s.municipio, 'direccion', s.direccion, 'area_m2', s.area_m2))), '[]'::jsonb))
      from public.sede s where s.geom is not null),

    'edificios', (
      select jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(jsonb_build_object(
        'type', 'Feature', 'id', e.codigo, 'geometry', st_asgeojson(e.geom, 7)::jsonb,
        'properties', jsonb_build_object('codigo', e.codigo, 'nombre', e.nombre, 'alias', e.alias, 'sede', s.codigo,
                                         'uso', e.uso, 'pisos', e.pisos, 'ascensor', e.ascensor,
                                         'descripcion', e.descripcion, 'area_m2', e.area_m2, 'grupo_id', e.grupo_id,
                                         'lon', st_x(e.centro), 'lat', st_y(e.centro),
                                         'foto', (select f.ruta from public.foto f where f.edificio_id = e.id
                                                  order by f.principal desc, f.id limit 1)))), '[]'::jsonb))
      from public.edificio e join public.sede s on s.id = e.sede_id where e.geom is not null),

    'areas', (
      select jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(jsonb_build_object(
        'type', 'Feature', 'id', a.codigo, 'geometry', st_asgeojson(a.geom, 7)::jsonb,
        'properties', jsonb_build_object('codigo', a.codigo, 'nombre', coalesce(a.nombre, t.nombre), 'tipo', t.codigo,
                                         'tipo_nombre', t.nombre, 'categoria', t.categoria, 'color', t.color,
                                         'material', a.material, 'capacidad', a.capacidad, 'acceso', a.acceso,
                                         'nota', a.nota, 'area_m2', a.area_m2, 'grupo_id', a.grupo_id))), '[]'::jsonb))
      from public.area a join public.tipo_area t on t.id = a.tipo_area_id),

    'vias', (
      select jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(jsonb_build_object(
        'type', 'Feature', 'id', v.codigo, 'geometry', st_asgeojson(v.geom, 7)::jsonb,
        'properties', jsonb_build_object('codigo', v.codigo, 'nombre', v.nombre, 'tipo', t.codigo,
                                         'tipo_nombre', t.nombre, 'categoria', t.categoria, 'color', t.color,
                                         'superficie', v.superficie, 'techado', v.techado, 'accesible', v.accesible,
                                         'longitud_m', v.longitud_m, 'grupo_id', v.grupo_id))), '[]'::jsonb))
      from public.via v join public.tipo_via t on t.id = v.tipo_via_id),

    'ambientes', (
      select jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(jsonb_build_object(
        'type', 'Feature', 'id', a.codigo, 'geometry', st_asgeojson(a.geom, 7)::jsonb,
        'properties', jsonb_build_object('codigo', a.codigo, 'nombre', a.nombre, 'alias', a.alias,
                                         'tipo', a.tipo, 'tipo_nombre', a.tipo_nombre, 'categoria', a.categoria,
                                         'color', a.color, 'icono', a.icono,
                                         'unidad', a.unidad, 'unidad_nombre', a.unidad_nombre,
                                         'edificio', a.edificio, 'edificio_nombre', a.edificio_nombre, 'sede', a.sede,
                                         'piso', a.piso, 'referencia', a.referencia, 'encargado', a.encargado,
                                         'telefono', a.telefono, 'horario', a.horario, 'servicios', a.servicios,
                                         'descripcion', a.descripcion, 'verificado_en', a.verificado_en,
                                         'llegada_sin_escaleras', a.llegada_sin_escaleras, 'grupo_id', a.grupo_id,
                                         'foto', (select f.ruta from public.foto f where f.ambiente_id = a.id
                                                  order by f.principal desc, f.id limit 1)))), '[]'::jsonb))
      from public.v_ambiente a),

    'puntos', (
      select jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(jsonb_build_object(
        'type', 'Feature', 'id', p.codigo, 'geometry', st_asgeojson(p.geom, 7)::jsonb,
        'properties', jsonb_build_object('codigo', p.codigo, 'nombre', coalesce(p.nombre, p.tipo_nombre),
                                         'tipo', p.tipo, 'tipo_nombre', p.tipo_nombre, 'categoria', p.categoria,
                                         'color', p.color, 'icono', p.icono, 'edificio', p.edificio, 'sede', p.sede,
                                         'piso', p.piso, 'accesible', p.accesible, 'nota', p.nota,
                                         'extintor_agente', p.extintor_agente, 'extintor_kg', p.extintor_kg,
                                         'extintor_vence', p.extintor_vence, 'verificado_en', p.verificado_en,
                                         'llegada_sin_escaleras', p.llegada_sin_escaleras, 'grupo_id', p.grupo_id))), '[]'::jsonb))
      from public.v_punto_interes p),

    'unidades', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'codigo', u.codigo, 'nombre', u.nombre, 'sigla', u.sigla, 'alias', u.alias, 'tipo', u.tipo,
        'padre', pa.codigo, 'responsable', u.responsable, 'cargo_responsable', u.cargo_responsable,
        'descripcion', u.descripcion, 'servicios', u.servicios, 'correo', u.correo, 'web', u.web,
        'grupo_id', u.grupo_id) order by u.nombre), '[]'::jsonb)
      from public.unidad u left join public.unidad pa on pa.id = u.padre_id),

    'leyenda', (
      select coalesce(jsonb_agg(to_jsonb(l) order by l.capa, l.orden), '[]'::jsonb) from public.v_leyenda l)
  );
$$;
comment on function public.mapa_capas() is 'App Facultades: todas las capas en GeoJSON en una llamada.';

-- -----------------------------------------------------------------------------
-- consulta_espacial(): "¿qué oficinas hay dentro de esta sede / este edificio?"
-- Usa st_contains sobre el polígono real (no sobre el campo sede_id), que es lo
-- que pide el ingeniero como consulta espacial. Para edificio se acepta la
-- tolerancia GPS de 10 m del modelo.
-- -----------------------------------------------------------------------------
create or replace function public.consulta_espacial(
  p_sede      text default null,   -- código de sede: CAMPUS, CU, VALLECITO…
  p_edificio  text default null,   -- código de edificio: M236, CAMPUS-ADM…
  p_categoria text default null,   -- administrativo, academico, servicios…
  p_tipo      text default null    -- OFICINA, SECRETARIA, KIOSCO…
)
returns table (codigo text, nombre text, tipo text, categoria text, unidad_nombre text,
               edificio text, sede text, piso smallint, lon double precision, lat double precision)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select a.codigo, a.nombre, a.tipo, a.categoria, a.unidad_nombre, a.edificio, a.sede, a.piso,
         st_x(a.geom), st_y(a.geom)
  from public.v_ambiente a
  where (p_categoria is null or a.categoria = p_categoria)
    and (p_tipo is null or a.tipo = p_tipo)
    and (p_sede is null or exists (
          select 1 from public.sede s where s.codigo = p_sede and s.geom is not null and st_contains(s.geom, a.geom)))
    and (p_edificio is null or exists (
          select 1 from public.edificio e where e.codigo = p_edificio and e.geom is not null
            and st_dwithin(e.geom::geography, a.geom::geography, 10)))
  order by a.sede, a.edificio, a.piso nulls first, a.nombre;
$$;
comment on function public.consulta_espacial is 'App Facultades: ambientes dentro del polígono de una sede o un edificio.';

-- -----------------------------------------------------------------------------
-- cercanos(): lo que hay a menos de radio_m de una coordenada (GPS del celular).
-- Lo usa el modo "Apuntar con el celular" (punto 21) y "¿Qué hay cerca?".
-- -----------------------------------------------------------------------------
create or replace function public.cercanos(lon double precision, lat double precision, radio_m integer default 100)
returns table (capa text, codigo text, nombre text, tipo text, distancia_m numeric,
               lon_obj double precision, lat_obj double precision)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with yo as (select st_setsrid(st_makepoint(lon, lat), 4326)::geography as g)
  select * from (
    select 'ambiente'::text, a.codigo, a.nombre, a.tipo,
           round(st_distance(a.geom::geography, yo.g)::numeric, 1), st_x(a.geom), st_y(a.geom)
    from public.v_ambiente a, yo where st_dwithin(a.geom::geography, yo.g, radio_m)
    union all
    select 'edificio', e.codigo, e.nombre, e.uso,
           round(st_distance(e.geom::geography, yo.g)::numeric, 1), st_x(e.centro), st_y(e.centro)
    from public.edificio e, yo where e.geom is not null and st_dwithin(e.geom::geography, yo.g, radio_m)
    union all
    select 'punto_interes', p.codigo, coalesce(p.nombre, p.tipo_nombre), p.tipo,
           round(st_distance(p.geom::geography, yo.g)::numeric, 1), st_x(p.geom), st_y(p.geom)
    from public.v_punto_interes p, yo where st_dwithin(p.geom::geography, yo.g, radio_m)
  ) r
  order by 5
  limit 100;
$$;
comment on function public.cercanos is 'App Facultades: elementos a menos de radio_m metros de una coordenada.';

grant execute on function public.mapa_capas()                               to anon, authenticated;
grant execute on function public.consulta_espacial(text, text, text, text)  to anon, authenticated;
grant execute on function public.cercanos(double precision, double precision, integer) to anon, authenticated;
grant execute on function public.buscar(text)                               to anon, authenticated;
grant execute on function public.ruta(double precision, double precision, double precision, double precision, boolean, integer) to anon, authenticated;

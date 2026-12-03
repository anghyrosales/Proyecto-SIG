-- =============================================================================
-- Migración 6: lista de TODAS las sedes para la app (con o sin polígono).
-- mapa_capas() solo trae las sedes digitalizadas; los formularios necesitan
-- también las de provincia para registrar los CPD de las Facultades Integrales.
-- Devuelve un punto de referencia por sede: el centro de su polígono o, si no
-- tiene, el promedio de los lugares ya cargados en ella. Solo lectura.
-- =============================================================================

set search_path = public, extensions;

create or replace function public.lista_sedes()
returns table (codigo text, nombre text, tipo text, municipio text, direccion text,
               lon double precision, lat double precision, lugares bigint)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select s.codigo, s.nombre, s.tipo, s.municipio, s.direccion,
         st_x(p.punto), st_y(p.punto),
         (select count(*) from ambiente a where a.sede_id = s.id)
  from sede s
  left join lateral (
    select coalesce(st_pointonsurface(s.geom),
                    (select st_centroid(st_collect(a.geom)) from ambiente a where a.sede_id = s.id)) as punto
  ) p on true
  order by (s.tipo = 'campus') desc, (s.tipo = 'sede_provincial'), s.nombre;
$$;
comment on function public.lista_sedes() is 'App grupo 13: todas las sedes (con o sin polígono) y un punto de referencia.';

grant execute on function public.lista_sedes() to anon, authenticated;

-- =============================================================================
-- Migración 5: historial de cambios (quién creó, modificó o borró qué).
--
-- Tabla PROPIA de la app del grupo 13: no cambia ninguna tabla del modelo común.
-- Se llena sola con triggers sobre ambiente, edificio y unidad, así que registra
-- los cambios hechos desde la web y también desde el SQL Editor.
-- Solo el equipo (con sesión) puede leerla; nadie la escribe a mano.
-- Ejecutar DESPUÉS de 20261202000002_edicion.sql.
-- =============================================================================

set search_path = public, extensions;

create table if not exists public.historial (
  id         bigint generated always as identity primary key,
  tabla      text not null check (tabla in ('ambiente', 'edificio', 'unidad')),
  codigo     text not null,
  accion     text not null check (accion in ('crear', 'modificar', 'borrar')),
  antes      jsonb,
  despues    jsonb,
  usuario    text not null,
  creado_en  timestamptz not null default now()
);
create index if not exists historial_codigo_idx on public.historial (tabla, codigo);
create index if not exists historial_fecha_idx  on public.historial (creado_en desc);
comment on table public.historial is 'App grupo 13: registro automático de cambios en ambiente, edificio y unidad.';

-- Fila → jsonb legible: la geometría va como GeoJSON y se quitan los campos automáticos.
create or replace function public.historial_fila(r jsonb)
returns jsonb
language sql
immutable
set search_path = public, extensions
as $$
  select (r - 'geom' - 'centro' - 'creado_en' - 'actualizado_en')
         || case when r ? 'geom' and r->>'geom' is not null
                 then jsonb_build_object('geom', st_asgeojson((r->>'geom')::geometry, 7)::jsonb)
                 else '{}'::jsonb end;
$$;

-- Quién hizo el cambio: el correo de la sesión de Supabase; desde el SQL Editor, el rol.
create or replace function public.historial_registrar()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_usuario text := coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email',
    session_user);
  v_antes   jsonb := case when tg_op in ('UPDATE', 'DELETE') then historial_fila(to_jsonb(old)) end;
  v_despues jsonb := case when tg_op in ('INSERT', 'UPDATE') then historial_fila(to_jsonb(new)) end;
begin
  -- Un UPDATE que no cambia nada (por ejemplo, guardar sin tocar) no se registra.
  if tg_op = 'UPDATE' and v_antes = v_despues then
    return new;
  end if;
  insert into historial (tabla, codigo, accion, antes, despues, usuario)
  values (tg_table_name,
          coalesce(v_despues ->> 'codigo', v_antes ->> 'codigo'),
          case tg_op when 'INSERT' then 'crear' when 'UPDATE' then 'modificar' else 'borrar' end,
          v_antes, v_despues, v_usuario);
  return coalesce(new, old);
end;
$$;

drop trigger if exists historial_ambiente on public.ambiente;
create trigger historial_ambiente after insert or update or delete on public.ambiente
  for each row execute function public.historial_registrar();
drop trigger if exists historial_edificio on public.edificio;
create trigger historial_edificio after insert or update or delete on public.edificio
  for each row execute function public.historial_registrar();
drop trigger if exists historial_unidad on public.unidad;
create trigger historial_unidad after insert or update or delete on public.unidad
  for each row execute function public.historial_registrar();

-- Seguridad: solo el equipo lee; nadie escribe directo (lo hace el trigger).
alter table public.historial enable row level security;
drop policy if exists historial_lectura_equipo on public.historial;
create policy historial_lectura_equipo on public.historial for select to authenticated using (true);
revoke all on public.historial from anon, public;
revoke insert, update, delete on public.historial from authenticated;
grant select on public.historial to authenticated;
revoke execute on function public.historial_registrar() from public, anon, authenticated;

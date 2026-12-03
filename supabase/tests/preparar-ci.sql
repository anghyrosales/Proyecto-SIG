-- Prepara un PostgreSQL común (sin Supabase) para correr las migraciones y las
-- pruebas, por ejemplo en GitHub Actions: crea los roles y esquemas que Supabase
-- trae de fábrica. NO se ejecuta en Supabase (allí ya existen).
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema if not exists extensions;
create schema if not exists storage;
create table if not exists storage.buckets (id text primary key, name text, public boolean);
create table if not exists storage.objects (id serial, bucket_id text);
alter table storage.objects enable row level security;
create extension if not exists postgis with schema extensions;

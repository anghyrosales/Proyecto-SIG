-- =============================================================================
-- Sedes de provincia de las Facultades Integrales (grupo 13), para poder
-- registrar sus CPD. Sin polígono por ahora (geom vacía): se puede digitalizar
-- después. Ejecutar DESPUÉS de 01 y 02. Se puede ejecutar varias veces.
--
-- Fuentes de la ciudad de cada facultad:
--   Chaco → Camiri, Nor-Este (FINE) → San Julián, Ichilo (FINI) → Yapacaní:
--   publicaciones de la UAGRM y prensa (ver docs/datos-y-fuentes.md).
--   Norte → Montero, Valles Cruceños → Vallegrande, Chiquitana → San Ignacio de
--   Velasco: ⚠ VERIFICAR antes de cargar lugares.
-- =============================================================================

insert into public.sede (codigo, nombre, tipo, municipio, grupo_id) values
  ('CAMIRI',      'Sede Camiri (Facultad Integral del Chaco)',                 'sede_provincial', 'Camiri',                 13),
  ('SAN_JULIAN',  'Sede San Julián (Facultad Integral del Nor-Este)',          'sede_provincial', 'San Julián',             13),
  ('YAPACANI',    'Sede Yapacaní (Facultad Integral de Ichilo)',               'sede_provincial', 'Yapacaní',               13),
  ('MONTERO',     'Sede Montero (Facultad Integral del Norte)',                'sede_provincial', 'Montero',                13), -- verificar
  ('VALLEGRANDE', 'Sede Vallegrande (Facultad Integral de los Valles Cruceños)', 'sede_provincial', 'Vallegrande',          13), -- verificar
  ('SAN_IGNACIO', 'Sede San Ignacio (Facultad Integral Chiquitana)',           'sede_provincial', 'San Ignacio de Velasco', 13)  -- verificar
on conflict (codigo) do nothing;

-- La Facultad Integral de Ichilo usa la sigla FINI en sus publicaciones (su código
-- en el modelo sigue siendo FIICH, que es lo que une los datos).
update public.unidad set sigla = 'FINI', alias = array(select distinct unnest(alias || array['FINI', 'Ichilo', 'Yapacaní']))
where codigo = 'FIICH';
update public.unidad set nombre = 'Centro de Procesamiento de Datos FINI', alias = array(select distinct unnest(alias || array['CPD FINI']))
where codigo = 'FIICH-CPD';

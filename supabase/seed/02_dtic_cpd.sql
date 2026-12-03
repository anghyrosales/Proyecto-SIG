-- =============================================================================
-- Grupo 13 (DTIC): "DTIC, CPD facultativos".
-- Ejecutar DESPUÉS de 01_facultades.sql. Se puede ejecutar varias veces.
--
-- Según el modelo común:
--   * DTIC es una UNIDAD tipo 'direccion' (sin geometría).
--   * Cada CPD facultativo es una UNIDAD tipo 'centro' cuyo padre es su facultad:
--     código <FACULTAD>-CPD  →  FICCT-CPD, FCET-CPD…
--   * Los LUGARES (la oficina de la DTIC, la sala de servidores de cada CPD, las
--     salas de cómputo) son AMBIENTES con tipo OFICINA, CPD o SALA_COMPUTO y
--     un punto GPS tomado en la puerta. Ver el ejemplo al final.
-- =============================================================================

-- 1) La DTIC. ⚠ Verificar el nombre oficial y, si Rectorado (grupo 2) ya publicó
--    su organigrama, poner como padre la unidad de la que depende.
insert into public.unidad (codigo, nombre, sigla, alias, tipo, cargo_responsable, descripcion, servicios, grupo_id) values
  ('DTIC', 'Dirección de Tecnologías de Información y Comunicación', 'DTIC',
   '{"Tecnologías de Información","Sistemas","Soporte técnico"}', 'direccion', 'Director(a)',
   'Administra la red, los sistemas y los servidores de la universidad.',
   '{"Soporte técnico","Cuentas de correo institucional","Red e internet"}', 13)
on conflict (codigo) do nothing;

-- 2) Un CPD por cada facultad cargada (si alguna facultad no tiene CPD, bórrenlo).
insert into public.unidad (codigo, nombre, sigla, alias, tipo, padre_id, cargo_responsable, servicios, grupo_id)
select f.codigo || '-CPD',
       'Centro de Procesamiento de Datos ' || coalesce(f.sigla, f.codigo),
       'CPD',
       array['Centro de cómputo ' || coalesce(f.sigla, f.codigo), 'CPD ' || coalesce(f.sigla, f.codigo)],
       'centro', f.id, 'Encargado(a) del CPD',
       '{"Soporte técnico","Laboratorios de computación","Red de la facultad"}', 13
from public.unidad f
where f.tipo = 'facultad'
on conflict (codigo) do nothing;

-- =============================================================================
-- 3) EJEMPLO para cargar un lugar (cambien los datos y quiten los "--").
--    La coordenada va (LONGITUD, LATITUD): al revés que en Google Maps.
-- =============================================================================
-- insert into public.ambiente (codigo, nombre, tipo_ambiente_id, unidad_id, sede_id, piso,
--                              referencia, encargado, horario, telefono, servicios, geom, grupo_id)
-- values (
--   'CAMPUS-CPD-FICCT',                                         -- código único, MAYÚSCULAS
--   'CPD FICCT',                                                -- nombre en el mapa
--   (select id from public.tipo_ambiente where codigo = 'CPD'), -- OFICINA, CPD o SALA_COMPUTO
--   (select id from public.unidad where codigo = 'FICCT-CPD'),  -- DTIC o <FACULTAD>-CPD
--   (select id from public.sede where codigo = 'CAMPUS'),
--   0,                                                          -- 0 = planta baja
--   'Planta baja, al fondo del pasillo',
--   'Ing. Nombre Apellido',
--   'Lun–Vie 08:00–12:00 y 14:30–18:30',
--   '3-355-5555 int. 000',
--   '{"Soporte técnico","Préstamo de laboratorio"}',
--   ST_SetSRID(ST_MakePoint(-63.19254, -17.77612), 4326),
--   13
-- );

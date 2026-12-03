-- =============================================================================
-- Las 18 facultades como UNIDADES (tipo = 'facultad', sin geometría).
--
-- El grupo 13 (DTIC) las necesita como PADRE de cada CPD facultativo
-- (FICCT-CPD → FICCT). Quedan con grupo_id = 9 porque el organigrama de las
-- facultades le corresponde al grupo 9 (FACULT); "on conflict do nothing" evita
-- duplicarlas si se juntan las bases.
--
-- ⚠ Las SIGLAS marcadas "verificar" son una propuesta: confírmenlas antes de
--   ejecutar 02_dtic_cpd.sql, porque el código de cada CPD sale de ellas. Responsable/cargo quedan vacíos para completar en campo.
-- =============================================================================

insert into public.unidad (codigo, nombre, sigla, alias, tipo, cargo_responsable, grupo_id) values
  ('FICCT',   'Facultad de Ingeniería en Ciencias de la Computación y Telecomunicaciones', 'FICCT', '{"Computación","Informática","Sistemas","Redes"}', 'facultad', 'Decano(a)', 9),
  ('FCET',    'Facultad de Ciencias Exactas y Tecnología',                               'FCET',  '{"Tecnología","Ingeniería"}',                         'facultad', 'Decano(a)', 9),
  ('FCEE',    'Facultad de Ciencias Económicas y Empresariales',                          'FCEE',  '{"Económicas","Administración"}',                     'facultad', 'Decano(a)', 9),
  ('FCEAF',   'Facultad de Ciencias Contables, Auditoría, Sistemas de Control de Gestión y Finanzas', 'FCEAF', '{"Contaduría","Auditoría","Contables"}',            'facultad', 'Decano(a)', 9), -- verificar sigla
  ('FCHDA',   'Facultad de Ciencias del Hábitat, Diseño y Arte',                          'FCHDA', '{"Arquitectura","Hábitat"}',                         'facultad', 'Decano(a)', 9), -- verificar sigla
  ('FH',      'Facultad de Humanidades',                                                  'FH',    '{"Humanidades"}',                                     'facultad', 'Decano(a)', 9), -- verificar sigla
  ('FCSH',    'Facultad de Ciencias de la Salud Humana',                                  'FCSH',  '{"Medicina","Salud"}',                                'facultad', 'Decano(a)', 9), -- verificar sigla
  ('FCJ',     'Facultad de Ciencias Jurídicas, Políticas, Sociales y Relaciones Internacionales', 'FCJ', '{"Derecho","Jurídicas","FCJPSRI"}',                   'facultad', 'Decano(a)', 9), -- verificar sigla
  ('FCV',     'Facultad de Ciencias Veterinarias',                                        'FCV',   '{"Veterinaria"}',                                     'facultad', 'Decano(a)', 9), -- verificar sigla
  ('FCA',     'Facultad de Ciencias Agrícolas',                                           'FCA',   '{"Agronomía","Agrícolas"}',                          'facultad', 'Decano(a)', 9), -- verificar sigla
  ('FPOLI',   'Facultad Politécnica',                                                     'FPOLI', '{"Politécnica"}',                                     'facultad', 'Decano(a)', 9), -- verificar sigla
  ('FCFB',    'Facultad de Ciencias Farmacéuticas y Bioquímicas',                         'FCFB',  '{"Farmacia","Bioquímica","BYF"}',                          'facultad', 'Decano(a)', 9), -- verificar sigla
  ('FICHACO', 'Facultad Integral del Chaco',                                              'FICH',  '{"Chaco"}',                                           'facultad', 'Decano(a)', 9), -- verificar sigla
  ('FINOR',   'Facultad Integral del Norte',                                              'FINOR', '{"Norte"}',                                           'facultad', 'Decano(a)', 9), -- verificar sigla
  ('FINE',    'Facultad Integral del Nor-Este',                                           'FINE',  '{"Nor-Este","Noreste"}',                             'facultad', 'Decano(a)', 9), -- verificar sigla
  ('FIVC',    'Facultad Integral de los Valles Cruceños',                                 'FIVC',  '{"Valles"}',                                          'facultad', 'Decano(a)', 9), -- verificar sigla
  ('FIICH',   'Facultad Integral de Ichilo',                                              'FIICH', '{"Ichilo"}',                                          'facultad', 'Decano(a)', 9), -- verificar sigla
  ('FICHI',   'Facultad Integral Chiquitana',                                             'FICHI', '{"Chiquitana","Chiquitanía"}',                      'facultad', 'Decano(a)', 9)  -- verificar sigla
on conflict (codigo) do nothing;

-- -----------------------------------------------------------------------------
-- (Opcional, da "plus") Sedes de provincia de las facultades integrales.
-- El municipio de cada una se debe CONFIRMAR antes de ejecutar este bloque;
-- por eso está comentado.
-- -----------------------------------------------------------------------------
-- insert into public.sede (codigo, nombre, tipo, municipio, grupo_id) values
--   ('CAMIRI',      'Sede Camiri (Facultad Integral del Chaco)',      'sede_provincial', 'Camiri',      9),
--   ('MONTERO',     'Sede Montero (Facultad Integral del Norte)',     'sede_provincial', 'Montero',     9),
--   ('VALLEGRANDE', 'Sede Vallegrande (Fac. Integral de los Valles)', 'sede_provincial', 'Vallegrande', 9),
--   ('YAPACANI',    'Sede Yapacaní (Facultad Integral de Ichilo)',    'sede_provincial', 'Yapacaní',    9),
--   ('SANIGNACIO',  'Sede San Ignacio (Facultad Integral Chiquitana)','sede_provincial', 'San Ignacio de Velasco', 9)
-- on conflict (codigo) do nothing;

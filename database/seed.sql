-- ============================================================================
-- Datos Semilla de Demostración - Ministerio de Educación de San Juan
-- Contraseña de usuarios demo: Tesis2026! (hash bcrypt 12 rounds)
-- ============================================================================

-- Usuarios por rol (hash generado para 'Tesis2026!')
INSERT INTO usuarios (email, password_hash, nombre_completo, rol_id, activo)
SELECT 'admin@educacion.sanjuan.gob.ar',
       '$2a$12$/MJYzlRthon9quVy5bz6G.nWsT.ttPqx31He1UNVEpaDKlglpn3gO',
       'Nahuel Tapia (Administrador)', r.id, TRUE
FROM roles r WHERE r.nombre = 'ADMINISTRADOR'
ON CONFLICT (email) DO NOTHING;

INSERT INTO usuarios (email, password_hash, nombre_completo, rol_id, activo)
SELECT 'coordinador@educacion.sanjuan.gob.ar',
       '$2a$12$/MJYzlRthon9quVy5bz6G.nWsT.ttPqx31He1UNVEpaDKlglpn3gO',
       'Laura Quiroga (Coordinadora Logística)', r.id, TRUE
FROM roles r WHERE r.nombre = 'COORDINADOR'
ON CONFLICT (email) DO NOTHING;

INSERT INTO usuarios (email, password_hash, nombre_completo, rol_id, activo)
SELECT 'operador@educacion.sanjuan.gob.ar',
       '$2a$12$/MJYzlRthon9quVy5bz6G.nWsT.ttPqx31He1UNVEpaDKlglpn3gO',
       'Martín Sosa (Operador de Depósito)', r.id, TRUE
FROM roles r WHERE r.nombre = 'OPERADOR'
ON CONFLICT (email) DO NOTHING;

INSERT INTO usuarios (email, password_hash, nombre_completo, rol_id, activo)
SELECT 'chofer@educacion.sanjuan.gob.ar',
       '$2a$12$/MJYzlRthon9quVy5bz6G.nWsT.ttPqx31He1UNVEpaDKlglpn3gO',
       'Carlos Domínguez (Chofer Oficial)', r.id, TRUE
FROM roles r WHERE r.nombre = 'CHOFER'
ON CONFLICT (email) DO NOTHING;

-- Flota vehicular heterogénea con dimensiones 3D reales (en cm)
INSERT INTO vehiculos (
    patente, marca_modelo, tara_kg, carga_util_maxima_kg, peso_maximo_eje_kg,
    cantidad_ejes, largo_caja_cm, ancho_caja_cm, alto_caja_cm, estado
) VALUES
    ('AF412SJ', 'Mercedes-Benz Sprinter 416 Furgón Largo', 2450, 1650, 2250, 2, 430, 178, 194, 'OPERATIVO'),
    ('AG208MN', 'Iveco Daily 70C17 Caja Térmica', 3200, 3800, 4200, 2, 510, 215, 210, 'OPERATIVO'),
    ('AE891KL', 'Ford Cargo 1119 Furgón Cerrado', 4600, 6400, 6000, 2, 620, 235, 230, 'OPERATIVO'),
    ('AD550PQ', 'Renault Master L2H2', 2100, 1400, 1900, 2, 308, 176, 189, 'EN_TALLER')
ON CONFLICT (patente) DO NOTHING;

-- Catálogo de artículos escolares del Ministerio
INSERT INTO articulos (id, nombre, descripcion) VALUES
    ('KIT-PRIM-01', 'Caja Kit Escolar Primaria (x20)', 'Cuadernos, lápices, mochilas y útiles básicos para nivel primario.'),
    ('GUARD-T10', 'Bulto Guardapolvos Blancos (x25)', 'Guardapolvos rectos talles 6 a 12 embalados en caja reforzada.'),
    ('LIMP-INST-01', 'Pack Insumos de Limpieza Escolar', 'Lavandina, detergente, alcohol y paños para establecimientos.'),
    ('PAPEL-A4-05', 'Caja Resmas Papel A4 (x10 resmas)', 'Papel obra 75g para administración y material didáctico.'),
    ('TECH-NET-10', 'Estuche Rígido Netbooks Educativas (x5)', 'Equipos portátiles educativos con cargadores en caja acolchada.'),
    ('MOD-ALIM-01', 'Módulo Alimentario Escolar Seco', 'Caja de alimentos no perecederos para comedor escolar.')
ON CONFLICT (id) DO NOTHING;

-- Instituciones educativas de la Provincia de San Juan (coordenadas reales WGS84)
INSERT INTO instituciones (cue, nombre, domicilio, telefono, departamento, ubicacion, geolocalizacion_verificada) VALUES
    ('700010100', 'Escuela Normal Superior Sarmiento', 'Av. Alem 31 Norte', '264-4221100', 'Capital', ST_SetSRID(ST_MakePoint(-68.5295, -31.5352), 4326)::geography, TRUE),
    ('700024500', 'Escuela Provincia de Santa Fe', 'Av. España Sur 1840', '264-4243310', 'Rawson', ST_SetSRID(ST_MakePoint(-68.5322, -31.5718), 4326)::geography, TRUE),
    ('700031200', 'Escuela Técnica Obreros del Porvenir', 'Av. Libertador Oeste 4120', '264-4331290', 'Rivadavia', ST_SetSRID(ST_MakePoint(-68.5914, -31.5310), 4326)::geography, TRUE),
    ('700040800', 'Escuela Antonio Torres', 'Av. Benavídez 1250 Oeste', '264-4310980', 'Chimbas', ST_SetSRID(ST_MakePoint(-68.5448, -31.4985), 4326)::geography, TRUE),
    ('700051900', 'Escuela Carlos Pellegrini', 'Hipólito Yrigoyen 1920 Este', '264-4251400', 'Santa Lucía', ST_SetSRID(ST_MakePoint(-68.4892, -31.5398), 4326)::geography, TRUE),
    ('700062300', 'Escuela Agrotécnica Manuel Belgrano', 'Aberastain y Calle 11', '264-4921050', 'Pocito', ST_SetSRID(ST_MakePoint(-68.5765, -31.6512), 4326)::geography, TRUE),
    ('700073400', 'Escuela Normal Superior Gral. Manuel Belgrano', 'Diagonal Sarmiento 540', '264-4961200', 'Caucete', ST_SetSRID(ST_MakePoint(-68.2815, -31.6528), 4326)::geography, TRUE),
    ('700084100', 'Escuela Secundaria de Albardón', 'Sarmiento 210, Villa Gral. San Martín', '264-4911340', 'Albardón', ST_SetSRID(ST_MakePoint(-68.5262, -31.4388), 4326)::geography, TRUE),
    ('700099900', 'Escuela Albergue Valle Fértil Norte (Sin Geo)', 'Ruta Prov. 510 km 42', '2646-420110', 'Valle Fértil', NULL, FALSE)
ON CONFLICT (cue) DO NOTHING;

-- SIGUIENTE FASE. install.sh NO lo aplica: hoy la fuente de verdad es layover_state.doc.
-- Crea unidades/vendedores y las llena desde el estado actual. Se puede repetir.
-- Aplicarlo no cambia la app; sirve para reportes SQL y como base de la migración.
--
-- OJO: hace DELETE FROM unidades cada vez. No ejecutarlo en una base que tenga las tablas del prototipo PHP.
--
-- importar_unidades.sql (prototipo PHP) NO es compatible con estas tablas: falla con
-- "Unknown column 'tiene_fact'". No usar INSERT IGNORE para forzarlo: IGNORE convierte en avisos
-- los valores que faltan o no caben y puede dejar filas incompletas. Equivalencias:
--   tiene_fact  -> tiene_factura        p_contado   -> precio_contado
--   tipo_fact   -> tipo_factura         p_fin       -> precio_financiado
--   num_fact    -> num_factura          actualizado -> actualizado_en
--   creado      -> sin equivalente      archivos (tabla) -> medios dentro de datos
--   datos, version: obligatorias aquí; el SQL del prototipo no las trae
--   legacy_id, marca, modelo, anio, km, color, niv, llegada, estatus, tipo, dueno, dueno_tel, notas: igual
-- El camino correcto es importar el paquete en el layover (ver README) y después aplicar este archivo,
-- que llena las tablas desde layover_state.doc. Así un km vacío queda NULL y no 0.
--
-- 2026-12-31: el layover acepta estatus Baja y el campo opcional bajaFecha (AAAA-MM-DD).
-- Este archivo todavía no se aplica. Antes de usarlo hay que ampliar el ENUM a
-- ('Disponible','Apartado','Vendido','Baja') y agregar baja_fecha DATE NULL.
-- importar_unidades.sql tampoco trae baja_fecha. No ejecutarlo ni este archivo contra producción
-- mientras el ENUM siga sin Baja: una unidad en Baja haría fallar el INSERT.
CREATE TABLE IF NOT EXISTS vendedores (
  id        INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nombre    VARCHAR(120) NOT NULL,
  sucursal  VARCHAR(60)  NOT NULL,
  activo    TINYINT(1)   NOT NULL DEFAULT 1,
  UNIQUE KEY uq_vendedor (nombre, sucursal)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS unidades (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  legacy_id          VARCHAR(80)   NOT NULL UNIQUE,
  marca              VARCHAR(80)   NOT NULL,
  modelo             VARCHAR(160)  NOT NULL,
  anio               SMALLINT      NULL,
  km                 INT UNSIGNED  NULL,
  color              VARCHAR(80)   NOT NULL DEFAULT '',
  niv                VARCHAR(80)   NOT NULL DEFAULT '',
  llegada            DATE          NOT NULL,
  tipo               ENUM('Propio','Consigna') NOT NULL,
  estatus            ENUM('Disponible','Apartado','Vendido') NOT NULL,
  dueno              VARCHAR(160)  NOT NULL DEFAULT '',
  dueno_tel          VARCHAR(60)   NOT NULL DEFAULT '',
  tiene_factura      VARCHAR(4)    NOT NULL DEFAULT 'No',
  tipo_factura       VARCHAR(60)   NOT NULL DEFAULT '',
  num_factura        VARCHAR(160)  NOT NULL DEFAULT '',
  precio_contado     DECIMAL(12,2) NULL,
  precio_financiado  DECIMAL(12,2) NULL,
  notas              TEXT          NULL,
  datos              LONGTEXT      NOT NULL CHECK (JSON_VALID(datos)), -- recibos, venta, contrato, costos, medios
  version            BIGINT UNSIGNED NOT NULL,
  actualizado_en     DATETIME(3)   NOT NULL,
  KEY idx_estatus (estatus, tipo),
  KEY idx_llegada (llegada)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

START TRANSACTION;

INSERT INTO vendedores (nombre, sucursal)
SELECT j.nombre, COALESCE(j.sucursal, '')
FROM layover_state s,
     JSON_TABLE(s.doc, '$.vendedores[*]' COLUMNS (
       nombre VARCHAR(120) PATH '$.nombre', sucursal VARCHAR(60) PATH '$.sucursal')) j
WHERE s.id = 1
ON DUPLICATE KEY UPDATE activo = 1;

DELETE FROM unidades;
INSERT INTO unidades (legacy_id, marca, modelo, anio, km, color, niv, llegada, tipo, estatus,
  dueno, dueno_tel, tiene_factura, tipo_factura, num_factura, precio_contado, precio_financiado,
  notas, datos, version, actualizado_en)
SELECT j.id, j.marca, j.modelo, NULLIF(j.anio, ''), NULLIF(j.km, ''), COALESCE(j.color, ''),
  COALESCE(j.niv, ''), j.llegada, j.tipo, j.estatus, COALESCE(j.dueno, ''), COALESCE(j.dueno_tel, ''),
  COALESCE(j.tiene, 'No'), COALESCE(j.tipo_f, ''), COALESCE(j.num_f, ''),
  NULLIF(j.contado, ''), NULLIF(j.fin, ''), j.notas,
  JSON_EXTRACT(s.doc, CONCAT('$.unidades[', j.n - 1, ']')), j.rev, s.updated_at
FROM layover_state s,
     JSON_TABLE(s.doc, '$.unidades[*]' COLUMNS (
       n FOR ORDINALITY,
       id VARCHAR(80) PATH '$.id', marca VARCHAR(80) PATH '$.marca', modelo VARCHAR(160) PATH '$.modelo',
       anio VARCHAR(10) PATH '$.anio', km VARCHAR(20) PATH '$.km', color VARCHAR(80) PATH '$.color',
       niv VARCHAR(80) PATH '$.niv', llegada VARCHAR(10) PATH '$.llegada', tipo VARCHAR(20) PATH '$.tipo',
       estatus VARCHAR(20) PATH '$.estatus', dueno VARCHAR(160) PATH '$.dueno',
       dueno_tel VARCHAR(60) PATH '$.duenoTel', tiene VARCHAR(4) PATH '$.tieneFact',
       tipo_f VARCHAR(60) PATH '$.tipoFact', num_f VARCHAR(160) PATH '$.numFact',
       contado VARCHAR(20) PATH '$.pContado', fin VARCHAR(20) PATH '$.pFin',
       notas TEXT PATH '$.notas', rev BIGINT PATH '$._rev')) j
WHERE s.id = 1;

COMMIT;

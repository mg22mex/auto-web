-- Layover: estado compartido, folios y bitácora. Idempotente.
CREATE TABLE IF NOT EXISTS layover_state (
  id          TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  version     BIGINT UNSIGNED  NOT NULL,
  doc         LONGTEXT         NOT NULL CHECK (JSON_VALID(doc)),
  updated_at  DATETIME(3)      NOT NULL,
  updated_by  VARCHAR(80)      NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO layover_state (id, version, doc, updated_at, updated_by)
VALUES (1, 1, '{"unidades":[],"vendedores":[],"bancosExtra":[]}', UTC_TIMESTAMP(3), 'migracion');

-- Folio de recibos: único para todos los navegadores (hallazgo A2).
CREATE TABLE IF NOT EXISTS folios (
  clave   VARCHAR(40)     NOT NULL PRIMARY KEY,
  ultimo  BIGINT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO folios (clave, ultimo) VALUES ('recibo', 0);

-- Solo inserción: la cuenta de la API no tiene UPDATE ni DELETE aquí.
CREATE TABLE IF NOT EXISTS audit_log (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  en             DATETIME(3)     NOT NULL,
  usuario        VARCHAR(80)     NOT NULL,
  accion         VARCHAR(20)     NOT NULL,  -- crear | editar | eliminar | restaurar
  entidad        VARCHAR(20)     NOT NULL,  -- unidad | vendedores | bancosExtra | estado
  entidad_id     VARCHAR(80)     NOT NULL DEFAULT '',
  state_version  BIGINT UNSIGNED NOT NULL,
  antes          LONGTEXT        NULL,
  despues        LONGTEXT        NULL,
  KEY idx_entidad (entidad, entidad_id, id),
  KEY idx_en (en)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

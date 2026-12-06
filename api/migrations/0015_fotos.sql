-- ============================================================
-- Criadero Kikirikis V2
-- Migration 0015 - Fotos en R2: registro de objetos y contadores
--
-- Spec: documents/specs/fotos-r2.md (Datos y claves, Topes,
--       Reemplazo y borrado).
-- Migracion solo aditiva: solo CREATE TABLE y CREATE INDEX. No
-- altera ni escribe ninguna tabla existente; sobre aves y
-- ave_evolucion solo crea indices. Sin triggers.
-- rate_limits (0012) se reutiliza para las subidas por hora.
--
-- Los topes no se fijan aqui: el Worker los pasa como parametros.
-- Fechas TEXT en CURRENT_TIMESTAMP (UTC).
-- ============================================================

-- 1. Un registro por objeto de R2 (reservado o ya subido).
--    id = fotoId (UUID v7 de la app). subida_at NULL = cuota
--    reservada y objeto aun sin confirmar. La fila se borra solo
--    cuando el objeto ya no esta en R2.
CREATE TABLE fotos (
    id TEXT PRIMARY KEY NOT NULL,
    criadero_id TEXT NOT NULL,
    r2_object_key TEXT NOT NULL,
    content_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    subida_at TEXT,

    FOREIGN KEY (criadero_id)
        REFERENCES criaderos(id)
        ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE UNIQUE INDEX ux_fotos_r2_object_key
    ON fotos(r2_object_key);

-- Consulta y suma (comprobacion) por criadero sin leer la tabla.
CREATE INDEX ix_fotos_criadero
    ON fotos(criadero_id, size_bytes);

-- 2. Bytes ocupados. ambito = criadero_id o 'global'.
--    Lo mantiene el repositorio en el mismo batch que la fila.
CREATE TABLE fotos_uso (
    ambito TEXT PRIMARY KEY NOT NULL,
    bytes INTEGER NOT NULL
) WITHOUT ROWID;

-- 3. Subidas por mes ('AAAA-MM', UTC). Nunca se descuenta.
CREATE TABLE fotos_subidas_mensuales (
    mes TEXT PRIMARY KEY NOT NULL,
    subidas INTEGER NOT NULL
) WITHOUT ROWID;

-- 4. Saber si una clave sigue en uso.
CREATE INDEX ix_aves_foto_r2_key
    ON aves(foto_r2_key)
    WHERE foto_r2_key IS NOT NULL;

CREATE INDEX ix_ave_evolucion_foto_r2_key
    ON ave_evolucion(foto_r2_key)
    WHERE foto_r2_key IS NOT NULL;

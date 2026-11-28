-- ============================================================
-- Criadero Kikirikis V2
-- Migration 0014 - Recuperacion de contrasena por codigo
--
-- Spec: documents/specs/auth-recuperacion-contrasena.md
--       (seccion "Tabla D1: migracion 0014").
-- Migracion solo aditiva: no toca users ni ninguna tabla existente.
--
-- Contenido:
--   1. password_reset_codes: un codigo activo por cuenta.
--      rate_limits (0012) se reutiliza.
--
-- Formato de fechas: las columnas TEXT de fecha usan
-- CURRENT_TIMESTAMP ('YYYY-MM-DD HH:MM:SS', UTC). Las columnas
-- INTEGER (expires_at, sent_at) son epoch en milisegundos.
-- ============================================================

-- 1. Codigos de recuperacion (efimeros; sin deleted_at ni version).
CREATE TABLE password_reset_codes (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL UNIQUE,
    code_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    sent_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE ON UPDATE RESTRICT
);

-- Limpieza de codigos vencidos.
CREATE INDEX ix_password_reset_codes_expires_at
    ON password_reset_codes(expires_at);

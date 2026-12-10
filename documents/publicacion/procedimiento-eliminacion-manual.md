# Procedimiento interno de respaldo: eliminar una cuenta a mano

> **SOLO SI FALLA LA FUNCIÓN DE LA APP.** Desde 2026-12-09 la eliminación de cuenta existe en la app (Más → «Eliminar mi cuenta», `POST /api/v1/auth/account/delete`; spec `documents/specs/auth-eliminar-cuenta.md`). Este documento es interno, no se publica, y solo se usa si la función falla o el usuario no puede usarla y escribe a la dirección de contacto (ver `eliminar-cuenta.html`).

**NO COMPROBADO:** este procedimiento manual no se ha ejecutado contra D1 real; el orden replica el de la función real (`api/src/auth/account.repository.ts`, `deleteAccountData`), que sí está probada en el Worker de pruebas. Probar primero en la base de pruebas (`criadero-kikirikis-test`, `--env test`) con una cuenta de prueba. Todo comando `--remote` o de R2 requiere aprobación expresa. No escribir valores de secretos en ningún sitio. Borrado irreversible: sin copia.

## 1. Verificar la solicitud

- El correo remitente debe coincidir exactamente con `users.email`. Si no coincide, no borrar.
- Asunto esperado: «Eliminar mi cuenta MiCriadero».

## 2. Localizar identificadores

- `SELECT id FROM users WHERE email = ?;` -> `user_id`.
- `SELECT id FROM criaderos WHERE user_id = ?;` -> todos los `criaderos.id` (sin filtrar `deleted_at`; el esquema admite varios).

## 3. Primero R2 (como la función real)

- Las claves tienen el prefijo `criaderos/<criaderoId>/` (con la barra final). Borrar todos los objetos con ese prefijo de cada criadero, en el bucket del ambiente que corresponda, con aprobación. Se pueden obtener las claves de `fotos.r2_object_key`, pero la función real lista por prefijo, que también cubre objetos sin fila.
- Hacerlo antes que D1. Si falla, no tocar D1 y reintentar.

## 4. Después D1, en un solo lote atómico

Con `C = (SELECT id FROM criaderos WHERE user_id = :u)`, este orden (el de `deleteAccountData`), todo en una sola ejecución por lotes para que sea todo o nada (las claves foráneas son `RESTRICT`):

1. `DELETE` por `criadero_id IN C` de: `ave_historial`, `jaula_historial`, `ave_evolucion`, `huevos`, `tratamientos_ave`, `diagnosticos_ave`, `movimientos_financieros_historial`, `movimientos_financieros`, `bajas_ave`.
2. `UPDATE aves SET padre_id = NULL, madre_id = NULL WHERE criadero_id IN C`.
3. `DELETE` por `criadero_id IN C` de: `aves`, `alimentacion_jaula`, `bebida_jaula`, `sanidad_jaula`, `jaulas`, `catalogo_items`, `criadero_configuracion`.
4. `UPDATE fotos_uso SET bytes = bytes - (SELECT COALESCE(SUM(size_bytes), 0) FROM fotos WHERE criadero_id IN C) WHERE ambito = 'global'` (antes de borrar `fotos`).
5. `DELETE FROM fotos_uso WHERE ambito IN C`.
6. `DELETE FROM fotos WHERE criadero_id IN C`.
7. `DELETE FROM rate_limits WHERE key IN (:emailKey, :userId)`, donde `emailKey` = SHA-256 hexadecimal de `'email:' + correo` (la función lo calcula con el mismo método que la verificación por correo; **NO COMPROBADO** el formato exacto a mano: mirar `verification.service.ts`). Las claves por IP no se pueden ligar a la cuenta y caducan solas.
8. `DELETE FROM criaderos WHERE user_id = :u`.
9. `DELETE FROM users WHERE id = :u` (`email_verification_codes` y `password_reset_codes` caen en cascada).

No tocar `fotos_subidas_mensuales` ni `catalogos`.

## 5. Cerrar

- Comprobar conteos a cero por `criadero_id` y `user_id` y que no quedan objetos con el prefijo en R2.
- Responder al usuario desde la misma dirección confirmando la eliminación.
- No guardar copia de los datos borrados.

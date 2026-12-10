# Procedimiento interno: eliminar una cuenta a mano

Documento interno, no se publica. Fecha: 2026-12-09. Solución **provisional** hasta decidir el borrado de cuenta en la app. No hay nada implementado: son pasos manuales para cuando llegue un correo a la dirección de contacto (ver `eliminar-cuenta.html`).

**NO COMPROBADO:** que el orden de borrado funcione en D1 real. Probarlo primero en la base de pruebas (`criadero-kikirikis-test`, `--env test`) con una cuenta de prueba. Todo comando `--remote` o de R2 requiere aprobación expresa. No escribir valores de secretos en ningún sitio.

## 1. Verificar la solicitud

- El correo remitente debe coincidir exactamente con `users.email` de la cuenta. Si no coincide, no borrar; pedir que escriba desde el correo de la cuenta.
- Asunto esperado: «Eliminar mi cuenta MiCriadero».

## 2. Localizar identificadores

- `SELECT id FROM users WHERE email = ?;` -> `user_id`.
- `SELECT id FROM criaderos WHERE user_id = ?;` -> `criaderos.id` (uno por cuenta, pero comprobar todos los que haya).

## 3. Borrar primero los objetos de R2

- Las claves tienen el prefijo `criaderos/<criaderoId>/`.
- Obtener los nombres exactos de las claves desde D1: `fotos.r2_object_key` (filtrar por `criadero_id`) y `foto_r2_key` de `aves` y `ave_evolucion` (verificar los nombres reales de columna en las migraciones antes de consultar).
- Borrar cada objeto por su clave con `wrangler r2 object delete <bucket>/<clave>`, sobre el bucket del ambiente que corresponda. Solo con aprobación.
- Hacerlo antes que D1: si se borra D1 primero se pierden las claves.

## 4. Borrar en D1, de hijos a padres

Las claves foráneas son `RESTRICT`: respetar este orden, filtrando siempre por `criadero_id` del criadero localizado.

1. `movimientos_financieros_historial`
2. `tratamientos_ave`
3. `ave_evolucion`
4. `ave_historial`
5. `jaula_historial`
6. `huevos`
7. `bajas_ave`
8. `alimentacion_jaula`
9. `bebida_jaula`
10. `sanidad_jaula`
11. `diagnosticos_ave`
12. `movimientos_financieros`
13. `fotos`
14. Poner a `NULL` `padre`/`madre` y la jaula de las aves del criadero (`UPDATE aves SET ... = NULL`; verificar los nombres reales de columna), antes de borrarlas.
15. `aves`
16. `jaulas`
17. `catalogo_items`
18. `criadero_configuracion`
19. `criaderos`
20. `users` (al final; `email_verification_codes` y `password_reset_codes` caen en cascada).

Ajustar también `fotos_uso` (contador de uso de fotos por criadero) si queda un registro asociado; comprobar su estructura real antes de decidir si se borra o se descuenta.

## 5. Cerrar

- Comprobar que no quedan filas con ese `criadero_id` ni el `user_id` (conteos a cero) y que no quedan objetos con el prefijo en R2.
- Responder al usuario desde la misma dirección confirmando la eliminación (lo antes posible).
- No guardar copia de los datos borrados.

## Pendiente

- Probar el orden completo en la base de pruebas (NO COMPROBADO).
- Decidir si se implementa el borrado en la app (Play lo exige desde la app y desde la web; ver ALERTA en `play-console-borradores.md`).

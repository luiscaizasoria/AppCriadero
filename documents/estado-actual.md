# Estado actual (resumen de sesión)

Se carga solo desde `CLAUDE.md` (import). Historial: `documents/bitacora.md`. Actualizar con `/cerrar-dia`. Fecha: 2026-12-07.

## Rama y reglas de trabajo

- Rama `trabajo/migracion-nube`; código en `18d26d1`; push de la rama en la sesión 6 del 2026-12-07. Un solo worktree. Sin PR ni fusión a `main`.
- Cloudflare: **siempre `--env test`** (el nivel superior de `api/wrangler.jsonc` apunta a desarrollo); solo con aprobación. El Worker de pruebas lleva `0015` y las fotos, incluidos `34f1420` y `5e1c581` (redesplegado el 2026-12-07); dev y producción sin tocar.
- Expo por túnel en el 8090: último dato del 2026-12-06 (sin reiniciar tras instalar la dependencia); no se ha comprobado si sigue en marcha. Emulador y `/probar smoke|completo` solo a petición.

## Cambios recientes (2026-11-16 a 2026-11-27, en remoto)

- Verificación por código (`0012`), login con Google (`0013`), Expo SDK 57, correo por Gmail SMTP (llega a spam) y renombrado a MiCriadero (slug, EAS, Workers, D1 y carpeta sin cambios). Cada criadero tiene un solo dueño (`user_id`).

## Auth y introducción (2026-11-28 a 2026-12-05)

- Recuperación de contraseña (`0014`, spec `auth-recuperacion-contrasena.md`); CPU de `reset` 22–28 ms, riesgo aceptado.
- Cuenta sin verificar (spec `auth-cuenta-sin-verificar.md`): la contraseña se fija al verificar; login sin verificar da `INVALID_CREDENTIALS`; `change-email` retirado (404). Sin emulador ni teléfono.
- Introducción para usuarios nuevos (solo app, spec `introduccion-usuario-nuevo.md`; séptima excepción V1): smoke VERDE y flujos `94`, `100`, `86`, `103`-`105` PASO. `/probar completo` y teléfono sin ejecutar (puntos 35-50).
- Onboarding retirado del servidor (`5e1c581`, decisión del usuario, 2026-12-07): `GET .../onboarding`, `POST .../onboarding/complete` y `PUT .../configuracion`; sin migración. Se conservan `criaderos.onboarding_completado` (sin uso; `GET /criaderos` la devuelve) y `criadero_configuracion`. Typecheck OK, unitarias 742/742, integración 286/286, `/probar datos` 140/140 (2 omitidas).
- Limpieza posterior (`18d26d1`): quitados `CriaderoResponse`, `missingFields` y las menciones a que criaderos usa `version`; JavaScript emitido idéntico, sin redespliegue; revisión independiente sin nada importante; typecheck OK, unitarias 742/742.

## Fotos en R2 (2026-12-07; servidor y app hechos; sin probar en dispositivo)

- Spec `documents/specs/fotos-r2.md`. Servidor en pruebas (`0015`): subida por el Worker, enlaces firmados, topes 100 MB por criadero y, por usuario, 120 subidas/h en criaderos de menos de 24 h y 60/h en el resto. Tope por hora (decisión del usuario, 2026-12-07: se queda como está): **cuentan** los intentos que llegan a comprobarlo, incluidos los rechazados por hora, cuota, almacén o mes y los fallos al guardar en R2; **no cuentan** los rechazos por formato, tamaño, ave o evolución inválidos, la repetición de una foto confirmada ni la descartada porque otra más nueva ganó (salvo si eso ocurre con la subida ya en curso; ver la spec). Desde `34f1420` repetir una foto confirmada asocia las evoluciones nuevas. App en modo API: `src/api/fotosApi.js`, `src/services/ImageService.js` y `src/services/fotos/` (1024 px JPEG, caché por cuenta, cola de subida y descarga); sin cambios en pantallas.
- Puertas de fotos (Node 24, antes de `5e1c581`): typecheck OK; unitarias 748/748 e integración 283/283. Unitarias estabilizadas (`adf8a9d`, límite de 30 s; `6eed6a0`), comprobadas en dos ejecuciones distintas (ver bitácora, 2026-12-07 sesión 4); 2 menores de pruebas sin aplicar. `/probar datos` 140/140 (2 omitidas sin secretos de R2); revisión de `34f1420` APROBADA. **Sin ejecutar:** teléfono, emulador, flujos `106`-`110` (en `esperado-fallar/`) y una repetición real contra el Worker.
- **Las fotos se suben pero no se descargan** (primera verificación real, 2026-12-07): los tres secretos (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) están en el Worker de pruebas, subida y enlace firmado responden 200, pero la descarga falla en TLS porque el valor de `R2_ACCOUNT_ID` no corresponde a la cuenta. Las otras dos claves siguen sin validar. `/probar datos` 139/140 sin fugas. Sin verificar de punta a punta (detalle en la spec). Build EAS development de Android desde `7f88464` (versión 1.0.3) terminado bien; `RECORD_AUDIO` no aparece en el APK (aapt2); incluye expo-image-manipulator. **Pendiente de instalar y probar en el teléfono.**
- Aceptado por el usuario: Inicio espera hasta 8 s en teléfono nuevo; con el build antiguo, una foto grande avisa («Foto no preparada») y se guarda sin la foto. Con el APK de `7f88464` la foto grande se reduce (expo-image-manipulator). 6 menores de la revisión sin corregir, a vigilar en el teléfono (`documents/ux/pendiente-en-telefono.md`).

## Decisiones del usuario (vigentes)

- **Todo gratis** (Workers Free; CPU de registro, login y `reset` como riesgo aceptado). **Sin dominio:** Gmail SMTP (spam; 80/día; la app avisa). Prueba cerrada de Play al terminar (12 testers, 14 días).
- **Orden:** 1) recuperación; 2) introducción; 3) fotos en R2 antes de producción (en curso); 4) ficha de Play en paralelo; 5) Google fuera de Testing; 6) ambientes y despliegue. R2 ya activado (tarjeta y alerta de gasto).

## Módulos hechos (migraciones `0001`–`0015`; siguiente `0016`)

| Módulo | Cliente app | Probado (Worker de pruebas) | Teléfono |
|---|---|---|---|
| Auth, criaderos, Google | sí | sí | email, contraseña, Google y verificación sí (antes del cambio de cuenta sin verificar); código erróneo y bloqueo pendientes |
| Recuperación (`0014`) | `RecuperarContrasena`, `NuevaContrasena` | sí | no |
| Fotos (`0015`) | `fotosApi.js`, `ImageService` | parcial (datos 139/140; la descarga falla) | no |
| Jaulas (`0005`) y catálogos | `JaulaRepository.api.js`, `ConfiguracionRepository.api.js` | sí | sí (sin historial) |
| Aves, cuidados, salud, huevos (`0006`–`0009`) | repositorios y fachadas | sí | no |
| Genealogía, ciclo de vida, bajas (`0010`), finanzas (`0011`) | repositorios `.api.js` | sí (`80`, `81`, `90`, `91`, `95`, `96`) | no |
| Clientes, Reportes, Alertas, Inicio | repositorios `.api.js` (solo lectura) | sí (`94`, `97`, `98`, `99`) | no |

## Próximos pasos

**Siguiente paso exacto:** (1) el usuario recarga `R2_ACCOUNT_ID` (desde `api/`: `wrangler secret put R2_ACCOUNT_ID --env test`); (2) repetir la verificación con `api/test/_r2_tmp/verificar-r2.mjs` (sin commit; borrarlo después) y el procedimiento de `specs/fotos-r2.md`; (3) el usuario instala el APK del build EAS de `7f88464` y prueba conjunta en el teléfono (puntos 20-59 y menores de la revisión B de `documents/ux/pendiente-en-telefono.md`).

1. Antes de publicar: `EMAIL_VERIFICATION_REQUIRED` en `true` en producción (ampliar `api/test/config.verificacion-produccion.test.ts`).
2. Flujo Maestro de verificación (`102` en `esperado-fallar/`); código erróneo y bloqueo.
3. `/probar completo` (sin ejecutar); auditoría de aislamiento; `RECORD_AUDIO` ya no aparece en el APK de `7f88464` (confirmar en el teléfono); EAS y AAB de producción; prueba de Play; `/auth/me`, refresh y retiro de SQLite.

## Incidencias y limitaciones

- Cloudflare 7403 en `--remote`: reintentar; si persiste, `wrangler logout` y `wrangler login`. `/probar completo` puede colgar emulador o `adb`. Google `DEVELOPER_ERROR` (10): huella o paquete mal registrados.
- Dos `/probar datos` en una hora dan 429 (`register_ip` 5/h). Vitest con la unidad en minúscula falla; Node 22 no está instalado (se usa 24.22.1). Auth: `/auth/me` pendiente; token de 60 min sin refresh; `wrangler deploy` o `secret put` sin `--env` actúan sobre desarrollo.
- Fotos: sin descarga hasta recargar `R2_ACCOUNT_ID` y verificarlo. Inicio, Alertas, Finanzas, Reportes, Catálogo, DetalleCliente, DetalleAve y Editar movimiento muestran «Reintentar» ante fallo de red.

## Excepciones aprobadas a pantallas V1 (siete)

1. `MasMenuScreen`: «Cerrar sesión» (solo modo API). 2. `AlimentacionJaulaScreen` y `BebidaJaulaScreen`: `try/catch` con `Alert`. 3. `SaludAveScreen`: `Alert` en `catch` y guarda `if (!ave)`. 4. `ProduccionHuevosScreen`: `Alert` en el `catch` de carga. 5. `GenealogiaAveScreen`: ids `String` (UUID v7), sin `Alert`. 6. Detalle en cada spec de `documents/specs/`. 7. `InicioScreen`, `MasMenuScreen` y `MasStackNavigator`: primeros pasos (solo modo API).

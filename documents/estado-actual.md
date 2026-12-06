# Estado actual (resumen de sesión)

Se carga solo desde `CLAUDE.md` (import). Historial: `documents/bitacora.md`. Actualizar con `/cerrar-dia`. Fecha: 2026-12-06.

## Rama y reglas de trabajo

- Rama `trabajo/migracion-nube`; remoto en `1a38416` (push aprobado y hecho 2026-12-06). Encima hay commits locales de documentación de fotos (`4b7cbb0` y el de las mediciones), sin push. No se empuja sin aprobación. Sin PR ni fusión a `main`.
- Cloudflare: **siempre `--env test`** (el nivel superior de `api/wrangler.jsonc` apunta a desarrollo); solo con aprobación. El Worker de pruebas ya lleva `b889c54` (desplegado 2026-12-05); dev y producción sin tocar.
- En marcha: Expo por túnel (puerto 8090; URL solo en sesión) y un Metro anterior en el 8091. Emulador y `/probar smoke|completo` solo a petición; typecheck, unitarias y `/probar datos` si se toca API o dinero.

## Cambios recientes (en remoto, 2026-11-16 a 2026-11-27)

- Verificación de cuenta por código (`0012`) y login con Google (`0013`; vincular anula la contraseña de cuentas con marcador NULL). Verificación: código 10 min, 5 intentos, reenvío 60 s, 5/h por correo y por IP, 80/día, `409` si ya verificado.
- 2026-11-24: Expo SDK 57 (`84a945d`); correo por Gmail SMTP propio (`e223480`; llega a spam); plugin de Google fuera de `app.json` (`1857e6f`); renombrado a MiCriadero (`45ae343`…`65dda79`; slug, EAS, Workers, D1, carpeta, SQLite y claves sin cambios).
- 2026-11-26 y 2026-11-27: `GOOGLE_CLIENT_IDS` en `env.test` (`3ea9f37`); login con Google en el teléfono; logs de Google solo en `__DEV__` (`62ecd58`). Cada criadero tiene un solo dueño (`user_id`).

## Recuperación de contraseña (2026-11-28)

- Implementada (spec `documents/specs/auth-recuperacion-contrasena.md`); `0014` en integración y en la base remota de pruebas; incluye «Ya tengo un código» y la regla de migraciones a `0015`. Revisión: 1.ª RECHAZADA, 2.ª APROBADA. Sin emulador ni teléfono.
- CPU (plan Free, límite 10 ms): registro 22–31 ms, login 15–32 ms, `reset` correcto 22–28 ms, `forgot` y `reset` erróneo 1–2 ms; sin 1102 ni 5xx. Riesgo aceptado con criterio «igual que un login de la misma sesión».

## Cuenta sin verificar (2026-12-05)

- Implementada y desplegada en pruebas (spec `documents/specs/auth-cuenta-sin-verificar.md`; diseño A, decisiones del usuario recomendadas): la contraseña se fija al verificar (`register` sin hash; `verify` con contraseña y nombre), login sin verificar da `INVALID_CREDENTIALS` con enlace a recuperación, `change-email` retirado (404), «Usar otro correo». Sin migración. Cierra el hallazgo alto y el menor de `updateUnverifiedCredentials`.
- Node 24: typecheck OK; unitarias y HTTP 539/539; integración 261/261; `/probar datos` 134/134 sin fugas; revisores APROBADO. Emulador y teléfono sin ejecutar.
- CPU sin correos: registro 3–6 ms, verificación correcta 21–22 ms, login verificado 18–24 ms, sin verificar 0–2 ms; sin 1102 ni 5xx. Riesgos aceptados: ver la spec.

## Introducción para usuarios nuevos (2026-12-05)

- Implementada solo en la app (spec `documents/specs/introduccion-usuario-nuevo.md`; sin API ni migración): recorrido de 3 pantallas, tarjeta «Primeros pasos» en Inicio y fila en Más; séptima excepción V1 (solo modo API). Estado en SecureStore por cuenta y criadero.
- Probado: typecheck OK; unitarias y HTTP 626/626; integración 261/261; bundle de Android 200; revisores APROBADO. Emulador (reinicio en frío autorizado, Metro en 8091): `/probar smoke` VERDE y flujos `94`, `100`, `86`, `103`, `104`, `105` PASO, 0 regresiones. **Sin ejecutar:** `/probar completo` entero y el teléfono (puntos 35-50).
- Textos ajustados por el usuario (`988a688`): fila de Más «Tu guía para empezar con tu criadero» (fija; sin leer el estado) y recorrido 3 «con tu misma cuenta» con los seis datos del criadero.
- Onboarding sin uso (3 endpoints y `criaderos.onboarding_completado`): se deja como está; **pendiente de limpieza antes de publicar**.

## Fotos en R2 (2026-12-06, diseño cerrado, sin implementar)

- Spec `documents/specs/fotos-r2.md` con las 12 decisiones cerradas: R2 con tarjeta, topes y alerta de 1 USD; bucket privado `micriadero-fotos-test`; subida por el Worker; lectura con enlace firmado y caché local (`file://`) por cuenta; 1024 px JPEG 0,7 (tope 1 MB); sin miniaturas; 100 MB por criadero, 60 subidas/h, freno al 80 % de 10 GB; borrar la anterior al reemplazar; si firmar por tandas no basta, preguntar.
- **Medido:** CPU en el Worker de pruebas de subir (250 KB y 1 MB) y firmar 20 enlaces ≤1 ms (50 enlaces ≤2 ms). Memoria en emulador, 50 aves: local 1024 px 214 MiB, 256 px 211, sin fotos 202, por `http` 264. **Estimado:** descarga y presupuesto del plan.
- Prototipo retirado: ruta temporal fuera, Worker de pruebas redesplegado sin ella (404), `wrangler.jsonc` como estaba y bucket vacío. Para volver a añadir el binding, en `env.test`: `"r2_buckets": [{ "binding": "FOTOS", "bucket_name": "micriadero-fotos-test" }]`.
- Abierto antes de implementar: P-1 (borrado frente a fotos del historial), P-2 (primera carga sin tocar pantallas), P-3 (aviso si un tope rechaza) y el token R2 de solo lectura como secreto para firmar.

## Decisiones del usuario (vigentes)

- **Todo gratis** (Workers Free; CPU de registro, login y `reset` como riesgo aceptado). **Sin dominio:** Gmail SMTP (spam; 80/día; la app avisa).
- **Prueba cerrada de Play** al terminar el desarrollo (12 testers, 14 días).
- **Orden:** 1) recuperación de contraseña; 2) introducción para usuarios nuevos; 3) fotos en R2 antes de producción; 4) ficha de Play en paralelo; 5) Google fuera del modo Testing; 6) ambientes y despliegue. R2 ya activado (tarjeta y alerta de gasto).

## Módulos hechos (migraciones `0001`–`0014`; siguiente `0015`)

| Módulo | Cliente app | Probado (Worker de pruebas) | Teléfono |
|---|---|---|---|
| Auth, criaderos, onboarding (`0012`, `0013`, Google) | sí | sí (datos 122/122) | email, contraseña, Google y verificación sí; código erróneo y bloqueo pendientes |
| Recuperación de contraseña (`0014`) | `RecuperarContrasena`, `NuevaContrasena` | sí (datos 132/132, caso `19`) | no |
| Jaulas (`0005`) y catálogos | `JaulaRepository.api.js`, `ConfiguracionRepository.api.js` | sí | sí (jaulas sin historial) |
| Aves, cuidados, salud, huevos (`0006`–`0009`) | repositorios y fachadas (sin `actualizarEstadoSaludAve`) | sí | no |
| Genealogía, ciclo de vida (sin migración) | `GenealogiaRepository`, `CicloVidaRepository` | sí (`80`, `81`) | no |
| Bajas (`0010`) y finanzas (`0011`) | `BajaAveRepository`, `FinanzasRepository` | sí (`90`, `91`, `95`, `96`) | no |
| Clientes, Reportes, Alertas, Inicio (solo lectura) | repositorios `.api.js` | sí (`98`, `97`, `99`, `94`) | no |
| Introducción para usuarios nuevos (solo app, sin API) | pantallas y almacén local | smoke VERDE; flujos `94`, `100`, `86`, `103`-`105` PASO | no (puntos 35-50) |

## Próximos pasos

**Siguiente paso exacto:** (1) el usuario responde P-1, P-2 y P-3 de `documents/specs/fotos-r2.md` y decide sobre el token R2 de solo lectura; (2) aprueba el push; (3) plan de implementación de fotos; (4) prueba conjunta en el teléfono (puntos 20-50 de `documents/ux/pendiente-en-telefono.md`).

1. Pendiente antes de publicar: `EMAIL_VERIFICATION_REQUIRED` en `true` en producción (ampliar `api/test/config.verificacion-produccion.test.ts` al crear el entorno de producción); limpiar el onboarding sin uso (endpoints y `onboarding_completado`).
2. Flujo Maestro nuevo para la verificación (`102` está en `esperado-fallar/`); código erróneo y bloqueo; puntos 1-19 y fase 6.
3. Después: `/probar datos` y `/probar completo` (sin ejecutar); auditoría de aislamiento; `RECORD_AUDIO`; EAS y AAB de producción; prueba de Play; `/auth/me`, refresh y retiro de SQLite.

## Incidencias y limitaciones

- Cloudflare 7403 en `--remote`: reintentar; si persiste, `wrangler logout` y `wrangler login`. `/probar completo` puede colgar emulador o `adb` (ver `pruebas/README.md`). Google `DEVELOPER_ERROR` (10): huella o paquete mal registrados en el cliente Android.
- Dos `/probar datos` en una hora dan 429 (`register_ip` 5/h); Vitest con la unidad en minúscula falla (usar Node 22). Auth: `/auth/me` pendiente; token de 60 min sin refresh; `wrangler deploy` o `secret put` sin `--env` actúan sobre desarrollo.
- Emulador: `/probar completo` puede colgar el emulador; reinicio en frío solo con autorización (2026-12-05). Introducción: `/probar completo` entero y teléfono sin ejecutar.
- Inicio, Alertas, Finanzas, Reportes, Catálogo, DetalleCliente, DetalleAve y Editar movimiento muestran «Reintentar» ante fallo de red. Bajas: V1 no libera la jaula (replicado). Huevos: concurrencia sin probar. Salud: «Guardar diagnóstico» sin `disabled`. Fotos: R2 sin implementar.

## Excepciones aprobadas a pantallas V1 (siete)

1. `MasMenuScreen`: «Cerrar sesión» (solo modo API). 2. `AlimentacionJaulaScreen` y `BebidaJaulaScreen`: `try/catch` con `Alert`. 3. `SaludAveScreen`: `Alert` en `catch` y guarda `if (!ave)`. 4. `ProduccionHuevosScreen`: `Alert` en el `catch` de carga. 5. `GenealogiaAveScreen`: ids `String` (UUID v7), sin `Alert`. 6. Detalle en cada spec de `documents/specs/`. 7. `InicioScreen`, `MasMenuScreen` y `MasStackNavigator`: primeros pasos (solo modo API).

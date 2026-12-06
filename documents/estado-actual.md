# Estado actual (resumen de sesión)

Se carga solo desde `CLAUDE.md` (import). Historial: `documents/bitacora.md`. Actualizar con `/cerrar-dia`. Fecha: 2026-11-28.

## Rama y reglas de trabajo

- Rama `trabajo/migracion-nube`; remoto en `882c9ab`. Commits locales sin push: `5eceb60`, `5678b67`, `d96af45`, `fe55a46`, `a5f142d`. El push está pedido y sin respuesta: no se empuja sin aprobación. Sin PR ni fusión a `main`.
- Cloudflare: **siempre `--env test`** (el nivel superior de `api/wrangler.jsonc` apunta a desarrollo); solo con aprobación. `5678b67` **no** está en el Worker de pruebas.
- En marcha, caducan con la sesión: Expo por túnel (puerto 8090; URL solo en sesión) y `wrangler tail --env test`. Emulador y `/probar smoke|completo` solo a petición; typecheck, unitarias y `/probar datos` si se toca API o dinero.

## Cambios recientes (en remoto, 2026-11-16 a 2026-11-27)

- Verificación de cuenta por código (`0012`) y login con Google (`0013`; vincular anula la contraseña de cuentas con marcador NULL). Verificación: código 10 min, 5 intentos, reenvío 60 s, 5/h por correo y por IP, 80/día, `409` si ya verificado.
- 2026-11-24: Expo SDK 57 (`84a945d`); correo por Gmail SMTP propio (`e223480`; llega a spam); plugin de Google fuera de `app.json` (`1857e6f`); renombrado a MiCriadero (`45ae343`…`65dda79`; slug, EAS, Workers, D1, carpeta, SQLite y claves sin cambios).
- 2026-11-26 y 2026-11-27: `GOOGLE_CLIENT_IDS` en `env.test` (`3ea9f37`); login con Google en el teléfono; logs de Google solo en `__DEV__` (`62ecd58`). Cada criadero tiene un solo dueño (`user_id`).

## Recuperación de contraseña (2026-11-28)

- Implementada (spec `documents/specs/auth-recuperacion-contrasena.md`); `0014` en integración y en la base remota de pruebas. Revisión: 1.ª RECHAZADA (código de un correo verificaba otro tras `change-email`), 2.ª APROBADA.
- Posterior, sin desplegar: «Ya tengo un código» (`5eceb60`); sin sesión si la verificación no se guardó (`5678b67`); regla de migraciones a `0015` (`d96af45`).
- Verificado: typecheck OK; unitarias y HTTP 519/519; integración 253/253 con límite de 30 s (a 5 s fallan algunas); bundle de Android HTTP 200; `/probar datos` 132/132 (antes de `5eceb60` y `5678b67`). Sin emulador ni teléfono.
- CPU (plan Free, límite 10 ms): registro 22–31 ms, login 15–32 ms, `reset` correcto 22–28 ms, `forgot` y `reset` erróneo 1–2 ms; sin 1102 ni 5xx. Riesgo aceptado con criterio «igual que un login de la misma sesión».
- **Propuesta sin implementar:** `documents/specs/auth-cuenta-sin-verificar.md` (`fe55a46`): un tercero puede dejar su contraseña en una cuenta sin verificar, también por «Cambiar correo». Recomendada alternativa A; faltan 6 decisiones.

## Decisiones del usuario (vigentes)

- **Todo gratis** (Workers Free; CPU de registro, login y `reset` como riesgo aceptado). **Sin dominio:** Gmail SMTP (spam; 80/día; la app avisa).
- **Prueba cerrada de Play** al terminar el desarrollo (12 testers, 14 días).
- **Orden:** 1) recuperación de contraseña; 2) introducción para usuarios nuevos; 3) fotos en R2 antes de producción; 4) ficha de Play en paralelo; 5) Google fuera del modo Testing; 6) ambientes y despliegue. Por comprobar: si R2 exige método de pago.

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

## Próximos pasos

**Siguiente paso exacto:** responder las 6 decisiones de `documents/specs/auth-cuenta-sin-verificar.md` (alternativa A o C; dónde pedir la contraseña; qué hacer con «Cambiar correo»; login de cuenta sin verificar; nombre; momento) y decidir el push de los 5 commits.

1. Desplegar a pruebas (`--env test`) solo con aprobación; incluye `5678b67`.
2. Prueba conjunta en el teléfono: puntos 20-27 de `documents/ux/pendiente-en-telefono.md` (esperar 1 hora tras `/probar datos`); código erróneo y bloqueo; puntos 1-19 y fase 6.
3. Menor sin corregir: `updateUnverifiedCredentials` sin filtro por correo (`auth.repository.ts` 187-200, `auth.service.ts` 236); depende de la propuesta.
4. Después: `/probar datos` y `/probar completo` (sin ejecutar); auditoría de aislamiento; `RECORD_AUDIO`; EAS y AAB de producción; prueba de Play; `/auth/me`, refresh y retiro de SQLite.

## Incidencias y limitaciones

- Cloudflare 7403 en `--remote`: reintentar; si persiste, `wrangler logout` y `wrangler login`. `/probar completo` puede colgar emulador o `adb` (ver `pruebas/README.md`). Google `DEVELOPER_ERROR` (10): huella o paquete mal registrados en el cliente Android.
- Dos `/probar datos` en una hora dan 429 (`register_ip` 5/h); Vitest con la unidad en minúscula falla (usar Node 22). Auth: `/auth/me` pendiente; token de 60 min sin refresh; `wrangler deploy` o `secret put` sin `--env` actúan sobre desarrollo.
- Inicio, Alertas, Finanzas, Reportes, Catálogo, DetalleCliente, DetalleAve y Editar movimiento muestran «Reintentar» ante fallo de red. Bajas: V1 no libera la jaula (replicado). Huevos: concurrencia sin probar. Salud: «Guardar diagnóstico» sin `disabled`. Fotos: R2 sin hacer.

## Excepciones aprobadas a pantallas V1 (seis)

1. `MasMenuScreen`: «Cerrar sesión» (solo modo API). 2. `AlimentacionJaulaScreen` y `BebidaJaulaScreen`: `try/catch` con `Alert`. 3. `SaludAveScreen`: `Alert` en `catch` y guarda `if (!ave)`. 4. `ProduccionHuevosScreen`: `Alert` en el `catch` de carga. 5. `GenealogiaAveScreen`: ids `String` (UUID v7), sin `Alert`. 6. Detalle en cada spec de `documents/specs/`.

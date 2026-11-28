# Estado actual (resumen de sesión)

Se carga solo desde `CLAUDE.md` (import). Historial: `documents/bitacora.md`. Actualizar con `/cerrar-dia`. Fecha: 2026-11-26.

## Rama y reglas de trabajo

- Rama `trabajo/migracion-nube`, igual al remoto (último push: `3ea9f37` y `62ecd58`, 2026-11-26). Push solo con aprobación; sin PR ni fusión a `main`.
- Cloudflare: **siempre `--env test`** (el nivel superior de `api/wrangler.jsonc` apunta a desarrollo); solo con aprobación. Expo por túnel (puerto 8090; URL solo en variables de sesión). Emulador, `/probar smoke` y `/probar completo` solo a petición; typecheck, unitarias y `/probar datos` si se toca API o dinero.

## Cambios recientes (2026-11-16 a 2026-11-26, en remoto)

- 2026-11-16 y 2026-11-17: `742fcd4` Inicio navegable; `70e0bcd` y `16ce103` colores por estado (Quemadura en naranja); `8655cf6` alertas de Salud solo el día UTC del plazo (excepción aprobada); `e475139` verificación de cuenta por código (`0012`); `86677b6` login con Google; `f15a867` Google exige verificación por código (`0013`, `users.email_verified_via`; vincular anula la contraseña de cuentas con marcador NULL); `07f4248` `--sin-verificar` en `pruebas/movil`.
- Verificación aceptada: código 10 min, 5 intentos, reenvío 60 s, 5/h por correo, 5/h por IP, 80/día, borrado a 24 h sin Cron, cambio de correo con contraseña, `409` si ya verificado.
- 2026-11-24: Expo SDK 57 (`84a945d`); correo por Gmail SMTP propio en `api/src/auth/correo/` (`e223480`; llega a spam, sin dominio propio); plugin de Google fuera de `app.json` (`1857e6f`; sin opciones aplicaba Firebase); librería 16.1.5 exacta (`f499654`); renombrado a MiCriadero (`45ae343`, `c6016f8`, `59b3886`, `65dda79`; se conservan slug, EAS, Workers, D1, carpeta, SQLite y claves). Verificado: `expo-doctor` 21/21, unitarias 433/433, integración 228/228, `/probar datos` 122/122.
- 2026-11-26: `GOOGLE_CLIENT_IDS` (ID Web, público) en `env.test` (`3ea9f37`, desplegado con `--env test`); `/auth/google` con token inválido responde 401 `INVALID_GOOGLE_TOKEN`. Build de desarrollo de Android con EAS terminado (paquete `com.luiscaizasoria.micriadero`, SDK 57). Cliente Android de Google Cloud ya creado; el login con Google funciona en el teléfono (`POST /auth/google` y `GET /criaderos` Ok). `62ecd58`: logs de Google solo en `__DEV__`.
- Verificación de solo lectura en pruebas (2026-11-26): sin cruces de datos entre cuentas, sin correos duplicados, 0 triggers; alta por Google o formulario no crea criaderos, jaulas ni aves.

## Módulos hechos (migraciones `0001`–`0013`; siguiente `0014`; paridad con V1 salvo alertas de Salud)

| Módulo | API | Cliente app | Probado (Worker de pruebas) | Teléfono |
|---|---|---|---|---|
| Auth, criaderos, onboarding (`0012`, `0013`, `/auth/google`) | sí | sí | sí (datos 122/122) | email y contraseña sí; Google sí (2026-11-26); verificación por código: por confirmar |
| Jaulas (`0005`) y catálogos (42 ítems) | sí | `JaulaRepository.api.js`, `ConfiguracionRepository.api.js` | sí | sí (jaulas sin historial) |
| Aves (`0006`), cuidados (`0007`), salud (`0008`), huevos (`0009`) | sí | repositorios y fachadas (sin `actualizarEstadoSaludAve`) | sí | no |
| Genealogía y ciclo de vida (sin migración) | `GET /aves`, `GET .../evolucion` | `GenealogiaRepository`, `CicloVidaRepository` | sí (`80`, `81`) | no |
| Bajas (`0010`) y finanzas (`0011`) | sí | `BajaAveRepository`, `FinanzasRepository` | sí (`90`, `91`, `95`, `96`) | no |
| Clientes, Reportes, Alertas, Inicio (sin migración, solo lectura) | sí | repositorios `.api.js` | sí (`98`, `97`, `99`, `94`) | no |

## Próximos pasos

**Siguiente paso exacto:** decidir si se escriben los tests de Google propuestos (Google y luego registro: 409 y una sola fila; vincular y login con mayúsculas; integración: tras vincular, mismo criadero y jaulas). Luego, en el teléfono, la verificación por código y los puntos de `documents/ux/pendiente-en-telefono.md`.

1. Teléfono: verificación por código, puntos 1-19 de `documents/ux/pendiente-en-telefono.md` y fase 6.
2. Ambientes: dominio propio y Resend; medir CPU del SMTP; centinela de `api/wrangler.jsonc`; secretos por stdin solo con orden expresa.
3. `/probar completo` verde del paquete (sin ejecutar); notas de variables en `api/.dev.vars.example`, `pruebas/.entorno.local.example` y `pruebas/README.md`.
4. Luego fotos en R2, `/auth/me`, refresh token, recuperación de contraseña, producción, zona horaria local y retiro de SQLite con respaldo.

## Incidencias recurrentes

- Cloudflare error 7403 en `wrangler d1 migrations apply ... --remote`: reintentar; si persiste, `wrangler logout` y `wrangler login`.
- `/probar completo`: Expo Go «Something went wrong», cortes de red, emulador colgado, `adb` colgado (parar procesos con permiso), driver de Maestro con fallos de entorno. Si no basta: `adb emu kill` y arrancar el AVD en frío (`-no-snapshot -gpu swiftshader_indirect -dns-server 8.8.8.8,1.1.1.1`). Ver `pruebas/README.md`.
- Google: `DEVELOPER_ERROR` (10) llega sin pasar por el Worker y significa huella o paquete mal registrados en el cliente Android; revisar ahí antes que el código.
- Vitest falla si el cwd lleva la unidad en minúscula; validar con Node 22.

## Limitaciones conocidas

- Inicio: sin lector de negocio en SQLite en modo API salvo fotos (R2) y `obtenerEvolucionAve`; CPU en D1 real sin medir. Fallo de red: Inicio, Alertas, Finanzas, Reportes, Catálogo, DetalleCliente, DetalleAve y Editar movimiento muestran error con «Reintentar». Genealogía muestra texto, no `Alert`.
- Bajas: V1 no libera la jaula al dar de baja (replicado). Finanzas: periodos en UTC como V1; `CREACION_POR_CORRECCION` solo cubierto por integración. Huevos: concurrencia sin probar. Reportes: `OrigenId` del CSV sale como UUID. Alertas: D-2 y D-3 abiertas.
- Salud: «Guardar diagnóstico» sin `disabled`; finalizar tratamiento no escribe `RECUPERACION`. Fotos: R2 sin hacer; `foto_r2_key` guarda la ruta local.
- Auth: correo por Gmail SMTP probado en real en pruebas (llega a spam; CPU sin medir); `wrangler deploy` o `secret put` sin `--env` actúan sobre desarrollo; Google probado en teléfono (2026-11-26) y sus tests propuestos sin escribir; la cuenta del usuario perdió su contraseña al vincular Google y no hay recuperación de contraseña (diseño); `/auth/me` pendiente; token de 60 min sin refresh; PBKDF2 a 100000 iteraciones: 13–20 ms de CPU. `shell-quote` crítico preexistente, solo de desarrollo (sin `npm audit fix`).

## Excepciones aprobadas a pantallas V1 (seis)

1. `MasMenuScreen`: "Cerrar sesión" (solo modo API). 2. `AlimentacionJaulaScreen` y `BebidaJaulaScreen`: `try/catch` con `Alert`. 3. `SaludAveScreen`: `Alert` en `catch` y guarda `if (!ave)`. 4. `ProduccionHuevosScreen`: `Alert` en el `catch` de carga. 5. `GenealogiaAveScreen`: ids `String` (UUID v7), sin `Alert`. 6. Detalle en cada spec de `documents/specs/`. Otras vigentes: categorías propias en Ingreso y Egreso; alertas de Salud solo el día del plazo; pantallas de acceso nuevas (solo modo API).

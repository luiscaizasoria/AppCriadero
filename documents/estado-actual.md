# Estado actual (resumen de sesión)

Se carga solo desde `CLAUDE.md` (import). Historial: `documents/bitacora.md`. Actualizar con `/cerrar-dia`. Fecha: 2026-11-28.

## Rama y reglas de trabajo

- Rama `trabajo/migracion-nube`; remoto en `882c9ab` (2026-11-28); commits posteriores locales sin push. Push solo con aprobación; sin PR ni fusión a `main`.
- Cloudflare: **siempre `--env test`** (el nivel superior de `api/wrangler.jsonc` apunta a desarrollo); solo con aprobación. Expo por túnel (puerto 8090; URL solo en variables de sesión). Emulador, `/probar smoke` y `/probar completo` solo a petición; typecheck, unitarias y `/probar datos` si se toca API o dinero.

## Cambios recientes (2026-11-16 a 2026-11-26, en remoto)

- 2026-11-16 y 2026-11-17: `742fcd4` Inicio navegable; `70e0bcd` y `16ce103` colores por estado (Quemadura en naranja); `8655cf6` alertas de Salud solo el día UTC del plazo (excepción aprobada); `e475139` verificación de cuenta por código (`0012`); `86677b6` login con Google; `f15a867` Google exige verificación por código (`0013`, `users.email_verified_via`; vincular anula la contraseña de cuentas con marcador NULL); `07f4248` `--sin-verificar` en `pruebas/movil`.
- Verificación aceptada: código 10 min, 5 intentos, reenvío 60 s, 5/h por correo, 5/h por IP, 80/día, borrado a 24 h sin Cron, cambio de correo con contraseña, `409` si ya verificado.
- 2026-11-24: Expo SDK 57 (`84a945d`); correo por Gmail SMTP propio en `api/src/auth/correo/` (`e223480`; llega a spam, sin dominio propio); plugin de Google fuera de `app.json` (`1857e6f`; sin opciones aplicaba Firebase); librería 16.1.5 exacta (`f499654`); renombrado a MiCriadero (`45ae343`, `c6016f8`, `59b3886`, `65dda79`; se conservan slug, EAS, Workers, D1, carpeta, SQLite y claves). Verificado: `expo-doctor` 21/21, unitarias 433/433, integración 228/228, `/probar datos` 122/122.
- 2026-11-26: `GOOGLE_CLIENT_IDS` (ID Web, público) en `env.test` (`3ea9f37`, desplegado con `--env test`); `/auth/google` con token inválido responde 401 `INVALID_GOOGLE_TOKEN`. Build de desarrollo de Android con EAS terminado (paquete `com.luiscaizasoria.micriadero`, SDK 57). Cliente Android de Google Cloud ya creado; el login con Google funciona en el teléfono (`POST /auth/google` y `GET /criaderos` Ok). `62ecd58`: logs de Google solo en `__DEV__`.
- Verificación de solo lectura en pruebas (2026-11-26): sin cruces de datos entre cuentas, sin correos duplicados, 0 triggers; alta por Google o formulario no crea criaderos, jaulas ni aves.

## Google y cuentas (2026-11-27)

- Google funciona en el dev client. El `DEVELOPER_ERROR` era una SHA-1 mal copiada y ya está corregida.
- Verificado en vivo: formulario sin verificar y luego Google vincula a la misma cuenta y anula la contraseña. Entrar con Google no crea criaderos ni datos.
- Tests nuevos en `api/test/integration/auth-google-vinculacion.d1.test.ts` (409 y una sola fila sin contraseña; mayúsculas en Google y login; mismo criadero y jaulas tras vincular). Typecheck OK, unitarias 433/433, integración 233/233, `/probar datos` 122/122 sin fugas.
- Cada criadero tiene un solo dueño (`user_id`), sin miembros ni roles.

## Mediciones de CPU en el Worker de pruebas (2026-11-28; plan Free, límite 10 ms)

| Petición | CPU medida |
|---|---|
| `POST /auth/google` | 5 ms |
| `POST /auth/register` (2 muestras) | 24 ms |
| `POST /auth/verification/verify` | 3 ms |
| `POST /auth/login` | 15 ms |
| `POST /auth/verification/resend` | 6 ms |

- Ninguna dio 1102, 5xx ni excepciones.
- Reparto del registro, **estimado** (una o dos muestras por petición): PBKDF2 ~13 ms, SMTP ~5 ms, resto ~6 ms.
- PBKDF2 está en 100000 iteraciones, el tope de Workers; las iteraciones se guardan con el hash y pueden cambiarse sin invalidar contraseñas.
- Probado en el teléfono: Google y registro con verificación por código. Pendiente: código mal escrito y bloqueo tras 5 intentos, y los 19 puntos de `documents/ux/pendiente-en-telefono.md`.

## Recuperación de contraseña (2026-11-28)

- Implementada (spec `documents/specs/auth-recuperacion-contrasena.md`, D1–D8). `0014` en integración y base remota de pruebas; Worker de pruebas desplegado (`--env test`); dev y producción sin tocar.
- Revisión: 1.ª RECHAZADA (un código de un correo verificaba otro tras `change-email`); corregida ligando el hash a sal, correo y código (también en verificación); 2.ª APROBADA.
- Node 24: typecheck OK; unitarias y HTTP 519/519; integración 253/253 (con `--testTimeout=30000`; a 5 s fallan algunas por tiempo); `/probar datos` 132/132 (antes de `5eceb60` y `5678b67`). App sin probar en emulador ni teléfono.
- CPU: riesgo aceptado; criterio de `reset`: igual que un login de la misma sesión. Observado: login 15–32 ms, registro 22–31 ms, `reset` 22–28 ms; `forgot` y `reset` erróneo sin envíos 1–2 ms; sin 1102 ni 5xx.
- Después: enlace «Ya tengo un código» (`5eceb60`); no se emite sesión si la verificación no se guardó (`5678b67`); textos nuevos aprobados provisionalmente.
- **Propuesta sin implementar:** `documents/specs/auth-cuenta-sin-verificar.md` (un tercero puede dejar su contraseña en una cuenta sin verificar); faltan 6 decisiones.

## Decisiones del usuario (2026-11-28)

- **Todo gratis:** se sigue en Workers Free. La CPU del registro (24 ms) y del login (15 ms) es un **riesgo aceptado** hasta encontrar otra alternativa en una versión posterior.
- **Sin dominio propio:** el correo sigue por Gmail SMTP. Consecuencia: va a spam y el tope práctico es de 80 envíos al día. La app avisa de que se revise spam (verificación y recuperación).
- **Prueba cerrada de Play** pospuesta hasta terminar el desarrollo (Play exige 12 testers durante 14 días).
- **Orden de trabajo:** 1) recuperación de contraseña; 2) introducción para usuarios nuevos; 3) fotos en R2 antes de producción; 4) ficha de Play Console en paralelo (política de privacidad en GitHub Pages); 5) Google fuera del modo Testing; 6) ambientes y despliegue.
- **Por comprobar:** si activar R2 exige método de pago.

## Pendiente antes de publicar

- CPU del registro y del login: **ya no es bloqueante** (riesgo aceptado). Alternativas evaluadas: Workers Paid, bajar iteraciones y enviar el correo aparte, o derivar la clave en el teléfono. El login por formulario se repite cada 60 min porque no hay refresco del token; Google evita el hash.
- Recuperación de contraseña: probarla en el teléfono.
- Auditoría de aislamiento entre criaderos.
- Quitar `RECORD_AUDIO` del manifest si no se usa audio.
- Perfil de producción de EAS y AAB.
- Prueba cerrada de Play con 12 testers durante 14 días.

## Módulos hechos (migraciones `0001`–`0014`; siguiente `0015`; paridad con V1 salvo alertas de Salud)

| Módulo | API | Cliente app | Probado (Worker de pruebas) | Teléfono |
|---|---|---|---|---|
| Auth, criaderos, onboarding (`0012`, `0013`, `/auth/google`) | sí | sí | sí (datos 122/122) | email y contraseña sí; Google sí (2026-11-26); registro y verificación por código sí (2026-11-28); código erróneo y bloqueo: pendiente |
| Recuperación de contraseña (`0014`) | `POST /auth/password/{forgot,reset}` | `RecuperarContrasena` y `NuevaContrasena` | sí (datos 132/132, caso `19`) | no |
| Jaulas (`0005`) y catálogos (42 ítems) | sí | `JaulaRepository.api.js`, `ConfiguracionRepository.api.js` | sí | sí (jaulas sin historial) |
| Aves (`0006`), cuidados (`0007`), salud (`0008`), huevos (`0009`) | sí | repositorios y fachadas (sin `actualizarEstadoSaludAve`) | sí | no |
| Genealogía y ciclo de vida (sin migración) | `GET /aves`, `GET .../evolucion` | `GenealogiaRepository`, `CicloVidaRepository` | sí (`80`, `81`) | no |
| Bajas (`0010`) y finanzas (`0011`) | sí | `BajaAveRepository`, `FinanzasRepository` | sí (`90`, `91`, `95`, `96`) | no |
| Clientes, Reportes, Alertas, Inicio (sin migración, solo lectura) | sí | repositorios `.api.js` | sí (`98`, `97`, `99`, `94`) | no |

## Próximos pasos

**Siguiente paso exacto:** decidir las 6 preguntas de `documents/specs/auth-cuenta-sin-verificar.md` (gravedad alta) y hacer la prueba conjunta en el teléfono (puntos 20-27 de `documents/ux/pendiente-en-telefono.md`: recuperación, contraseña en cuenta de Google, CPU de `forgot` y `reset` con envíos reales, textos nuevos; esperar 1 hora antes de registrar desde esta red).

- Menor sin corregir: `updateUnverifiedCredentials` sin filtro por correo (`auth.repository.ts` 187-200; depende de la propuesta).
- Dos `/probar datos` en la misma hora dan 429 (`register_ip` 5/h).

1. Teléfono además: código mal escrito y bloqueo tras 5 intentos, puntos 1-19 y fase 6.
2. Orden vigente: el de «Decisiones del usuario (2026-11-28)». En ambientes: centinela de `api/wrangler.jsonc`; secretos por stdin solo con orden expresa.
3. `/probar completo` verde del paquete (sin ejecutar); notas de variables en `api/.dev.vars.example`, `pruebas/.entorno.local.example` y `pruebas/README.md`.
4. También pendientes: `/auth/me`, refresh token, zona horaria local y retiro de SQLite con respaldo.

## Incidencias recurrentes

- Cloudflare error 7403 en `wrangler d1 migrations apply ... --remote`: reintentar; si persiste, `wrangler logout` y `wrangler login`.
- `/probar completo`: Expo Go «Something went wrong», cortes de red, emulador colgado, `adb` colgado (parar procesos con permiso), driver de Maestro con fallos de entorno. Si no basta: `adb emu kill` y arrancar el AVD en frío (`-no-snapshot -gpu swiftshader_indirect -dns-server 8.8.8.8,1.1.1.1`). Ver `pruebas/README.md`.
- Google: `DEVELOPER_ERROR` (10) llega sin pasar por el Worker y significa huella o paquete mal registrados en el cliente Android; revisar ahí antes que el código.
- Vitest falla si el cwd lleva la unidad en minúscula; validar con Node 22.

## Limitaciones conocidas

- Inicio: sin lector de negocio en SQLite en modo API salvo fotos (R2) y `obtenerEvolucionAve`; CPU en D1 real sin medir. Fallo de red: Inicio, Alertas, Finanzas, Reportes, Catálogo, DetalleCliente, DetalleAve y Editar movimiento muestran error con «Reintentar». Genealogía muestra texto, no `Alert`.
- Bajas: V1 no libera la jaula al dar de baja (replicado). Finanzas: periodos en UTC como V1; `CREACION_POR_CORRECCION` solo cubierto por integración. Huevos: concurrencia sin probar. Reportes: `OrigenId` del CSV sale como UUID. Alertas: D-2 y D-3 abiertas.
- Salud: «Guardar diagnóstico» sin `disabled`; finalizar tratamiento no escribe `RECUPERACION`. Fotos: R2 sin hacer; `foto_r2_key` guarda la ruta local.
- Auth: correo por Gmail SMTP probado en real en pruebas (llega a spam; CPU medida el 2026-11-28, ver arriba); `wrangler deploy` o `secret put` sin `--env` actúan sobre desarrollo; Google probado en teléfono (2026-11-26); la cuenta del usuario perdió su contraseña al vincular Google (diseño; puede crear otra con la recuperación, sin probar en el teléfono); `/auth/me` pendiente; token de 60 min sin refresh; PBKDF2 a 100000 iteraciones: registro y login superan los 10 ms de CPU (riesgo aceptado). `shell-quote` crítico preexistente, solo de desarrollo (sin `npm audit fix`).

## Excepciones aprobadas a pantallas V1 (seis)

1. `MasMenuScreen`: "Cerrar sesión" (solo modo API). 2. `AlimentacionJaulaScreen` y `BebidaJaulaScreen`: `try/catch` con `Alert`. 3. `SaludAveScreen`: `Alert` en `catch` y guarda `if (!ave)`. 4. `ProduccionHuevosScreen`: `Alert` en el `catch` de carga. 5. `GenealogiaAveScreen`: ids `String` (UUID v7), sin `Alert`. 6. Detalle en cada spec de `documents/specs/`. Otras vigentes: categorías propias en Ingreso y Egreso; alertas de Salud solo el día del plazo; pantallas de acceso nuevas (solo modo API).

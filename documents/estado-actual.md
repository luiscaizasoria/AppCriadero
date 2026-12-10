# Estado actual (resumen de sesión)

Se carga solo desde `CLAUDE.md` (import). Historial completo: `documents/bitacora.md`. Actualizar con `/cerrar-dia`. Fecha: 2026-12-09.

## Rama y reglas de trabajo

- Rama `trabajo/migracion-nube`; HEAD local en `3c6bb85` (docs). Remoto en `6ddc998` (push 2026-12-07); push de `3c6bb85` por confirmar. Un solo worktree. Sin PR ni fusión a `main`.
- Expo por túnel en el 8090 (confirmado 2026-12-07). Emulador y `/probar smoke|completo` solo a petición.
- Cloudflare: **siempre `--env test`** (el nivel superior de `api/wrangler.jsonc` apunta a desarrollo); solo con aprobación. El Worker de pruebas lleva `0015` y las fotos (último despliegue con `5e1c581`); dev y producción sin tocar.

## Fotos en R2 (verificadas de punta a punta en el Worker de pruebas, 2026-12-09)

- Spec `documents/specs/fotos-r2.md`. Subida por el binding `FOTOS`, enlaces firmados, topes de 100 MB por criadero y de 120/h (criaderos de menos de 24 h) o 60/h por usuario.
- Secretos cargados: `R2_ACCOUNT_ID` y `R2_ACCESS_KEY_ID` (de 32 hexadecimales; con 64 daba 400). `/probar datos` 140/140 sin fugas. App en modo API sin cambios en pantallas; build EAS development de `7f88464` (1.0.3) sin probar en el teléfono.
- Aceptado por el usuario: Inicio espera hasta 8 s en teléfono nuevo; con el build antiguo, una foto grande avisa y se guarda sin la foto. 6 menores sin corregir (`documents/ux/pendiente-en-telefono.md`).

## Publicación: ficha de Play y privacidad (EN CURSO, 2026-12-09)

- Redactados sin publicar: privacidad y eliminar cuenta (ES y EN) en `documents/publicacion/`, copias en `docs/`, y borradores de Play Console. GitHub Pages **sin activar** (se activa tras el push).
- **Bloqueante:** no existe eliminar cuenta ni baja de criadero (app, API ni D1). Es requisito de Play; decisión pendiente del usuario (diseño en la bitácora, 2026-12-09 sesión 9).
- Antes de publicar: `EXPO_PUBLIC_DATA_SOURCE=api` en el perfil production de `eas.json` (con SQLite por defecto la política sería falsa); manifiesto del AAB y EXIF sin comprobar.

## Decisiones del usuario (vigentes)

- **Todo gratis** (Workers Free; CPU de registro, login y `reset` como riesgo aceptado). **Sin dominio:** Gmail SMTP (spam; 80/día; la app avisa). Prueba cerrada de Play al terminar (12 testers, 14 días). R2 activado con alerta de gasto.
- **Orden:** 1) recuperación; 2) introducción; 3) fotos en R2 antes de producción (verificadas); 4) ficha de Play y privacidad (en curso); 5) Google fuera de Testing; 6) ambientes y despliegue.
- Credenciales de R2 conservadas (recargadas 2026-12-09). Tope por hora de fotos: se queda como está.

## Módulos hechos (migraciones `0001`–`0015`; siguiente `0016`)

| Módulo | Cliente app | Probado (Worker de pruebas) | Teléfono |
|---|---|---|---|
| Auth, criaderos, Google, verificación y recuperación (`0012`–`0014`) | sí; `RecuperarContrasena`, `NuevaContrasena` | sí | email, contraseña, Google y verificación sí; código erróneo y bloqueo pendientes |
| Fotos (`0015`) | `fotosApi.js`, `ImageService` | sí (140/140 con descarga real) | no |
| Jaulas (`0005`) y catálogos | `JaulaRepository.api.js`, `ConfiguracionRepository.api.js` | sí | sí (sin historial) |
| Aves, cuidados, salud, huevos (`0006`–`0009`) | repositorios y fachadas | sí | no |
| Genealogía, ciclo de vida, bajas (`0010`), finanzas (`0011`) | repositorios `.api.js` | sí (`80`, `81`, `90`, `91`, `95`, `96`) | no |
| Clientes, Reportes, Alertas, Inicio | repositorios `.api.js` (solo lectura) | sí (`94`, `97`, `98`, `99`) | no |

## Próximos pasos

**Siguiente paso exacto:** decisión del usuario sobre eliminar cuenta desde la app (diseño en la bitácora 2026-12-09 sesión 9). En paralelo, el usuario instala el APK 1.0.3 y hace la prueba en el teléfono (puntos 20-59 de `documents/ux/pendiente-en-telefono.md`).

1. Antes de publicar: `EMAIL_VERIFICATION_REQUIRED` en `true` en producción (ampliar `api/test/config.verificacion-produccion.test.ts`) y `EXPO_PUBLIC_DATA_SOURCE=api` en `eas.json` (production).
2. Flujo Maestro de verificación (`102` en `esperado-fallar/`); código erróneo y bloqueo.
3. `/probar completo` (sin ejecutar); auditoría de aislamiento; `RECORD_AUDIO` (confirmar en el teléfono); EAS y AAB de producción; prueba de Play; `/auth/me`, refresh y retiro de SQLite.

## Incidencias y limitaciones

- Cloudflare 7403 en `--remote`: reintentar; si persiste, `wrangler logout` y `wrangler login`. `/probar completo` puede colgar emulador o `adb`. Google `DEVELOPER_ERROR` (10): huella o paquete mal registrados.
- Dos `/probar datos` en una hora dan 429 (`register_ip` 5/h). Node 22 no instalado (se usa 24.22.1). Auth: `/auth/me` pendiente; token de 60 min sin refresh; `wrangler deploy` o `secret put` sin `--env` actúan sobre desarrollo.
- Inicio, Alertas, Finanzas, Reportes, Catálogo, DetalleCliente, DetalleAve y Editar movimiento muestran «Reintentar» ante fallo de red.

## Excepciones aprobadas a pantallas V1 (siete)

1. `MasMenuScreen`: «Cerrar sesión» (solo modo API). 2. `AlimentacionJaulaScreen` y `BebidaJaulaScreen`: `try/catch` con `Alert`. 3. `SaludAveScreen`: `Alert` en `catch` y guarda `if (!ave)`. 4. `ProduccionHuevosScreen`: `Alert` en el `catch` de carga. 5. `GenealogiaAveScreen`: ids `String` (UUID v7), sin `Alert`. 6. Detalle en cada spec de `documents/specs/`. 7. `InicioScreen`, `MasMenuScreen` y `MasStackNavigator`: primeros pasos (solo modo API).

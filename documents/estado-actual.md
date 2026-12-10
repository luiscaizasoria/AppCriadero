# Estado actual (resumen de sesión)

Se carga solo desde `CLAUDE.md` (import). Historial completo: `documents/bitacora.md`. Actualizar con `/cerrar-dia`. Fecha: 2026-12-09.

## Rama y reglas de trabajo

- Rama `trabajo/migracion-nube`; HEAD local en `3bf8170` (docs). Remoto en `3c6bb85` (push 2026-12-09). `3bf8170` y los commits de eliminar cuenta sin push. Un solo worktree. Sin PR ni fusión a `main`.
- Cambios sin commit: eliminar cuenta (API, app, pruebas y documentación), `eas.json`, `MasMenuScreen` y `MasStackNavigator`. Commit lo hace el orquestador.
- Expo por túnel en el 8090 (confirmado 2026-12-07). Emulador y `/probar smoke|completo` solo a petición.
- Cloudflare: **siempre `--env test`** (el nivel superior de `api/wrangler.jsonc` apunta a desarrollo); solo con aprobación. El Worker de pruebas lleva `0015`, las fotos y el borrado de cuenta (desplegado 2026-12-09); dev y producción sin tocar.

## Eliminar cuenta (IMPLEMENTADO, sin commit, 2026-12-09)

- Spec `documents/specs/auth-eliminar-cuenta.md`. `POST /api/v1/auth/account/delete` (contraseña o ID token de Google; 403 si es incorrecta; 5 intentos por 10 min). R2 primero, luego `db.batch` de 23 sentencias de hijos a padres. Sin migración (siguiente `0016`).
- App: `EliminarCuentaScreen`, `cuentaApi` y limpieza local. Octava excepción a pantallas V1.
- Probado: `/probar datos` 149/149 (9 casos nuevos); typecheck OK; unitarias 778/778; integración 295/295; `expo export` Android OK.
- No comprobado: CPU y subrequests del borrado; flujo `106b-eliminar-cuenta.yaml` (en `esperado-fallar/`); Google y la función en el teléfono.
- Menores de revisión sin corregir: lectura D1 extra por petición; fail-open sin DB; un 401 por token vencido limpia la cola local de fotos.

## Publicación: ficha de Play y privacidad (EN CURSO)

- Redactados sin publicar: privacidad y eliminar cuenta (ES y EN) en `documents/publicacion/`, copias en `docs/`, y borradores de Play Console. GitHub Pages **sin activar** (tras el push).
- `eas.json` perfil production con `EXPO_PUBLIC_DATA_SOURCE=api` (sin commit). Pendiente: `EXPO_PUBLIC_API_URL` de producción (el Worker de producción no existe).
- EXIF: la política no promete borrarlos; sin el módulo nativo de recodificación se sube el JPEG original. Manifiesto del AAB sin comprobar.
- Decisiones del usuario: no se venden datos; Google, Cloudflare y Gmail son proveedores de servicio.

## Decisiones del usuario (vigentes)

- **Todo gratis** (Workers Free; CPU de registro, login, `reset` y borrado de cuenta como riesgo aceptado). **Sin dominio:** Gmail SMTP (spam; 80/día; la app avisa). Prueba cerrada de Play al terminar (12 testers, 14 días). R2 activado con alerta de gasto.
- **Orden:** 1) recuperación; 2) introducción; 3) fotos en R2 (verificadas); 4) ficha de Play y privacidad (en curso); 5) Google fuera de Testing; 6) ambientes y despliegue.
- Credenciales de R2 conservadas (recargadas 2026-12-09). Tope por hora de fotos: se queda como está.

## Fotos en R2 (verificadas de punta a punta en el Worker de pruebas, 2026-12-09)

- Spec `documents/specs/fotos-r2.md`. Subida por el binding `FOTOS`, enlaces firmados, topes de 100 MB por criadero y de 120/h (criaderos de menos de 24 h) o 60/h por usuario. `/probar datos` 140/140 con descarga real.
- App en modo API sin cambios en pantallas; build EAS development de `7f88464` (1.0.3) sin probar en el teléfono.
- Aceptado por el usuario: Inicio espera hasta 8 s en teléfono nuevo; con el build antiguo, una foto grande avisa y se guarda sin la foto. 6 menores sin corregir (`documents/ux/pendiente-en-telefono.md`).

## Módulos hechos (migraciones `0001`–`0015`; siguiente `0016`)

| Módulo | Cliente app | Probado (Worker de pruebas) | Teléfono |
|---|---|---|---|
| Auth, criaderos, Google, verificación y recuperación (`0012`–`0014`) | sí; `RecuperarContrasena`, `NuevaContrasena` | sí | email, contraseña, Google y verificación sí; código erróneo y bloqueo pendientes |
| Eliminar cuenta (sin migración) | `EliminarCuentaScreen`, `cuentaApi` | sí (`/probar datos` 149/149) | no |
| Fotos (`0015`) | `fotosApi.js`, `ImageService` | sí (140/140 con descarga real) | no |
| Jaulas (`0005`) y catálogos | `JaulaRepository.api.js`, `ConfiguracionRepository.api.js` | sí | sí (sin historial) |
| Aves, cuidados, salud, huevos (`0006`–`0009`) | repositorios y fachadas | sí | no |
| Genealogía, ciclo de vida, bajas (`0010`), finanzas (`0011`) | repositorios `.api.js` | sí (`80`, `81`, `90`, `91`, `95`, `96`) | no |
| Clientes, Reportes, Alertas, Inicio | repositorios `.api.js` (solo lectura) | sí (`94`, `97`, `98`, `99`) | no |

## Próximos pasos

**Siguiente paso exacto:** Luis aprueba el push de `3bf8170` y de los commits de eliminar cuenta; después activa GitHub Pages (`docs/`) y prueba en el teléfono eliminar cuenta y Google con el build nuevo.

1. Medir CPU y subrequests del borrado de cuenta.
2. Antes de publicar: `EXPO_PUBLIC_API_URL` de producción en `eas.json`; `EMAIL_VERIFICATION_REQUIRED` en `true` en producción (ampliar `api/test/config.verificacion-produccion.test.ts`).
3. Flujo Maestro de verificación (`102` en `esperado-fallar/`) y de eliminar cuenta (`106b`); `/probar completo` (sin ejecutar); `RECORD_AUDIO` (confirmar en el teléfono); EAS y AAB de producción; prueba de Play; `/auth/me`, refresh y retiro de SQLite.

## Incidencias y limitaciones

- Cloudflare 7403 en `--remote`: reintentar; si persiste, `wrangler logout` y `wrangler login`. `/probar completo` puede colgar emulador o `adb`. Google `DEVELOPER_ERROR` (10): huella o paquete mal registrados.
- Dos `/probar datos` en una hora dan 429 (`register_ip` 5/h). Node 22 no instalado (se usa 24.22.1). Auth: `/auth/me` pendiente; token de 60 min sin refresh; `wrangler deploy` o `secret put` sin `--env` actúan sobre desarrollo.
- Inicio, Alertas, Finanzas, Reportes, Catálogo, DetalleCliente, DetalleAve y Editar movimiento muestran «Reintentar» ante fallo de red.

## Excepciones aprobadas a pantallas V1 (ocho)

1. `MasMenuScreen`: «Cerrar sesión» (solo modo API). 2. `AlimentacionJaulaScreen` y `BebidaJaulaScreen`: `try/catch` con `Alert`. 3. `SaludAveScreen`: `Alert` en `catch` y guarda `if (!ave)`. 4. `ProduccionHuevosScreen`: `Alert` en el `catch` de carga. 5. `GenealogiaAveScreen`: ids `String` (UUID v7), sin `Alert`. 6. Detalle en cada spec de `documents/specs/`. 7. `InicioScreen`, `MasMenuScreen` y `MasStackNavigator`: primeros pasos (solo modo API). 8. `MasMenuScreen` y `MasStackNavigator`: fila y ruta «Eliminar mi cuenta» (solo modo API).

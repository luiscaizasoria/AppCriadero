# Estado actual (resumen de sesión)

Se carga solo desde `CLAUDE.md` (import). Historial completo: `documents/bitacora.md`. Actualizar con `/cerrar-dia`. Fecha: 2026-12-10.

## Rama y reglas de trabajo

- Rama `trabajo/migracion-nube`. Remoto en `0053f28` (push 2026-12-10: `3bf8170`, `cd0ff68`, `0053f28`). Locales sin push (Luis aprobó el push; lo hace el orquestador tras verificar): `5b1b572`, `b61e068` y el commit nuevo de la limpieza central ante `ACCOUNT_DELETED` (HEAD). Un solo worktree. Sin PR ni fusión a `main`. Commit lo hace el orquestador.
- Expo por túnel en el 8090 (confirmado 2026-12-07). Emulador y `/probar smoke|completo` solo a petición.
- Cloudflare: **siempre `--env test`** (el nivel superior de `api/wrangler.jsonc` apunta a desarrollo); solo con aprobación. El Worker de pruebas lleva `0015`, las fotos y el borrado de cuenta (desplegado 2026-12-09); dev y producción sin tocar.

## Eliminar cuenta (IMPLEMENTADO y subido; corrección 2026-12-10 en local)

- Spec `documents/specs/auth-eliminar-cuenta.md`. `POST /api/v1/auth/account/delete` (contraseña o ID token de Google; 403 si es incorrecta; 5 intentos por 10 min). R2 primero, luego `db.batch` de 23 sentencias de hijos a padres. Sin migración (siguiente `0016`).
- App: `EliminarCuentaScreen`, `cuentaApi` y limpieza local. Octava excepción a pantallas V1.
- Corrección 2026-12-10: el middleware responde 401 `ACCOUNT_DELETED` solo si el usuario ya no existe (token vencido sigue con `INVALID_TOKEN`); la app limpia fotos y cola solo con ese código (antes un 401 por token vencido borraba la cola). El APK 1.0.3 conserva el defecto anterior.
- Probado: typecheck OK; unitarias 793/793 (57 archivos); integración 295/295; `expo export` Android OK; 14 pruebas nuevas (`app-eliminar-cuenta-fotos.test.ts`); Worker de pruebas redesplegado; `/probar datos` tras redesplegar (`--env test`): VERDE 149/149, fuga=NO, limpieza ok (informe `pruebas/informes/2026-12-10-195548-datos`); el caso 21 comprueba solo el status 401 de la cuenta borrada, no el código `ACCOUNT_DELETED`, que solo está cubierto por las pruebas de servidor (HTTP e integración).
- **Riesgo aceptado (Luis):** la CPU del borrado no se mide (idempotente, una vez por cuenta, contraseña ya medida en login 15–32 ms).
- No comprobado: flujo `106b-eliminar-cuenta.yaml` (en `esperado-fallar/`); Google y la función en el teléfono.
- **Limpieza ante `ACCOUNT_DELETED` en cualquier petición (decisión de Luis, 2026-12-10, solo app, sin redespliegue):** `errorDeRespuesta` (`apiClient.js`, también `fotosApi.subirFoto`) → `procesarCuentaEliminada` (`src/services/cuenta/cuentaEliminada.js`, nuevo): borra los datos locales de esa cuenta (fotos, cola, originales, claves de introducción) y cierra la sesión; cubre borrar la cuenta desde otro teléfono. Con `INVALID_TOKEN`, `UNAUTHORIZED`, token vencido u otro error o sin conexión no se borra nada (la cola se conserva). Resuelve la limitación «fotos huérfanas». Pruebas: 35 nuevas (`app-cuenta-eliminada-central.test.ts`); typecheck OK; unitarias 828/828; integración 295/295; `expo export` OK; revisión sin bloqueantes. No comprobado: teléfono, `/probar smoke|completo`, comportamiento real desde otro dispositivo contra el Worker de pruebas. Detalle y residuales en la spec.
- Menores sin corregir: lectura D1 extra por petición; fail-open sin DB.

## Publicación: ficha de Play y privacidad (EN CURSO)

- Privacidad y eliminar cuenta (ES y EN) en `documents/publicacion/`, copias en `docs/`, y borradores de Play Console. **GitHub Pages ACTIVADO (2026-12-10)** con `gh`: repo `luiscaizasoria/AppCriadero` (público), rama `trabajo/migracion-nube`, carpeta `/docs`; despliegue «built» en `6efeff7`. URLs (200, idénticas a `docs/`, un solo correo de contacto, sin scripts ni recursos externos): https://luiscaizasoria.github.io/AppCriadero/privacidad/ y https://luiscaizasoria.github.io/AppCriadero/eliminar-cuenta/.
- Pages no depende de la rama en la URL: al fusionar a `main`, cambiar la fuente a `main` y `/docs` sin cambiar la dirección (`gh api -X PUT repos/luiscaizasoria/AppCriadero/pages`). Si se borra o renombra la rama, Pages deja de publicar. Pendiente: poner ambas URLs en la ficha de Play Console.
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

**Siguiente paso exacto:** Luis prueba en el teléfono eliminar cuenta (también borrándola desde otro dispositivo), Google y fotos con un build nuevo; después pone las URLs de Pages en la ficha de Play Console.

1. (CPU del borrado: riesgo aceptado, ya no es pendiente.)
2. Antes de publicar: `EXPO_PUBLIC_API_URL` de producción en `eas.json`; `EMAIL_VERIFICATION_REQUIRED` en `true` en producción (ampliar `api/test/config.verificacion-produccion.test.ts`).
3. Flujo Maestro de verificación (`102` en `esperado-fallar/`) y de eliminar cuenta (`106b`); `/probar completo` (sin ejecutar); `RECORD_AUDIO` (confirmar en el teléfono); EAS y AAB de producción; prueba de Play; `/auth/me`, refresh y retiro de SQLite.

## Incidencias y limitaciones

- Cloudflare 7403 en `--remote`: reintentar; si persiste, `wrangler logout` y `wrangler login`. `/probar completo` puede colgar emulador o `adb`. Google `DEVELOPER_ERROR` (10): huella o paquete mal registrados.
- Dos `/probar datos` en una hora dan 429 (`register_ip` 5/h). Node 22 no instalado (se usa 24.22.1). Auth: `/auth/me` pendiente; token de 60 min sin refresh; `wrangler deploy` o `secret put` sin `--env` actúan sobre desarrollo.
- Inicio, Alertas, Finanzas, Reportes, Catálogo, DetalleCliente, DetalleAve y Editar movimiento muestran «Reintentar» ante fallo de red.

## Excepciones aprobadas a pantallas V1 (ocho)

1. `MasMenuScreen`: «Cerrar sesión» (solo modo API). 2. `AlimentacionJaulaScreen` y `BebidaJaulaScreen`: `try/catch` con `Alert`. 3. `SaludAveScreen`: `Alert` en `catch` y guarda `if (!ave)`. 4. `ProduccionHuevosScreen`: `Alert` en el `catch` de carga. 5. `GenealogiaAveScreen`: ids `String` (UUID v7), sin `Alert`. 6. Detalle en cada spec de `documents/specs/`. 7. `InicioScreen`, `MasMenuScreen` y `MasStackNavigator`: primeros pasos (solo modo API). 8. `MasMenuScreen` y `MasStackNavigator`: fila y ruta «Eliminar mi cuenta» (solo modo API).

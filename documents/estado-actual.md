# Estado actual (resumen de sesión)

Se carga solo desde `CLAUDE.md` (import). Historial: `documents/bitacora.md`. Actualizar con `/cerrar-dia`. Fecha: 2026-12-25.

## Rama y reglas de trabajo

- Rama `trabajo/migracion-nube`. Remoto en `f9259c0` (incluye `853633a`, GitHub Pages). Local: HEAD `6621b2e` (plan de producción, borrador), **sin push**; requiere aprobación de Luis. Sin PR ni fusión a `main`. Commit lo hace el orquestador.
- Expo por túnel en el 8090. Emulador y `/probar smoke|completo` solo a petición.
- Cloudflare: **siempre `--env test`** (el nivel superior de `api/wrangler.jsonc` apunta a desarrollo); solo con aprobación. Worker de pruebas redesplegado 2026-12-10; dev y producción sin tocar.
- `CLAUDE.md` línea 44 sin actualizar: la edita Luis a mano (ningún agente puede editarla).

## Eliminar cuenta (IMPLEMENTADO y subido)

- Spec `documents/specs/auth-eliminar-cuenta.md`. `POST /api/v1/auth/account/delete` (contraseña o ID token de Google; 403 si es incorrecta; 5 intentos por 10 min). R2 primero, luego `db.batch` de 23 sentencias. Sin migración (siguiente `0016`).
- App: `EliminarCuentaScreen`, `cuentaApi`, limpieza local. 401 `ACCOUNT_DELETED` solo si el usuario ya no existe; la app limpia la cuenta local ante ese código en cualquier petición. Con token vencido o sin conexión no borra nada. El APK 1.0.3 conserva el defecto anterior.
- Probado: typecheck OK; unitarias 828/828; integración 295/295; `expo export` OK; `/probar datos` 149/149 (2026-12-10).
- **Riesgo aceptado (Luis):** CPU del borrado sin medir.
- No comprobado: Maestro `106b` (en `esperado-fallar/`); teléfono; borrado desde otro dispositivo contra el Worker de pruebas.
- Menores sin corregir: lectura D1 extra por petición; fail-open sin DB; TOCTOU de ms; 403 tardío; varios criaderos.

## Publicación: ficha de Play, privacidad y producción (EN CURSO)

- Política de privacidad y página de eliminar cuenta (ES y EN) en `documents/publicacion/` y copias en `docs/`. GitHub Pages **activo** y sirviendo la versión corregida (`f9259c0`); las direcciones están en la ficha de Play, no aquí.
- Revisión de la página (2026-12-25): HTML correcto; un único defecto real (frase de la sección 8 en español), corregido. Al fusionar a `main`: cambiar la fuente de Pages a `main` y `/docs` sin cambiar la dirección; si se borra o renombra la rama, Pages deja de publicar.
- Plan de producción: `documents/specs/ambiente-produccion.md` (borrador, `6621b2e`, sin push). Revisión inicial RECHAZADA y corregida; quedan 8 decisiones de su sección 9 para Luis.
- Hallazgos para producción: `VERIFICATION_BYPASS_SECRET` existe en el código y no debe estar en producción; `eas.json` no fija `EXPO_PUBLIC_API_URL` ni `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (`EXPO_PUBLIC_DATA_SOURCE=api` sí, en `production`); `wrangler.jsonc` no hereda `vars` ni bindings; `JWT_SECRET` sin longitud mínima validada; no hay `.github/`.
- EXIF y tamaño: la política dice que la app reduce la foto a 1024 px, pero sin `expo-image-manipulator` (dev client) se sube el JPEG original (<1 MB). Suavizar la frase o comprobarlo en el AAB. Manifiesto del AAB sin comprobar. No se venden datos (Google, Cloudflare y Gmail son proveedores de servicio).

## Decisiones del usuario (vigentes)

- **Todo gratis** (Workers Free; CPU de registro, login, `reset` y borrado como riesgo aceptado). Sin dominio: Gmail SMTP (spam; 80/día; la app avisa). Prueba cerrada de Play al terminar (12 testers, 14 días).
- **Orden:** 1) recuperación; 2) introducción; 3) fotos en R2 (verificadas); 4) ficha de Play y privacidad (en curso); 5) Google fuera de Testing; 6) ambientes y despliegue.

## Módulos hechos (migraciones `0001`–`0015`; siguiente `0016`)

| Módulo | Cliente app | Probado (Worker de pruebas) | Teléfono |
|---|---|---|---|
| Auth, criaderos, Google, verificación y recuperación (`0012`–`0014`) | sí | sí | email, contraseña, Google y verificación sí; código erróneo y bloqueo pendientes |
| Eliminar cuenta (sin migración) | `EliminarCuentaScreen`, `cuentaApi` | sí (149/149) | no |
| Fotos (`0015`; spec `fotos-r2.md`; build `7f88464` 1.0.3) | `fotosApi.js`, `ImageService` | sí (140/140, con descarga real) | no |
| Jaulas (`0005`) y catálogos | `JaulaRepository.api.js`, `ConfiguracionRepository.api.js` | sí | sí (sin historial) |
| Aves, cuidados, salud, huevos (`0006`–`0009`) | repositorios y fachadas | sí | no |
| Genealogía, ciclo de vida, bajas (`0010`), finanzas (`0011`) | repositorios `.api.js` | sí | no |
| Clientes, Reportes, Alertas, Inicio | repositorios `.api.js` (solo lectura) | sí | no |

## Próximos pasos

**Siguiente paso exacto:** Luis responde las decisiones de la sección 9 de `documents/specs/ambiente-produccion.md` y aprueba el push de `6621b2e` y del cierre; después prueba en el teléfono eliminar cuenta (también borrándola desde otro dispositivo), Google y fotos con un build nuevo.

1. Antes de publicar: `EXPO_PUBLIC_API_URL` de producción en `eas.json`; `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`; `EMAIL_VERIFICATION_REQUIRED` en `true` en producción y `VERIFICATION_BYPASS_SECRET` fuera (ampliar `api/test/config.verificacion-produccion.test.ts`); frase de fotos (1024 px) comprobada en el AAB.
2. Maestro `102` (en `esperado-fallar/`) y `106b`; `/probar completo` (sin ejecutar); `RECORD_AUDIO` en el teléfono; EAS y AAB de producción; prueba de Play; `/auth/me`, refresh y retiro de SQLite.

## Incidencias y limitaciones

- Cloudflare 7403 en `--remote`: reintentar; si persiste, `wrangler logout` y `wrangler login`. `/probar completo` puede colgar emulador o `adb`. Google `DEVELOPER_ERROR` (10): huella o paquete mal registrados.
- Dos `/probar datos` en una hora dan 429 (`register_ip` 5/h). Node 22 no instalado (se usa 24.22.1). `/auth/me` pendiente; token de 60 min sin refresh; `wrangler deploy` o `secret put` sin `--env` actúan sobre desarrollo.
- Inicio, Alertas, Finanzas, Reportes, Catálogo, DetalleCliente, DetalleAve y Editar movimiento muestran «Reintentar» ante fallo de red.

## Excepciones aprobadas a pantallas V1 (ocho)

1. `MasMenuScreen`: «Cerrar sesión» (solo modo API). 2. `AlimentacionJaulaScreen` y `BebidaJaulaScreen`: `try/catch` con `Alert`. 3. `SaludAveScreen`: `Alert` en `catch` y guarda `if (!ave)`. 4. `ProduccionHuevosScreen`: `Alert` en el `catch` de carga. 5. `GenealogiaAveScreen`: ids `String` (UUID v7), sin `Alert`. 6. Detalle en cada spec de `documents/specs/`. 7. `InicioScreen`, `MasMenuScreen` y `MasStackNavigator`: primeros pasos (solo modo API). 8. `MasMenuScreen` y `MasStackNavigator`: fila y ruta «Eliminar mi cuenta» (solo modo API).

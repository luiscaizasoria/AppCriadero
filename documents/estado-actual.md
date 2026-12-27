# Estado actual (resumen de sesión)

Se carga solo desde `CLAUDE.md` (import). Historial: `documents/bitacora.md`. Actualizar con `/cerrar-dia`. Fecha: 2026-12-26.

## Rama y reglas de trabajo

- Rama `trabajo/migracion-nube`. Remoto en `92edd32` (push de `06d2691` y `92edd32` hecho el 2026-12-26). Cambio local sin commit en `eas.json` (+4 líneas) y en documentos (comprobar con `git status -sb`). Sin PR ni fusión a `main`. Commit lo hace el orquestador.
- Expo por túnel en el 8090. Emulador y `/probar smoke|completo` solo a petición.
- Cloudflare: **siempre `--env test`** (el nivel superior de `api/wrangler.jsonc` apunta a desarrollo); solo con aprobación. Worker de pruebas redesplegado hoy con el código de `c34e32a` (rollback a la versión anterior disponible); dev sin tocar. Producción con `--env production` solo con aprobación (ver abajo).

## Eliminar cuenta (IMPLEMENTADO y en remoto)

- Spec `documents/specs/auth-eliminar-cuenta.md`. `POST /api/v1/auth/account/delete` (contraseña o ID token de Google; 403 si es incorrecta; 5 intentos por 10 min). R2 primero, luego `db.batch` de 23 sentencias. Sin migración (siguiente `0016`).
- App: `EliminarCuentaScreen`, `cuentaApi`, limpieza local. 401 `ACCOUNT_DELETED` solo si el usuario ya no existe; la app limpia la cuenta local ante ese código en cualquier petición. Con token vencido o sin conexión no borra nada. El APK 1.0.3 conserva el defecto anterior.
- Probado (2026-12-25): typecheck OK; unitarias 855/855; integración 295/295; `/probar datos` 149/149 sin fuga.
- **Riesgo aceptado (Luis):** CPU del borrado sin medir. No comprobado: Maestro `106b`; teléfono; borrado desde otro dispositivo.
- Menores sin corregir: lectura D1 extra por petición; fail-open sin DB; TOCTOU de ms; 403 tardío; varios criaderos.

## Publicación, privacidad y producción (EN CURSO)

- Política de privacidad y página de eliminar cuenta (ES y EN) en `documents/publicacion/` y copias en `docs/`. GitHub Pages **activo**; sirve `f9259c0`; `ada4223` ya está en el remoto (sin comprobar que Pages lo publicó) (política de fotos sin tamaño fijo; `.nojekyll`). Las direcciones están en la ficha de Play, no aquí.
- Plan de producción: `documents/specs/ambiente-produccion.md` (en remoto). Quedan 8 decisiones de su sección 9 para Luis. Guía de pasos manuales: `documents/publicacion/pasos-manuales-produccion.md` (en remoto desde `9b04ffd`; revisada en 2.ª ronda).
- `c34e32a`: `JWT_SECRET` con longitud mínima de 32; pruebas que impiden que producción declare secretos de pruebas y que el bypass de verificación falle abierto.
- **Perfil `production` de EAS listo, build NO lanzado (2026-12-26):** `eas.json` lleva `"environment": "production"`, `android.buildType: "app-bundle"` (AAB), `autoIncrement: true` (appVersionSource remote) y `EXPO_PUBLIC_DATA_SOURCE=api` (cambio local sin commit, +4 líneas). Variables de EAS del entorno production, visibilidad plaintext: `EXPO_PUBLIC_API_URL` (Worker de producción, sin barra final) y `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (cliente web de producción); `eas env:list --environment production` las lista y la URL es la de producción (eas-cli 25.3.0; `env:create` deprecado pero funcionó). Saldrá versión 1.0.3 (`app.json`) con versionCode 2 (el remoto está en 1). `RECORD_AUDIO` bloqueado en `app.json`; paquete `com.luiscaizasoria.micriadero`. Prueba local: typecheck de `api` OK; `expo export --platform android` con las tres variables OK; el bundle contiene la dirección y el cliente de producción y no los de pruebas ni desarrollo (hace falta `--clear` al exportar si cambian las `EXPO_PUBLIC_*`: la primera exportación salió con caché antigua sin la URL). Builds de EAS este mes: 1 (development); cuota restante del plan gratuito no visible desde la CLI. Comando propuesto, no lanzado: `npx eas-cli build --platform android --profile production`. Sin comprobar: manifiesto real del AAB, ejecución del AAB, límite de builds restantes, remitente y bandeja del correo.
- Pendiente para producción: lanzar el build; `wrangler.jsonc` no hereda `vars` ni bindings; no hay `.github/`.
- **Producción creada (2026-12-26, plan gratuito, sin pago):** D1 `criadero-kikirikis-prod` (migraciones `0001`–`0015`, 0 usuarios) y bucket R2 `micriadero-fotos-prod` (privado, vacío); `env.production` en `api/wrangler.jsonc` (Worker `criadero-kikirikis-api-prod`, `workers_dev` sí, `preview_urls` no, bindings DB y FOTOS, sin bypass ni secretos); Worker desplegado a mano con `--env production` (dirección `https://criadero-kikirikis-api-prod.<subdominio>.workers.dev`). Secreto cargado: `JWT_SECRET`. Comprobado: `/health` 200; el registro da 500 `CONFIGURATION_ERROR` (falla cerrado, correo sin configurar); sin ruta de pruebas ni bypass.
- **Secretos de producción: los siete cargados** (`JWT_SECRET`, `SMTP_USER`, `EMAIL_FROM`, `SMTP_PASSWORD`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`). Falta: ampliar el guardián de producción (nombres, FOTOS); Google fuera de Testing; 8 decisiones de la sección 9. Time Travel: marcador previo anotado fuera del repositorio.
- **Verificación de extremo a extremo en producción (2026-12-26, cuenta de prueba creada y borrada):** `/health` 200; ruta de pruebas y bypass 404. Registro 201 `verificationRequired` con correo real enviado por Gmail SMTP; verificación con el código 200; login 200; criadero 201 y ave 201. Foto: PUT 200, enlace de lectura 200, descarga 200 con la misma huella sha256 y `image/jpeg`; firma alterada 403 y ruta alterada 403; PUT y DELETE con el enlace de lectura 403 y el objeto sigue. Borrado de cuenta 200; el objeto pasó a 404; token anterior 401 `ACCOUNT_DELETED`; login 401 `INVALID_CREDENTIALS`. D1 de producción final: 0 usuarios, criaderos, aves, fotos y códigos (4 filas de contadores en `rate_limits` borradas). Sin defectos de código.
- **No se pudo comprobar:** remitente visible y bandeja (spam o principal) del correo; permiso real del token S3 de solo lectura contra escritura (el 403 puede deberse a que la firma es de GET; haría falta firmar con las claves); CPU real del registro y del borrado en producción (límite de 10 ms del plan Free); subida de fotos desde la app y build de producción; registros de la prueba principal (`wrangler tail` funciona, pero solo se conectó después: `health` 200 y login 401 sin logs ni excepciones). El conteo de objetos de `wrangler r2 bucket info` tiene retraso y no sirve para comprobar; se usó el 404 del objeto.
- EXIF: la política no promete borrarlos; sin el módulo nativo se sube el JPEG original. Manifiesto del AAB sin comprobar. No se venden datos (Google, Cloudflare y Gmail son proveedores de servicio).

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

**Siguiente paso exacto:** ya no faltan secretos. Luis decide las 8 cuestiones de la sección 9 del plan y confirma remitente y bandeja del correo de producción; después Google fuera de Testing y lanzar el build de producción (con aprobación).

1. Antes de publicar: lanzar el build AAB (variables de EAS ya creadas); ampliar `api/test/config.verificacion-produccion.test.ts` (`EMAIL_VERIFICATION_REQUIRED` y ausencia del bypass ya están en `env.production`); decisiones de la sección 9 del plan; frase de fotos comprobada en el AAB.
2. Maestro `102` (en `esperado-fallar/`) y `106b`; `/probar completo` (sin ejecutar); `RECORD_AUDIO` en el teléfono; EAS y AAB de producción; prueba de Play; `/auth/me`, refresh y retiro de SQLite.

## Incidencias y limitaciones

- Cloudflare 7403 en `--remote`: reintentar; si persiste, `wrangler logout` y `wrangler login`. `/probar completo` puede colgar emulador o `adb`. Google `DEVELOPER_ERROR` (10): huella o paquete mal registrados.
- Dos `/probar datos` en una hora dan 429 (`register_ip` 5/h) y alargan la prueba. Node 22 no instalado (se usa 24.22.1). `/auth/me` pendiente; token de 60 min sin refresh; `wrangler deploy` o `secret put` sin `--env` actúan sobre desarrollo.
- Inicio, Alertas, Finanzas, Reportes, Catálogo, DetalleCliente, DetalleAve y Editar movimiento muestran «Reintentar» ante fallo de red.

## Excepciones aprobadas a pantallas V1 (ocho)

1. `MasMenuScreen`: «Cerrar sesión» (solo modo API). 2. `AlimentacionJaulaScreen` y `BebidaJaulaScreen`: `try/catch` con `Alert`. 3. `SaludAveScreen`: `Alert` en `catch` y guarda `if (!ave)`. 4. `ProduccionHuevosScreen`: `Alert` en el `catch` de carga. 5. `GenealogiaAveScreen`: ids `String` (UUID v7), sin `Alert`. 6. Detalle en cada spec de `documents/specs/`. 7. `InicioScreen`, `MasMenuScreen` y `MasStackNavigator`: primeros pasos (solo modo API). 8. `MasMenuScreen` y `MasStackNavigator`: fila y ruta «Eliminar mi cuenta» (solo modo API).

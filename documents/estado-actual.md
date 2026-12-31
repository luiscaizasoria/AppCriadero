# Estado actual (resumen de sesión)

Se carga solo desde `CLAUDE.md` (import). Historial: `documents/bitacora.md`. Actualizar con `/cerrar-dia`. Fecha: 2026-12-31.

## Rama y reglas de trabajo

- Rama `trabajo/migracion-nube`. Remoto en `b603316` (push del 2026-12-31); locales **sin subir**, pendientes de aprobación de Luis: `29db72c`, `ea80dfb`, `ebcbc9b`, `6a568b0` y el de documentación de la 1.0.4. Sin PR ni fusión a `main`. Commit lo hace el orquestador.
- Expo por túnel en el 8090. Emulador y `/probar smoke|completo` solo a petición.
- Cloudflare: **siempre `--env test`** para pruebas; `--env production` solo con aprobación. El nivel superior de `api/wrangler.jsonc` apunta a desarrollo. Workers de pruebas y de producción con el código de `29db72c` (rollback disponible); dev sin tocar.

## Eliminar cuenta (IMPLEMENTADO y en remoto)

- Spec `documents/specs/auth-eliminar-cuenta.md`. `POST /api/v1/auth/account/delete` (contraseña o ID token de Google; 403 si es incorrecta; 5 intentos por 10 min). R2 primero, luego `db.batch`. Sin migración.
- App: `EliminarCuentaScreen`, `cuentaApi`, limpieza local; 401 `ACCOUNT_DELETED` cierra la sesión local. El APK 1.0.3 de desarrollo (versionCode 1) conserva el defecto anterior.
- Probado: typecheck OK; unitarias 855/855; integración 295/295; `/probar datos` 149/149 (2026-12-25) y borrado en producción (abajo).
- **Riesgo aceptado (Luis):** CPU del borrado sin medir. Sin comprobar: Maestro `106b`, teléfono, borrado desde otro dispositivo.
- Menores sin corregir: lectura D1 extra por petición; fail-open sin DB; TOCTOU de ms; 403 tardío; varios criaderos.

## Versión 1.0.4 (build hecho, sin subir a Play)

- **Prueba de Luis con la 1.0.3 (versionCode 3) desde la prueba interna de Play:** registro con correo y código, fotos y borrar cuenta OK; falló «Continuar con Google».
- **Google:** el error salta en el teléfono, antes del Worker. Causa probable: faltaban los clientes Android con las huellas de Play (creados después; ver la bitácora). El cliente web es el mismo en EAS y en el Worker de producción. La 1.0.4 muestra el código real (p. ej. `DEVELOPER_ERROR (10)`). Sin confirmar en el teléfono.
- **Foto inicial:** ya estaba guardada en la primera evolución; la app la ocultaba. Vale también para aves antiguas creadas con foto. Un ave creada sin foto a la que se le puso con «Editar» no la muestra como inicial.
- **Formulario:** «Provincia o estado», ciudad y teléfono opcionales; sin correo de contacto; teléfono con selector de país, en E.164. Servidor: `GET /criaderos/:criaderoId` nuevo. **Sin migración.**
- **Ficha PDF** (`documents/specs/ficha-ave-pdf.md`) y **tutorial guiado** (`documents/specs/tutorial-guiado.md`).
- Pruebas: typecheck OK; unitarias 1036/1036 (dos pasadas); integración 308/308; `/probar datos` 153/153. Revisión independiente: APROBADO; corregidos una ficha que podía quedar en caché y dos menores.
- **AAB (EAS, desde `6a568b0`):** 1.0.4, versionCode 4, 64,7 MB, 13 min; EAS lo conserva hasta el 2027-01-30. Mismos permisos que el versionCode 3, `allowBackup=false`, URL y cliente de Google de producción. No ejecutado.
- Librerías: `expo-print` y `libphonenumber-js`, sin permisos nuevos. **No usar** `react-native-country-select` ni `react-native-international-phone-number`: dependen de un paquete sospechoso sin versión fija.

## Producción (EN CURSO; 1.0.3 en prueba interna de Play)

- Creada en el plan gratuito, sin pago: D1 de producción (`0001`–`0015`), bucket R2 de producción (privado, vacío) y `env.production` en `api/wrangler.jsonc` (`72b7161`): bindings DB y FOTOS, variables, sin bypass ni secretos.
- Worker de producción desplegado a mano con `--env production`. Los siete secretos están cargados; sus valores no se registran aquí.
- Verificación de extremo a extremo (2026-12-26, cuenta de prueba creada y borrada): `/health` 200; rutas de pruebas y bypass 404; registro con correo real por Gmail SMTP; verificación, login, criadero y ave OK; foto subida y descargada con la misma huella; enlaces alterados 403; borrado de cuenta 200, objeto en R2 en 404 y token anterior 401 `ACCOUNT_DELETED`. D1 de producción en 0 usuarios y 0 filas de datos. Sin defectos de código.
- Perfil `production` de EAS (`cfd92c3`): `environment: production`, AAB (`app-bundle`), `EXPO_PUBLIC_DATA_SOURCE=api` y variables de EAS del entorno production (URL de la API y cliente web de Google). Bundle verificado con `--clear`.
- **AAB para Play (2026-12-29, EAS, desde `6c93c61`):** 1.0.3, versionCode 3, 64,5 MB, unos 15 min. Sustituye al versionCode 2, que **NO se sube a Play** (llevaba `SYSTEM_ALERT_WINDOW` y `allowBackup=true`). Leído con `aapt2`: paquete `com.luiscaizasoria.micriadero`, minSdk 24, targetSdk 36, sin `RECORD_AUDIO` ni `SYSTEM_ALERT_WINDOW`; permisos: `INTERNET`, `CAMERA`, `VIBRATE`, `USE_BIOMETRIC`, `USE_FINGERPRINT`, almacenamiento (hasta SDK 32) y el permiso interno de receptores de AndroidX; `allowBackup=false`. Misma clave de firma que el AAB y los APK anteriores. El bundle lleva la URL y el cliente de Google de producción y ninguno de desarrollo ni pruebas. EAS lo conserva hasta el 2027-01-29. Publicado en la prueba interna de Play el 2026-12-29 (tester: solo Luis) y probado por él.
- **Correo de verificación de producción (confirmado por Luis):** remitente visible «MiCriadero», desde la cuenta de Gmail dedicada; llegó a la bandeja principal, no a spam; saludo por nombre, código de 6 dígitos y «vence en 10 minutos».
- No comprobado: permiso de solo lectura del token R2 frente a escritura; CPU real en producción (límite de 10 ms del plan Free).
- EXIF: la política no promete borrarlos; sin el módulo nativo se sube el JPEG original. No se venden datos (Google, Cloudflare y Gmail son proveedores de servicio).
- Política de privacidad y página de eliminar cuenta (ES y EN) en GitHub Pages (`f9259c0`; sin comprobar que publicara `ada4223`, el texto de fotos); las direcciones están en la ficha de Play, no aquí. Guía de pasos: `documents/publicacion/pasos-manuales-produccion.md`. Plan: `documents/specs/ambiente-produccion.md` (dudas abiertas en su sección 9).

## Decisiones del usuario (vigentes)

- **Todo gratis** (Workers Free; CPU de registro, login, `reset` y borrado como riesgo aceptado). Sin dominio: Gmail SMTP (spam; 80/día; la app avisa). Prueba cerrada de Play al terminar (12 testers, 14 días).
- **Orden:** 1) recuperación; 2) introducción; 3) fotos en R2 (verificadas); 4) ficha de Play y privacidad (en curso); 5) Google fuera de Testing; 6) ambientes y despliegue (en curso).

## Módulos hechos (migraciones `0001`–`0015`; siguiente `0016`)

| Módulo | Cliente app | Probado (Worker de pruebas) | Teléfono |
|---|---|---|---|
| Auth, criaderos, Google, verificación y recuperación (`0012`–`0014`) | sí | sí | email, contraseña, Google y verificación sí; código erróneo y bloqueo pendientes |
| Eliminar cuenta (sin migración) | `EliminarCuentaScreen`, `cuentaApi` | sí (149/149) | sí (1.0.3) |
| Fotos (`0015`; spec `fotos-r2.md`; build `7f88464` 1.0.3) | `fotosApi.js`, `ImageService` | sí (140/140, con descarga real) | sí (1.0.3) |
| Jaulas (`0005`) y catálogos | `JaulaRepository.api.js`, `ConfiguracionRepository.api.js` | sí | sí (sin historial) |
| Aves, cuidados, salud, huevos (`0006`–`0009`) | repositorios y fachadas | sí | no |
| Genealogía, ciclo de vida, bajas (`0010`), finanzas (`0011`) | repositorios `.api.js` | sí | no |
| Clientes, Reportes, Alertas, Inicio | repositorios `.api.js` (solo lectura) | sí | no |

## Próximos pasos

**Siguiente paso exacto:** Luis aprueba el push de los commits locales, sube el AAB versionCode 4 a la prueba interna de Play y prueba todo otra vez, empezando por Google.

1. Antes de publicar: dudas abiertas de la sección 9 del plan; ampliar `api/test/config.verificacion-produccion.test.ts`; frase de fotos comprobada en el AAB.
2. Maestro `102` y `106b`; `RECORD_AUDIO` en el teléfono; prueba de Play; Google fuera de Testing; `/auth/me`, refresh y retiro de SQLite.

## Incidencias y limitaciones

- Cloudflare 7403 en `--remote`: reintentar; si persiste, `wrangler logout` y `wrangler login`. `/probar completo` puede colgar emulador o `adb`. Google `DEVELOPER_ERROR` (10): huella o paquete mal registrados.
- Node 22 no instalado en este equipo (se usa 24.22.1). Dos `/probar datos` en una hora dan 429 (`register_ip` 5/h). `/auth/me` pendiente; token de 60 min sin refresh. `wrangler deploy` o `secret put` sin `--env` actúan sobre desarrollo. Inicio, Alertas, Finanzas, Reportes, Catálogo, DetalleCliente, DetalleAve y Editar movimiento muestran «Reintentar» ante fallo de red.

## Excepciones aprobadas a pantallas V1 (de la novena en adelante, en `CLAUDE.md`)

1. `MasMenuScreen`: «Cerrar sesión» (solo modo API). 2. `AlimentacionJaulaScreen` y `BebidaJaulaScreen`: `try/catch` con `Alert`. 3. `SaludAveScreen`: `Alert` en `catch` y guarda `if (!ave)`. 4. `ProduccionHuevosScreen`: `Alert` en el `catch` de carga. 5. `GenealogiaAveScreen`: ids `String` (UUID v7), sin `Alert`. 6. Detalle en cada spec de `documents/specs/`. 7. `InicioScreen`, `MasMenuScreen` y `MasStackNavigator`: primeros pasos (solo modo API). 8. `MasMenuScreen` y `MasStackNavigator`: fila y ruta «Eliminar mi cuenta» (solo modo API).

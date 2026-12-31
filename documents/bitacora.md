# Bitácora del proyecto

Registro de sesiones, la entrada más nueva ARRIBA. Reglas: una entrada por sesión (`## AAAA-MM-DD sesión N`, máximo 15 líneas: Hecho con hashes, Decisiones con su motivo, Pendiente y Próximo paso exacto); las entradas anteriores nunca se reescriben; sin URLs, ids de recursos, correos ni secretos (repositorio público). Al pasar de 300 líneas, las antiguas se mueven a `documents/historico/bitacora-AAAA-MM.md` y quedan las 5 últimas. El hook de inicio muestra las 3 más recientes (deben caber en unos 4.500 caracteres). Estado resumido: `documents/estado-actual.md`. Entradas anteriores: `documents/historico/bitacora-2026-12.md` (2026-11-24 a 2026-12-10) y `documents/historico/bitacora-2026-11.md`.

## 2026-12-31 sesión 24
- Hecho: push hasta `214b7e9`. Versión 1.0.5: ficha PDF rediseñada (`5e795fd`), versión (`f1377e7`) y PDF de ejemplo ficticio (`19c77ae`). Sin cambios de servidor ni despliegues.
- La 1.0.4 (versionCode 4) está en la prueba interna de Play desde el 2026-12-31. Resultado de Luis: tutorial, Google, registro con campos opcionales y foto inicial OK; la ficha PDF no le gustó.
- Google resuelto: hacían falta los clientes Android de las tres claves de Play.
- Pruebas: unitarias 1164/1164 (dos pasadas), integración 308/308. Un build: AAB 1.0.5, versionCode 5, comprobado con aapt2.
- Revisión: primera RECHAZADO (edad de compradas mostrada como exacta, fechas en UTC, etiquetas de fotos), corregida; segunda APROBADO.
- Decisión: las edades de aves compradas llevan «(aprox.)»; motivo: su nacimiento se calcula con la edad declarada.
- Sin comprobar: el PDF generado en un teléfono, compartir y guardar, y el tiempo con 12 fotos.
- Próximo paso exacto: aprobar el push y subir el versionCode 5 a la prueba interna.

## 2026-12-31 sesión 23
- Hecho: push de `6c93c61` y `b603316`. Versión 1.0.4 en `29db72c` (servidor), `ea80dfb` (Google y foto inicial), `ebcbc9b` (formulario) y `6a568b0` (ficha PDF, tutorial).
- Prueba interna de Play publicada el 2026-12-29 con versionCode 3; tester: solo Luis. Su resultado: registro con correo y código, fotos y borrar cuenta OK; falla «Continuar con Google».
- Huellas SHA-1 de Play (públicas): clásica `21:99:22:4A:63:5E:72:F5:C2:4F:DB:26:85:D4:73:BF:27:C1:E7:19`; anterior `B7:A9:F2:BD:26:32:8A:28:21:8D:D7:05:23:81:61:E8:E2:50:BD:E5`; poscuántica `01:89:A3:A8:9B:66:07:E8:8C:ED:C3:48:EE:CD:56:56:5D:E9:59:4E`.
- Google Cloud (`micriadero-prod`): tres clientes OAuth Android, uno por huella; consentimiento en «Prueba» con la cuenta de Luis como usuario de prueba.
- Despliegues: Worker de pruebas y de producción (`health` 200). Sin migración: las columnas ya admitían NULL.
- Pruebas: unitarias 1036/1036, integración 308/308, `/probar datos` 153/153. Un build: AAB 1.0.4, versionCode 4.
- Decisión: tutorial propio, sin librería; motivo: las existentes no resuelven el cambio entre pestañas y pilas.
- Decisión: selector de país propio; motivo: las librerías del ramo arrastran una dependencia sospechosa.
- Sin comprobar: todo lo visual en el teléfono y que Google funcione.
- Próximo paso exacto: aprobar el push y subir el versionCode 4 a la prueba interna.

## 2026-12-29 sesión 22
- Hecho: push de `88cae10`; `app.json` bloquea `SYSTEM_ALERT_WINDOW` y fija `allowBackup: false` (`6c93c61`); un build de producción desde ese commit: AAB 1.0.3, versionCode 3, 64,5 MB, unos 15 min.
- Comprobado en el AAB: el manifiesto solo cambia en versionCode, ese permiso y `allowBackup`; misma clave de firma; URL y cliente de Google de producción. El permiso venía de la plantilla base de Expo.
- Decisión: el AAB versionCode 2 NO se sube a Play; motivo: permiso innecesario y copia de seguridad de datos locales.
- Hecho: corregidas las frases viejas de la spec de ambientes y de la guía de pasos manuales.
- Sin comprobar: ejecución del AAB en un teléfono. No se subió a Play.
- Próximo paso exacto: aprobar el push de los commits locales y subir el AAB versionCode 3 a Pruebas internas.

## 2026-12-29 sesión 21
- Hecho: push de `cfd92c3` (local y remoto iguales); un build de producción en EAS desde ese commit: AAB 1.0.3, versionCode 2, 64,5 MB, unos 13 min, sin cola.
- Comprobado en el AAB: paquete correcto, sin `RECORD_AUDIO`, misma clave de firma que los APK anteriores, URL y cliente de Google de producción y ninguno de desarrollo ni pruebas.
- Confirmado por Luis: el correo de verificación de producción llega desde «MiCriadero» a la bandeja principal, con saludo por nombre, código de 6 dígitos y «vence en 10 minutos».
- Hallazgo: el manifiesto incluye `SYSTEM_ALERT_WINDOW` y `allowBackup=true`; sin decidir si se quitan (exige otro build).
- Sin comprobar: ejecución del AAB en un teléfono. No se subió a Play.
- Próximo paso exacto: aprobar el push del commit de documentación y decidir esos dos puntos antes de subir el AAB a Play Console.

## 2026-12-26 cierre
- Resumen de las sesiones 18 a 20 (no repite sus detalles; ver cada una).
- Hecho: producción creada en el plan gratuito: D1 y bucket R2 de producción, `env.production` en `api/wrangler.jsonc` (`72b7161`); migraciones `0001`–`0015` aplicadas; Worker de producción desplegado a mano; siete secretos cargados (`JWT_SECRET`, `SMTP_USER`, `EMAIL_FROM`, `SMTP_PASSWORD`, `R2_ACCOUNT_ID` y claves R2).
- Comprobado: verificación de extremo a extremo con cuenta de prueba creada y borrada (correo real, foto con la misma huella, borrado de cuenta; D1 de producción en 0 usuarios y 0 filas de datos).
- Hecho: perfil `production` de EAS listo (`cfd92c3`; bundle verificado con `--clear`). Build NO lanzado.
- Commits: `72b7161`, `14b1933`, `06d2691` y `92edd32` en el remoto; `cfd92c3` local sin subir.
- Decisión: desplegar antes de cargar `JWT_SECRET`; motivo: `secret put` exige que el Worker exista.
- Decisión: `SMTP_USER` y `EMAIL_FROM` como secretos; motivo: el repositorio es público.
- Decisión: `EMAIL_FROM` solo con la dirección y el nombre visible en `EMAIL_FROM_NAME`; motivo: igual que en pruebas.
- Decisión: verificación en producción con datos de prueba y borrado al final; motivo: no dejar datos reales.
- Pendiente: push de `cfd92c3` (aprobación de Luis); lanzar el AAB (1.0.3, versionCode 2 previsto); remitente y bandeja del correo sin confirmar; permiso de solo lectura del token R2 sin probar con escritura; CPU real sin medir; manifiesto del AAB; Google fuera de Testing; 8 decisiones de la sección 9 del plan.
- Próximo paso exacto: aprobar el push de `cfd92c3` y decidir si se lanza `npx eas-cli build --platform android --profile production`.

## 2026-12-26 sesión 20
- Hecho: push de `06d2691` y `92edd32` (remoto en `92edd32`); perfil `production` de `eas.json` con `environment: production` y `app-bundle` (+4 líneas, sin commit); variables de EAS `EXPO_PUBLIC_API_URL` y `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` en production (plaintext).
- Comprobado: typecheck OK; `expo export` Android OK y el bundle lleva la URL y el cliente de producción, no los de pruebas (exige `--clear` al cambiar variables). Saldrá 1.0.3, versionCode 2. Build NO lanzado; builds de este mes: 1 (cuota restante no visible).
- Sin comprobar: manifiesto y ejecución del AAB, builds restantes, remitente y bandeja del correo.
- Próximo paso exacto: aprobación de Luis para `npx eas-cli build --platform android --profile production`.

## 2026-12-26 sesión 19
- Hecho: cargados los siete secretos de producción; verificación de extremo a extremo contra el Worker de producción con una cuenta de prueba creada y borrada (correo real por Gmail SMTP, registro, verificación, login, criadero, ave, foto con sha256 idéntico, enlaces alterados 403, borrado de cuenta, 401 `ACCOUNT_DELETED`).
- Estado final: D1 de producción en 0 usuarios y 0 filas de datos y de códigos; objeto de R2 en 404. Sin defectos de código.
- Sin comprobar: remitente y bandeja del correo; permiso real del token S3 contra escritura; CPU real (límite de 10 ms); fotos desde la app; registros de la prueba principal (`wrangler tail` solo se conectó después).
- Pendiente: 8 decisiones de la sección 9; `EXPO_PUBLIC_API_URL` en EAS; Google fuera de Testing; push de `06d2691` y del commit de esta sesión (aprobación de Luis).
- Próximo paso exacto: Luis decide la sección 9 y confirma remitente y bandeja del correo.

## 2026-12-26 sesión 18
- Hecho: producción creada dentro del plan gratuito y sin pago: D1 de producción, bucket R2 de producción (vacío, sin acceso público) y `env.production` en `api/wrangler.jsonc` (Worker `criadero-kikirikis-api-prod`, bindings DB y FOTOS, 13 variables, sin bypass ni secretos); cambio local sin commit ni push.
- Hecho: migraciones `0001`–`0015` aplicadas en la D1 de producción (15 filas en `d1_migrations`, 28 tablas) y Worker desplegado a mano con `--env production`; secreto `JWT_SECRET` (64 caracteres aleatorios, por stdin) cargado.
- Comprobado: `/health` 200; el registro responde 500 `CONFIGURATION_ERROR` (correo sin configurar: falla cerrado); sin ruta de pruebas ni bypass (404); endpoints sin token 401. La fila que dejó la sonda de registro se borró (0 usuarios). typecheck OK; unitarias 855/855; integración 295/295; guardián de producción 7/7 con un `env.production` real. Worker de pruebas sin redesplegar.
- Decisión: desplegar antes de cargar `JWT_SECRET`; motivo: `secret put` exige que el Worker exista.
- Decisión: `SMTP_USER` y `EMAIL_FROM` como secretos; motivo: no publicar el correo en un repositorio público.
- Pendiente: cargar `SMTP_USER`, `EMAIL_FROM`, `SMTP_PASSWORD` y `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` (Luis); Google fuera de Testing; `EXPO_PUBLIC_API_URL` en `eas.json`; ampliar el guardián (nombres, FOTOS); 8 decisiones de la sección 9 del plan; push.
- Próximo paso exacto: Luis crea el Gmail dedicado y el token S3 de R2 y carga los seis secretos pendientes con `wrangler secret put --env production`.

## 2026-12-25 sesión 17
- Hecho: diagnóstico de solo lectura; árbol limpio; remoto en `45f4e24`; al empezar, commits locales sin subir `01c1b48` (corrige renglones de la bitácora de la sesión 16) y `b2ec8b0` (línea 44 de `CLAUDE.md` con `ACCOUNT_DELETED`).
- Hecho: edición de `CLAUDE.md` solo en la línea 44, con comando puntual autorizado por Luis desde la sesión principal; `CLAUDE.md` sigue en 164 líneas. Revisión independiente APROBADA; `git diff --check` limpio.
- Hecho: bitácora de la sesión 16 corregida solo en los renglones 7, 13 y 14 (sus commits ya estaban en el remoto).
- Bloqueo: un implementador no pudo editar `CLAUDE.md` porque el guardia solo admite `api/src` y `api/test` en su perfil; ningún perfil lo permite y no se buscó otra vía.
- Decisión: la excepción para editar `CLAUDE.md` vale solo para ese encargo; motivo: la autorización es expresa y puntual de Luis.
- Decisión: sin cambios de código, pruebas, builds, despliegues ni recursos de producción; motivo: encargo de solo texto.
- Pendiente: push de `01c1b48`, `b2ec8b0` y el cierre aprobado por Luis y ejecutado tras el commit de cierre; renglón 13 de la sesión 16 aún dice «(editada después)» bajo Pendiente (menor); 8 decisiones de la sección 9 de `documents/specs/ambiente-produccion.md`; paso 1 de la guía.
- Próximo paso exacto: Luis empieza el paso 1 de `documents/publicacion/pasos-manuales-produccion.md` (cuenta Gmail dedicada).

## 2026-12-25 sesión 16
- Hecho: `6621b2e` y `9f02a39` ya están en el remoto (comprobado con git; el remoto está en `9f02a39`).
- Hecho (ya en el remoto, 45f4e24): `ada4223` (política de fotos suavizada: «reduce el tamaño cuando es posible», enlaces de 10 minutos; `.nojekyll` en `docs/`) y `c34e32a` (`JWT_SECRET` mínimo 32 en `api/src/auth/jwt-secret.ts`; pruebas que impiden que producción declare secretos de pruebas y que el bypass falle cerrado).
- Hecho: Worker de pruebas redesplegado con `--env test` con el código de `c34e32a` (rollback disponible). Login e `INVALID_TOKEN` responden normal. `/probar datos` 149/149, sin fuga (448 s; los 429 de límites alargaron la prueba).
- Puertas: typecheck OK; unitarias 855/855 (59 archivos, dos pasadas); integración 295/295. Revisiones independientes: política y código API sin bloqueantes; documentos de producción aprobados en la 2.ª ronda.
- Hallazgo: el arnés de pruebas de datos (stubs de react-native y Expo en `pruebas/datos/`), la guía de producción, el plan `ambiente-produccion.md` y el README de documentos ya están commiteados (9b04ffd).
- Decisión: la política de fotos no promete un tamaño fijo; motivo: sin `expo-image-manipulator` la app sube el JPEG original.
- Verificado en documentación oficial: Workers Free 10 ms de CPU y 100.000 peticiones/día; Time Travel 7 días en Free; R2 gratis 10 GB, 1 M de operaciones clase A y 10 M clase B, con tarifa de almacenamiento desde 2027-01-01; eas-cli local usa `env:set` (no `env:create`).
- Pendiente (push de `ada4223` y `c34e32a` ya hecho; remoto en 45f4e24): `CLAUDE.md` línea 44 (editada después); 8 decisiones de la sección 9 del plan; pasos manuales de Luis (guía).
- Próximo paso exacto: Luis empieza el paso 1 de la guía (cuenta Gmail dedicada); los 6 archivos del índice ya están commiteados (9b04ffd).

## 2026-12-25 sesión 15
- Hecho: página de privacidad revisada en el HTML real (head, DOCTYPE, `id="en"` y enlaces correctos); la publicada sirve HTML correcto. El defecto de «metadatos visibles» no se reprodujo (probable visor externo). Único defecto real: frase de la sección 8 en español, corregida en `f9259c0`; revisión independiente sin bloqueantes.
- Hecho: plan de producción en `documents/specs/ambiente-produccion.md` (borrador), commit local `6621b2e` sin push. La primera revisión dio RECHAZADO (ID real de proyecto de Google y tope de correos mal atribuido, compartido de 80); corregido.
- Hecho: `853633a` y `f9259c0` subidos; remoto en `f9259c0`; la página corregida ya se sirve.
- Hallazgos: `VERIFICATION_BYPASS_SECRET` existe en el código y no debe ir a producción (ampliar `api/test/config.verificacion-produccion.test.ts`); `eas.json` no fija `EXPO_PUBLIC_API_URL` ni `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`; `wrangler.jsonc` no hereda `vars` ni bindings; `JWT_SECRET` sin longitud mínima validada; no hay `.github/` en el repo.
- Hallazgo: el ID web de Google de pruebas está en `env.test` de `wrangler.jsonc`; el repo es público, así que no debe usarse como secreto y queda por revisar en producción.
- Decisión: no se toca más la política de fotos hasta comprobar el tamaño real subido; motivo: la política no debe prometer lo que la app no hace.
- Pendiente: la política dice que la app reduce la foto a 1024 px, pero sin `expo-image-manipulator` (dev client) se sube el JPEG original (<1 MB); suavizar la frase o comprobarlo en el AAB. Luis decide las 8 decisiones de la sección 9 del plan. `CLAUDE.md` línea 44 sin actualizar (la edita Luis). Teléfono sin probar.
- Próximo paso exacto: Luis responde las decisiones de la sección 9 de `documents/specs/ambiente-produccion.md` y aprueba el push de `6621b2e` y de este cierre.

## 2026-12-10 sesión 14
- Hecho (cierre; comprobado con git): remoto en `6efeff7` (push hecho de `3bf8170` a `6efeff7`); local con `853633a` (GitHub Pages, `docs`) sin push; árbol limpio.
- Corrección de estado: `5b1b572`, `b61e068` y `574a9e1` ya están en el remoto (antes se anotaban como locales); `estado-actual.md` quitó las direcciones de Pages y el nombre del repositorio (regla de registros públicos) y pasó de 70 a menos de 60 líneas.
- Pendiente: push de `853633a` (requiere aprobación de Luis); `CLAUDE.md` línea 44 sin actualizar (la pega Luis a mano).
- Próximo paso exacto: Luis aprueba el push de `853633a`, prueba en el teléfono eliminar cuenta (también desde otro dispositivo), Google y fotos con build nuevo, y pone las direcciones de Pages en Play Console.

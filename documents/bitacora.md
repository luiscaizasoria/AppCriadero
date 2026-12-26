# Bitácora del proyecto

Registro de sesiones, la entrada más nueva ARRIBA. Reglas: una entrada por sesión (`## AAAA-MM-DD sesión N`, máximo 15 líneas: Hecho con hashes, Decisiones con su motivo, Pendiente y Próximo paso exacto); las entradas anteriores nunca se reescriben; sin URLs, ids de recursos, correos ni secretos (repositorio público). Al pasar de 300 líneas, las antiguas se mueven a `documents/historico/bitacora-AAAA-MM.md` y quedan las 5 últimas. El hook de inicio muestra las 3 más recientes (deben caber en unos 4.500 caracteres). Estado resumido: `documents/estado-actual.md`. Entradas anteriores: `documents/historico/bitacora-2026-11.md`.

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

## 2026-12-10 sesión 13
- Hecho: GitHub Pages ACTIVADO con `gh` (POST a la API de Pages, autorizado por Luis); fuente rama `trabajo/migracion-nube`, carpeta `/docs`; despliegue «built» en `6efeff7`. Páginas de privacidad y de eliminar cuenta con 200, contenido idéntico a `docs/privacidad/index.html` y `docs/eliminar-cuenta/index.html`, un solo correo de contacto, sin scripts ni recursos externos, en español e inglés.
- Decisión: la dirección no depende de la rama; al fusionar a `main` se cambia la fuente a `main` y `/docs` con `gh api -X PUT` sobre Pages, sin cambiar la dirección. Si se borra o renombra la rama, Pages deja de publicar.
- Pendiente: poner las dos direcciones en la ficha de Play Console (están en `docs/`).
- Próximo paso exacto: Luis prueba en el teléfono eliminar cuenta (también desde otro dispositivo), Google y fotos con un build nuevo.

## 2026-12-10 sesión 12
- Decisión (Luis): ante 401 `ACCOUNT_DELETED` en CUALQUIER petición la app limpia los datos locales de esa cuenta (fotos, cola `pendientes.json`, originales sin subir, claves de introducción) y cierra sesión; cubre borrar la cuenta desde otro teléfono. Con `INVALID_TOKEN`, `UNAUTHORIZED`, token vencido, otro error o sin conexión no se borra nada (solo se expira la sesión; la cola se reanuda con la misma cuenta). Resuelve la limitación «fotos huérfanas» de la sesión 11.
- Hecho (solo app; sin cambios de servidor ni contrato; sin redespliegue): `errorDeRespuesta` (`apiClient.js`, también `fotosApi.subirFoto`) → `procesarCuentaEliminada` (`cuentaEliminada.js`, nuevo). Si la sesión ya es otra, limpia solo la cuenta vieja. Marca en memoria contra carreras en `almacenFotos.js` y `motorFotos.js`. Commits `5b1b572`, `b61e068` y el nuevo de esta tarea (locales; push lo hace el orquestador, aprobado por Luis).
- Pruebas: 35 nuevas (`app-cuenta-eliminada-central.test.ts`; sin el punto central fallan 6, sin la protección de carrera 1). typecheck OK; unitarias 828/828 (58 archivos); integración 295/295; `expo export` Android OK. Revisión: sin bloqueantes.
- Residual aceptado: ventana de milisegundos en la carrera, `.part` de descarga posible, solo el criadero activo en las claves de introducción. Menores sin cubrir: 403 tardío con otro token, TOCTOU, varios criaderos, doble limpieza en `EliminarCuentaScreen` (idempotente).
- No comprobado: teléfono, `/probar smoke|completo`, `ACCOUNT_DELETED` real desde otro dispositivo contra el Worker de pruebas.
- Próximo paso exacto: Luis activa GitHub Pages (`docs/`) y prueba en el teléfono eliminar cuenta (también borrándola desde otro dispositivo), Google y fotos con un build nuevo.

## 2026-12-10 sesión 11
- Hecho: `3bf8170`, `cd0ff68` y `0053f28` subidos (push 2026-12-10; remoto = `0053f28`). Corrección y documentación en commits locales sin push (necesitan nueva aprobación de Luis).
- Corrección: antes, un 401 en «Eliminar mi cuenta» (incluido token vencido o inválido) borraba toda la cola y los originales de fotos de la cuenta. Ahora `auth.middleware.ts` responde 401 `ACCOUNT_DELETED` («La cuenta ya no existe.») solo si el usuario ya no existe (token vencido, firma ajena o sin token siguen con `INVALID_TOKEN`/`UNAUTHORIZED`) y la app (`limpiezaCuenta.js`, `debeLimpiarPorError`) limpia solo con ese código. Compatible con el APK 1.0.3 y la app actual (leen solo el status 401); el APK 1.0.3 conserva el defecto anterior. Esto corrige la sesión 10: allí el middleware daba `INVALID_TOKEN` y un 401 por token vencido limpiaba la cola.
- Puertas: typecheck OK; unitarias 793/793 en dos pasadas (57 archivos); integración 295/295 (27 archivos); `expo export` Android OK; 14 pruebas nuevas en `api/test/app-eliminar-cuenta-fotos.test.ts` (sin el arreglo fallan 6 de 14). Worker de pruebas redesplegado con `--env test`. `/probar datos` tras redesplegar el Worker de pruebas (`--env test`): VERDE 149/149, fuga=NO, limpieza ok (informe `pruebas/informes/2026-12-10-195548-datos`); el caso 21 comprueba solo el status 401 de la cuenta borrada, no el código `ACCOUNT_DELETED`, que solo está cubierto por las pruebas de servidor (HTTP e integración).
- Decisión (Luis): la CPU del borrado de cuenta no se mide (riesgo aceptado): el borrado es idempotente (R2 primero; si algo falla, D1 queda intacto y se reintenta), ocurre una vez por cuenta y la contraseña ya se midió en login (15–32 ms).
- Limitación conocida (decisión de producto pendiente de Luis): si la cuenta se borra en otro dispositivo, las fotos pendientes quedan huérfanas en disco local (`micriadero/fotos/<sub>/`); opción futura: limpiar la cola al recibir `ACCOUNT_DELETED` en cualquier petición.
- Pendiente: flujo `106b`, Google y eliminar cuenta en el teléfono, GitHub Pages sin activar, `EXPO_PUBLIC_API_URL` de producción.
- Próximo paso exacto: Luis decide el push de los commits locales, activa GitHub Pages (`docs/`) y prueba eliminar cuenta y Google en el teléfono.

## 2026-12-09 sesión 10
- Hecho: `3bf8170` (privacidad, eliminar cuenta y borradores de Play; local, sin push). «Eliminar mi cuenta» implementado sin commit (ver `git status`): `POST /api/v1/auth/account/delete` (contraseña o ID token de Google; 403 si es incorrecta; 5 intentos por 10 min); R2 primero, luego un `db.batch` de 23 sentencias de hijos a padres y `users` al final; sin migración (sigue `0016`).
- Hecho: `jwtMiddleware` comprueba que el usuario existe (401 `INVALID_TOKEN`; sin binding DB omite la comprobación). App: `EliminarCuentaScreen`, `cuentaApi` y limpieza local. Octava excepción a pantallas V1 (fila en `MasMenuScreen`, ruta en `MasStackNavigator`, solo modo API; aplicada por el orquestador). `eas.json` perfil production con `EXPO_PUBLIC_DATA_SOURCE=api`.
- Puertas: typecheck OK; unitarias 778/778 (2 pasadas); integración 295/295; `expo export` Android OK. Worker de pruebas desplegado con `--env test`.
- Verificado: `/probar datos` 149/149 (9 casos nuevos: aislamiento, token viejo 401, objeto de R2 inexistente, cuenta B intacta, 429 al sexto intento). Borrado de 40 aves, 15 fotos y 20 movimientos: 200, `fotosEliminadas=15`.
- Revisión independiente APROBADO. Menores: lectura D1 extra por petición; fail-open sin DB; un 401 por token vencido limpia la cola local de fotos.
- Decisiones: no se venden datos (Luis); Google, Cloudflare y Gmail como proveedores de servicio; EXIF: `expo-image-manipulator` no copia metadatos al recodificar (`ImageService.js` 287-294), pero sin el módulo nativo sube el JPEG original; la política no promete borrarlos.
- Pendiente: `EXPO_PUBLIC_API_URL` de producción (el Worker de producción no existe); CPU del borrado sin medir (`wrangler tail` no capturó eventos); flujo `106b-eliminar-cuenta.yaml` en `esperado-fallar/` sin ejecutar; Google y la función en el teléfono; GitHub Pages sin activar; commits sin push.
- Próximo paso exacto: Luis hace push cuando lo apruebe y activa GitHub Pages (`docs/`); después prueba eliminar cuenta y Google en el teléfono con el build nuevo.

## 2026-12-09 sesión 9
- Hecho (solo documentación, sin código ni build): `CLAUDE.md` línea 10 corregida (fotos en R2 verificadas de punta a punta, sin líneas nuevas). Redactados en `documents/publicacion/` la política de privacidad y la página de eliminar cuenta (ES y EN; copias en `docs/`), y borradores de Play Console y procedimiento manual interno; revisión independiente sin bloqueantes. GitHub Pages sin activar.
- Inventario de datos: NO existe eliminar cuenta ni baja de criadero (app, API y D1 con FK RESTRICT; en R2 solo se borra al reemplazar una foto). Es requisito de Play.
- Decisión pendiente (usuario): diseño propuesto `DELETE /auth/account` con reautenticación por contraseña o Google; R2 por prefijo del criadero antes que D1, de hijos a padres; sin migración o con tabla de pendientes; pantalla en Más = octava excepción a V1; riesgo: CPU del PBKDF2 en Workers Free.
- Pendiente antes de publicar: fijar `EXPO_PUBLIC_DATA_SOURCE=api` en el perfil production de `eas.json` (si no, la política es falsa); limpieza de cuentas sin verificar solo con verificación obligatoria en producción; manifiesto del AAB y EXIF sin comprobar; «No vendemos tus datos» lo confirma Luis.
- Commit: no lo hace este agente; queda para el orquestador. Por confirmar: `documents/README.md` aparece modificado en el árbol y no lo toqué en esta sesión.
- Próximo paso exacto: decisión del usuario sobre eliminar cuenta en la app; después, commit local y activar GitHub Pages tras el push.

## 2026-12-09 sesión 8
- Hecho (solo documentación; sin cambios de código, app ni build): verificación real de R2 de punta a punta en el Worker de pruebas, VERDE tras recargar `R2_ACCOUNT_ID` y `R2_ACCESS_KEY_ID`.
- Causa del 400: el Access Key ID tenía 64 caracteres; debe ser el de 32 hexadecimales. El token de R2 es de solo lectura a propósito (la subida va por el binding `FOTOS`).
- Resultados: descarga idéntica por hash; enlace alterado y caducado rechazados; aislamiento entre cuentas; PUT y DELETE con el enlace dan 403; reemplazo da 404; CPU de 1 a 3 ms por petición. Marca FALLO solo del método de medición del lote de 40 (sin eventos de `tail`), no funcional.
- `/probar datos` 140/140, sin fuga, 280,8 s. Limpieza: 40 objetos borrados por clave exacta; script eliminado.
- Pendiente (Luis): instalar el APK 1.0.3 y la prueba conjunta en el teléfono.
- Próximo paso exacto: prueba en el teléfono, puntos 20-59 de `documents/ux/pendiente-en-telefono.md`.

## 2026-12-07 sesión 7
- Hecho (cierre; comprobado con git): push hecho; local y remoto en `6ddc998`. Árbol limpio salvo `api/test/_r2_tmp/verificar-r2.mjs`, sin commit a propósito (script de la verificación de R2; se borra al terminar).
- Secretos de R2 (por nombre): `R2_ACCOUNT_ID` no corresponde a la cuenta (recarga pendiente); `R2_ACCESS_KEY_ID` y `R2_SECRET_ACCESS_KEY` sin validar.
- Decisión (usuario): conservar las credenciales actuales; no se rotan.
- Pendiente (Luis): recargar `R2_ACCOUNT_ID` en el Worker de pruebas; repetir la verificación (unos 15 min) y `/probar datos` respetando 1 hora entre pasadas; prueba conjunta en el teléfono con el APK 1.0.3.
- Servicios: Expo sigue en el 8090.
- Próximo paso exacto: `wrangler secret put R2_ACCOUNT_ID --env test` desde `api/`; después repetir `api/test/_r2_tmp/verificar-r2.mjs` y borrarlo.

## 2026-12-07 sesión 6
- Hecho: `18d26d1` quita `CriaderoResponse`, `missingFields` y las menciones a `version` en criaderos; JavaScript emitido idéntico, sin redespliegue; revisión sin nada importante; typecheck OK, unitarias 742/742. Push de la rama en esta sesión.
- Primera verificación real de R2: secretos presentes (por nombre); subida de un JPEG de 1024x1024 (204 707 bytes) y enlace firmado correctos (200); la descarga falla en TLS: el valor de `R2_ACCOUNT_ID` no corresponde a la cuenta.
- `/probar datos` 139/140 sin fugas (falla solo la descarga real). Las otras dos claves, sin validar; fotos sin verificar de punta a punta.
- Limpieza: 4 objetos de prueba creados y borrados; el bucket muestra 0 (los 4 huérfanos antiguos ya no aparecen; no los borró esta sesión). Quitadas de `api/.env` (ignorado, nunca en un commit) tres líneas `R2_*`.
- Decisión (usuario): conservar las credenciales actuales.
- Pendiente (Luis): recargar `R2_ACCOUNT_ID`, instalar el APK y probar en el teléfono.
- Próximo paso exacto: `wrangler secret put R2_ACCOUNT_ID --env test` desde `api/`, repetir `api/test/_r2_tmp/verificar-r2.mjs` (sin commit) y borrarlo después.

## 2026-12-07 sesión 5
- Hecho: `5e1c581` retira `GET .../onboarding`, `POST .../onboarding/complete` y `PUT .../configuracion` con su código y pruebas exclusivas; sin migración. Worker de pruebas redesplegado (`--env test`): las tres responden como una ruta inexistente (401 sin token, 404 con token). Push de la rama en esta sesión.
- Decisión (usuario): retirar las tres rutas; ni la app actual ni el APK 1.0.3 las llamaban (único uso externo: 3 líneas del caso de aislamiento de `/probar datos`, retiradas).
- Se conservan `onboarding_completado` (sin uso; `GET /criaderos` la devuelve) porque en D1 las migraciones son aditivas, y `criadero_configuracion` con su fila al crear el criadero.
- Puertas (Node 24.22.1): typecheck OK; unitarias y HTTP 742/742 (3 pasadas, la tercera tras corregir la prueba de integración); integración 286/286 (la primera falló: la prueba nueva leía `token` en vez de `accessToken`); revisión independiente sin nada importante.
- `/probar datos`: 127/140 por 429 del límite de registros por hora; repetido completo 140/140 sin fugas, 2 omitidas sin secretos.
- Pendiente (Luis): instalar el APK, secretos de R2 y prueba en el teléfono.
- Próximo paso exacto: instalar el APK, cargar los secretos con el procedimiento de `specs/fotos-r2.md` y probar desde el punto 20 de `documents/ux/pendiente-en-telefono.md`.

## 2026-12-07 sesión 4
- Hecho: `6eed6a0` (`app-verificar-correo` empaqueta una vez por pantalla; `aves-bajas` sin estado compartido), `f170461` y `c1ba5f0` (docs); los tres subidos. Sin cambios de app ni servidor, sin despliegue ni build.
- Dos sesiones de Claude hicieron a la vez el mismo encargo; son dos ejecuciones distintas (Node 24.22.1). En ambas: typecheck OK, unitarias 748/748, integración 283/283 y las 29 pruebas fallan con alguna mutación.
- Ejecución A: 24 mutaciones en una copia, mismos fallos antes y después; 3 pasadas (3,74, 3,76 y 3,78 s) y una con carga en 41,75 s (integración y bundle OK a la vez); revisión APROBADA.
- Ejecución B: 72 mutaciones, 71 detectadas (sobrevive «JSON roto tratado como {}»: la prueba solo mira el estado 400; ya era así); orden barajado 5 veces; 3 pasadas (4,30, 4,05 y 4,30 s) y una con carga (12 procesos ocupados) en 23,46 s (integración a la vez).
- Revisión de B: APTO, nada importante; 2 menores sin aplicar en `app-verificar-correo`: un empaquetado rechazado queda en caché y la primera prueba de cada pantalla aún lo paga.
- Decisión (usuario): el tope por hora de fotos se queda como está (detalle en `specs/fotos-r2.md`).
- Decisión posterior (usuario, mismo día): quitar los endpoints de onboarding (en curso, sin hacer); la columna `onboarding_completado` se queda.
- Pendiente (Luis): secretos de R2 y prueba en el teléfono.
- Próximo paso exacto: instalar el APK, cargar los secretos de R2 y probar desde el punto 20 de `documents/ux/pendiente-en-telefono.md`.

## 2026-12-07 sesión 3
- Hecho: `34f1420` (repetir una foto confirmada asocia las evoluciones nuevas, sin `put` ni contadores dobles ni tope por hora; sin migración) y `adf8a9d` (límite de 30 s en unitarias). Worker de pruebas redesplegado; sin build ni cambios de app; push de la rama en esta sesión.
- Puertas (Node 24.22.1): typecheck OK; unitarias 748/748 en 3 pasadas (equipo poco cargado: no prueba la carga); integración 283/283; `/probar datos` 140/140 (2 omitidas sin secretos); revisión APROBADA.
- Compatibilidad con el APK 1.0.3: misma forma de respuesta y código de app idéntico (git y revisión); sin probar en teléfono ni con una repetición real contra el Worker.
- Riesgo menor: carrera teórica si otro dispositivo deja la clave sin uso entre la comprobación y la vinculación.
- Propuestas sin aplicar: `cargarPantalla` (`app-verificar-correo.test.ts`) reempaqueta con esbuild en cada prueba; en aves-bajas, `app` y `service` compartidos pueden arrastrar un tiempo agotado a la siguiente.
- Pendiente: instalar el APK, secretos de R2 (usuario), prueba en el teléfono y vigilar los 6 menores de la revisión B.
- Próximo paso exacto: instalar el APK, cargar los secretos de R2 y probar desde el punto 20 de `documents/ux/pendiente-en-telefono.md`.

## 2026-12-07 sesión 2
- Hecho (comprobado con git): push hecho `b711889..7f88464` en `trabajo/migracion-nube`; local y remoto en `7f88464`.
- Hecho: build EAS development de Android desde `7f88464` (versión 1.0.3) terminado bien; aapt2 sobre el APK no muestra `RECORD_AUDIO`; incluye expo-image-manipulator. No probado en el teléfono.
- Decisión: la actualización de estado y bitácora queda como commit local sin push; motivo: el usuario lo pidió así.
- Desfasado en `documents/ux/pendiente-en-telefono.md` (no editado): el punto 59 supone el build anterior; con el APK nuevo la foto grande se reduce, así que debe probarse con el APK nuevo.
- Incidencia: para este agente el guardia bloquea `git -C` y `git status`; `git log` sin `-C` sí funciona. Sin pruebas ni despliegues en esta sesión.
- Pendiente: instalar el APK; cargar los tres secretos de R2 (usuario); prueba en el teléfono (puntos 20-59); decidir los 6 menores de la revisión y la vinculación de evoluciones en el servidor.
- Próximo paso exacto: instalar el APK del build de `7f88464`, cargar los secretos de R2 y hacer la prueba en el teléfono desde el punto 20 (el 59, con este APK).

## 2026-12-07 sesión 1
- Hecho: `3e74ad7` (pruebas de «Guardando» al editar y de la cola tras dos cierres bruscos; cada una falla sin su corrección), `76f8120` (tope por hora), `ae76735` (aviso en la app) y `a7f1d45` (prueba lenta de bytes). Worker de pruebas redesplegado; sin migración.
- Decisiones (usuario): 120 subidas/h en criaderos de menos de 24 h y 60 en el resto; los rechazos siguen contando; Inicio puede esperar 8 s (sin tocar pantalla); con el build actual, avisar y guardar sin la foto grande; aprobados push y un build EAS development (sin ejecutar).
- Puertas (Node 24.22.1): typecheck OK; unitarias 741/741 en la última pasada, inestables (2 de 3 pasadas fallaron por el límite de 5 s); integración 280/280; bundle OK; `/probar datos` 140/140 (2 omitidas sin secretos).
- Revisión de las 4 correcciones: nada importante; menores sin corregir en `specs/fotos-r2.md`.
- Pendiente: secretos de R2 (usuario), teléfono, emulador, flujos `106`-`110` y decidir los menores.
- Próximo paso exacto: push, build EAS development, cargar secretos y probar en el teléfono (puntos 20-59; el 59 antes del build nuevo).

## 2026-12-06 sesión 4
- Hecho (cierre; comprobado con git): push hecho hasta `b711889`. Commits locales sin push: `7bd47a4`, `4e67b29`, `0af399a`, `f4542b0`, `530115b` y `dece6f2` (app de fotos en modo API).
- Hecho: cuatro fallos de la revisión corregidos por el orquestador sin nueva revisión (turno por entrada al subir; recuperación de la cola desde el `.tmp`; dos sin prueba propia).
- Decisiones: corregir sin nueva revisión para no perder fotos ni bloquear el guardado; sin secretos de R2, las fotos se suben pero no se descargan (se anota en la spec).
- Puertas: typecheck OK, unitarias 728/728, integración 277/277, bundle de Android OK. Sin ejecutar: teléfono, emulador, flujos `106`-`110` y `/probar datos` con la app nueva.
- Pendiente (respuesta del usuario): espera de hasta 8 s en Inicio con teléfono nuevo; seguir guardando sin foto con el build actual; intentos rechazados por cuota o freno que gastan el límite de 60/h (corregir en el servidor); aprobar push y un build de desarrollo (no lanzado).
- Incidencia: la skill de posts de LinkedIn se invocó sin tema y se interrumpió; no es del proyecto y no se hizo nada.
- Próximo paso exacto: responder esas cuatro preguntas, cargar los tres secretos de R2 y la prueba conjunta en el teléfono (puntos 20-58 de `documents/ux/pendiente-en-telefono.md`).
- Servicios en marcha: Expo en el 8090 (no reiniciado tras instalar la dependencia).

## 2026-12-06 sesión 3
- Hecho: app de fotos en modo API (`7bd47a4`, `4e67b29`, `0af399a`, `f4542b0`, `530115b`), sin push. Sin cambios en pantallas ni en el servidor.
- Decisiones: borrar descargas solo al cerrar sesión a propósito o cambiar de cuenta (la sesión caduca cada hora); borrador huérfano conservado 30 días.
- Revisión: arquitectura APROBADO; dos fallos importantes y dos menores corregidos. Puertas: typecheck OK, unitarias 728/728, integración 277/277, bundle OK.
- Sin ejecutar: teléfono, emulador, flujos `106`-`110`, `/probar datos`. Sin secretos de R2 no hay descarga.
- Próximo paso exacto: push, build de desarrollo, secretos de R2 y prueba en el teléfono.

## 2026-12-06 sesión 2
- Hecho: servidor de fotos (`815147b`, `440382a`, `837f410`, `90eb3a4`, `ae890a0`, `a01c935`, `9a83891`); `0015` aplicada en la base de pruebas y Worker de pruebas desplegado. Smoke correcto; bucket vacío al terminar.
- Decisiones (usuario): A, B y C; desplegar sin esperar a la app; leer la foto de una vez (1 MB bajó de 7/7/9 a 3/4/5 ms de CPU); límite de 30 s en integración.
- Pruebas: typecheck OK; unitarias 674/674; integración 277/277; `/probar datos` 140/140 (2 comprobaciones omitidas sin secretos de R2).
- Incidencia: un subagente corrió la integración con `npx vitest` al bloquearle el guardia `npm run test:integration`; no se contó.
- **Restricción temporal:** desde el despliegue del 2026-12-06, contra el Worker de pruebas la app actual **no guarda ni muestra fotos** (solo envía la ruta local) hasta la fase de la app (Prompt 2). Casos de datos `14` y `20`; ningún flujo Maestro.
- Próximo paso exacto: Prompt 2 (fase de la app, restaura las fotos) y crear los tres secretos de R2.

## 2026-12-06 sesión 1
- Hecho: push aprobado de `988a688`, `619d3e1` y `1a38416` (local = remoto, sin secretos). Spec de fotos con las 12 decisiones cerradas (`4b7cbb0`).
- Decisiones (usuario): R2 con tarjeta y alerta de 1 USD; subida por el Worker; enlace firmado más caché local; 1024 px JPEG 0,7; sin miniaturas salvo que la medición salga mal; topes 100 MB por criadero y 60/h. Detalle en la spec.
- Medido (Worker de pruebas): CPU de subida y de firma de 1 a 20 enlaces ≤1 ms; 50 enlaces ≤2 ms. Medido (emulador, 50 aves): 1024 px local 214 MiB, 256 px 211, sin fotos 202, `http` 264. Estimado: descarga y presupuesto.
- Limpieza: prototipo sin commit retirado, Worker de pruebas redesplegado, `wrangler.jsonc` sin cambios, bucket vacío. Medición de memoria en el 8093 (el 8091 estaba ocupado).
- Pendiente: P-1 a P-3 de la spec; token R2 de solo lectura (no creado); aprobar el push; teléfono.
- Próximo paso exacto: el usuario responde P-1 a P-3 y decide el token; luego, plan de implementación.

## 2026-12-05 sesión 4
- Hecho (cierre; comprobado con git): commits locales sin push `988a688`, `619d3e1` (borrador `fotos-r2.md`, que la sesión 3 no listaba) y `1a38416` (emulador en verde y limpieza pendiente del onboarding). Remoto en `dd11ada`; local con 3 commits de ventaja.
- Hecho: las ediciones de las tres pantallas V1 de la excepción (Inicio, Más y su pila) las aplicó el orquestador, porque el guardia bloquea a los subagentes.
- Pruebas finales (Node 24): typecheck OK; unitarias y HTTP 626/626; integración 261/261; bundle de Android HTTP 200. Sin `/probar datos` nuevo en esta sesión (último 134/134, sesión 1).
- Incidencia: el encargo de fotos llegó cortado tras «sin…»; se supuso «todo en el plan gratis, sin gasto» (lo anota la spec). Por confirmar: qué faltaba, y si R2 exige método de pago (lo debe mirar el usuario en el panel de Cloudflare).
- Pendiente: aprobar el push de `988a688`, `619d3e1` y `1a38416`; responder las 12 decisiones de `fotos-r2.md`; `/probar completo` entero y teléfono (puntos 35-50 de `documents/ux/pendiente-en-telefono.md`, esperar 1 hora tras `/probar datos` por el límite de registros); antes de publicar, `EMAIL_VERIFICATION_REQUIRED` en `true` en producción con su test y la limpieza del onboarding.
- Próximo paso exacto: el usuario responde las decisiones de `documents/specs/fotos-r2.md`, dice qué faltaba tras «sin» y aprueba el push de los tres commits; después, la prueba conjunta en el teléfono.

## 2026-12-05 sesión 3
- Hecho: push aprobado y hecho (remoto en `dd11ada`, commits `84280ad`…`dd11ada`). Commit local sin push: `988a688` (textos de la fila de Más y del recorrido 3).
- Emulador (reinicio en frío de `emulator-5554` autorizado; Metro en 8091): `/probar smoke` VERDE (110 s); flujos `94`, `100`, `86`, `103`, `104`, `105` PASO, 0 regresiones. El riesgo de la tarjeta lenta no se confirmó.
- Decisiones (usuario): fila de Más fija «Tu guía para empezar con tu criadero» (motivo: no leer estado en `MasMenuScreen`); recorrido 3 «con tu misma cuenta» y los seis datos reales del formulario (motivo: el texto no coincidía con el formulario); onboarding sin uso se deja y queda para limpiar antes de publicar; `wrangler tail` sigue activo.
- Nueva spec borrador `documents/specs/fotos-r2.md` (fotos en R2, sin implementar; `0015` propuesta). Sin comprobar si R2 exige método de pago.
- Pendiente: `/probar completo` entero y teléfono (puntos 35-50); limpieza del onboarding antes de publicar.
- Próximo paso exacto: el usuario responde las decisiones de `fotos-r2.md`; aprobar el push de `988a688` y los commits nuevos; prueba conjunta en el teléfono.

## 2026-12-05 sesión 2
- Hecho (solo app; commits locales sin push; remoto en `23da485`): `84280ad` (borrador de la spec), `3840028` (lógica y almacén de la introducción), `86f3855` (recorrido de 3 pantallas y lista de primeros pasos), `003d941` (séptima excepción V1: Inicio, Más y su ruta) y `a2981f1` (pruebas y flujos Maestro `103`-`105`, sin ejecutar).
- Pruebas (Node 24): typecheck OK; unitarias y HTTP 626/626; integración 261/261; bundle de Android 200. Revisores: APROBADO y sin bloqueantes (un importante corregido en `TarjetaPrimerosPasos`). Emulador NO ejecutado: `/probar smoke` dio FALLO DE ENTORNO («System UI isn't responding»).
- Decisiones (usuario): las 10 recomendadas; claves por cuenta y criadero (id desde `sub` del token sin verificar, respaldo «dispositivo»). Motivo: sin API ni migración y sin que una cuenta herede el estado de otra.
- Pendiente: decidir qué hacer con los endpoints de onboarding sin uso (`onboarding_completado` queda en 0); si la fila de Más refleja la tarjeta oculta; prueba conjunta (puntos 35-50 de `documents/ux/pendiente-en-telefono.md`); `wrangler tail --env test` sigue activo.
- Próximo paso exacto: aprobar el push, decidir las dos decisiones pendientes y autorizar el reinicio en frío del emulador (`adb emu kill`) para ejecutar los flujos.

## 2026-12-05 sesión 1
- Hecho (commits locales sin push; remoto en `a5f142d`): `635e178` (spec y cierre), `b889c54` API (registro sin hash, `verify` con contraseña, login sin verificar `INVALID_CREDENTIALS`, `change-email` retirado, `updateUnverifiedName` con `AND email = ?`), `654d793` pruebas (casos 18 y 19, test de bandera en producción; flujo `102` a `esperado-fallar/`) y `a8ce0e4` app (contraseña en memoria, «Usar otro correo», «Recuperar contraseña»).
- Pruebas (Node 24): typecheck OK; unitarias y HTTP 539/539; integración 261/261; `/probar datos` 134/134 sin fugas. Revisores: APROBADO y sin bloqueantes. Worker de pruebas desplegado (`--env test`; `change-email` da 404); sin migración. Emulador y teléfono sin ejecutar.
- CPU sin correos reales: registro 3–6 ms, verificación correcta 21–22 ms, login sin verificar 0–2 ms, login verificado 18–24 ms; sin 1102 ni 5xx.
- Decisiones (usuario, todas las recomendadas): diseño A; contraseña en memoria y, si se pierde, la pide la pantalla del código; «Cambiar correo» retirado; sin verificar: error normal más enlace a recuperación; nombre = el enviado al verificar; hacerlo antes de la introducción. Motivo: ninguna contraseña queda usable si no la envió quien leyó el buzón.
- Pendiente: la bandera `EMAIL_VERIFICATION_REQUIRED` en `true` en producción (ampliar el test al crear el entorno); riesgos aceptados de la spec; flujo Maestro nuevo para la verificación; `wrangler tail --env test` activo (el usuario debe detenerlo o autorizarlo).
- Próximo paso exacto: aprobar el push de los commits y hacer la prueba conjunta en el teléfono (puntos 20-34 de `documents/ux/pendiente-en-telefono.md`).

## 2026-11-28 sesión 5
- Hecho: cierre de la sesión 4. Commits locales sin push: `5eceb60`, `5678b67`, `d96af45`, `fe55a46` y `a5f142d`; remoto en `882c9ab`. Compilación de la app: bundle de Android HTTP 200 tras `5678b67`.
- Hecho: `5678b67` no está desplegado en el Worker de pruebas; `/probar datos` y teléfono sin ejecutar tras esos commits.
- Hecho: propuesta `documents/specs/auth-cuenta-sin-verificar.md` (commit `fe55a46`), sin implementar: segundo camino de ataque con «Cambiar correo»; alternativa A recomendada.
- Decisión: no se implementa la propuesta ni se despliega hasta que el usuario decida las 6 preguntas; motivo: el diseño afecta a la identidad y lo fijó el usuario.
- Decisión: push de los 5 commits pedido y sin respuesta; motivo: no se empuja sin aprobación expresa.
- Pendiente: 6 decisiones de la propuesta; aprobar el push; desplegar a pruebas con `--env test` solo con aprobación; menor `updateUnverifiedCredentials` (`auth.repository.ts` 187-200, `auth.service.ts` 236); prueba conjunta en el teléfono (puntos 20-27 de `documents/ux/pendiente-en-telefono.md`, esperar 1 hora tras `/probar datos`).
- Próximo paso exacto: responder las 6 decisiones de `documents/specs/auth-cuenta-sin-verificar.md` y decidir el push de los 5 commits.
- Servicios en marcha (caducan con la sesión): Expo dev client en el puerto 8090 y `wrangler tail --env test`.

## 2026-11-28 sesión 4
- Hecho: push aprobado de `4a5667e` a `882c9ab`. Locales sin push: `5eceb60` (enlace «Ya tengo un código», 5 pruebas), `5678b67` (menor corregido, 1 prueba), `d96af45` (regla de migraciones, siguiente `0015`) y los de documentación.
- Decisiones (usuario): CPU de `reset` es riesgo aceptado, criterio «igual que un login de la misma sesión» (login 15–32, registro 22–31, `reset` 22–28 ms); textos nuevos aprobados provisionalmente.
- Propuesta sin implementar: `documents/specs/auth-cuenta-sin-verificar.md` (alternativa A recomendada).
- Node 24: typecheck OK; unitarias y HTTP 519/519; integración 253/253 con límite de 30 s (a 5 s fallaron 5 por tiempo y arrastre). Sin `/probar datos`, despliegue ni teléfono.
- Pendiente: menor de `updateUnverifiedCredentials` (depende de la propuesta); prueba conjunta (puntos 20-27).
- Próximo paso exacto: responder las 6 decisiones de la propuesta.

## 2026-11-28 sesión 3
- Hecho (commits locales sin push; remoto en `acd0687`): recuperación de contraseña en `4a5667e` (decisiones y archivo de bitácora), `13915fa` (`0014`), `2c10e69` (endpoints y códigos ligados al correo), `4fdcddd` (pruebas, caso 19) y `188edab` (app).
- `0014` (solo aditiva) en integración y base remota de pruebas; Worker de pruebas desplegado (`--env test`); dev y producción sin tocar; siguiente `0015`.
- Revisión: 1.ª RECHAZADA (un código de un correo verificaba otro tras `change-email`); corregido ligando el hash a sal, correo y código; 2.ª APROBADA.
- Node 24: typecheck OK; unitarias y HTTP 513/513; integración 253/253; `/probar datos` 132/132 sin omitidos ni fugas. App sin probar en emulador ni teléfono.
- CPU sin envíos: `forgot` y `reset` erróneo 1–2 ms; `reset` correcto 22–28 ms (objetivo ≤19 no cumplido); login 20–32 y registro 22–31 ms; sin 1102 ni 5xx.
- Pendiente: dos hallazgos menores; riesgo alto preexistente (re-registro ajeno cambia la contraseña de una cuenta sin verificar, decisión de producto); dudas UX; regla de migraciones atrasada; dos `/probar datos` por hora dan 429.
- Próximo paso exacto: prueba conjunta en el teléfono (puntos 20 en adelante de `documents/ux/pendiente-en-telefono.md`, con `wrangler tail`) y esas decisiones.

## 2026-11-28 sesión 2
- Decisiones (usuario), motivo no gastar por ahora: Workers Free, CPU de registro y login como riesgo aceptado (deja de bloquear); sin dominio, Gmail SMTP (spam, 80 envíos/día; la app avisará); prueba cerrada de Play al terminar el desarrollo (12 testers, 14 días).
- Orden: recuperación de contraseña, introducción para nuevos, fotos en R2, ficha de Play (privacidad en GitHub Pages), Google fuera de Testing, ambientes y despliegue. Por comprobar: si R2 exige método de pago.
- Hecho: spec borrador `auth-recuperacion-contrasena.md`, sin código; remoto en `274785f`. Próximo paso exacto: responder las decisiones D1–D8.

## 2026-11-28 sesión 1
- Hecho: push de `0a6366b`, `8c2c70d` y `177380a` (aprobado); rama igual al remoto. Sin cambios de código; commit local de esta documentación, sin push.
- Medido en el Worker de pruebas (plan Free, límite 10 ms de CPU) con `wrangler tail`: `/auth/google` 5 ms; `/auth/register` 24 ms (2 muestras); `/auth/verification/verify` 3 ms; `/auth/login` 15 ms; `/auth/verification/resend` 6 ms. Sin 1102, 5xx ni excepciones.
- Estimado (una o dos muestras por petición): del registro, PBKDF2 ~13 ms, SMTP ~5 ms y resto ~6 ms.
- PBKDF2 en 100000 iteraciones, el tope de Workers; se guardan con el hash y pueden cambiarse sin invalidar contraseñas.
- BLOQUEANTE antes de publicar: CPU de registro y login. A) Workers Paid (recomendada para publicar); B) bajar iteraciones y enviar el correo aparte (desaconsejada); C) derivar en el teléfono y Resend por HTTP (descartada por complejidad). El login por formulario se repite cada 60 min (sin refresco de token); Google evita el hash.
- Teléfono: probados Google y registro con verificación por código. Pendiente: código mal escrito, bloqueo tras 5 intentos y los 19 puntos de `documents/ux/pendiente-en-telefono.md`.
- Incidencia: la sesión de Cloudflare caducó y el tail se cayó; resuelto con `wrangler login` del usuario.
- Próximo paso exacto: probar en el teléfono el código erróneo y el bloqueo; después los 19 puntos.

## 2026-11-27 sesión 1
- Hecho (commits locales, sin push): `0a6366b` (bitácora y estado del 2026-11-26) y `8c2c70d` (3 tests de vinculación de Google, 5 casos); además, el commit de documentación de esta entrada. Remoto comprobado hasta `62ecd58`; sin secretos ni huella del keystore en archivos versionados.
- Google funciona en el dev client; el `DEVELOPER_ERROR` era una SHA-1 mal copiada y ya está corregida.
- Verificado en vivo: formulario sin verificar y luego Google vincula a la misma cuenta y anula la contraseña. Entrar con Google no crea criaderos ni datos.
- Resultado (Node 24): typecheck OK; unitarias 433/433; integración 233/233; `/probar datos` 122/122, sin fugas. La prueba de 80 envíos por día no falló (~1,1 s): límite sin cambios.
- Regla de migraciones: ya decía «siguiente `0014`» desde `4972352`; sin cambio. `CLAUDE.md` con 155 líneas.
- No existe recuperación de contraseña: pendiente antes de publicar. Cada criadero tiene un solo dueño (`user_id`), sin miembros ni roles.
- Pendiente antes de publicar: auditoría de aislamiento entre criaderos; quitar `RECORD_AUDIO` del manifest si no se usa audio; perfil de producción de EAS y AAB; prueba cerrada de Play con 12 testers durante 14 días; dominio y Resend para evitar spam.
- Próximo paso exacto: prueba en el teléfono (`documents/ux/pendiente-en-telefono.md` y verificación por código) y medición de CPU de `/auth/google` y del registro con SMTP.

## 2026-11-26 sesión 1
- Hecho: `3ea9f37` (`GOOGLE_CLIENT_IDS` con el ID Web, público, en `env.test`, desplegado con `--env test`; `POST /auth/google` con token inválido responde 401 `INVALID_GOOGLE_TOKEN`; variables públicas de EAS en entorno development) y `62ecd58` (log de diagnóstico solo en `__DEV__`, en `src/api/googleAuth.js`). Empujados con aprobación; rama igual al remoto.
- Hecho: build de desarrollo de Android con EAS terminado (paquete `com.luiscaizasoria.micriadero`). Previo: typecheck OK, unitarias 433/433, `expo-doctor` 21/21.
- Incidencia: el primer intento de Google falló con `DEVELOPER_ERROR` (10) sin llegar al Worker. La huella del cliente Android dada en un informe previo estaba mal transcrita; se entregó la correcta, el usuario corrigió el cliente en Google Cloud y el login funcionó en el teléfono (`POST /auth/google` y `GET /criaderos` Ok).
- Verificación de solo lectura en pruebas: sin cruces de datos entre cuentas, sin correos duplicados, 0 triggers; alta por Google o formulario no crea criaderos, jaulas ni aves. Tests de autenticación 82/82 y `criadero.list` 2/2; integración y `/probar datos` no ejecutados hoy.
- Incidencia: la cuenta del usuario perdió su contraseña al vincular Google (diseño: marcador NULL); sin recuperación de contraseña. Vitest falla si el cwd lleva la unidad en minúscula; Node era v24 (validar con Node 22).
- Decisión: logs de Google solo en `__DEV__`; motivo: ver el código nativo sin dejarlo en producción.
- Decisión: commits y push aprobados por el usuario; motivo: pedido expreso.
- Pendiente: decidir los tests propuestos, no escritos (Google y luego registro: 409 y una sola fila; vincular y login con mayúsculas; integración: tras vincular, mismo criadero y jaulas); probar en teléfono lo restante de verificación y `documents/ux/pendiente-en-telefono.md`; commit de bitácora y estado solo si el usuario lo pide. Servicios en marcha: Expo dev client por túnel y `wrangler tail --env test` (caducan con la sesión).
- Próximo paso exacto: decidir si se escriben los tests propuestos; luego ambientes (dominio propio y Resend), fotos en R2, `/auth/me`, refresh token y recuperación de contraseña.

## 2026-11-24 sesión 1
- Hecho: pushes aprobados hasta `a5972ac`: `84a945d` (parches de Expo SDK 57), `2a103ff` (icono 1024 y `app.json` sin `navigationBarColor`), `1857e6f` (plugin de Google quitado), `f499654` (librería 16.1.5), `467417e` (expo-dev-client), `8b0aa69` (`eas.json`), `e35056d` y `4972352` (docs), `e223480` (correo por Gmail SMTP), `f20641d` (`.gitignore`), `af4be54`, `6ff16a1` (variables de `env.test`) y `a5972ac` (docs).
- Hecho: correo real comprobado en el Worker de pruebas (plan Free, 2,7 s): registro 201, código erróneo 400, reenvío 429, código válido 200, reregistro 409; cuenta desechable limpiada; bandera de verificación encendida solo en pruebas; el correo llega a spam. Flujo `102-verificar-correo` VERDE (101 s) y movido a `completo/` (`9e94a46`).
- Hecho: renombrado a MiCriadero en `45ae343` (config y paquete de Android), `c6016f8` (textos y correo), `59b3886` (pruebas) y `65dda79` (docs); se conservan slug, EAS, Workers, bases D1, SQLite y claves.
- Resultado: `expo-doctor` 21/21; typecheck OK; unitarias 433/433; integración 228/228; `/probar datos` 122/122 sin omitidos; `/probar smoke` VERDE tras reinicio en frío del emulador; `/probar completo` del paquete sin ejecutar.
- Incidencias: `adb` colgado dos veces (25 procesos), parados con permiso; el túnel de Expo no conectaba por ello; la unitaria «80 envíos por día» falló una vez por el límite de 5 s y pasa suelta.
- Decisión: plugin de Google fuera de `app.json`; motivo: sin opciones aplica Firebase y rompe el build sin `google-services.json`.
- Decisión: librería de Google fijada en 16.1.5 exacta; motivo: validada por el usuario con Expo 57 y RN 0.86.3.
- Decisión: cliente SMTP propio en vez de librería; motivo: no añadir dependencias sin aprobación (worker-mailer queda como alternativa viable).
- Decisión: `api/wrangler.jsonc` sin cambios por ahora (regla: siempre `--env test`); motivo: su nivel superior apunta a desarrollo y las pruebas locales dependen de él; se resuelve en la fase de ambientes.
- Decisión: renombrar antes de crear keystore y cliente OAuth Android; motivo: el paquete cambia y así no hay nada que invalidar.
- Pendiente: aprobar el push de 6 commits (`1ded2f4`, `9e94a46`, `45ae343`, `c6016f8`, `59b3886`, `65dda79`); ID Web de Google para `env.test`; pasos manuales de Google y build de desarrollo con EAS; dominio propio y Resend; CPU del SMTP; `shell-quote` (solo desarrollo); prueba en teléfono (puntos 1-19 de `documents/ux/pendiente-en-telefono.md`).
- Próximo paso exacto: aprobar el push de los 6 commits y entregar el ID de cliente Web de Google para `GOOGLE_CLIENT_IDS` de `env.test`.

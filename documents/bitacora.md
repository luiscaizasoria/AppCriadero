# Bitácora del proyecto

Registro de sesiones, la entrada más nueva ARRIBA. Reglas: una entrada por sesión (`## AAAA-MM-DD sesión N`, máximo 15 líneas: Hecho con hashes, Decisiones con su motivo, Pendiente y Próximo paso exacto); las entradas anteriores nunca se reescriben; sin URLs, ids de recursos, correos ni secretos (repositorio público). Al pasar de 300 líneas, las antiguas se mueven a `documents/historico/bitacora-AAAA-MM.md` y quedan las 5 últimas. El hook de inicio muestra las 3 más recientes (deben caber en unos 4.500 caracteres). Estado resumido: `documents/estado-actual.md`.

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

## 2026-11-17 sesión 1
- Hecho: push `c9ea633..354e168` (7 commits en remoto, aprobado). Commits locales sin push: `f15a867` (Google exige verificación por código y anula la contraseña al vincular; migración `0013`, `users.email_verified_via`), `07f4248` (`--sin-verificar` en `pruebas/movil`; flujo `102` omitido sin secreto; `95` y `96` con scroll hacia arriba) y `f98647c` (docs y CLAUDE.md: migraciones `0001`–`0013`, siguiente `0014`).
- Hecho sin commit, a la espera del visto bueno al diff: librería de Google Sign-In (paquete con ámbito `react-native-google-signin`) ^17.0.0 en `package.json` y `package-lock.json`, y plugin en `app.json` sin opciones.
- Hecho: `0013` aplicada en local, integración y base remota de pruebas; Worker de pruebas desplegado (`--env test`). Bandera `EMAIL_VERIFICATION_REQUIRED` apagada en todos los entornos; `GOOGLE_CLIENT_IDS` sin configurar (`/auth/google` responde 503).
- Decisión: Google con A+B (bandera obligatoria y marcador `email_verified_via`; vincular anula la contraseña de las cuentas con marcador `NULL`); motivo: evitar pre-registro y toma de cuenta. Consecuencia aceptada: las cuentas previas pierden su contraseña al vincular Google; sin recuperación de contraseña.
- Decisión: valores por defecto de verificación aceptados (10 min, 5 intentos, reenvío 60 s, 5/h por correo, 5/h por IP, 80/día, borrado a 24 h, cambio de correo con contraseña, 409); motivo: decisión del usuario. Librería aprobada en commit aparte tras ver el diff; motivo: decisión del usuario.
- Resultado: typecheck OK; unitarias 419/419; integración 228/228; `/probar datos` 122/122 (7 omitidos). Flujos `95` y `96` VERDES (la causa era el scroll de Finanzas, no el selector del saldo); `102` sigue en `esperado-fallar/`. Dos fallos de entorno del driver de Maestro, resueltos reiniciando el emulador en frío. `/probar completo` NO ejecutado: sigue sin completo verde del paquete.
- Pendiente: visto bueno al diff y su commit; push de los 3 commits locales; proveedor de correo, dominio, `EMAIL_FROM` y secretos por stdin (orden expresa); `vars` de `env.test` (orden expresa); clientes de Google Cloud y development build con EAS; validar Google en Expo Go y en development build; `.claude/rules/api-migraciones-d1.md` dice «siguiente 0012»; prueba del usuario en el teléfono (22 puntos y fase 6); `/probar completo` verde.
- Próximo paso exacto: el usuario revisa el diff de `package.json`, `package-lock.json` y `app.json`; con su visto bueno, el orquestador hace el commit de la librería y después el push de los 3 commits locales.

## 2026-11-16 sesión 2 (cierre documental)
- Hecho: se registra `354e168` (documentación y flujos Maestro corregidos), que faltaba en la sesión 1; `documents/specs/auth-verificacion-google.md` sigue sin añadir a Git. Estado y bitácora actualizados; sin commit ni push en esta sesión.
- Decisión: Salud usa día calendario UTC y texto fijo «lleva 7 días»; motivo: decisión del usuario; la zona horaria local queda pendiente.
- Decisión: seguir con las partes 3 y 4 y probar al final; motivo: decisión del usuario, el emulador está caído.
- Decisión: valores por defecto de la verificación (10 min, 5 intentos, 60 s, 5/h por correo, 5/h por IP, 80/día, borrado a 24 h); motivo: no bloquear el avance; revisables antes de activar la bandera.
- Pendiente: decidir Google o bandera (A o B) y proveedor de correo; secretos y `vars` de `env.test` con orden expresa; development build con EAS; cablear `--sin-verificar` y validar `95` y `96`; notas de variables; textos de `CLAUDE.md` sin aplicar; push de 7 commits; prueba en el teléfono (22 puntos).
- Próximo paso exacto: el usuario prueba en el teléfono y decide Google/bandera y proveedor; después push, R2, ambientes y retiro de SQLite.

## 2026-11-16 sesión 1 (paquete completo)
- Hecho (commits locales, sin push; último push `c9ea633`): `742fcd4` Inicio navegable (flujo `100`); `70e0bcd` y `16ce103` colores por estado en jaulas y aves (Quemadura naranja; flujo `101`); `8655cf6` alertas de Salud solo el día en que se cumplen 7 días; `e475139` verificación de cuenta por código (migración `0012`, bandera apagada); `86677b6` login con Google (`POST /auth/google`, botón sin librería instalada). `validador-ux` y revisores APROBADO.
- Decisión: excepción aprobada a la paridad solo en alertas de Salud (aparece únicamente el día UTC del plazo); Jaulas, Producción y Finanzas igual que V1. Riesgo aceptado: un ave enferma sin control no se recuerda de nuevo. Quemadura en naranja por decisión del usuario.
- Resultado: `/probar datos` 122/122 VERDE (7 omitidos sin secreto); unitarias 413/413 e integración 226/226; smoke VERDE. `/probar completo` `2026-11-16-163400-completo` ROJO: 27 PASO y 5 REGRESION en 65,7 min (100, 20, 95, 96 = fallo de flujo; 102 = `esperado-fallar` sin cablear). Reintento de esos 4: 100 y 20 PASO; 95 y 96 siguen ROJOS por selector (saldo con «+»), corregidos en el YAML sin validar. NO hay completo verde del paquete.
- Hallazgo IMPORTANTE abierto: con la bandera de verificación apagada, `register` marca verificadas las cuentas sin probar el correo; permite pre-registro y toma de cuenta al vincular Google. No activar Google sin la bandera encendida (decisión del usuario pendiente: exigir la bandera o anular la contraseña al vincular). Sin recuperación de contraseña.
- Base de pruebas: 3 cuentas, 3 criaderos, 4 jaulas, 5 aves, 0 desechables, 0 sin verificar. AVD reiniciado en frío (`-no-snapshot -gpu swiftshader_indirect`).
- Pendiente: `vars` de `env.test` en `api/wrangler.jsonc`; secretos de correo y bypass con orden expresa; notas de variables en `.dev.vars.example`, `pruebas/.entorno.local.example` y `pruebas/README.md`; cablear `--sin-verificar`; proveedor de correo sin elegir.
- Próximo paso exacto: prueba del usuario en el teléfono; validar `95` y `96`; luego R2, cierre de Google y verificación, ambientes, zona horaria local y retiro de SQLite.

## 2026-11-10 sesión 3
- Hecho: cierre de la fase UX con commits `154978e` (cierre, estado, inventario y CLAUDE.md), `a5f8880` y `2082a1d` (flujos de `/probar completo` con esperas por condición), `67a85bb` (flujos 95 y 96 sin depender del aviso efímero), `5165b25` (`BarraPestanas.js` con `CommonActions.navigate(route.name, undefined, {merge:true})`, causa de la mayoría de regresiones del completo; `rendimiento.md`) y `c9ea633` (documentación final); todo empujado hasta `c9ea633`.
- Hecho: limpieza manual de 33 cuentas desechables que el ejecutor dejó tras el `/probar completo` largo; recuento final 0 desechables (base de datos en la sesión 2).
- Decisión: verificar la limpieza final del ejecutor en el próximo completo antes de darlo por bueno; motivo: dejó 33 cuentas y la causa está por confirmar.
- Pendiente: prueba final del usuario en el teléfono (25 puntos de `documents/ux/pendiente-en-telefono.md`); emulador sin snapshot pierde DNS (arrancar con `-dns-server 8.8.8.8,1.1.1.1`).
- Próximo paso exacto: prueba final del usuario en el teléfono; luego R2, Google, ambientes y retiro de SQLite con respaldo.

## 2026-11-10 sesión 2
- Hecho: tras la prueba del usuario se corrigieron 8 puntos en dos rondas (`80edd19`, `e1e8005`; empujado hasta `d363656`): guardando y doble envío, iconos, Salud vuelve a la ficha (`avisoSalud`), «Valor» numérico (venta conserva «Valor inválido»), acento verde/rojo, categorías creadas en Ingreso y Egreso, validación visual, «Cerrando...»/«Eliminando...», Alert de error al guardar y tarjetas de alertas.
- Resultado: `/probar completo` FINAL `2026-11-10-163756-completo` VERDE: 29 PASO, 0 regresiones, 73,1 min, con el flujo nuevo `87`. Sustituye al «NO verde» de la sesión 1 (`105816` ROJO por caída del emulador y un aviso efímero ya corregido; `080951` ROJO por el aviso de `navigate`).
- Base de pruebas: 3 jaulas, 4 aves y 131 elementos de catálogo creados por el usuario desde el teléfono (no es anomalía); 0 desechables.
- Decisión: excepción aprobada a la paridad: categorías creadas visibles en Ingreso y Egreso; motivo: decisión del usuario.
- Pendiente: sin verificar rendimiento en gama baja, scroll al campo con error, foco bajo el Alert nativo, liberación del botón, aviso de Salud y su temporizador, tarjetas de alertas (`documents/ux/pendiente-en-telefono.md`).
- Próximo paso exacto: prueba final del usuario en el teléfono; luego R2, Google, ambientes y retiro de SQLite con respaldo.

## 2026-11-10 sesión 1
- Hecho: cierre de la fase UX (variante «Pajarera tropical», Fredoka y Nunito, mascota SVG; dependencias en `9b0799a`). Commits locales `b538d57`, `5165b25`, `a5f8880`, `2082a1d` y el de los flujos 95 y 96; último push `df6b1b8`. Baja vuelve al `Alert` con «Aceptar»; 6 componentes antiguos borrados; Genealogía inactiva con borde discontinuo; `React.memo` en tarjetas de aves.
- Hecho: corregido `BarraPestanas.js` (`CommonActions.navigate(route.name, undefined, {merge:true})`); la forma de objeto era obsoleta, abría el LogBox en Expo Go y explicaba la mayoría de las regresiones del completo.
- Resultado: `/probar completo` NO quedó en verde. Primero ROJO (`2026-11-10-080951-completo`: 14 PASO, 14 REGRESION). Final ROJO literal (`2026-11-10-105816-completo`: 23 PASO, 5 REGRESION en 69,9 min): `95` por aviso efímero (fallo del flujo) y `96`-`99` por caída del emulador. `95`-`99` pasaron repetidos aparte; ninguna regresión real de la app.
- Incidencia: sin snapshot el emulador perdió el DNS; se arranca con `-dns-server 8.8.8.8,1.1.1.1`. Base de pruebas limpia (recuento final igual al inicial).
- Decisión: dar la fase por cerrada pese a no tener un completo verde; motivo: los fallos finales fueron de flujo o de entorno, no de la app.
- Sin medir: rendimiento en gama baja, lista de aves con cientos de registros y fotos, coste de degradados, arranque en frío con fuentes, desaparición del aviso de `navigate` en logcat.
- Próximo paso exacto: prueba final del usuario en el teléfono; luego R2, Google, ambientes y retiro de SQLite con respaldo.

## 2026-11-07 sesión 2
- Hecho: fase 6, módulo Inicio. Spec `documents/specs/inicio.md`; API `api/src/inicio/` (`GET /dashboard`, 6 llamadas fijas a D1 frente a 12 de V1, sin migración); cliente `DashboardRepository.{js,sqlite.js,api.js}`; caso `17-inicio` y ruta en `05-aislamiento`; flujo `completo/94-inicio.yaml` (sustituye a `esperado-fallar/inicio.yaml`, borrado con `git rm`; el ejecutor omite `esperado-fallar` si no existe). Worker de pruebas desplegado (`--env test`).
- Commits: código empujado en `b086dfa` (API), `5777404` (cliente) y `eb8a18e` (pruebas); documentación en `ad2a743` (local, sin empujar).
- Resultado: revisión de arquitectura APROBADO; typecheck OK; 349 unitarias/HTTP y 196 de integración.
- Resultado: paridad con el código real de V1, 140 comparaciones y 0 diferencias tras ajustar dos desempates: mejor ponedora por menor `codigo` y hora pico por hora MAYOR; las dos hipótesis de la spec eran erróneas.
- Resultado: datos grandes con 6 llamadas a D1 (respuesta 1007 B; 11 a 43 ms en local).
- Resultado: `/probar datos` 115/115 (265,3 s; la limpieza final falló una vez por error transitorio de la API de Cloudflare y se repitió a mano bien); `/probar smoke` VERDE; flujo `94` PASO aislado en 207 s (el primer intento falló por falta de scroll).
- Resultado: `/probar completo` final de la fase (`2026-11-07-165323-completo`): ROJO, NO se da por válido. 18 PASO, 1 regresión (`94-inicio` por falta de scroll con la segunda cuenta: Total 1 y tarjeta bajo el borde visible; fallo del flujo, no de API ni app), 1 fallo de entorno (`96` cortado por el tope de 60 min); abortado a los 61,5 min con 20 de 23 flujos. Los flujos fueron ~1,9 veces más lentos que el completo válido del 2026-11-05 (`10-acceso` 193 s frente a 103 s); causa no determinada.
- Decisión: servidor para los cuatro módulos de la fase 6 y sin excepciones a pantallas V1; motivo: decisión del usuario, replicar V1 tal cual.
- Decisión: el módulo se llama `inicio/` (no `dashboard/`) con `inicioRouter`; motivo: nombre en español como el resto de módulos.
- Decisión: módulo por módulo, con push al cerrar cada uno si datos y smoke están en verde, y parar para avisar si una comprobación falla; motivo: decisión del usuario.
- Pendiente: corregir el scroll del flujo `94`; decidir el tope de 60 min del ejecutor; repetir `/probar completo` una vez (con aprobación) y cerrar la fase 6 en la documentación solo si queda sin regresiones; CLAUDE.md pendiente de actualizar al cerrar la fase; teléfono físico (Bajas, Finanzas, Clientes, Reportes, Alertas, Inicio); R2 y Google Sign-In.
- Próximo paso exacto: esperar la decisión del usuario sobre el flujo `94` y el tope de tiempo.
- Cierre del día: pendientes de decisión del usuario: scrollUntilVisible del flujo 94, tope de tiempo del ejecutor (60 → 90 min propuesto), repetir /probar completo una vez, push de ad2a743 y actualizar CLAUDE.md al cerrar la fase 6.

## 2026-11-07 sesión 1
- Contexto: Reportes cerrado y empujado en `2317c11`; sesión retomada tras un corte por límite de uso del 2026-11-05.
- Hecho (commits `ca4cd5f` API, `8e48351` cliente, `f417a8d` pruebas y `f6bd9c4` documentación; empujados): fase 6, módulo Alertas. Spec `documents/specs/alertas.md`; API `api/src/alertas/` (un GET bajo `/criaderos/:criaderoId/alertas`, 5 llamadas fijas a D1, sin migración); cliente `AlertasRepository.{js,sqlite.js,api.js}` (sqlite = V1 renombrado 100%; en modo API solo `obtenerTodasLasAlertas` y `obtenerResumenAlertas`); caso `16-alertas` y ruta en `05-aislamiento`; flujo `completo/99-alertas.yaml` con segunda cuenta. Worker de pruebas desplegado (`--env test`).
- Resultado: revisión de arquitectura APROBADO; typecheck OK; 333 unitarias/HTTP y 167 de integración.
- Resultado: paridad con el código real de V1: 324 comparaciones, 962 alertas, 0 diferencias; hipótesis de orden rowid ASC confirmada en better-sqlite3.
- Resultado: datos grandes con 5 llamadas a D1 (152 alertas, 31 KB; 3 llamadas de 62 ms o menos en local).
- Resultado: `/probar datos` VERDE 110/110 (248,9 s, a la primera); `/probar smoke` VERDE; flujo `99` PASO en 140 s (las dos primeras ejecuciones fallaron por errores del propio flujo).
- Decisión: un solo endpoint y resumen derivado en el cliente; motivo: una petición por llamada, sin caché, como V1 que recalcula.
- Decisión: días de tratamiento calculados en SQL con `julianday(?)`; motivo: conservar el borde de 7 días de V1.
- Decisión: sin migración `0012`; motivo: el módulo solo lee y no crea tablas.
- Decisión del usuario aplicada: sin excepciones a pantallas V1; motivo: replicar V1 tal cual.
- Pendiente: tres `catch` que solo hacen `console.error` (`AlertasScreen`, `InicioScreen`, `MasMenuScreen`), así que un error de red se ve como "sin alertas", como en V1; orden rowid y punto flotante (D-2, D-3) sin comprobar en el SQLite del teléfono ni en D1 real; Inicio sin verificar; teléfono físico; `/probar completo` final de la fase.
- Próximo paso exacto: módulo Inicio, empezando por su spec con `analista-codigo-v1`.

## 2026-11-05 sesión 4
- Hecho (sin commit; hashes por confirmar): fase 6, módulo Reportes. Spec `documents/specs/reportes.md` (la herramienta de escritura del analista la rechazó y el orquestador la guardó por partes con el contrato fijado); API `api/src/reportes/` (10 GET bajo `/criaderos/:criaderoId/reportes`: 4 resúmenes y 6 exportaciones con claves PascalCase dentro de `filas`; solo lectura, sin migración); cliente `ReportesRepository.{js,sqlite.js,api.js}` (sqlite = V1 renombrado sin cambios); caso `15-reportes` y 10 rutas en `05-aislamiento`; flujo `completo/97-reportes.yaml` con segunda cuenta. Worker de pruebas desplegado (`--env test`).
- Resultado: revisión de arquitectura APROBADO; typecheck OK; 317 unitarias/HTTP y 145 de integración. Paridad con el código real de V1 de las 10 funciones: 0 diferencias tras ajustar dos desempates (top 5 enfermedades con `enfermedad DESC` y exportación de clientes con `celular DESC`; la spec proponía ASC y la paridad lo desmintió).
- Resultado: consultas D1 por endpoint: 2 (3 en salud y producción), iguales con datos grandes (60 jaulas, 300 aves, 2000 huevos, 2000 movimientos). Exportación de huevos: 252 KB con 2000 huevos y 2,4 MB con 20 000 (local).
- Resultado: `/probar datos` VERDE 104/104 (255,3 s; primer intento 102/104 por dos errores del propio caso, corregidos); `/probar smoke` VERDE; flujo `97` PASO en 151 s (primer intento falló por el texto "OK" del Alert en Android).
- Decisión: claves PascalCase en las exportaciones; motivo: son las cabeceras del CSV.
- Decisión: `OrigenId` del CSV de finanzas pasa a UUID v7; motivo: diferencia exigida por el paso a online.
- Decisión: sin migración `0012` (índice de `diagnosticos_ave` no necesario); motivo: las cifras medidas no lo requieren.
- Decisión: un criadero inexistente responde 403; motivo: coherencia con el ownership existente.
- Pendiente: medir CPU y tamaño con exportaciones de decenas de miles de filas en D1 real; hoja de compartir y contenido del CSV sin verificar en emulador; `ReportesScreen.js:82-87` deja los resúmenes en cero ante error de red (como V1); orden de empates verificado solo en better-sqlite3, no en el SQLite del teléfono; teléfono físico.
- Próximo paso exacto: módulo Alertas, empezando por su spec (`documents/specs/alertas.md`) con `analista-codigo-v1`.

## 2026-11-05 sesión 3
- Hecho (sin commit; hashes por confirmar): fase 6, módulo Clientes. Spec `documents/specs/clientes.md`; API `api/src/clientes/` (3 GET bajo `/criaderos/:criaderoId/clientes`, solo lectura, 2 llamadas a D1 por endpoint, probado con pocos datos y con 2000 ventas); cliente `ClientesRepository.{js,sqlite.js,api.js}`; casos `14-clientes` y ampliación de `05-aislamiento`; flujo `completo/98-clientes.yaml` con aislamiento de dos cuentas (`# SEGUNDA-CUENTA`, `preparar.mjs --segunda-cuenta`). Worker de pruebas desplegado (`--env test`), sin migración.
- Resultado: revisión de arquitectura APROBADO; typecheck OK; 298 unitarias/HTTP y 130 de integración (Node por defecto, 24); paridad con el código real de V1: 45 comparaciones, 0 diferencias.
- Resultado: `/probar datos` VERDE 96/96 (173,9 s); `/probar smoke` VERDE (2,2 min); flujo `98` PASO en 204 s, con la segunda cuenta mostrando "No hay clientes para mostrar".
- Decisión del usuario: servidor para los cuatro módulos de la fase 6; ninguna excepción a pantallas V1; orden Clientes, Reportes, Alertas, Inicio, módulo por módulo, con push al cerrar cada uno si datos y smoke están en verde.
- Decisión: un criadero inexistente responde 403 (no 404), como el resto de módulos; motivo: coherencia con el ownership existente.
- Decisión: el celular viaja codificado en la ruta (`encodeURIComponent`); motivo: un `+` en la consulta se convertiría en espacio. Sin índice nuevo.
- Pendiente: foto del ave (R2); `DetalleClienteScreen` muestra "Cliente no encontrado." ante error de red (como V1); D-2 (UUID v7 monotónico) sin comprobar; teléfono físico; Reportes, Alertas e Inicio.
- Próximo paso exacto: módulo Reportes, empezando por su spec con `analista-codigo-v1`.

## 2026-11-05 sesión 2
- Hecho: defensas del ejecutor móvil (`3defe9f`): máximo 6 min por flujo (se termina el árbol de procesos y, aparte, el java de Maestro; se desinstalan los paquetes de Maestro y se comprueba que vuelve a conectar con un flujo mínimo), 60 min por ejecución (EJECUCIÓN ABORTADA POR TIEMPO), una recuperación del emulador tras dos FALLO DE ENTORNO seguidos, `resumen.md` reescrito tras cada flujo y registros incrementales (logcat, Metro, wrangler tail y eventos).
- Hecho (sin commit): prueba con flujos temporales ya borrados: flujo colgado marcado a los 45 s, dos colgados seguidos con una recuperación en 43 s, límite global de prueba de 120 s con resumen de lo ejecutado; sin procesos sueltos al terminar.
- Fallos reales hallados y corregidos en esa prueba: el java de Maestro sobrevivía al `taskkill`; el servidor de Maestro del emulador quedaba inservible tras matarlo; 20 procesos `wrangler tail` quedaban vivos por el orden de cierre.
- Resultado: `/probar completo` desde cero (`2026-11-05-103724-completo`): 19 PASO, 0 regresiones, 0 fallos de red o de entorno, 0 reintentos de red, 1 fallo esperado (dashboard), 32,0 min. Primer completo sin regresiones desde Finanzas; el veredicto "CON MODULOS PENDIENTES" se debe solo a Inicio (sigue en SQLite). Flujos `90`, `91`, `95` y `96` confirmados con sus esperas por condición.
- Decisión: límites de 6 min por flujo y 60 min por ejecución; motivo: el emulador colgado de hoy bloqueó el ejecutor más de 30 min.
- Decisión: la documentación de esta sesión queda sin push; motivo: el push requiere aprobación del usuario.
- Pendiente: teléfono (Bajas y Finanzas); fase 6 (plan pedido, sin código hasta "plan aprobado"); R2; Google Sign-In; commit de `3defe9f` y de la documentación, sin push. Límites conocidos: tras un flujo colgado, restaurar Maestro añade unos 35 s (el tiempo puede pasar el límite en ese margen); la recuperación del emulador no se probó con emulador realmente muerto.
- Próximo paso exacto: presentar el plan de la fase 6 y esperar "plan aprobado".

## 2026-11-05 sesión 1
- Hecho: push aprobado y hecho de `52b9641` y `ae81dca`; último push `ae81dca`, sin pendientes de push.
- Hecho (sin commit): flujos `90` y `91` esperan por condición antes de tocar Vendidas o Fallecidas (dos sitios en `90`); flujo `96` espera ".*Vendidas.*" (20 s) tras "Aceptar", toca Finanzas con retry (3) hasta ver "Consolidado por categoría" y lo comprueba con assertVisible; `95` sin cambios (ya espera "Jaulas").
- Resultado: `/probar completo` `2026-11-04-190615-completo` (no válido como cierre): 18 PASO, 1 regresión en `96` por sincronía (inferencia a partir de la captura y el resumen; solo tenía resumen.md), 9 reintentos de red absorbidos y el fallo esperado de dashboard.
- Resultado: repetición solo del `96`, dos veces seguidas: PASO en 182 s (`2026-11-05-091332-completo`) y PASO en 175 s (`2026-11-05-091732-completo`). `90`, `91` y `95` no se repitieron hoy.
- Incidencia: el emulador quedó colgado (`adb getprop` sin respuesta, ejecutor bloqueado más de 30 min). Se resolvió cerrando el ejecutor y los adb, `adb emu kill` y arrancando el AVD otra vez con Start-Process desde PowerShell (no con `&` desde bash, que muere con la tarea).
- Decisión: espera por condición en lugar de toque fijo; motivo: el toque perdido tras la venta causó la regresión del `96`.
- Decisión: no dar por válido ningún `/probar completo` hasta uno limpio; motivo: la última ejecución completa tuvo una regresión.
- Pendiente: `/probar completo` sin regresiones al empezar el siguiente bloque; commit de los flujos `90`, `91` y `96` (sin confirmar); teléfono (Bajas y Finanzas); fase 6, R2 y Google Sign-In.
- Próximo paso exacto: empezar el siguiente bloque con un `/probar completo` y anotar su resultado en Finanzas.

## 2026-11-04 sesión 3
- Hecho: ejecutor móvil: aborto rápido por fallo al abrir la app, espera de 90 s, captura del error de Expo Go y log de Metro (`15d1e59`); resultado FALLO DE RED, comprobación previa de conectividad, reintentos solo al preparar y limpiar, aborto a dos fallos de red seguidos (`52b9641`); agente `mantenimiento-claude` con escritura solo en `.claude/agents`, skills y rules (`ae81dca`); CLAUDE.md y regla de migraciones con `0011` aplicada y `0012` siguiente, fechas del incidente 7403 (`b8a9fd9`).
- Hecho: tres `/probar completo` de Finanzas, ninguno válido como cierre: `2026-11-04-150506-completo` (19 regresiones por error de Expo Go al abrir, causa no determinada); `2026-11-04-183443-completo` (1 PASO y 18 regresiones por cortes de red hacia Cloudflare); `2026-11-04-190615-completo` (57,5 min, 18 PASO, 1 regresión en `96-finanzas-correccion-venta`, toque perdido en Finanzas tras la venta, y 1 fallo esperado de dashboard; 9 reintentos de red y conectividad previa 10/10).
- Verificación: con un host no válido, la comprobación previa aborta tras 4 comprobaciones; sin ella, 2 flujos FALLO DE RED; cuentas desechables a 0 tras limpiar. Node 22.23.4 (`npx node@22`): 285 unitarias/HTTP y 119 de integración en verde.
- Decisión: sin excepciones a pantallas V1 en Finanzas (siguen seis); motivo: replicar V1 tal cual.
- Decisión: `obtenerIngresos` y `obtenerEgresos` omitidas; motivo: sin llamadores en V1.
- Decisión: el `NaN` de `corregirVentaFinanciera` se valida en el cliente con `VALOR_INVALIDO`; motivo: V1 lanza ese mismo error.
- Decisión: `limpiar.mjs` y el guardia se editan desde la sesión principal; motivo: por confirmar.
- Pendiente: decidir si se arregla la espera del flujo `96` y se repite solo ese flujo; `/probar completo` válido de Finanzas (marcador pendiente); push de `52b9641` y `ae81dca` (aprobación); teléfono (Finanzas y Bajas: teclado numérico, modo avión, hora local frente a UTC, scroll); fase 6, R2 y Google Sign-In.
- Próximo paso exacto: arreglar la espera del flujo `96` si el usuario lo aprueba y lanzar un `/probar completo` limpio que anote su resultado.

## 2026-11-04 sesión 2
- Hecho: módulo Finanzas: avance de docs `e7198f3`; migración `0011` (`movimientos_financieros_historial`), API `api/src/finanzas/` (11 endpoints) y cliente `FinanzasRepository.{js,sqlite.js,api.js}` + `finanzasApi.js` (`7d6adbe`); casos de datos `13-finanzas`, limpieza del historial y guarda de `NaN` (`5ce9ac3`); flujos `95-finanzas-movimientos` y `96-finanzas-correccion-venta` (`ca9cd7b`). `0011` aplicada en local, integración y base remota de pruebas; Worker de pruebas desplegado.
- Resultado: 285 unitarias/HTTP y 119 de integración; paridad con el código real de V1 (`finanzas.paridad-v1.d1.test.ts`): 235 comparaciones, 0 diferencias; `/probar datos` 87/87 (157 s); smoke verde (110 s); flujos `95` y `96` PASO. Revisor de arquitectura: APROBADO (I-1 `NaN` guardado como 0, corregido con 400; M-1 corrección con `NaN`, resuelta en el cliente). Resultado de `/probar completo`: pendiente.
- Decisiones del usuario: ninguna excepción a pantallas V1 (siguen seis); replicar V1 tal cual; `obtenerIngresos` y `obtenerEgresos` omitidas.
- Incidencia recurrente: Cloudflare error 7403 al aplicar `0011` con `--remote`; el segundo intento funcionó sin renovar la sesión. Si persiste: `wrangler logout` y `login` (el usuario pulsa Allow).
- Pendiente: teléfono (teclado numérico con coma, modo avión, hora local frente a UTC a fin de mes, scroll con muchos movimientos); Inicio, Reportes, Clientes y Alertas siguen en SQLite y no ven finanzas ni ventas de la nube; push (requiere aprobación).
- Próximo paso exacto: añadir el resultado de `/probar completo`; después, indicación del usuario (teléfono, fase 6, R2 o Google Sign-In).

## 2026-11-04 sesión 1
- Hecho: módulo Bajas: specs de bajas y finanzas (`9ac55e4`), migración `0010` (`bajas_ave`, `movimientos_financieros`), API en `api/src/aves/` (`muerte`, `venta`, `bajas`; `listarBajas` con INNER JOIN) y cliente `BajaAveRepository.{js,sqlite.js,api.js}` (`d75d030`); casos de datos `12-bajas` y limpieza (`a97771a`); flujos `90-baja-venta` y `91-baja-muerte` (`55e5337`). Aparte: `8ff491b` (guardia: `probador-movil` escribe en `pruebas/datos/`, salvo `lib/limpiar.mjs`) y `6f5c9a8` (comprobación de red del emulador, carpetas de informe con segundos, `.nvmrc` con Node 22). `0010` aplicada en local, integración y base remota de pruebas; Worker de pruebas desplegado.
- Resultado: 248 unitarias/HTTP y 84 de integración; `/probar datos` 75/75 (108 s); smoke verde (103 s); flujos `90` y `91` PASO; no se ejecutó `/probar completo` entero. Revisor de arquitectura: APROBADO sin hallazgos bloqueantes. Sin excepciones nuevas a pantallas V1 (siguen seis).
- Decisiones del usuario: `ENVIO_AVE` siempre con 2 filas por venta (valor 0 si no hay envío); `detalle` de los movimientos con el id del ave; `movimientos_financieros` en `0010` y `movimientos_financieros_historial` en `0011` (Finanzas).
- Incidente: emulador con `pm list packages` en `Broken pipe`; `adb reboot` no sirvió y `adb emu kill` más arrancar lo resolvió (anotado en `pruebas/README.md`).
- Pendiente: teléfono (venta con coma decimal, muerte, listas Vendidas y Fallecidas, Detalle, Ciclo de vida, modo avión en "Confirmar baja"); las ventas de la nube no se ven en Finanzas, Inicio, Reportes ni Clientes hasta migrar Finanzas; Ciudad destino y Cooperativa sin automatizar; push por verificar (requiere aprobación).
- Próximo paso exacto: Finanzas (`0011`) y comprobación de Bajas en el teléfono, según indique el usuario.

## 2026-11-03 sesión 3
- Hecho: push aprobado y hecho de 6 commits (`062261f..2b110c5`: `7b6dd2c`, `ecc41cf`, `010a223`, `906510e`, `706837c`, `2b110c5`).
- Hecho: inicio de Bajas y Finanzas por orden del usuario (Bajas primero): specs en borrador sin commit, `documents/specs/bajas.md` y `documents/specs/finanzas.md`.
- Hallazgos: `obtenerBajasAve`, `obtenerIngresos` y `obtenerEgresos` no tienen llamadores; V1 inserta siempre la fila `ENVIO_AVE`, también con valor 0 (`BajaAveRepository.js:325-353`), distinto de lo previsto; V1 no libera la jaula ni escribe `jaula_historial` al dar de baja; `obtenerConsolidadoMensual` no es una ventana de 12 meses (solo meses con movimientos).
- Decisión propuesta, pendiente de aprobación: opción A para movimientos. Migración `0010` = `bajas_ave` + `movimientos_financieros`; `0011` (Finanzas) = `movimientos_financieros_historial`. Motivo: Bajas solo escribe 2 filas por venta y Finanzas tiene 13 funciones y 3 pantallas. Coste: las ventas de la nube no se ven en Finanzas, Inicio ni Reportes hasta migrar Finanzas.
- Pendiente del usuario: `ENVIO_AVE` con valor 0 (A: replicar V1 siempre, recomendada; B: solo si es mayor que 0, filtro que solo existe en el relleno histórico de `migrationV6.js:98`) y `detalle` de los movimientos con el id del ave (A, recomendada) o con el código (B).
- Resultado: `/probar completo` desde cero, 27,6 min, 15 flujos PASO, 0 regresiones; solo `PENDIENTE DE MIGRAR: dashboard`.
- Pendiente: aprobación del plan de Bajas; implementar Bajas (`0010`, API, cliente, quitar `bajas = []` del ciclo de vida, listas con INNER JOIN a `bajas_ave`); luego Finanzas; commit de las specs; teléfono (Salud, Huevos, Genealogía, Ciclo de vida, Producción, modo avión).
- Próximo paso exacto: el usuario responde "plan aprobado" con sus dos elecciones (sin ellas se aplican A y A) y se lanzan en paralelo la migración, la API y el cliente de Bajas.

## 2026-11-03 sesión 2
- Hecho: Genealogía (sin endpoint ni migración; `GenealogiaRepository.{js,sqlite.js,api.js}`, `010a223`; pantalla `906510e`) y Ciclo de vida (`GET /aves/:aveId/evolucion` `ecc41cf`; `CicloVidaRepository.api.js` reúne historial, evolución, salud y huevos en el cliente). Pruebas: casos `09b`, `10`, `11` y flujos `71`, `80`, `81` (`706837c`).
- Resultado: typecheck OK, 228 unitarias/HTTP y 75 de integración; `/probar datos` 65/65 (86,7 s, sin fuga); `/probar completo` desde cero 27,6 min, 15 flujos PASO, 0 regresiones, solo `PENDIENTE DE MIGRAR: dashboard`. Revisor de arquitectura: APROBADO.
- Decisión: opción A para Genealogía (3 lecturas por estado en el cliente, `String(id)` por UUID); evolución como único endpoint nuevo; bajas vacías en el ciclo de vida hasta Bajas.
- Decisión: sexta excepción a pantallas V1 (`GenealogiaAveScreen`, ids `String`); sin `Alert` en su `catch` (un fallo de red muestra "No fue posible encontrar el ave.").
- Limitación: la rama circular de `relacionesInvalidas` no se puede provocar por la API; solo revisión de código, sin prueba automática.
- Pendiente: teléfono (Genealogía, Ciclo de vida, Producción, modo avión); Inicio/Alertas/Reportes (SQLite); Bajas; R2; Google Sign-In; push (requiere aprobación).
- Próximo paso exacto: esperar indicación del usuario (candidatos: Bajas, Finanzas, R2, Google, fase 6).

## 2026-11-03 sesión 1
- Hecho: módulo Huevos: migración `0009` y API `api/src/huevos/` (`07d203d`), clientes `HuevoRepository` y `ProduccionRepository` con fachadas (`c338b74`), aviso de carga en `ProduccionHuevosScreen` (`469b742`), pruebas y flujo `70-huevo` (`3436a62`); cuarta excepción de Salud, guarda de `ave` nula en `SaludAveScreen` (`17ea040`). `0009` aplicada en local, integración y base remota de pruebas.
- Resultado: typecheck OK, 222 unitarias/HTTP y 72 de integración; `/probar datos` 49/49 (72,2 s, sin fuga), smoke verde (2,6 min), flujo `70-huevo` verde (111 s). Revisor de arquitectura: APROBADO. No se ejecutó `/probar completo`.
- Decisión: código `H`+6 dígitos por criadero dentro del mismo batch del `INSERT`; periodos en UTC como V1; se implementaron las 6 funciones sin llamadores.
- Decisión: quinta excepción a pantallas V1 (`Alert` en `ProduccionHuevosScreen`); `DetalleAveScreen` y `RegistrarHuevoScreen.cargarAve` no se tocan (sin aviso de red, como V1).
- Pendiente: teléfono (registrar huevo, Producción, modo avión); `ProduccionHuevosScreen` sin flujo del emulador; concurrencia real del código no probada; `/probar completo` al cerrar Genealogía; push (requiere aprobación).
- Próximo paso exacto: esperar indicación del usuario para Genealogía y Ciclo de vida.

## 2026-11-02 sesión 3
- Hecho: módulo Salud: migración `0008` (`tratamientos_ave`) y API `api/src/salud/` (`7e02ccd`), cliente `SaludRepository.{js,sqlite.js,api.js}` (`e5805e6`), excepción aprobada a `SaludAveScreen` (`31b823c`), pruebas y flujo `60-salud-enfermedad` (`b9001bb`). `0008` aplicada en local, integración y base remota de pruebas.
- Resultado: typecheck OK, 203 unitarias/HTTP y 54 de integración; `/probar datos` 44/44 (58 s, sin fuga), smoke verde (1,7 min), completo 25,2 min sin regresiones (`PENDIENTE DE MIGRAR: genealogia, huevos, dashboard`). Revisor de arquitectura: APROBADO.
- Decisión: `actualizarEstadoSaludAve` se omite en la API (sin llamadores, decisión del usuario).
- Decisión: tercera excepción a pantallas V1: solo dos `Alert.alert` en los `catch` de `SaludAveScreen`; sin `disabled` en el botón ni guard de `ave` null (si falla la carga el render puede dar `TypeError`; limitación conocida).
- Pendiente: probar Salud en el teléfono (modo avión: `Alert` de error); la ficha de ave sigue sin bajas ni huevos; push (requiere aprobación).
- Próximo paso exacto: módulo Huevos, esperando indicación del usuario.

## 2026-11-02 sesión 2
- Hecho: módulo Cuidados de jaula: migración `0007` y API (`8ee3c59`), clientes con fachadas (`909ffc0`), excepción aprobada a `AlimentacionJaulaScreen` y `BebidaJaulaScreen` (`39ff632`), pruebas y flujos (`aa472b6`) y documentación (spec sin lo revocado, estado, roadmap; `8484fda`). `0007` aplicada y Worker de pruebas desplegado con `--env test`.
- Resultado: typecheck, 188 pruebas unitarias/HTTP y 47 de integración en verde; `/probar datos` 38/38 (51 s), smoke verde (1,7 min); completo 20,7 min sin regresiones: 10 migrados en verde y 4 esperados (`PENDIENTE DE MIGRAR: genealogia, huevos, dashboard, salud`). Revisor de arquitectura: APROBADO.
- Decisión: Alertas, Inicio y Reportes pasan a la fase 6 como pendientes; mientras Inicio no se migre, dos cuentas en el mismo teléfono ven los contadores del SQLite local compartido.
- Decisión: el ejecutor móvil reinicia su Metro en cada ejecución (modo CI no recarga y servía código desfasado); se corrigió una prueba de Aves que dependía del reloj real.
- Pendiente: probar Cuidados de jaula y Aves en el teléfono físico; push de los commits nuevos (requiere aprobación); `pruebas/.entorno.local` sin crear (la variable no estaba en la sesión).
- Próximo paso exacto: plan del módulo Salud (o el que decida el usuario).

## 2026-11-02 sesión 1
- Hecho: pruebas automáticas. Capa 1 `pruebas/datos` (26 casos, ~31 s, aislamiento entre cuentas sin fuga: `64f41ac`); capa 2 `pruebas/movil` con Maestro 2.12.1 (nativo en Windows) y Expo Go 57.0.9 (`795de4b`); skill `/probar`, perfil del guardia de `probador-movil` y regla en `CLAUDE.md` (`b996a83`).
- Resultado: smoke verde (~2 min); completo 22 min: acceso, catálogos, jaulas y aves en verde; confirmados como «esperado fallar»: Alimentación, Bebida, Sanidad, Salud, Huevos, Genealogía, Inicio e Historial de jaula (este último usa `HistorialRepository` en SQLite).
- Decisión: Metro de pruebas en el puerto 8090 y cuentas desechables `@kikirikis.test` borradas al terminar; motivo: 8081/8082 los usan los Expo en túnel del usuario y la cuenta del usuario no se toca.
- Pendiente: Inicio y Genealogía leen SQLite compartido entre cuentas; Historial de jaula sin migrar; `/probar` exige `EXPO_PUBLIC_API_URL` en el entorno.
- Próximo paso exacto: corregir los fallos de los módulos pendientes (cuidados de jaula primero) apoyándose en `/probar`.

## 2026-11-01 sesión 2
- Hecho: sistema de seguimiento: esta bitácora rellena hacia atrás, import del estado en `CLAUDE.md`, hook `SessionStart` (`.claude/hooks/sesion-inicio.ps1`), agente `seguimiento-proyecto` y skills `/cerrar-dia` y `/retomar`. Commit de esta sesión: ver `git log` (mensaje «chore: sistema de seguimiento»).
- Decisión: el estado se carga con import `@` y la bitácora con hook; motivo: el import siempre trae la versión actual y el hook permite recortar la bitácora.
- Decisión: sin hooks `Stop`, `SessionEnd`, `prompt` ni `agent`; motivo: `Stop` se dispara en cada turno y `SessionEnd` solo tiene 1,5 s y no puede lanzar agentes.
- Decisión: el registro al cerrar es manual (`/cerrar-dia`); motivo: ningún hook de cierre puede lanzar un agente.
- Pendiente: probar que `SessionStart` corre en la extensión de VS Code (no probado); error 7403 de Cloudflare al aplicar `0006` en la base de pruebas.
- Próximo paso exacto: reiniciar la sesión y comprobar que aparecen las entradas; luego resolver el acceso a Cloudflare y aplicar `0006` con `--env test`.

## 2026-11-01 sesión 1
- Hecho: prueba en el teléfono: catálogos funcionan; fallan cuidados de jaula, asignar ave y finalizar tratamiento por la migración parcial.
- Hecho: el cliente vuelve a elegir criadero si el guardado ya no existe (`66c152c`); decisiones a-j del orquestador y regla de sesión (`bca6c57`).
- Hecho: módulo Aves implementado en local: API y migración `0006` (`4fc1831`), cliente y fachadas (`37df1fa`), documentación (`0a47957`). 137 pruebas unitarias/HTTP y 35 de integración en verde.
- Decisión: reemplazar `EstadoSaludRepository.js` por una fachada (opción A); motivo: era una copia muerta de una pantalla y la pantalla de finalizar tratamiento lo importa.
- Decisión: crear `diagnosticos_ave` en `0006`; motivo: finalizar tratamiento cierra diagnósticos activos y la tabla no existía en D1.
- Pendiente: `0006` sin aplicar en la base remota de pruebas (error 7403 de Cloudflare: cuenta no válida o sin autorización); Aves sin probar en el teléfono.
- Próximo paso exacto: resolver el acceso a Cloudflare, aplicar `0006` y redesplegar con `--env test`, probar Aves en el teléfono.

## 2026-10-31 sesión 1
- Hecho: guardia de rutas movida a `settings.json` porque los hooks del frontmatter de los agentes no se ejecutaban (`a16d4ca`).
- Hecho: entorno de pruebas en Cloudflare con migraciones `0001` a `0005` (`fb2b1b7`); PBKDF2 a 100.000 iteraciones (`65a2809`).
- Hecho: módulo Catálogos con 42 ítems por criadero (`39c77ca`, `12fc4b3`); Jaulas y Catálogos probados contra la nube (commit por confirmar); Expo por túnel con Expo Go para SDK 57 (por confirmar).
- Decisión: PBKDF2 en 100.000 iteraciones; motivo: es el máximo que admite Cloudflare; mide 13 a 20 ms de CPU en el plan gratuito, riesgo conocido que no se corta.
- Decisión: una sola rama de trabajo sin PR (`8f66787`); motivo: menos fusiones y revisiones.
- Pendiente: Cuidados de jaula, Salud, Bajas, Huevos, Finanzas, R2 y Google Sign-In.
- Próximo paso exacto: módulo Aves.

## 2026-10-30 sesión 1
- Hecho: módulo Jaulas con cliente REST piloto en la app (`39da3b5`); equipo de agentes y orquestador (`c4af622`, `ed9e261`); guardia de agentes endurecido (`e100705`, `8bf4c2c`).
- Decisión: el orquestador coordina y no escribe código; motivo: ahorrar contexto y repartir el trabajo entre especialistas.

## 2026-10-29 sesión 1
- Hecho: clonado del repositorio (por confirmar, sin commit propio) y estructura de Claude Code (`3ec2f31`); documentación V2 en online-first (`a6311c4`).
- Hecho: specs de Aves y Catálogos (`1d15bc6`); specs de Jaulas y Cuidados de jaula (`870e56a`); reorganización de carpetas (`c09c912`).
- Decisión: V2 empieza sin datos y reproduce V1; solo se admiten diferencias técnicas por pasar a online; motivo: la app conserva pantallas, lógica y comportamiento y solo cambia dónde guarda los datos.

## 2026-10-27 sesión 1
- Hecho: traspaso desde ChatGPT (por confirmar: no hay commit; el traspaso es local y no se versiona).

## 2026-10-08 sesión 1
- Hecho: autenticación JWT con pruebas (`0be50e8`, `8fbba03`), inyección de dependencias y pruebas HTTP (`03ad371`) e integración con D1 local (`9fa2dae`).

## 2026-09-28 a 2026-10-04 (resumen)
- Hecho: bootstrap del backend con Workers y Hono (`d1a6bd3`), esquema inicial D1 (`e3fbe8d`), catálogos base (`9ed8174`) y onboarding de criaderos (`9441b22`, `d170055`, `d7429ef`, `14ee3ec`); diseño del modelo de datos V2 (28 al 30-sep).

## 2026-09-22 a 2026-09-27 (resumen)
- Hecho: app V1 (releases 1.0.0 a 1.0.3, `4a8cc6c` a `248ced2`) y preparación del contexto de V2 (`6d4a76d`).

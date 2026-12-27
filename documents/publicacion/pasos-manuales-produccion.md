# Pasos manuales de producción (guía para Luis)

Estado: guía (2026-12-25), actualizada el 2026-12-26: del paso 4 están **hechos** 4a (D1 y bucket R2 creados, sin pago), 4b (migraciones `0001`–`0015`), 4c (primer despliegue a mano con `--env production`) 4d (token S3 de R2) y 4e (los siete secretos cargados), con verificación de extremo a extremo en producción. **Siguen siendo de Luis:** pasos 1, 2, 3 (los datos de Gmail ya se usan en producción), 4f, 5, 6 y 7. Un paso cada vez; no pases al siguiente hasta que Claude confirme el anterior. Basada en `documents/specs/ambiente-produccion.md` (sección 7) y en el código real. Repositorio público: aquí solo hay marcadores (`<ID-CUENTA>`, `<URL-WORKER-PROD>`, `<ID-BASE-PROD>`, `<ID-CLIENTE-WEB-PROD>`, `<PROYECTO-GCLOUD-PROD>`).

Quién hace qué:

- **Imprescindible de Luis:** consolas web, contraseñas, verificación en dos pasos, pagos, crear y ver secretos.
- **Claude Code con CLI (`wrangler`, `gh`, `eas`):** solo con aprobación individual de cada comando (los `--remote`, `deploy`, `secret` y creación de recursos); Claude nunca ve los valores secretos.

Regla general: **nunca pegues en el chat** contraseñas, contraseñas de aplicación, códigos de 2FA, tokens de API de Cloudflare, claves S3 (`R2_*`), `JWT_SECRET`, el contenido de `.dev.vars` o `.env`, ni capturas donde se vea alguno. Los IDs públicos (ID de cliente Web de Google, ID de cuenta) se pueden dar cuando se pidan, pero no se escriben en archivos del repositorio.

## Paso 1. Cuenta de Gmail dedicada, verificación en dos pasos y contraseña de aplicación

- **Quién:** Luis (consola web).
- **Qué hace y por qué:** el Worker envía los códigos de verificación y de recuperación por Gmail SMTP; una cuenta dedicada aísla la contraseña de aplicación y el límite diario. Las contraseñas de aplicación se revocan si cambias la contraseña de la cuenta.
- **Enlaces:** crear la cuenta https://accounts.google.com/signup ; seguridad y verificación en dos pasos https://myaccount.google.com/security ; contraseñas de aplicación https://myaccount.google.com/apppasswords
- **Qué hacer:** crear la cuenta, activar la verificación en dos pasos, crear una contraseña de aplicación con el nombre «MiCriadero» y guardar los 16 caracteres en tu gestor de contraseñas.
- **Captura:** la lista de contraseñas de aplicación sin mostrar el valor (solo el nombre «MiCriadero»).
- **Verifica Claude:** nada todavía; se comprobará en el paso 4 (el registro de prueba es opcional y lo aprueba Luis).
- **No pegar:** la contraseña de la cuenta, la de aplicación ni códigos de 2FA. La dirección de la cuenta tampoco se escribe en documentos del repositorio.
- **Rotación si se revoca:** generar otra contraseña de aplicación, `wrangler secret put SMTP_PASSWORD --env production` (la tecleas tú) y comprobar con un registro o una recuperación de contraseña (puede ir a spam).

## Paso 2. Proyecto nuevo de Google Cloud y pantalla de consentimiento

- **Quién:** Luis.
- **Qué hace y por qué:** separa el inicio de sesión con Google de producción del de pruebas.
- **Enlace:** https://console.cloud.google.com/projectcreate ; consentimiento: https://console.cloud.google.com/apis/credentials/consent
- **Qué hacer:** crear el proyecto (nombre sin «prueba»; será `<PROYECTO-GCLOUD-PROD>`); pantalla de consentimiento tipo **Externo**; nombre MiCriadero; correo de soporte; enlace a la política de privacidad de GitHub Pages; ámbitos solo `openid`, `email` y `profile`; **sin logo**. Déjala «En pruebas» (sin publicar) hasta tener el cliente Android con la SHA-1 de Play, tras el primer AAB; se publica en el paso 6.
- **Captura:** pantalla de consentimiento con los ámbitos y sin logo.
- **Verifica Claude:** nada por CLI.
- **No pegar:** nada secreto aquí; no usar el proyecto de pruebas.

## Paso 3. Cliente OAuth Web de producción

- **Quién:** Luis.
- **Qué hace y por qué:** su ID va en `GOOGLE_CLIENT_IDS` (Worker) y en `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (EAS).
- **Enlace:** https://console.cloud.google.com/apis/credentials (en `<PROYECTO-GCLOUD-PROD>`).
- **Qué hacer:** Crear credenciales > ID de cliente de OAuth > Aplicación web; sin orígenes ni redirecciones. Copiar el ID (`<ID-CLIENTE-WEB-PROD>.apps.googleusercontent.com`) y dárselo a Claude (es público).
- **Captura:** no hace falta; pasa el ID por el chat. No descargues ni pegues el «secreto del cliente».
- **Verifica Claude:** que el ID es distinto del de `env.test` y lo pone en `env.production`. El test de configuración actual **no** compara este ID con el de `env.test` (mejora pendiente); lo comprueba Claude a mano.
- **No pegar:** el secreto del cliente (no se usa).

## Paso 4. Cloudflare: recursos, tokens y secretos

- **Quién:** Luis crea recursos, tokens y secretos; Claude (con aprobación) prepara `env.production` y ejecuta comandos de comprobación, migraciones y primer despliegue.
- **Qué hace y por qué:** crea la base D1 y el bucket R2 de producción, aplica migraciones, despliega el Worker y, solo después, carga sus secretos.
- **Orden:** 4a recursos (con orden expresa) → 4b migraciones → 4c primer despliegue → 4d token S3 de R2 → 4e secretos → 4f token de API de Cloudflare (para GitHub Actions, más adelante).
- **Enlaces:** panel https://dash.cloudflare.com/ ; R2 https://dash.cloudflare.com/?to=/:account/r2 ; tokens de API https://dash.cloudflare.com/profile/api-tokens
- **Estado 2026-12-26:** 4a, 4b y 4c HECHOS; `JWT_SECRET` cargado (por stdin; antes hubo que desplegar porque `secret put` exige que el Worker exista). Comprobado: `health` 200, el registro responde 500 `CONFIGURATION_ERROR` (correo sin configurar; falla cerrado), sin ruta de pruebas ni bypass, endpoints sin token 401. 4d y 4e HECHOS: los siete secretos están cargados y la verificación de extremo a extremo en producción se hizo el 2026-12-26 (cuenta de prueba creada y borrada; ver `documents/estado-actual.md`). Queda 4f. `SMTP_USER` y `EMAIL_FROM` van como secretos para no publicar el correo. La dirección del Worker es `https://criadero-kikirikis-api-prod.<subdominio>.workers.dev`.
- **4a. Recursos (HECHO 2026-12-26).** Bucket R2 `micriadero-fotos-prod` (privado, sin dominio público ni `r2.dev`; **comprueba si te pide método de pago**: no confirmado). D1: `npx wrangler d1 create criadero-kikirikis-prod` (comando remoto: Luis o Claude Code con aprobación individual) y dar a Claude `<ID-BASE-PROD>` y `<ID-CUENTA>` (el ID de cuenta no es secreto, pero no va a archivos del repositorio). Claude pone `<ID-BASE-PROD>` en `env.production`.
- **4b. Migraciones (HECHO 2026-12-26: 15 filas, 28 tablas, 0 usuarios).** `npx wrangler d1 migrations apply criadero-kikirikis-prod --remote --env production` (0001 a 0015; cada `--remote` con tu aprobación individual).
- **4c. Primer despliegue (HECHO 2026-12-26).** A mano desde `trabajo/migracion-nube`, sin fusionar a `main` (Claude lo prepara; `wrangler deploy --env production` con tu aprobación individual). Esto crea el Worker `criadero-kikirikis-api-prod`; no lo crees vacío desde el panel. Aún sin secretos, el Worker no estará operativo hasta 4e.
- **4d. Token S3 de R2 (HECHO 2026-12-26).** R2 > Manage API tokens > crear token **Object Read only**, limitado al bucket `micriadero-fotos-prod`. Anota el ID de acceso y la clave secreta (se muestran una vez).
- **4e. Secretos del Worker (siete), después del primer despliegue (HECHO 2026-12-26: los siete cargados; funcionamiento comprobado de extremo a extremo, salvo que el permiso de solo lectura del token de R2 no se probó con una escritura firmada).** `JWT_SECRET` (aleatorio nuevo de al menos 32 caracteres, distinto del de pruebas), `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`. Cárgalos con `wrangler secret put` en tu terminal, sin imprimirlos, leyendo de la entrada estándar; por ejemplo, `npx wrangler secret put SMTP_PASSWORD --env production` y pegar el valor cuando lo pida (queda oculto), o desde un archivo temporal fuera del repositorio con `Get-Content <archivo-fuera-del-repo> | npx wrangler secret put <NOMBRE> --env production` y borrando el archivo después; el valor no debe quedar en el historial del terminal (no lo escribas en la línea de comandos). No uses `echo valor | ...` (queda en el historial del shell).
- **Vía alternativa si tu DNS falla (error de conexión a la API de Cloudflare):** panel web de Cloudflare > Workers & Pages > el Worker `criadero-kikirikis-api-prod` (ya creado por el primer despliegue) > Settings > Variables and Secrets > Add > tipo **Secret**.
- **4f. Token de API de Cloudflare (para GitHub Actions, más adelante).** Plantilla «Edit Cloudflare Workers», limitado a tu cuenta, sin zonas, con caducidad. Se guarda como secreto `CLOUDFLARE_API_TOKEN` del Environment de GitHub (paso posterior al primer despliegue), nunca en el chat.
- **Captura:** lista de nombres de secretos del Worker (sin valores) y el nombre del bucket.
- **Verifica Claude:** `wrangler secret list --env production` (solo nombres; deben estar los siete y no `VERIFICATION_BYPASS_SECRET` ni `RESEND_API_KEY`); `wrangler d1 execute ... --remote --command "SELECT name FROM d1_migrations ORDER BY id"` (15 filas); `GET <URL-WORKER-PROD>/api/v1/health`; opcionalmente, un registro de prueba que envíe el correo de verificación (revisar spam). Ese registro en producción es opcional, lo aprueba Luis y consume los límites `register_ip` y `send_global`; la spec (2.3) lo desaconseja, así que por defecto se omite y basta con `health` y las comprobaciones anteriores.
- **No pegar:** token de API, ID de acceso y clave secreta de R2, `JWT_SECRET`, contraseña de aplicación, capturas con el valor visible.

## Paso 5. Variables de EAS

- **Estado (2026-12-26): HECHO.** Las dos variables existen en el entorno production (plaintext) y `eas.json` lleva `"environment": "production"` y `app-bundle` (cambio local sin commit). Con eas-cli 25.3.0 `env:create` funcionó (deprecado).
- **Quién:** Luis lanza o aprueba; Claude puede ejecutar `eas` con aprobación.
- **Qué hace y por qué:** el build de producción necesita la URL del Worker y el ID Web sin escribirlos en archivos del repositorio. Son públicas en el binario (visibilidad `plaintext`).
- **Enlace:** https://expo.dev/ (proyecto > Environment variables).
- **Qué hacer:** `eas env:set --name EXPO_PUBLIC_API_URL --value <URL-WORKER-PROD> --environment production --visibility plaintext` y lo mismo con `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (ID web). En la eas-cli local solo figuran `env:set` y `env:list`; no uses `env:create`. Además, `eas.json` necesita `"environment": "production"` en el perfil `production` (cambio que requiere orden expresa; Claude lo propone al orquestador).
- **Captura:** salida de `eas env:list --environment production`.
- **Verifica Claude:** `eas env:list --environment production`: URL sin barra final, ninguna URL ni ID de pruebas.
- **No pegar:** nada secreto; no escribas estos valores en `eas.json` ni en `.env` del repositorio.

## Paso 6. Primer AAB, Play Console, SHA-1 y cliente OAuth Android

- **Quién:** Luis (Play Console y Google Cloud); Claude puede lanzar `eas build` con aprobación.
- **Qué hace y por qué:** Play firma la app con su clave; Google solo acepta el inicio de sesión si el cliente Android lleva esa huella.
- **Enlaces:** https://play.google.com/console/ ; https://console.cloud.google.com/apis/credentials ; consentimiento https://console.cloud.google.com/apis/credentials/consent
- **Qué hacer:** (a) `eas build --platform android --profile production` y subir el AAB a la pista de prueba interna (Play App Signing activo). (b) Copiar el SHA-1 de Play Console > Integridad de la app > Firma de apps > Certificado de clave de firma de la app (ruta indicada por Luis, comprobar en consola; fuente: support.google.com/googleplay/android-developer/answer/9842756). (c) En `<PROYECTO-GCLOUD-PROD>`, crear ID de cliente OAuth tipo **Android** con paquete `com.luiscaizasoria.micriadero` y ese SHA-1. (d) Publicar la pantalla de consentimiento («En producción»), ya con el cliente Android creado; si la consola exige verificación de marca, avisa a Claude (sin confirmar).
- **Captura:** versión subida en la pista interna; el SHA-1 (es público) y el cliente Android creado.
- **Verifica Claude:** `eas build:list` (estado y perfil); búsqueda en el bundle del AAB de la URL y el ID de pruebas (0 coincidencias); la prueba de «Continuar con Google» la haces tú en el teléfono (`DEVELOPER_ERROR` 10 = huella o paquete mal).
- **No pegar:** claves de firma, archivos `.jks`, contraseñas del keystore, cuenta de servicio de Play.

## Paso 7. Ficha de la tienda

- **Quién:** Luis.
- **Qué hace y por qué:** completa la presencia en Play antes de la prueba cerrada (12 testers, 14 días).
- **Enlace:** https://play.google.com/console/ > la app > Presencia en Google Play.
- **Qué hacer:** copiar los textos de `documents/publicacion/play-console-borradores.md` (seguridad de los datos, IARC, declaraciones, ficha ES/EN) y las direcciones de privacidad y eliminar cuenta de GitHub Pages. Aportas el icono 512x512, el gráfico de funciones 1024x500 y las capturas.
- **Captura:** vista previa de la ficha y estado de las declaraciones.
- **Verifica Claude:** que los textos coinciden con la política y el comportamiento real (fotos, eliminar cuenta, correo).
- **No pegar:** datos de pago ni de la cuenta de desarrollador.

## Resumen

1. Gmail dedicada, 2FA y contraseña de aplicación (Luis).
2. Proyecto de Google Cloud y consentimiento externo, sin logo (Luis).
3. Cliente OAuth Web de producción; Claude lo pone en `env.production` (Luis, Claude).
4. Bucket y D1, migraciones y primer despliegue a mano (HECHOS 2026-12-26); token S3 y los siete secretos (HECHOS 2026-12-26; verificación de extremo a extremo hecha).
5. Variables `EXPO_PUBLIC_*` en EAS con `eas env:set` y `"environment": "production"` (Luis o Claude con aprobación).
6. Primer AAB a la pista interna, SHA-1, cliente Android y publicar el consentimiento (Luis; Claude lanza `eas build`).
7. Ficha de la tienda con los borradores y los gráficos de Luis (Luis).

Sin confirmar: método de pago al crear el bucket R2; publicación de Google sin verificación de marca; ruta exacta del menú de Play para el SHA-1; herencia de secretos en `versions upload`; `workers_dev` y `preview_urls` con `--env production`.

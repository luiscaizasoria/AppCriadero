# Ambiente de producción (diseño)

Estado: **borrador** (diseño, nada creado ni desplegado) (2026-12-25). Cubre las tareas 7 (Google de producción), 8 (ambientes y despliegue) y 9 (EAS de producción y AAB). Basado en `api/wrangler.jsonc`, `api/migrations/0001`–`0015`, `api/src`, `api/test/config.verificacion-produccion.test.ts`, `eas.json`, `app.json`, `src/config/dataSource.js`, `src/api/google*.js` y, como modelo, los workflows locales de CuidaTuBilletera (`ci.yml`, `deploy.yml`, `docs/006-DESPLIEGUE.md`; no se leyeron sus scripts `scripts/*.js`).

Repositorio público: este documento solo usa marcadores (`<ID-CUENTA>`, `<URL-WORKER-PROD>`, `<ID-BASE-PROD>`, `<ID-CLIENTE-WEB-PROD>`).

Decisiones ya tomadas (no se vuelven a preguntar): todo gratis (Workers Free, sin dominio, URL `workers.dev`); Google de producción en un proyecto de Google Cloud nuevo (el actual queda para desarrollo y pruebas); cliente solo en modo nube; Gmail SMTP con verificación obligatoria; sin cambios en política de fotos, tope por hora ni eliminación de cuenta; nunca tocar `criadero-kikirikis-dev`, el nivel superior de `wrangler.jsonc` ni `env.test`.

## 1. Recursos de Cloudflare y `env.production`

| Recurso | Nombre propuesto | Quién | Notas |
|---|---|---|---|
| Worker | `criadero-kikirikis-api-prod` | Se crea con el primer despliegue | URL `https://criadero-kikirikis-api-prod.<SUBDOMINIO>.workers.dev` (`<URL-WORKER-PROD>`) |
| D1 | `criadero-kikirikis-prod` | Luis (o Claude Code con orden expresa `--remote`) | Vacía; id `<ID-BASE-PROD>` |
| R2 | `micriadero-fotos-prod` | Luis | Privado, sin dominio público ni `r2.dev` |

Reglas de `wrangler` que condicionan el diseño (comprobado en el archivo real): el bloque `env.test` repite `name`, `d1_databases` y `r2_buckets`; el nivel superior solo tiene la D1 de desarrollo y ninguna `vars`. Por tanto `env.production` debe declarar **todo** (nombre, D1, R2, vars) y no hereda nada fiable. Cualquier comando con `--env production`; sin `--env` actúa sobre desarrollo.

Fragmento propuesto (se añade dentro de `"env"`, junto a `"test"`):

```jsonc
"production": {
  "name": "criadero-kikirikis-api-prod",
  "r2_buckets": [{ "binding": "FOTOS", "bucket_name": "micriadero-fotos-prod" }],
  "vars": {
    "EMAIL_PROVIDER": "gmail-smtp",
    "EMAIL_FROM_NAME": "MiCriadero",
    "EMAIL_VERIFICATION_REQUIRED": "true",
    "FOTOS_MAX_BYTES": "1048576",
    "FOTOS_CUOTA_CRIADERO_BYTES": "104857600",
    "FOTOS_SUBIDAS_POR_HORA": "60",
    "FOTOS_ALMACEN_GLOBAL_BYTES": "10000000000",
    "FOTOS_FRENO_PORCENTAJE": "80",
    "FOTOS_SUBIDAS_POR_MES": "900000",
    "FOTOS_ENLACES_POR_TANDA": "20",
    "FOTOS_ENLACE_SEGUNDOS": "600",
    "R2_BUCKET_NAME": "micriadero-fotos-prod",
    "GOOGLE_CLIENT_IDS": "<ID-CLIENTE-WEB-PROD>.apps.googleusercontent.com"
  },
  "d1_databases": [
    { "binding": "DB", "database_name": "criadero-kikirikis-prod",
      "database_id": "<ID-BASE-PROD>", "migrations_dir": "migrations" }
  ]
}
```

Variables que **no deben existir** en producción: `VERIFICATION_BYPASS_SECRET` (ver sección 2), `RESEND_API_KEY` (el código solo la usa si `EMAIL_PROVIDER` no es `gmail-smtp`), `FOTOS_SUBIDAS_POR_HORA_CRIADERO_NUEVO` (no está en `env.test`; vale 120 por defecto, igual que en pruebas), cualquier ID de cliente del proyecto de pruebas y los nombres de la D1 o el bucket de pruebas o desarrollo.

Dudas técnicas (verificar en la documentación vigente de Cloudflare): si el Worker queda con URL `workers.dev` activa por defecto al usar `--env`, y si conviene fijar `workers_dev: true` y `preview_urls: false` como hace CuidaTuBilletera (su `006` lo declara; aquí no se comprobó).

## 2. Secretos y variables de producción

Nombres exactos leídos de `api/src/app.ts`, `auth.routes.ts`, `auth.factory.ts`, `fotos.types.ts` y `fotos.factory.ts`. Los secretos se cargan con `wrangler secret put <NOMBRE> --env production` (comando remoto: solo con aprobación individual; el valor lo teclea Luis, Claude Code nunca lo ve).

| Nombre | Tipo | Qué es | Quién lo genera / de dónde sale | Quién lo carga |
|---|---|---|---|---|
| `JWT_SECRET` | Secreto | Clave HS256 de los JWT propios | Aleatorio nuevo, **distinto del de pruebas** (p. ej. 64 bytes aleatorios en base64). El código solo exige que exista (`CONFIGURATION_ERROR` si falta); no comprueba longitud, aunque `.claude/rules/secretos.md` pide mínimo 32 | Luis |
| `SMTP_USER` | Secreto | Cuenta Gmail remitente | La cuenta de Luis (o una cuenta Gmail dedicada, ver sección 9) | Luis |
| `SMTP_PASSWORD` | Secreto | Contraseña de aplicación de Gmail (16 caracteres) | Google Account > Seguridad > Verificación en dos pasos > Contraseñas de aplicaciones | Luis |
| `EMAIL_FROM` | Secreto | Dirección remitente (el código la trata como secreto) | La misma dirección Gmail | Luis |
| `R2_ACCOUNT_ID` | Secreto | `<ID-CUENTA>` para el host `<ID-CUENTA>.r2.cloudflarestorage.com` | Panel de Cloudflare (no está en `env.test.vars`, por lo que en pruebas también es secreto) | Luis |
| `R2_ACCESS_KEY_ID` | Secreto | Clave S3 de R2 (32 hexadecimales) | Token de API de R2 nuevo, ver abajo | Luis |
| `R2_SECRET_ACCESS_KEY` | Secreto | Secreto S3 de R2 | Mismo token, se muestra una sola vez | Luis |
| `EMAIL_PROVIDER` | Variable | `gmail-smtp` | En `wrangler.jsonc` | Claude Code |
| `EMAIL_FROM_NAME` | Variable | `MiCriadero` (valor por defecto del código) | En `wrangler.jsonc` | Claude Code |
| `EMAIL_VERIFICATION_REQUIRED` | Variable | Debe ser exactamente `"true"` (cualquier otro valor la apaga) | En `wrangler.jsonc`; vigilada por prueba | Claude Code |
| `GOOGLE_CLIENT_IDS` | Variable | ID del cliente **Web** del proyecto nuevo (el código no valida `azp`; basta el Web como `aud`) | Google Cloud, sección 6. Es público, pero se mantiene fuera de los documentos con marcador | Claude Code (valor lo da Luis) |
| `FOTOS_*` (9) y `R2_BUCKET_NAME` | Variables | Topes de fotos, iguales a los de pruebas (máx. 1 MiB, cuota 100 MiB por criadero, 60 subidas/hora, 10 GB globales, freno 80 %, 900000 subidas/mes, 20 enlaces por tanda, 600 s) | En `wrangler.jsonc` | Claude Code |
| Binding `FOTOS` | R2 | Subida y borrado de objetos y borrado de cuenta (`put`, `delete`, `list`) | En `wrangler.jsonc` | Claude Code |
| Binding `DB` | D1 | Base de producción | En `wrangler.jsonc` | Claude Code |

Token de R2 (credenciales S3): `fotos.firma.ts` firma solo `GET` por SigV4 (`GET\n...UNSIGNED-PAYLOAD`) y `FotosConfig` lo documenta como «solo para firmar enlaces de lectura». Las escrituras y borrados usan el binding `FOTOS`, no el token. Por tanto el token puede ser **«Object Read only», limitado al bucket `micriadero-fotos-prod`**, con caducidad si el panel lo permite. No reutilizar el de pruebas.

### Funcionalidad solo de pruebas: `VERIFICATION_BYPASS_SECRET`

Confirmado con grep (`auth.routes.ts`, líneas 41–42, 87–100, 270; `app.ts` línea 29): si la variable existe, las cabeceras `X-Verification-Bypass` (cuenta verificada sin código) y `X-Verification-Test-Code` (devuelve el código) funcionan; con la variable ausente o vacía no existe ningún bypass. Es el riesgo de toma de cuenta más serio de producción. Otras variables solo de pruebas no se encontraron (`FOTOS_*` y topes existen en ambos, solo cambian valores).

Comprobaciones propuestas (a cargo de `implementador-api`, no hechas):

1. Ampliar `api/test/config.verificacion-produccion.test.ts` (hoy solo exige `EMAIL_VERIFICATION_REQUIRED === "true"` si existe `env.production`; el propio archivo pide ampliarlo) para exigir en `env.production`: `vars` sin `VERIFICATION_BYPASS_SECRET` ni `RESEND_API_KEY`; `EMAIL_PROVIDER === "gmail-smtp"`; `name` distinto de los de dev y test; `database_id` y `database_name` distintos de dev y test; `bucket_name` y `R2_BUCKET_NAME` iguales entre sí y distintos del de pruebas; `GOOGLE_CLIENT_IDS` distinto del de `env.test`; binding `FOTOS` presente; ningún marcador `<...>` sin sustituir (modo estricto en el workflow).
2. En el workflow, tras preparar la versión, leer sus bindings con `wrangler versions view --json` (solo nombres y tipos) y fallar si aparece `VERIFICATION_BYPASS_SECRET` o falta alguno de los secretos de la tabla (modelo: `verificar-version-prod.js` de CuidaTuBilletera).
3. Sonda HTTP posterior a la activación: `POST /api/v1/auth/register` con `X-Verification-Bypass` inventada no debe devolver cuenta verificada. Como registrar escribe en D1 y consume el límite `register_ip`, se recomienda mejor limitarse a las comprobaciones 1 y 2 y a `GET /api/v1/health`.

## 3. Migraciones en la D1 vacía

Archivos reales: `0001_core_schema`, `0002_seed_catalogos`, `0003_onboarding_schema`, `0004_seed_onboarding_catalogs`, `0005_jaulas`, `0006_aves`, `0007_cuidados_jaula`, `0008_salud`, `0009_huevos`, `0010_bajas`, `0011_finanzas_historial`, `0012_verificacion_cuenta`, `0013_email_verified_via`, `0014_recuperacion_contrasena`, `0015_fotos`. No hay `0016` y no hace falta crearla para producción; no se editan migraciones aplicadas.

1. Luis (o Claude Code con orden expresa) crea la D1: `npx wrangler d1 create criadero-kikirikis-prod`; anotar `<ID-BASE-PROD>` y ponerlo en `wrangler.jsonc`.
2. Copia previa: con la base vacía es un punto de control. Anotar el marcador de Time Travel (`wrangler d1 time-travel info criadero-kikirikis-prod --env production`) y, antes de cada migración futura, `wrangler d1 export criadero-kikirikis-prod --remote --output <archivo-fuera-del-repo>`.
3. Aplicar en orden, una sola vez: `npx wrangler d1 migrations apply criadero-kikirikis-prod --remote --env production` (cada `--remote` con aprobación individual). Se aplican `0001` a `0015` sin saltar `0003`/`0004` (esquema y semillas heredados que el código aún referencia).
4. Verificar: `wrangler d1 execute criadero-kikirikis-prod --remote --command "SELECT name FROM d1_migrations ORDER BY id"` debe listar 15 filas; `SELECT name FROM sqlite_master WHERE type='table'` debe incluir al menos `users`, `criaderos`, `catalogos`, `rate_limits`, `fotos` y `password_reset_codes`; las semillas de catálogo (`0002`, `0004`) deben estar presentes. No se siembran datos de usuario.
5. Rollback: antes de abrir la app a usuarios, la vía más segura es borrar y recrear la D1 vacía (sin datos que perder). Con datos, restaurar con Time Travel (`wrangler d1 time-travel restore ... --timestamp` o `--bookmark`) o reimportar el export. Una migración posterior con error se corrige con una migración nueva `NNNN`, no editando la anterior. Retención de Time Travel en Workers Free: verificar en la documentación vigente.

## 4. Despliegue con GitHub Actions (solo diseño)

Hoy este repositorio **no tiene `.github/`** (comprobado). CuidaTuBilletera sí tiene `ci.yml`, `deploy.yml`, `pages.yml`.

| Se reutiliza de CuidaTuBilletera | Cambia en MiCriadero |
|---|---|
| `deploy.yml` en dos fases por `workflow_dispatch` (preparar sin tráfico con `wrangler versions upload`; activar con `wrangler versions deploy <ID>@100`), nunca `wrangler deploy` | `--env production` en lugar de `--env prod`; el dry-run comprueba `env.DB (criadero-kikirikis-prod)` y falla si aparece `criadero-kikirikis-dev` o `-test` |
| Solo desde `main`, comprobación de SHA vigente, `concurrency` sin cancelar, acciones fijadas por SHA, sin `wrangler-action` | Requiere fusionar antes a `main` (decisión de Luis; hoy la rama de trabajo es `trabajo/migracion-nube`) |
| Entornos GitHub `production` (preparar) y `production-activate` (activar) con revisores requeridos y solo `main`; paso guardia que aborta si faltan | Idem; Luis es el único revisor (aprobación = pausa, no control independiente) |
| `CLOUDFLARE_API_TOKEN` como secreto del Environment y `CLOUDFLARE_ACCOUNT_ID` como variable (`<ID-CUENTA>`) declarados solo en los pasos que llaman a Cloudflare, nunca imprimidos | Idem |
| Verificación de la versión: bindings exactos y ausencia de marcadores | Bindings esperados: `DB`, `FOTOS`, `JWT_SECRET`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` más las variables; **ausentes** `VERIFICATION_BYPASS_SECRET` y `RESEND_API_KEY` |
| Prueba HTTP final con `WORKER_URL` | Cuerpo real de `GET /api/v1/health`: `{"status":"ok","service":"criadero-kikirikis-api"}` (el modelo espera `{"status":"ok"}` y rutas sin `/api/v1`; no hay `/me` ni sonda de Google validada aquí, ver duda) |
| `ci.yml`: lint, typecheck, pruebas | Aquí: en `api/`, `npm ci --ignore-scripts`, `npm run typecheck`, `npm test -- --run`, `npm run test:integration`; los scripts `verificar-config-wrangler.js` y `verificar-version-prod.js` habría que adaptarlos (no leídos) |
| Migraciones fuera del workflow, a mano por el propietario con copia previa | Igual |

Secretos: los de la aplicación (sección 2) viven **solo en Cloudflare** (`wrangler secret put`), no en GitHub; `versions upload` hereda los secretos de la versión activa (documentado por el modelo; verificar en la documentación vigente para el primer despliegue, que el modelo hizo a mano). En GitHub solo hay `CLOUDFLARE_API_TOKEN` (secreto del Environment) y `CLOUDFLARE_ACCOUNT_ID` y `WORKER_URL` (variables). No imprimir: pasar valores por `env:` del paso, no interpolar entradas en `run:`, no usar `set -x` ni `cat` de archivos de configuración con valores, y no volcar la salida de `wrangler secret`.

Imprescindible para Luis: crear el token de API de Cloudflare con permisos mínimos (plantilla «Edit Cloudflare Workers»; añadir D1 solo si migra desde el workflow, que no es el caso; limitado a la cuenta, sin zonas, con caducidad), crear los dos Environments con revisores y rama `main`, y cargar los secretos y variables de GitHub. El token no se puede limitar a un solo Worker (según el modelo).

## 5. Cliente (EAS, perfil `production`)

Variables `EXPO_PUBLIC_*` que lee el código (grep en `src/` y `App.js`):

| Variable | Dónde se lee | Valor en producción |
|---|---|---|
| `EXPO_PUBLIC_DATA_SOURCE` | `src/config/dataSource.js:14` | `api`, ya fijada en `eas.json` líneas 17–19 |
| `EXPO_PUBLIC_API_URL` | `src/config/dataSource.js:24`; error en `src/api/apiClient.js:56` | `<URL-WORKER-PROD>` (sin barra final); **falta**, no está en `eas.json` |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | `src/api/googleAuth.js:86–87` y `googleReautenticacion.js:41–42` | `<ID-CLIENTE-WEB-PROD>.apps.googleusercontent.com`; **falta** |

Cómo crearlas sin guardarlas en archivos (variables `EXPO_PUBLIC_*` son públicas en el binario; no son secretos): `eas env:create --environment production --name EXPO_PUBLIC_API_URL --value <URL-WORKER-PROD> --visibility plaintext` (y lo mismo para el ID web). Luis las crea o aprueba el comando; verificar flags exactas en la documentación vigente de EAS (`eas env:create --help`). Comprobar con `eas env:list --environment production`. El perfil `production` de `eas.json` no declara `"environment"` (solo `development` lo hace): confirmar en la documentación vigente que el perfil usa el entorno `production` por defecto o añadir `"environment": "production"` (cambio de configuración, requiere orden).

Comprobar que el AAB no lleve valores de pruebas: (1) `eas env:list --environment production` no contiene ninguna URL de Workers de pruebas ni el ID de cliente del proyecto `<PROYECTO-GCLOUD-PRUEBAS>`; (2) tras el build, descargar el AAB y buscar en el bundle de JavaScript (`index.android.bundle`, extraído con `bundletool` o descomprimiendo) la cadena `-test.` de la URL de pruebas y el ID de cliente de pruebas; debe haber 0 coincidencias; (3) el perfil `development` y `.env` locales no se usan en `eas build`.

Cambios de código o configuración que dependen de producción:

1. `eas.json:17–19`: añadir (o referenciar desde EAS) `EXPO_PUBLIC_API_URL` y el ID web; hoy solo está `DATA_SOURCE`.
2. `eas.json:22–24`: `submit.production` está vacío; Play exige además la cuenta de servicio o subida manual del primer AAB.
3. `app.json:5` (`version` 1.0.3) y `autoIncrement: true` con `appVersionSource: remote`: el `versionCode` lo gestiona EAS.
4. `app.json:12–15`: paquete `com.luiscaizasoria.micriadero` debe coincidir con el cliente Android de Google Cloud.
5. **No hay URL de Workers, ID de Google ni secretos escritos en `src/`** (grep de `workers.dev`, `googleusercontent`, `webClientId` limpio). El ID de cliente Web de pruebas ya estaba en el repositorio, en `api/wrangler.jsonc` (`env.test.GOOGLE_CLIENT_IDS`, línea 30); aquí no se repite. Las URLs de pruebas figuran solo como marcador en `pruebas/README.md:16`, `pruebas/datos/lib/entorno.mjs` y `pruebas/.entorno.local.example` (solo pruebas; no entran en el AAB).
6. `app.json` no tiene plugin de Google ni `google-services.json` (decisión vigente: autolinking sin plugin).
7. `expo-image-manipulator` figura en `package.json` línea 19; comprobar que el build nativo lo incluya (sin él una foto grande no se guarda; ver `fotos-r2.md`).

## 6. Google Cloud (proyecto nuevo y separado)

Consola: https://console.cloud.google.com/

1. Crear un proyecto nuevo (nombre sin «prueba»; `<PROYECTO-GCLOUD-PRUEBAS>` no se toca).
2. API y servicios > Pantalla de consentimiento de OAuth: tipo Externo; nombre de app MiCriadero; correo de soporte; enlace a la política de privacidad (GitHub Pages) y dominios autorizados si la consola los pide; ámbitos solo `openid`, `email`, `profile` (no sensibles, no requieren verificación); **sin logo** (el logo dispara la verificación de marca).
3. Publicar la app (pasar de «Pruebas» a «En producción»). Con esos ámbitos no se exige verificación; si la consola la pidiera, verificar en la documentación vigente.
4. Credenciales > Crear ID de cliente OAuth tipo **Aplicación web** (sin orígenes ni redirecciones necesarios para `GoogleSignin`). Su ID es `<ID-CLIENTE-WEB-PROD>`: va en `GOOGLE_CLIENT_IDS` (Worker) y en `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (EAS). Esto ya se puede hacer **antes de Play**.
5. Credenciales > ID de cliente OAuth tipo **Android**: paquete `com.luiscaizasoria.micriadero` y **SHA-1 de la clave de firma de Play** (Play Console > Prueba y lanzamiento > Integridad de la aplicación > Firma de apps, «Certificado de clave de firma de la app»). Esa huella solo existe cuando se sube el primer AAB con Play App Signing activo. Si se prueba también con un APK interno firmado por EAS, registrar además su SHA-1 (`eas credentials`). El ID Android no va en el servidor ni en el cliente: solo asocia paquete y huella (un `DEVELOPER_ERROR` 10 indica huella o paquete mal registrados).
6. Se prepara antes de Play: proyecto, consentimiento, publicación, cliente Web. Espera a Play: cliente Android (SHA-1) y la prueba real de «Continuar con Google» en el build de Play.

## 7. Orden global y pasos manuales de Luis

Orden recomendado: (A) Google, parte previa a Play → (B) Cloudflare recursos y configuración → (C) migraciones → (D) secretos → (E) workflow y primer despliegue → (F) EAS y AAB → (G) Play interno → (H) cliente Android de Google con la SHA-1 → (I) prueba en teléfono y prueba cerrada.

| N.º | Paso | Quién | Dónde |
|---|---|---|---|
| 1 | Crear proyecto de Google Cloud, consentimiento, publicar y cliente Web | Luis | https://console.cloud.google.com/ |
| 2 | Crear D1 `criadero-kikirikis-prod` y bucket R2 `micriadero-fotos-prod`; apuntar `<ID-BASE-PROD>` y `<ID-CUENTA>` | Luis (o Claude Code con aprobación del comando) | https://dash.cloudflare.com/ |
| 3 | Añadir `env.production` a `wrangler.jsonc`, ampliar `config.verificacion-produccion.test.ts`, adaptar scripts y redactar los workflows | Claude Code | repositorio |
| 4 | Token de API de R2 «Object Read only» limitado al bucket de producción; anotar clave y secreto | Luis | https://dash.cloudflare.com/ > R2 > Manage API tokens |
| 5 | Contraseña de aplicación de Gmail | Luis | https://myaccount.google.com/apppasswords |
| 6 | `wrangler secret put` de los 7 secretos con `--env production` | Luis | su terminal |
| 7 | Aplicar migraciones `0001`–`0015` a la D1 de producción y verificar | Luis (comandos `--remote` aprobados uno a uno) | terminal |
| 8 | Token de API de Cloudflare con permisos mínimos | Luis | https://dash.cloudflare.com/profile/api-tokens |
| 9 | Crear Environments `production` y `production-activate` y cargar secreto y variables | Luis | GitHub > Settings > Environments |
| 10 | Fusionar a `main` (decisión de Luis) y ejecutar «Deploy API» fases preparar y activar | Luis (aprueba), Claude Code (prepara) | GitHub > Actions |
| 11 | Crear variables de EAS de producción y lanzar `eas build --platform android --profile production` | Luis (lanza o aprueba) | https://expo.dev/ |
| 12 | Subir el primer AAB, activar Play App Signing y copiar la SHA-1 | Luis | https://play.google.com/console/ |
| 13 | Crear el cliente Android con esa SHA-1 | Luis | https://console.cloud.google.com/ |
| 14 | Probar en teléfono (registro con correo, Google, fotos, eliminar cuenta) y lanzar la prueba cerrada | Luis | Play Console |

Imprescindibles para Luis: 1, 4, 5, 6, 8, 9, 12, 13 (cuentas y secretos). El resto lo puede preparar Claude Code.

## 8. Riesgos y límites gratuitos

| Riesgo o límite | Dato | Estado |
|---|---|---|
| CPU Workers Free | 10 ms por petición | Riesgo aceptado ya conocido: registro (24 ms) y login (15 ms) lo superan en pruebas; reset y borrado sin medir. Verificar en la documentación vigente si el límite sigue en 10 ms y qué ocurre al superarlo |
| Peticiones Workers Free | 100 000 por día | Verificar en la documentación vigente |
| D1 Free | Almacenamiento y lecturas/escrituras por día | Verificar en la documentación vigente |
| R2 Free | Almacenamiento (10 GB) y operaciones por mes; el código usa `FOTOS_ALMACEN_GLOBAL_BYTES=10000000000` con freno al 80 % y `FOTOS_SUBIDAS_POR_MES=900000` | Cifras de R2: verificar en la documentación vigente y confirmar si exige método de pago (pendiente ya anotado) |
| Gmail SMTP | `send_global`: 80 envíos al día (código, `verification.service.ts`); `send_email`: 5 por hora por correo; `resend_cooldown`: 1 por minuto; `register_ip`: 5 por hora; `send_ip`: 15 por hora; `verify_email`: 10 por 10 min; `verify_ip`: 40 por hora | Reales, leídos del código |
| Recuperación de contraseña | `reset_cooldown` 1/min, `reset_email_day` 10/día, `reset_global` 30/día, `reset_verify_email` 10/10 min, `reset_verify_ip` 40/h | Reales. Al emitir un código, `password-reset.service.ts:256-259` consulta `reset_global` (30/día) y `send_global` (el mismo contador de 80/día de verificación, `verification.service.ts:26`): el contador de 80 es **compartido** y el total diario de correos queda en 80 como máximo. Si se agota cualquiera de los dos, la recuperación no rechaza la petición: solo registra un error y no envía. El límite real de Gmail se verifica en la documentación vigente |
| Eliminación de cuenta | 5 intentos por 10 min por usuario | Real |
| Correos a spam | Sin dominio propio | La app avisa de revisar spam |

Alertas recomendadas (verificar en la documentación vigente si existen en el plan gratuito): notificación de uso de Workers y de facturación en Cloudflare (cuenta sin método de pago: se corta antes de cobrar), revisión semanal de `wrangler tail` filtrado a errores, y vigilar el contador `send_global` en D1 (`rate_limits`) antes de lanzar la prueba cerrada de 12 testers.

## 9. Decisiones que se necesitan de Luis

| N.º | Decisión | Alternativas | Recomendación |
|---|---|---|---|
| 1 | Nombre del entorno en `wrangler` | `production` (el test ya lo vigila) o `prod` (como CuidaTuBilletera) | `production`; si no, añadir el nombre a `ENTORNOS_PRODUCCION` |
| 2 | Cuenta Gmail remitente | La personal o una cuenta dedicada solo para MiCriadero | Dedicada: aísla la contraseña de aplicación y el límite diario |
| 3 | Cuándo fusionar a `main` | Antes de configurar el workflow o desplegar a mano la primera vez con `wrangler versions upload`/`deploy` desde la rama | Primer despliegue a mano (como hizo CuidaTuBilletera), luego workflow tras fusionar |
| 4 | Un solo revisor en Environments | Segundo revisor de confianza o solo Luis | Solo Luis hoy; sirve de pausa explícita |
| 5 | Apuntar `EXPO_PUBLIC_*` en `eas.json` o en variables de EAS | Escribir la URL en `eas.json` (queda en el repositorio público) o `eas env:create` | `eas env:create` (nada en archivos) |
| 6 | Añadir `"environment": "production"` al perfil de `eas.json` | Dejarlo como está si EAS lo aplica por defecto | Añadirlo tras confirmar en la documentación vigente |
| 7 | Respaldo de D1 de producción | Manual con `d1 export` antes de cada migración o programado | Manual al inicio; Time Travel como segunda red |
| 8 | Nombre del bucket | `micriadero-fotos-prod` o con sufijo aleatorio | `micriadero-fotos-prod` |

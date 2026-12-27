# Ambiente de producción (diseño)

Estado: **parcialmente ejecutado** (2026-12-26): hechos los recursos de Cloudflare (D1 y bucket R2), `env.production`, las migraciones `0001`–`0015`, el primer despliegue a mano (`--env production`) y los siete secretos, con verificación de extremo a extremo en producción (cuenta de prueba creada y borrada, 2026-12-26; ver `documents/estado-actual.md`); faltan Google, EAS, AAB y Play, y las 8 decisiones de la sección 9. Hasta el 2026-12-25 era solo diseño. Cubre las tareas 7 (Google de producción), 8 (ambientes y despliegue) y 9 (EAS de producción y AAB). Basado en `api/wrangler.jsonc`, `api/migrations/0001`–`0015`, `api/src`, `api/test/config.verificacion-produccion.test.ts`, `eas.json`, `app.json`, `src/config/dataSource.js`, `src/api/google*.js` y, como modelo, los workflows locales de CuidaTuBilletera (`ci.yml`, `deploy.yml`, `docs/006-DESPLIEGUE.md`; no se leyeron sus scripts `scripts/*.js`).

Repositorio público: este documento solo usa marcadores (`<ID-CUENTA>`, `<URL-WORKER-PROD>`, `<ID-BASE-PROD>`, `<ID-CLIENTE-WEB-PROD>`, `<PROYECTO-GCLOUD-PROD>`, `<PROYECTO-GCLOUD-PRUEBAS>`).

Decisiones ya tomadas (no se vuelven a preguntar): todo gratis (Workers Free, sin dominio, URL `workers.dev`); Google de producción en un proyecto de Google Cloud nuevo (el actual queda para desarrollo y pruebas) con ámbitos `openid`, `email` y `profile`, sin logo ni verificación de marca; cliente solo en modo nube; Gmail SMTP con verificación obligatoria; sin cambios en política de fotos, tope por hora ni eliminación de cuenta; nunca tocar `criadero-kikirikis-dev`, el nivel superior de `wrangler.jsonc` ni `env.test`.

Decisiones de Luis (2026-12-25, antes en la sección 9): entorno de wrangler `production`; Worker `criadero-kikirikis-api-prod`; bucket `micriadero-fotos-prod`; correos desde una cuenta de Gmail **dedicada** a la app; primer despliegue **a mano** desde la rama `trabajo/migracion-nube` (sin fusionar a `main` hasta que funcione) y GitHub Actions después; único revisor del Environment de GitHub: Luis; `EXPO_PUBLIC_*` en variables de EAS (visibilidad `plaintext`, sin archivos en el repositorio) y `"environment": "production"` en el perfil `production` de `eas.json`; respaldo de D1 manual con `wrangler d1 export` más Time Travel.

Estado de código (renglón, commit c34e32a, ya en el remoto; Worker de pruebas redesplegado con --env test el 2026-12-25 (/probar datos 149/149); producción creada el 2026-12-26, ver la actualización de esa fecha; en la rama; verificado leyendo los archivos el 2026-12-25): `JWT_SECRET` de al menos 32 caracteres, con fallo cerrado (`api/src/auth/jwt-secret.ts`, probado en `api/test/jwt-secret.test.ts`, que también comprueba que el bypass de verificación falla cerrado sin `VERIFICATION_BYPASS_SECRET`). `api/test/config.verificacion-produccion.test.ts` vigila que, si existe `env.production`, sus `vars` **no** declaren `VERIFICATION_BYPASS_SECRET`, `RESEND_API_KEY`, `JWT_SECRET`, `SMTP_PASSWORD`, `R2_SECRET_ACCESS_KEY` ni `R2_ACCESS_KEY_ID`, que `EMAIL_PROVIDER` no sea `simulado` y que `EMAIL_VERIFICATION_REQUIRED` sea `"true"`. No vigila nombres, ids de D1, bucket, binding `FOTOS` ni el ID de Google (ver sección 2). **Actualización 2026-12-26:** `env.production` ya existe en `wrangler.jsonc` (commit 72b7161, ya en el remoto) con `name` `criadero-kikirikis-api-prod`, `workers_dev` true, `preview_urls` false, bindings `DB` (D1 `criadero-kikirikis-prod`, id `b2b6f2cd-5d3e-4ff6-91d4-542f449a49e9`) y `FOTOS` (bucket `micriadero-fotos-prod`), 13 `vars` (incluidas `EMAIL_PROVIDER=gmail-smtp`, `EMAIL_VERIFICATION_REQUIRED="true"` y `GOOGLE_CLIENT_IDS` del cliente Web de producción), sin bypass ni secretos; el guardián de producción (7 pruebas) ya lee un `env.production` real. El Worker está desplegado a mano con `--env production` y no es operativo hasta cargar los secretos de correo y R2 (el registro responde 500 `CONFIGURATION_ERROR`, falla cerrado). Los pasos guiados para Luis están en `documents/publicacion/pasos-manuales-produccion.md`.

## 1. Recursos de Cloudflare y `env.production`

**HECHO (2026-12-26):** Worker creado por el primer despliegue; D1 y bucket creados en la cuenta de Luis dentro del plan gratuito y sin pago (esto resuelve la duda de si R2 exigía método de pago: no lo exigió). El fragmento de abajo es el diseño original; el archivo real es la fuente.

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

Notas verificadas el 2026-12-25 (R2; fuente: developers.cloudflare.com/r2/buckets/create-buckets): los nombres de bucket admiten minúsculas, números y guiones, de 3 a 63 caracteres; `micriadero-fotos-prod` cumple. Si crear el bucket exige método de pago en la cuenta de Luis **no está confirmado**: comprobarlo al crearlo (R2 ya está activo en su cuenta).

Dudas técnicas abiertas: si el Worker queda con URL `workers.dev` activa por defecto al usar `--env`, y si conviene fijar `workers_dev: true` y `preview_urls: false` como hace CuidaTuBilletera (su `006` lo declara; no comprobado aquí).

## 2. Secretos y variables de producción

Nombres exactos leídos de `api/src/app.ts`, `auth.routes.ts`, `auth.factory.ts`, `fotos.types.ts` y `fotos.factory.ts`. Los secretos se cargan con `wrangler secret put <NOMBRE> --env production` (comando remoto: solo con aprobación individual; el valor lo teclea Luis, Claude Code nunca lo ve).

| Nombre | Tipo | Qué es | Quién lo genera / de dónde sale | Quién lo carga |
|---|---|---|---|---|
| `JWT_SECRET` | Secreto | Clave HS256 de los JWT propios | Aleatorio nuevo, **distinto del de pruebas** (p. ej. 64 bytes aleatorios en base64), de al menos 32 caracteres (mínimo validado en `jwt-secret.ts`, commit c34e32a, ya en el remoto; Worker de pruebas redesplegado con --env test el 2026-12-25 (/probar datos 149/149); producción creada el 2026-12-26, ver la actualización de esa fecha) | Luis |
| `SMTP_USER` | Secreto | Cuenta Gmail remitente | Cuenta de Gmail **dedicada** a la app (decisión de Luis) | Luis |
| `SMTP_PASSWORD` | Secreto | Contraseña de aplicación de Gmail (16 caracteres) | Cuenta dedicada con verificación en dos pasos > Contraseñas de aplicaciones | Luis |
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

### Rotación de la contraseña de aplicación de Gmail

Las contraseñas de aplicación se revocan al cambiar la contraseña de la cuenta de Google (fuente: support.google.com, Ayuda de la cuenta de Google; verificado 2026-12-25). Si se revoca o se sospecha de una filtración: (1) generar otra contraseña de aplicación en la cuenta dedicada; (2) `wrangler secret put SMTP_PASSWORD --env production` (la teclea Luis; comando remoto con aprobación); (3) comprobar con un registro de prueba o una recuperación de contraseña que el correo llega (puede ir a spam); (4) eliminar la contraseña antigua en la cuenta. Mientras no se rote, el envío falla y las cuentas nuevas no pueden verificarse.

### Funcionalidad solo de pruebas: `VERIFICATION_BYPASS_SECRET`

Confirmado con grep (`auth.routes.ts`, líneas 41–42, 87–100, 270; `app.ts` línea 29): si la variable existe, las cabeceras `X-Verification-Bypass` (cuenta verificada sin código) y `X-Verification-Test-Code` (devuelve el código) funcionan; con la variable ausente o vacía no existe ningún bypass. Es el riesgo de toma de cuenta más serio de producción. Otras variables solo de pruebas no se encontraron (`FOTOS_*` y topes existen en ambos, solo cambian valores).

Comprobaciones (estado al 2026-12-25):

**Hechas localmente (commit c34e32a, ya en el remoto; Worker de pruebas redesplegado con --env test el 2026-12-25 (/probar datos 149/149); producción creada el 2026-12-26, ver la actualización de esa fecha):** en `api/test/config.verificacion-produccion.test.ts`, si existe `env.production`: `vars` sin `VERIFICATION_BYPASS_SECRET`, `RESEND_API_KEY`, `JWT_SECRET`, `SMTP_PASSWORD`, `R2_SECRET_ACCESS_KEY` ni `R2_ACCESS_KEY_ID`; `EMAIL_PROVIDER` distinto de `simulado`; `EMAIL_VERIFICATION_REQUIRED === "true"`. En `api/test/jwt-secret.test.ts`: `JWT_SECRET` de 32 o más caracteres y el bypass falla cerrado (`resolveBypass` devuelve `undefined` sin variable; la variable solo se lee en `auth.routes.ts`, sin valor por defecto).

**Mejoras pendientes (propuestas, no hechas; a cargo de `implementador-api`):**

1. Ampliar ese test para exigir en `env.production`: `EMAIL_PROVIDER === "gmail-smtp"` (hoy solo se rechaza `simulado`); `name` distinto de los de dev y test; `database_id` y `database_name` distintos de dev y test; `bucket_name` y `R2_BUCKET_NAME` iguales entre sí y distintos del de pruebas; `GOOGLE_CLIENT_IDS` distinto del de `env.test` (**hoy no se compara**); binding `FOTOS` presente; ningún marcador `<...>` sin sustituir (modo estricto en el workflow).
2. Propuesta, no hecha: en el workflow, tras preparar la versión, leer sus bindings con `wrangler versions view --json` (solo nombres y tipos) y fallar si aparece `VERIFICATION_BYPASS_SECRET` o falta alguno de los secretos de la tabla (modelo: `verificar-version-prod.js` de CuidaTuBilletera).
3. Propuesta, no hecha: sonda HTTP posterior a la activación: `POST /api/v1/auth/register` con `X-Verification-Bypass` inventada no debe devolver cuenta verificada. Como registrar escribe en D1 y consume el límite `register_ip`, se recomienda mejor limitarse a las comprobaciones 1 y 2 y a `GET /api/v1/health`. Por la misma razón, el registro de prueba del paso 4 de la guía de Luis es opcional: solo con su aprobación, y consume `register_ip` y `send_global`.

## 3. Migraciones en la D1 vacía

**HECHO (2026-12-26):** `0001`–`0015` aplicadas en la D1 de producción (15 filas en `d1_migrations`, 28 tablas, 0 usuarios; una sonda de registro dejó una fila que se borró). Marcador previo de Time Travel anotado fuera del repositorio. Los pasos de abajo quedan como procedimiento de referencia para migraciones futuras.

Archivos reales: `0001_core_schema`, `0002_seed_catalogos`, `0003_onboarding_schema`, `0004_seed_onboarding_catalogs`, `0005_jaulas`, `0006_aves`, `0007_cuidados_jaula`, `0008_salud`, `0009_huevos`, `0010_bajas`, `0011_finanzas_historial`, `0012_verificacion_cuenta`, `0013_email_verified_via`, `0014_recuperacion_contrasena`, `0015_fotos`. No hay `0016` y no hace falta crearla para producción; no se editan migraciones aplicadas.

1. Crear la D1 con `npx wrangler d1 create criadero-kikirikis-prod` (comando remoto: Luis o Claude Code con aprobación individual); anotar `<ID-BASE-PROD>` y ponerlo en `wrangler.jsonc`.
2. Copia previa: con la base vacía es un punto de control. Anotar el marcador de Time Travel (`wrangler d1 time-travel info criadero-kikirikis-prod --env production`) y, antes de cada migración futura, `wrangler d1 export criadero-kikirikis-prod --remote --output <archivo-fuera-del-repo>`.
3. Aplicar en orden, una sola vez: `npx wrangler d1 migrations apply criadero-kikirikis-prod --remote --env production` (cada `--remote` con aprobación individual). Se aplican `0001` a `0015` sin saltar `0003`/`0004` (esquema y semillas heredados que el código aún referencia).
4. Verificar: `wrangler d1 execute criadero-kikirikis-prod --remote --command "SELECT name FROM d1_migrations ORDER BY id"` debe listar 15 filas; `SELECT name FROM sqlite_master WHERE type='table'` debe incluir al menos `users`, `criaderos`, `catalogos`, `rate_limits`, `fotos` y `password_reset_codes`; las semillas de catálogo (`0002`, `0004`) deben estar presentes. No se siembran datos de usuario.
5. Rollback: antes de abrir la app a usuarios, la vía más segura es borrar y recrear la D1 vacía (sin datos que perder). Con datos, restaurar con Time Travel (`wrangler d1 time-travel restore ... --timestamp` o `--bookmark`) o reimportar el export. Una migración posterior con error se corrige con una migración nueva `NNNN`, no editando la anterior. Retención de Time Travel: 7 días en el plan Free y 30 en el de pago (fuentes: developers.cloudflare.com/d1/platform/limits y /d1/reference/time-travel; verificado 2026-12-25).

## 4. Despliegue con GitHub Actions (solo diseño)

Hoy este repositorio **no tiene `.github/`** (comprobado). CuidaTuBilletera sí tiene `ci.yml`, `deploy.yml`, `pages.yml`.

| Se reutiliza de CuidaTuBilletera | Cambia en MiCriadero |
|---|---|
| `deploy.yml` en dos fases por `workflow_dispatch` (preparar sin tráfico con `wrangler versions upload`; activar con `wrangler versions deploy <ID>@100`), nunca `wrangler deploy` | `--env production` en lugar de `--env prod`; el dry-run comprueba `env.DB (criadero-kikirikis-prod)` y falla si aparece `criadero-kikirikis-dev` o `-test` |
| Solo desde `main`, comprobación de SHA vigente, `concurrency` sin cancelar, acciones fijadas por SHA, sin `wrangler-action` | Decisión de Luis: el **primer despliegue es a mano** desde `trabajo/migracion-nube`, sin fusionar a `main` hasta que funcione; el workflow (que exige `main`) se usa después |
| Entornos GitHub `production` (preparar) y `production-activate` (activar) con revisores requeridos y solo `main`; paso guardia que aborta si faltan | Idem; Luis es el único revisor (aprobación = pausa, no control independiente) |
| `CLOUDFLARE_API_TOKEN` como secreto del Environment y `CLOUDFLARE_ACCOUNT_ID` como variable (`<ID-CUENTA>`) declarados solo en los pasos que llaman a Cloudflare, nunca imprimidos | Idem |
| Verificación de la versión: bindings exactos y ausencia de marcadores | Bindings esperados: `DB`, `FOTOS`, `JWT_SECRET`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` más las variables; **ausentes** `VERIFICATION_BYPASS_SECRET` y `RESEND_API_KEY` |
| Prueba HTTP final con `WORKER_URL` | Cuerpo real de `GET /api/v1/health`: `{"status":"ok","service":"criadero-kikirikis-api"}` (el modelo espera `{"status":"ok"}` y rutas sin `/api/v1`; no hay `/me` ni sonda de Google validada aquí, ver duda) |
| `ci.yml`: lint, typecheck, pruebas | Aquí: en `api/`, `npm ci --ignore-scripts`, `npm run typecheck`, `npm test -- --run`, `npm run test:integration`; los scripts `verificar-config-wrangler.js` y `verificar-version-prod.js` habría que adaptarlos (no leídos) |
| Migraciones fuera del workflow, a mano por el propietario con copia previa | Igual |

Secretos: los de la aplicación (sección 2) viven **solo en Cloudflare** (`wrangler secret put`), no en GitHub; `versions upload` hereda los secretos de la versión activa (lo dice el modelo; **sin confirmar** en la documentación vigente; el primer despliegue es a mano). En GitHub solo hay `CLOUDFLARE_API_TOKEN` (secreto del Environment) y `CLOUDFLARE_ACCOUNT_ID` y `WORKER_URL` (variables). No imprimir: pasar valores por `env:` del paso, no interpolar entradas en `run:`, no usar `set -x` ni `cat` de archivos de configuración con valores, y no volcar la salida de `wrangler secret`.

Imprescindible para Luis: crear el token de API de Cloudflare con permisos mínimos (plantilla «Edit Cloudflare Workers»; añadir D1 solo si migra desde el workflow, que no es el caso; limitado a la cuenta, sin zonas, con caducidad), crear los dos Environments con revisores y rama `main`, y cargar los secretos y variables de GitHub. El token no se puede limitar a un solo Worker (según el modelo).

## 5. Cliente (EAS, perfil `production`)

Variables `EXPO_PUBLIC_*` que lee el código (grep en `src/` y `App.js`):

| Variable | Dónde se lee | Valor en producción |
|---|---|---|
| `EXPO_PUBLIC_DATA_SOURCE` | `src/config/dataSource.js:14` | `api`, ya fijada en `eas.json` líneas 17–19 |
| `EXPO_PUBLIC_API_URL` | `src/config/dataSource.js:24`; error en `src/api/apiClient.js:56` | `<URL-WORKER-PROD>` (sin barra final); **falta**, no está en `eas.json` |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | `src/api/googleAuth.js:86–87` y `googleReautenticacion.js:41–42` | `<ID-CLIENTE-WEB-PROD>.apps.googleusercontent.com`; **falta** |

Cómo crearlas sin guardarlas en archivos (las `EXPO_PUBLIC_*` son públicas en el binario; no son secretos): `eas env:set --name EXPO_PUBLIC_API_URL --value <URL-WORKER-PROD> --environment production --visibility plaintext` (crea o actualiza; igual para el ID web). Fuente: docs.expo.dev/eas/environment-variables y `eas env --help` de la eas-cli local (verificado 2026-12-25). En la versión local solo figuran `env:set` y `env:list`; **`env:create` no aparece** en su ayuda, así que se usa `env:set`. Comprobar con `eas env:list --environment production`. El perfil `production` de `eas.json` debe llevar `"environment": "production"` (hoy solo `development` lo declara; cambio de configuración que requiere orden y que Luis ya decidió).

Comprobar que el AAB no lleve valores de pruebas: (1) `eas env:list --environment production` no contiene ninguna URL de Workers de pruebas ni el ID de cliente del proyecto `<PROYECTO-GCLOUD-PRUEBAS>`; (2) tras el build, descargar el AAB y buscar en el bundle de JavaScript (`index.android.bundle`, extraído con `bundletool` o descomprimiendo) la cadena `-test.` de la URL de pruebas y el ID de cliente de pruebas; debe haber 0 coincidencias; (3) el perfil `development` y `.env` locales no se usan en `eas build`.

Cambios de código o configuración que dependen de producción (actualización 2026-12-26: `EXPO_PUBLIC_API_URL` y `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` ya están creadas en el entorno production de EAS y `eas.json` lleva `"environment": "production"` y `app-bundle`, cambio local sin commit; lo de «falta» en la tabla anterior queda **hecho**; el punto 1 siguiente queda **hecho** vía EAS; build aún no lanzado):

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
3. Dejar la app «En pruebas» (sin publicar) hasta tener el cliente Android con la SHA-1 de Play (tras el primer AAB). Se publica («En producción») en el paso 6 de la guía de Luis; si la consola pide verificación, Luis avisa a Claude. Decisión de Luis: ámbitos básicos, sin logo ni verificación de marca. **Sin confirmar** que se pueda publicar así sin verificación (comprobarlo en la consola; si la pidiera, anotarlo aquí).
4. Credenciales > Crear ID de cliente OAuth tipo **Aplicación web** (sin orígenes ni redirecciones necesarios para `GoogleSignin`). Su ID es `<ID-CLIENTE-WEB-PROD>`: va en `GOOGLE_CLIENT_IDS` (Worker) y en `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (EAS). Esto ya se puede hacer **antes de Play**.
5. Credenciales > ID de cliente OAuth tipo **Android**: paquete `com.luiscaizasoria.micriadero` y **SHA-1 de la clave de firma de Play** (Play Console > Integridad de la app > Firma de apps > «Certificado de clave de firma de la app»; fuente: support.google.com/googleplay/android-developer/answer/9842756; **ruta indicada por Luis, comprobar en consola** cómo figura hoy el menú). Esa huella solo existe cuando se sube el primer AAB con Play App Signing activo. Si se prueba también con un APK interno firmado por EAS, registrar además su SHA-1 (`eas credentials`). El ID Android no va en el servidor ni en el cliente: solo asocia paquete y huella (un `DEVELOPER_ERROR` 10 indica huella o paquete mal registrados).
6. Se prepara antes de Play: proyecto, consentimiento («En pruebas») y cliente Web. Espera a Play: cliente Android (SHA-1), publicación del consentimiento y la prueba real de «Continuar con Google» en el build de Play.

## 7. Orden global y pasos manuales de Luis

Avance (2026-12-26): hechos los pasos 2 (D1 y bucket), 3 (`env.production`; la ampliación del test sigue pendiente), 6 (migraciones) y 10 (primer despliegue a mano) y, del paso 7, solo `JWT_SECRET`. Siguen pendientes de Luis: 1, 4 (token S3 de R2), 5 (contraseña de aplicación de Gmail), el resto de secretos del paso 7 (`SMTP_USER`, `EMAIL_FROM`, `SMTP_PASSWORD`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`), 8, 9, 11, 12, 13 y 14. Nota de orden: el primer despliegue se hizo antes de cargar `JWT_SECRET` porque `secret put` exige que el Worker exista.

Orden recomendado: (A) Google, parte previa a Play → (B) Cloudflare recursos y configuración → (C) migraciones → (D) primer despliegue del Worker (a mano) → (E) secretos (`wrangler secret put`, tras existir el Worker) y workflow → (F) EAS y AAB → (G) Play interno → (H) cliente Android de Google con la SHA-1 → (I) prueba en teléfono y prueba cerrada.

| N.º | Paso | Quién | Dónde |
|---|---|---|---|
| 1 | Crear proyecto de Google Cloud, consentimiento («En pruebas», sin publicar hasta el paso 13) y cliente Web | Luis | https://console.cloud.google.com/ |
| 2 | Crear D1 `criadero-kikirikis-prod` y bucket R2 `micriadero-fotos-prod`; apuntar `<ID-BASE-PROD>` y `<ID-CUENTA>` | Luis o Claude Code (`wrangler d1 create` es un comando remoto: aprobación individual) | https://dash.cloudflare.com/ |
| 3 | Añadir `env.production` a `wrangler.jsonc`, ampliar `config.verificacion-produccion.test.ts`, adaptar scripts y redactar los workflows | Claude Code | repositorio |
| 4 | Token de API de R2 «Object Read only» limitado al bucket de producción; anotar clave y secreto (HECHO 2026-12-26) | Luis | https://dash.cloudflare.com/ > R2 > Manage API tokens |
| 5 | Contraseña de aplicación de Gmail | Luis | https://myaccount.google.com/apppasswords |
| 6 | Aplicar migraciones `0001`–`0015` a la D1 de producción y verificar | Luis (comandos `--remote` aprobados uno a uno) | terminal |
| 7 | Primer despliegue del Worker a mano desde `trabajo/migracion-nube` (ver paso 10) y, después, `wrangler secret put` de los 7 secretos con `--env production` (HECHO 2026-12-26; verificación de extremo a extremo hecha, ver `documents/estado-actual.md`) | Luis (teclea los secretos) | su terminal |
| 8 | Token de API de Cloudflare con permisos mínimos | Luis | https://dash.cloudflare.com/profile/api-tokens |
| 9 | Crear Environments `production` y `production-activate` y cargar secreto y variables | Luis | GitHub > Settings > Environments |
| 10 | Primer despliegue a mano desde `trabajo/migracion-nube` (se hace antes de cargar los secretos, paso 7); después, fusionar a `main` (decisión de Luis) y usar «Deploy API» (preparar y activar) | Luis (aprueba), Claude Code (prepara) | terminal; GitHub > Actions |
| 11 | Crear variables de EAS de producción y lanzar `eas build --platform android --profile production` | Luis (lanza o aprueba) | https://expo.dev/ |
| 12 | Subir el primer AAB, activar Play App Signing y copiar la SHA-1 | Luis | https://play.google.com/console/ |
| 13 | Crear el cliente Android con esa SHA-1 y publicar la pantalla de consentimiento (si pide verificación, Luis avisa a Claude) | Luis | https://console.cloud.google.com/ |
| 14 | Probar en teléfono (registro con correo, Google, fotos, eliminar cuenta) y lanzar la prueba cerrada | Luis | Play Console |

Imprescindibles para Luis: 1, 4, 5, 6, 8, 9, 12, 13 (cuentas y secretos). El resto lo puede preparar Claude Code.

## 8. Riesgos y límites gratuitos

| Riesgo o límite | Dato | Estado |
|---|---|---|
| CPU Workers Free | 10 ms de CPU por petición (developers.cloudflare.com/workers/platform/limits, verificado 2026-12-25) | Riesgo aceptado: registro (24 ms) y login (15 ms) lo superan en pruebas; reset y borrado sin medir. Qué ocurre exactamente al superarlo en producción: sin confirmar |
| Peticiones Workers Free | 100.000 por día; al exceder, error 1027; reinicio a medianoche UTC (developers.cloudflare.com/workers/platform/limits y /pricing, verificado 2026-12-25) | Hecho verificado |
| D1 Free | Almacenamiento y lecturas/escrituras por día | Cifras sin confirmar aquí (ver developers.cloudflare.com/d1/platform/limits) |
| R2 Free | 10 GB-mes, 1 millón de operaciones Clase A, 10 millones Clase B, salida gratis (developers.cloudflare.com/r2/pricing, verificado 2026-12-25); el código usa `FOTOS_ALMACEN_GLOBAL_BYTES=10000000000` con freno al 80 % y `FOTOS_SUBIDAS_POR_MES=900000`. **AVISO:** R2 sube a 0,0185 USD/GB-mes desde 2027-01-01 para suscripciones pay-as-you-go (changelog 2026-12-08) | En la página de precios no consta que el bucket exija algo más que R2 activado; método de pago al crear el bucket: sin confirmar (comprobar al crearlo) |
| Gmail SMTP | Gmail personal: 500 correos/día por cuenta (support.google.com; cifra dada por Luis). `send_global`: 80 envíos al día (código, `verification.service.ts`); `send_email`: 5 por hora por correo; `resend_cooldown`: 1 por minuto; `register_ip`: 5 por hora; `send_ip`: 15 por hora; `verify_email`: 10 por 10 min; `verify_ip`: 40 por hora | Reales, leídos del código |
| Recuperación de contraseña | `reset_cooldown` 1/min, `reset_email_day` 10/día, `reset_global` 30/día, `reset_verify_email` 10/10 min, `reset_verify_ip` 40/h | Reales. Al emitir un código, `password-reset.service.ts:256-259` consulta `reset_global` (30/día) y `send_global` (el mismo contador de 80/día de verificación, `verification.service.ts:26`): el contador de 80 es **compartido** y el total diario de correos queda en 80 como máximo. Si se agota cualquiera de los dos, la recuperación no rechaza la petición: solo registra un error y no envía. |
| Eliminación de cuenta | 5 intentos por 10 min por usuario | Real |
| Correos a spam | Sin dominio propio | La app avisa de revisar spam |

Alertas recomendadas (verificar en la documentación vigente si existen en el plan gratuito): notificación de uso de Workers y de facturación en Cloudflare (cuenta sin método de pago: se corta antes de cobrar), revisión semanal de `wrangler tail` filtrado a errores, y vigilar el contador `send_global` en D1 (`rate_limits`) antes de lanzar la prueba cerrada de 12 testers.

## 9. Decisiones y dudas

Resueltas por Luis el 2026-12-25 (entorno `production`, Gmail dedicada, primer despliegue a mano, único revisor, variables en EAS, `"environment": "production"`, respaldo manual más Time Travel, bucket `micriadero-fotos-prod`): ver el encabezado.

Siguen abiertas (sin confirmar):

| N.º | Duda | Qué falta |
|---|---|---|
| 1 | Publicar Google con permisos básicos sin verificación de marca | Comprobarlo en la consola al publicar |
| 2 | `workers_dev` y `preview_urls` con `--env production` | Documentación de Cloudflare |
| 3 | `versions upload` hereda los secretos de la versión activa | Documentación de Cloudflare |
| 4 | Crear el bucket R2 exige método de pago | Comprobarlo al crearlo |
| 5 | Ruta exacta del menú de Play para la SHA-1 | Comprobarlo en la consola |
| 6 | CPU de reset y borrado de cuenta en producción | Medir tras desplegar |

# Spec: auth-recuperacion-contrasena (recuperar o crear contraseña con código por correo)

## Estado

borrador (2026-11-28). **Nada implementado.** Las decisiones abiertas (D1–D8, al final) están sin responder; el texto describe la opción recomendada.

## Base y alcance

- V1 no tiene cuentas: es una función nueva del paso a online (autenticación).
- Reutiliza lo de `auth-verificacion-google.md`: código de 6 dígitos, hash `SHA-256(sal ‖ código)`, `rate_limits`, `EnvioCorreo` y comparación en tiempo constante (`api/src/auth/verification.service.ts`, `verification.repository.ts`, `rate-limit.repository.ts`, `correo/`).
- Correo por Gmail SMTP, sin dominio propio: puede llegar a spam. Tope global de la app: 80 envíos cada 24 h (`send_global`).
- Fuera de alcance: refresh token, `/auth/me`, cambiar la contraseña con la sesión iniciada.

Estado del código que condiciona el diseño:

- `users.password_hash` es `NULL` en cuentas creadas con Google y en cuentas con `email_verified_via` `NULL` que se vincularon a Google (`auth.repository.ts`, `linkGoogle`). Hoy no hay forma de recuperarla.
- `email_verification_codes` tiene `UNIQUE(user_id)` y su `completeVerification` solo marca la verificación: no sirve para dos propósitos a la vez.
- `jwtMiddleware` no consulta D1; el token dura 3600 s y no hay refresco.

## Reglas del código

| Parámetro | Valor |
|---|---|
| Formato, hash y comparación | Igual que la verificación (6 dígitos) |
| Vigencia | 10 min |
| Intentos | 5 por código, sumados de forma atómica antes de comparar |
| Reenvío | 60 s (se pide de nuevo con el mismo endpoint) |
| Códigos activos | Uno por cuenta; pedir otro invalida el anterior |
| Contraseña nueva | Mínimo 8 caracteres, mismo mensaje que el registro. Sin reglas nuevas |

### Límites

| Bucket | Clave | Ventana | Máximo |
|---|---|---|---|
| `reset_cooldown` (nuevo) | correo | 60 s | 1 |
| `send_email` (compartido) | correo | 1 h | 5 |
| `reset_email_day` (nuevo, D5) | correo | 24 h | 10 |
| `send_ip` (compartido) | IP | 1 h | 15 |
| `reset_global` (nuevo, D6) | `global` | 24 h | 30 |
| `send_global` (compartido) | `global` | 24 h | 80 |
| `reset_verify_email` (nuevo) | correo | 10 min | 10 |
| `reset_verify_ip` (nuevo) | IP | 1 h | 40 |

Los límites por correo y por IP se aplican **exista o no** la cuenta. Adivinar en línea: sin tope diario son 600 intentos por día y correo (0,06 % de acierto diario, cerca de 1,8 % en 30 días de ataque continuo); con `reset_email_day` = 10 son 50 por día (cerca de 0,15 % en 30 días).

## Endpoints V2

Ambos sin token. Se montan bajo `/api/v1/auth`.

| Método y ruta | Cuerpo | Éxito | Errores |
|---|---|---|---|
| `POST /password/forgot` | `{ email }` | 200 `{ expiresIn: 600, resendAfterSeconds: 60 }` | 400 `VALIDATION_ERROR`, 429 `RATE_LIMITED`, 500 `CONFIGURATION_ERROR` |
| `POST /password/reset` | `{ email, code, password }` | 200 con la misma forma que el login (D4) | 400 `VALIDATION_ERROR`, 400 `INVALID_VERIFICATION_CODE`, 429 `RATE_LIMITED`, 500 |

Orden en `forgot`: validar formato → comprobar que el correo está configurado (igual para todos) → límites → responder. La búsqueda del usuario, la emisión del código y el envío van en `executionCtx.waitUntil`.

Orden en `reset`: validar campos y longitud → límites → buscar usuario → sumar intento y comparar → **solo si el código es correcto**, PBKDF2 → `batch` condicionado al hash del código (actualiza la contraseña, marca `email_verified_at` y `email_verified_via = 'CODE'`, borra los códigos de recuperación y de verificación) → si no cambió ninguna fila, `INVALID_VERIFICATION_CODE` → emitir token.

### La respuesta no revela si el correo existe

- `forgot` responde igual para una cuenta existente, inexistente, inactiva o dada de baja.
- El envío en segundo plano iguala el tiempo de respuesta. Un fallo de envío o un tope global agotado solo se registra en el log: nunca `EMAIL_DELIVERY_FAILED` ni un 429 que dependa de que la cuenta exista.
- `reset` devuelve siempre `INVALID_VERIFICATION_CODE` para código erróneo, vencido, agotado, correo inexistente o cuenta no apta. **No** devuelve `VERIFICATION_ATTEMPTS_EXCEEDED`, porque solo podría salir en cuentas existentes.
- Límite honesto: `register` ya revela la existencia con 409 `EMAIL_ALREADY_REGISTERED` (se conserva). Esta spec no añade otra fuga, pero no cierra esa.

## Tipos de cuenta

| Cuenta | Comportamiento recomendado |
|---|---|
| Verificada con contraseña | Reemplaza la contraseña |
| Solo Google, sin contraseña (D1) | Crea la contraseña; Google sigue funcionando |
| Sin verificar (D2) | Verifica la cuenta y fija la contraseña |
| Marcador `NULL` (registrada con la bandera apagada) | Reemplaza la contraseña y marca `CODE` |
| Inactiva, dada de baja o inexistente | No se envía nada; respuesta uniforme |

### Solo Google (D1)

- **Propuesta:** quien introduce el código demuestra que controla el correo y puede crear una contraseña. Resuelve el caso real de la cuenta que perdió su contraseña al vincular Google.
- **Riesgo:** el control del buzón basta para añadir una segunda forma de entrar, permanente, a una cuenta que hoy solo abre Google. Es relevante si el correo de la cuenta de Google no es Gmail y el buzón cambia de dueño o se ve comprometido sin comprometer Google. El titular solo se entera por el correo del código.
- **Alternativa:** no permitirlo; la respuesta sigue siendo uniforme y no se envía código (o se envía un correo «tu cuenta entra con Google», que gasta cupo). Más estricta, pero quien pierda acceso a Google no recupera sus datos. Otra variante, crear la contraseña desde una sesión abierta con Google, necesita una pantalla y un endpoint autenticado y no ayuda si no puede entrar.

### Sin verificar (D2)

El código prueba la propiedad del correo, así que se verifica la cuenta. Si un tercero registró ese correo, su contraseña queda reemplazada; una cuenta sin verificar no tiene datos porque nunca recibió token. La limpieza de cuentas sin verificar de más de 24 h no cambia.

## Sesiones abiertas (D3)

- **Propuesta:** no revocar. Un token ya emitido sigue valiendo hasta 60 min. Sin cambios en el middleware ni lectura extra por petición.
- **Riesgo:** si alguien entró con la contraseña robada, conserva el acceso hasta que venza su token; no puede renovarlo sin la contraseña nueva. Cambiar la contraseña tampoco desvincula Google.
- **Alternativa:** columna `users.password_changed_at` y comprobación del `iat` en `jwtMiddleware`. Corta las sesiones al instante, pero añade una lectura a D1 en cada petición protegida, toca todos los routers y alarga la migración.

## Tabla D1: migración `0014` (borrador; el archivo no se crea todavía)

```sql
CREATE TABLE password_reset_codes (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL UNIQUE,
    code_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    sent_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE RESTRICT
);

CREATE INDEX ix_password_reset_codes_expires_at ON password_reset_codes(expires_at);
```

`rate_limits` se reutiliza. Tabla separada para no reconstruir `email_verification_codes`. Solo si D3 elige revocar: `ALTER TABLE users ADD COLUMN password_changed_at INTEGER`. La limpieza existente (`purgeExpired`) ya cubre las ventanas de 24 h.

## Correo

Método nuevo en `EnvioCorreo`: `enviarCodigoRecuperacion({ to, nombre, codigo, expiraEnMinutos })`, en las implementaciones SMTP, HTTP, simulada y no configurada.

- Asunto: «Tu código para cambiar la contraseña de MiCriadero».
- Texto: «Hola {nombre}, tu código para cambiar la contraseña de MiCriadero es: {codigo}. Vence en 10 minutos. Si no lo pediste, ignora este mensaje: tu contraseña no cambia.»

Disponible siempre que el correo esté configurado, con independencia de `EMAIL_VERIFICATION_REQUIRED` (D8).

## Pantallas (solo modo API)

1. `LoginScreen`: enlace «¿Olvidaste tu contraseña?» (`testID="login-olvide"`).
2. `RecuperarContrasenaScreen` (nueva): campo Correo; botón «Enviar código» / «Enviando...».
3. `NuevaContrasenaScreen` (nueva): Código, Contraseña nueva, Repetir contraseña; botón «Cambiar contraseña» / «Guardando...»; «Reenviar código» con cuenta atrás.
4. `AccesoNavigator`: registrar las dos pantallas en el bloque sin sesión. `accesoApi.js`: `solicitarRecuperacion({ email })` y `restablecerContrasena({ email, code, password })` (esta guarda la sesión).
5. `VerificarCorreoScreen`: añadir el aviso de spam (decisión del 2026-11-28).

| Situación | Mensaje |
|---|---|
| Tras pedir el código | «Si el correo está registrado, te enviamos un código. Revisa también la carpeta de spam.» |
| `INVALID_VERIFICATION_CODE` | «Código incorrecto o vencido. Revisa el código o solicita uno nuevo.» |
| `RATE_LIMITED` | «Demasiados intentos. Espera {n} segundos e inténtalo de nuevo.» |
| Las contraseñas no coinciden (solo app) | «Las contraseñas no coinciden.» |
| Contraseña corta | «La contraseña debe tener al menos 8 caracteres» |
| Sin red | «No fue posible conectar con el servidor.» |
| Correo no configurado | «El servicio de correo no está disponible por ahora. Inténtalo más tarde.» |
| Éxito (aviso no bloqueante) | «Contraseña actualizada» |

## CPU (plan Free, límite 10 ms)

Referencias medidas el 2026-11-28: login 15 ms, reenvío 6 ms, verificación 3 ms, registro 24 ms. Lo siguiente es **estimado**:

| Petición | Estimado |
|---|---|
| `forgot`, cuenta existente (SMTP, sin PBKDF2) | 6–8 ms |
| `forgot`, cuenta inexistente | 1–3 ms |
| `reset`, código erróneo (sin PBKDF2) | 2–4 ms |
| `reset`, código correcto (un PBKDF2) | 15–19 ms |

`waitUntil` mejora el tiempo de respuesta, pero su CPU cuenta en la misma petición.

Reglas para no superar lo que ya cuesta el registro:

- Un solo PBKDF2, y solo con el código correcto. No comparar la contraseña nueva con la anterior (sería un segundo PBKDF2).
- Ningún envío de correo dentro de `reset` (D7).
- Sin limpiezas oportunistas en estos dos endpoints.
- Mismas 100.000 iteraciones.
- Criterio de aceptación: medir con `wrangler tail`; `reset` por debajo de 24 ms, `forgot` por debajo de 10 ms y ningún 1102. El exceso de `reset` queda dentro del riesgo aceptado para registro y login.

## Pruebas

**Unitarias (service con fakes):** respuesta uniforme para los cinco tipos de cuenta; sin envío a inexistente, inactiva o dada de baja; código vencido, erróneo, agotado y reutilizado dan el mismo error; PBKDF2 no se ejecuta con código erróneo; cada límite; tope global agotado sin cambiar la respuesta; fallo del correo sin cambiar la respuesta; contraseña corta; correo con mayúsculas; cuenta solo Google crea contraseña y conserva `google_sub`; sin verificar queda verificada; marcador `NULL` pasa a `CODE`.

**HTTP:** códigos de estado, `Retry-After`, cuerpo ausente o no JSON, `JWT_SECRET` ausente, cabeceras de omisión ignoradas sin secreto.

**Integración (D1 local):** la migración `0014` aplica; flujo completo (pedir, cambiar, entrar con la nueva, rechazar la anterior); un código no se usa dos veces, tampoco en paralelo; pedir otro invalida el anterior; solo Google → crear contraseña → entrar de ambas formas con el mismo criadero y jaulas; formulario con marcador `NULL` → cambiar → Google conserva la contraseña; borrado en cascada; los códigos de verificación y de recuperación no se mezclan.

**Correo:** asunto, texto y HTML escapado en SMTP y HTTP.

**`/probar datos`:** caso nuevo `19-recuperacion.mjs` (flujo completo, código erróneo, reenvío antes de 60 s, respuesta idéntica para un correo inexistente, aislamiento). Omisión de pruebas: `X-Verification-Test-Code` devuelve el código **solo** para correos `@kikirikis.test`, para que el secreto no permita tomar una cuenta real; sin secreto, los casos quedan omitidos. `18-verificacion.mjs` no cambia.

**Pantalla y teléfono:** flujo Maestro nuevo (solo a petición); en el teléfono: correo real en spam, cambiar y entrar, y la cuenta de Google creando contraseña.

## Archivos a tocar (cuando se apruebe)

- API: `migrations/0014_recuperacion_contrasena.sql`; en `src/auth/`: repositorio y servicio de recuperación nuevos (sin agrandar `auth.service.ts`), `auth.routes.ts`, `auth.factory.ts`, `auth.types.ts`, `correo/*`.
- App: `LoginScreen.js`, dos pantallas nuevas, `VerificarCorreoScreen.js`, `AccesoNavigator.js`, `accesoApi.js`.
- Pruebas: fakes, helper de migraciones, `pruebas/datos`, flujo móvil.

## Excepciones técnicas por pasar a online

Autenticación y correo: no existen en V1.

## DECISIONES ABIERTAS

| N.º | Pregunta | Recomendación | Alternativa |
|---|---|---|---|
| D1 | ¿Una cuenta solo Google puede crear contraseña con el código? | Sí | No (quien pierda Google no recupera la cuenta) |
| D2 | ¿Recuperar en una cuenta sin verificar la verifica? | Sí | No enviar código |
| D3 | ¿Qué pasa con las sesiones abiertas? | Siguen hasta 60 min | Revocar: columna nueva y lectura en cada petición |
| D4 | Tras cambiarla, ¿entra directo? | Sí | Volver a «Iniciar sesión» (otro PBKDF2, ~15 ms) |
| D5 | ¿Tope diario de códigos por correo? | 10 en 24 h | Solo 5 por hora |
| D6 | ¿Tope propio de recuperación dentro de los 80 envíos diarios? | Máximo 30, para no dejar sin registro | Cupo compartido sin tope propio |
| D7 | ¿Correo de aviso «tu contraseña cambió»? | No por ahora (CPU y cupo) | Sí (~5 ms más y un envío) |
| D8 | ¿Disponible con la bandera de verificación apagada? | Sí, si hay correo configurado | Solo con la bandera encendida |

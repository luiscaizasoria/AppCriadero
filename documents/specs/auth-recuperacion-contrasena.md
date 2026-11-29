# Spec: auth-recuperacion-contrasena (recuperar o crear contraseña con código por correo)

## Estado

implementada (2026-11-28). Decisiones D1–D8 aprobadas por el usuario (la opción recomendada en todas). **Sin probar en emulador ni teléfono**; CPU de `reset` aceptada como riesgo, igual que registro y login (ver «CPU»).

- Commits `4a5667e` (decisiones y archivo de la bitácora), `13915fa` (migración `0014` y repositorio), `2c10e69` (endpoints y códigos ligados al correo), `4fdcddd` (pruebas y caso 19) y `188edab` (pantallas), en el remoto hasta `882c9ab`. Después: `5eceb60` (enlace «Ya tengo un código») y `5678b67` (no emitir sesión si la verificación no se guardó).
- Migración `0014` aplicada en integración y en la base remota de pruebas; Worker de pruebas desplegado con `--env test`. `criadero-kikirikis-dev` y producción sin tocar. Siguiente migración: `0015`.
- Revisión: la primera fue RECHAZADA (un código enviado a un correo servía para verificar otro tras `change-email` en una cuenta sin verificar). Corregido: el hash se liga a sal, correo y código en recuperación **y** en verificación; `completeReset`, `completeVerification` y `linkGoogle` exigen el correo; `changeUnverifiedEmail` borra ambos códigos. La segunda revisión fue APROBADA.
- Pruebas (Node 24): typecheck OK; unitarias y HTTP 513/513 (antes 433); integración 253/253 (antes 233); `/probar datos` 132/132, sin omitidos ni fugas, con el caso nuevo `19-recuperacion`; la sonda del caso 18 ya no intenta enviar correo.
- Tras `5eceb60` y `5678b67`: typecheck OK; unitarias y HTTP 519/519; integración 253/253 con `--testTimeout=30000` (con el límite de 5 s fallaron 5 por tiempo y su arrastre). `/probar datos` no se repitió.

## Desviaciones y detalles de la implementación

- **Hash:** `code_hash = hex(SHA-256(sal ‖ correo ‖ código))`, con el correo normalizado (`password-reset.service.ts`, `verification.service.ts`).
- El servicio de recuperación genera su propio JWT (mismo formato que el login): el código está duplicado.
- La vía de prueba (`X-Verification-Test-Code`, solo correos `@kikirikis.test`) emite el código de forma **síncrona**, sin `waitUntil`; no envía correo ni consume `reset_global` ni `send_global`.
- Un código que no tiene 6 dígitos responde `400 VALIDATION_ERROR` («El código debe tener 6 dígitos»), no `INVALID_VERIFICATION_CODE`.
- `CONFIGURATION_ERROR` por correo no configurado se responde también en la vía de prueba.

## Pendientes

- Prueba conjunta en el teléfono (puntos desde el 20 de `documents/ux/pendiente-en-telefono.md`), con CPU de `forgot` y `reset` con envíos reales y comparación del tiempo de respuesta de `forgot` entre correo existente e inexistente.
- Menor corregido (`5678b67`): `auth.service.ts` línea 613 exige `email_verified_at` si `completeVerification` devuelve `false`.
- Menor sin corregir: `updateUnverifiedCredentials` (`auth.repository.ts` líneas 187-200) no filtra por correo. No es trivial: el servicio (`auth.service.ts` línea 236) tendría que decidir qué responder si no cambia nada antes de emitir el código. Depende de la propuesta de `auth-cuenta-sin-verificar.md`.
- **Preexistente, gravedad alta según el revisor:** en una cuenta sin verificar, un nuevo registro hecho por un tercero cambia la contraseña. Propuesta sin implementar en `documents/specs/auth-cuenta-sin-verificar.md`; faltan decisiones del usuario.
- UX: textos fuera de la tabla de «Pantallas» **aprobados provisionalmente** (2026-11-28); se revisan en la prueba conjunta. Enlace «Ya tengo un código» añadido.
- Límites por IP: dos `/probar datos` en la misma hora dan 429 (`register_ip`, 5/h).

## Base y alcance

- V1 no tiene cuentas: es una función nueva del paso a online (autenticación).
- Reutiliza lo de `auth-verificacion-google.md`: código de 6 dígitos, hash `SHA-256(sal ‖ correo ‖ código)`, `rate_limits`, `EnvioCorreo` y comparación en tiempo constante (`api/src/auth/verification.service.ts`, `verification.repository.ts`, `rate-limit.repository.ts`, `correo/`).
- Correo por Gmail SMTP, sin dominio propio: puede llegar a spam. Tope global de la app: 80 envíos cada 24 h (`send_global`).
- Fuera de alcance: refresh token, `/auth/me`, cambiar la contraseña con la sesión iniciada.

Estado del código antes de implementar, que condicionó el diseño:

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
| `reset_email_day` (nuevo, D5: aprobado) | correo | 24 h | 10 |
| `send_ip` (compartido) | IP | 1 h | 15 |
| `reset_global` (nuevo, D6: aprobado) | `global` | 24 h | 30 |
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

### Solo Google (D1: aprobado, sí)

- **Decisión:** quien introduce el código demuestra que controla el correo y puede crear una contraseña. Resuelve el caso real de la cuenta que perdió su contraseña al vincular Google.
- **Riesgo:** el control del buzón basta para añadir una segunda forma de entrar, permanente, a una cuenta que hoy solo abre Google. Es relevante si el correo de la cuenta de Google no es Gmail y el buzón cambia de dueño o se ve comprometido sin comprometer Google. El titular solo se entera por el correo del código.
- **Alternativa:** no permitirlo; la respuesta sigue siendo uniforme y no se envía código (o se envía un correo «tu cuenta entra con Google», que gasta cupo). Más estricta, pero quien pierda acceso a Google no recupera sus datos. Otra variante, crear la contraseña desde una sesión abierta con Google, necesita una pantalla y un endpoint autenticado y no ayuda si no puede entrar.

### Sin verificar (D2: aprobado, sí)

El código prueba la propiedad del correo, así que se verifica la cuenta. Si un tercero registró ese correo, su contraseña queda reemplazada; una cuenta sin verificar no tiene datos porque nunca recibió token. La limpieza de cuentas sin verificar de más de 24 h no cambia.

## Sesiones abiertas (D3: siguen hasta 60 min)

- **Decisión:** no revocar. Un token ya emitido sigue valiendo hasta 60 min. Sin cambios en el middleware ni lectura extra por petición.
- **Riesgo:** si alguien entró con la contraseña robada, conserva el acceso hasta que venza su token; no puede renovarlo sin la contraseña nueva. Cambiar la contraseña tampoco desvincula Google.
- **Alternativa:** columna `users.password_changed_at` y comprobación del `iat` en `jwtMiddleware`. Corta las sesiones al instante, pero añade una lectura a D1 en cada petición protegida, toca todos los routers y alarga la migración.

## Tabla D1: migración `0014` (`api/migrations/0014_recuperacion_contrasena.sql`)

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

`rate_limits` se reutiliza. Tabla separada para no reconstruir `email_verification_codes`. D3 no añade columnas a `users`: la migración es solo aditiva. La limpieza existente (`purgeExpired`) ya cubre las ventanas de 24 h.

## Correo

Método nuevo en `EnvioCorreo`: `enviarCodigoRecuperacion({ to, nombre, codigo, expiraEnMinutos })`, en las implementaciones SMTP, HTTP, simulada y no configurada.

- Asunto: «Tu código para cambiar la contraseña de MiCriadero».
- Texto: «Hola {nombre}, tu código para cambiar la contraseña de MiCriadero es: {codigo}. Vence en 10 minutos. Si no lo pediste, ignora este mensaje: tu contraseña no cambia.»

Disponible siempre que el correo esté configurado, con independencia de `EMAIL_VERIFICATION_REQUIRED` (D8).

## Pantallas (solo modo API)

1. `LoginScreen`: enlace «¿Olvidaste tu contraseña?» (`testID="login-olvide"`).
2. `RecuperarContrasenaScreen` (nueva): campo Correo; botón «Enviar código» / «Enviando...»; enlace «Ya tengo un código» (`testID="recuperar-ya-tengo-codigo"`), que exige el correo, no envía nada y abre la pantalla del código con «Reenviar código» disponible.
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

### Medido tras implementar (Worker de pruebas, `wrangler tail`, sin envíos de correo)

| Petición | CPU |
|---|---|
| `forgot` (cuenta existente con código de prueba, e inexistente) | 1–2 ms |
| `reset`, código erróneo | 1–2 ms |
| `reset`, código correcto (4 muestras) | 22, 23, 24 y 28 ms |
| En la misma sesión: login (incluye el teléfono) | 15–32 ms |
| En la misma sesión: registro | 22–31 ms |

**Criterio vigente (usuario, 2026-11-28):** la CPU de `reset` debe ser **igual que la de un login de la misma sesión**, sin cifra fija; el exceso sobre el plan Free es riesgo aceptado, igual que registro y login. Rangos observados: login 15–32 ms, registro 22–31 ms, `reset` 22–28 ms. Sin 1102 ni 5xx. `forgot` con envío real queda para la prueba conjunta (referencia ≤ 8 ms).

### Estimación previa

Referencias medidas el 2026-11-28 antes de implementar: login 15 ms, reenvío 6 ms, verificación 3 ms, registro 24 ms. Lo siguiente era **estimado**:

| Petición | Estimado |
|---|---|
| `forgot`, cuenta existente (SMTP, sin PBKDF2) | 6–8 ms (objetivo ≤ 8 ms) |
| `forgot`, cuenta inexistente | 1–3 ms |
| `reset`, código erróneo (sin PBKDF2) | 2–4 ms |
| `reset`, código correcto (un PBKDF2) | 15–19 ms (estimación superada) |

`waitUntil` mejora el tiempo de respuesta, pero su CPU cuenta en la misma petición.

Reglas para no superar lo que ya cuesta el registro:

- Un solo PBKDF2, y solo con el código correcto. No comparar la contraseña nueva con la anterior (sería un segundo PBKDF2).
- Ningún envío de correo dentro de `reset` (D7).
- Sin limpiezas oportunistas en estos dos endpoints.
- Mismas 100.000 iteraciones.
- Criterio de aceptación: medir con `wrangler tail`; `reset` igual que un login de la misma sesión, `forgot` ≤ 8 ms y ningún 1102.

## Pruebas

**Unitarias (service con fakes):** respuesta uniforme para los cinco tipos de cuenta; sin envío a inexistente, inactiva o dada de baja; código vencido, erróneo, agotado y reutilizado dan el mismo error; PBKDF2 no se ejecuta con código erróneo; cada límite; tope global agotado sin cambiar la respuesta; fallo del correo sin cambiar la respuesta; contraseña corta; correo con mayúsculas; cuenta solo Google crea contraseña y conserva `google_sub`; sin verificar queda verificada; marcador `NULL` pasa a `CODE`.

**HTTP:** códigos de estado, `Retry-After`, cuerpo ausente o no JSON, `JWT_SECRET` ausente, cabeceras de omisión ignoradas sin secreto.

**Integración (D1 local):** la migración `0014` aplica; flujo completo (pedir, cambiar, entrar con la nueva, rechazar la anterior); un código no se usa dos veces, tampoco en paralelo; pedir otro invalida el anterior; solo Google → crear contraseña → entrar de ambas formas con el mismo criadero y jaulas; formulario con marcador `NULL` → cambiar → Google conserva la contraseña; borrado en cascada; los códigos de verificación y de recuperación no se mezclan.

**Correo:** asunto, texto y HTML escapado en SMTP y HTTP.

**`/probar datos`:** caso nuevo `19-recuperacion.mjs` (flujo completo, código erróneo, reenvío antes de 60 s, respuesta idéntica para un correo inexistente, aislamiento). Omisión de pruebas: `X-Verification-Test-Code` devuelve el código **solo** para correos `@kikirikis.test`, para que el secreto no permita tomar una cuenta real; sin secreto, los casos quedan omitidos. `18-verificacion.mjs` no cambia.

**Pantalla y teléfono:** flujo Maestro nuevo (solo a petición); en el teléfono: correo real en spam, cambiar y entrar, y la cuenta de Google creando contraseña.

## Archivos previstos

- API: `migrations/0014_recuperacion_contrasena.sql`; en `src/auth/`: repositorio y servicio de recuperación nuevos (sin agrandar `auth.service.ts`), `auth.routes.ts`, `auth.factory.ts`, `auth.types.ts`, `correo/*`.
- App: `LoginScreen.js`, dos pantallas nuevas, `VerificarCorreoScreen.js`, `AccesoNavigator.js`, `accesoApi.js`.
- Pruebas: fakes, helper de migraciones, `pruebas/datos`, flujo móvil.

## Excepciones técnicas por pasar a online

Autenticación y correo: no existen en V1.

## Decisiones (usuario, 2026-11-28)

| N.º | Decisión |
|---|---|
| D1 | Una cuenta solo Google puede crear contraseña tras introducir el código |
| D2 | Recuperar una cuenta sin verificar la deja verificada |
| D3 | Las sesiones abiertas siguen hasta 60 min |
| D4 | Tras cambiar la contraseña entra directo |
| D5 | Máximo 10 códigos en 24 h por correo |
| D6 | Máximo 30 envíos de recuperación en 24 h, dentro de los 80 diarios |
| D7 | Sin correo de aviso de cambio |
| D8 | Funciona con la verificación apagada si hay correo configurado |

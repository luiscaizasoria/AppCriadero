# Propuesta: cuenta sin verificar y contraseña ajena

## Estado

**Decidida el 2026-12-05** (propuesta original del 2026-11-28): diseño A aprobado, **implementación en curso, sin desplegar**. Ver «Decisiones del usuario (2026-12-05)» y «Contrato implementado». El análisis de alternativas se conserva como contexto.

## Problema (comportamiento actual)

Solo con `EMAIL_VERIFICATION_REQUIRED` encendida (hoy, el Worker de pruebas):

- `POST /auth/register` guarda el hash de la contraseña en una cuenta sin verificar. Un nuevo registro del mismo correo **sobrescribe nombre y contraseña** (`updateUnverifiedCredentials`) y reemplaza el código, que se envía al dueño del buzón.
- **Ataque 1:** el dueño se registra; un tercero vuelve a registrar su correo (tras 60 s); el dueño escribe el último código (o pulsa «Reenviar»). La cuenta queda verificada con la contraseña del tercero.
- **Ataque 2:** un tercero tiene una cuenta propia sin verificar y la mueve al correo de la víctima con `change-email`, que además borra la cuenta sin verificar de la víctima y conserva la contraseña del tercero.
- La recuperación de contraseña ya es segura: la contraseña la fija quien tiene el código.

Regla que debe cumplirse: **ninguna contraseña queda usable si no la envió quien demostró leer el buzón.**

## Alternativa A (recomendada): la contraseña se fija al verificar

Una cuenta sin verificar tiene `password_hash = NULL`. `verify` recibe `{ email, code, password, nombre }` y, solo si el código es correcto, calcula el hash y escribe en una operación atómica contraseña, nombre, `email_verified_at` y marcador `CODE`.

| Aspecto | Cambio |
|---|---|
| API | `register`: con la bandera encendida no calcula ni guarda hash (sigue validando la longitud). `verify`: exige `password` (mínimo 8, validada antes de gastar un intento); PBKDF2 solo con código correcto; `completeVerification` recibe hash y nombre. `login`: una cuenta sin verificar responde `INVALID_CREDENTIALS`; `EMAIL_NOT_VERIFIED` deja de usarse. `change-email`: se retira (no hay contraseña con la que autorizarlo). `resend`, recuperación y Google: sin cambios. Con la bandera apagada, sin cambios |
| Migración | Ninguna (`password_hash` ya admite `NULL`). Opcional, no recomendada: `0015` que ponga `NULL` en las cuentas sin verificar |
| App | `RegistroScreen` pasa la contraseña en memoria a `VerificarCorreoScreen`, que la envía con el código; si no la tiene, la pide. Se retiran `CambiarCorreoScreen` y su enlace (quien escribió mal el correo vuelve a registrarse). `LoginScreen`: se quita la rama `EMAIL_NOT_VERIFIED` y se añade una ayuda para quien no verificó. `accesoApi.verifyEmail` envía contraseña y nombre |
| Tests | Reescribir los de verificación (unitarios, HTTP, integración `ver-*`), los de registro y login que esperan `EMAIL_NOT_VERIFIED` y los de `change-email`; casos `18` y `19` de `/probar datos`; flujo Maestro `102`. Nuevos: los dos ataques, código erróneo sin PBKDF2, verificación sin contraseña |
| CPU (estimada) | `register`: de 22–31 ms medidos a unos 5–11 ms. `verify` correcto: de ~3 ms a unos 22–28 ms (como `reset`). `verify` erróneo: ~3 ms. Un solo PBKDF2 por alta, como hoy |
| Cuentas ya sin verificar | Su hash queda sin uso: al verificar se sobrescribe y el login ya no lo acepta. La limpieza de 24 h las sigue borrando |
| Cubre | Ataques 1 y 2; el tercero que se registra primero; nombre puesto por un tercero |

Compatibilidad: una app anterior no envía `password` en `verify` y recibiría `400`. Solo existe el dev client, así que API y app se entregan juntas.

## Alternativa C: confirmar la contraseña al verificar

El registro sigue igual; `verify` exige `{ email, code, password }` y la contraseña debe coincidir con la guardada. Si no coincide, no se verifica y la app envía a la recuperación.

| Aspecto | Cambio |
|---|---|
| API | `verify` exige `password` y la compara después de validar el código; error nuevo (p. ej. `PASSWORD_MISMATCH`), visible solo con el código correcto. `register`, `login` y `change-email` sin cambios |
| Migración | Ninguna |
| App | `VerificarCorreoScreen` envía la contraseña (en memoria o pidiéndola) y muestra el error nuevo con enlace a la recuperación |
| Tests | Verificación (unitarios, HTTP, integración), casos `18` y `19`, flujo `102`; nuevos: los dos ataques y la contraseña distinta |
| CPU (estimada) | `register`: igual (22–31 ms). `verify` correcto: ~22–28 ms. **Dos PBKDF2 por alta** |
| Cuentas ya sin verificar | Sin cambio: conservan su hash y deben escribirlo al verificar, o usar la recuperación |
| Cubre | Ataques 1 y 2: la cuenta nunca queda verificada con una contraseña que el dueño no escribió |
| Además no cubre | El tercero puede impedir que el dueño verifique (tras cada registro ajeno, el dueño tiene que pasar por la recuperación) y su nombre puede quedar en la cuenta |

## Alternativa B: no sobrescribir la contraseña pendiente (descartada)

Mientras haya un código vigente, un nuevo registro no cambia la contraseña.

| Aspecto | Cambio |
|---|---|
| API / migración / app | Solo una condición en `register`; sin migración ni cambios de pantalla |
| Tests | Registro repetido (unitarios e integración) |
| CPU | Como hoy |
| Cuentas ya sin verificar | Sin cambio |
| Cubre | Solo el caso en que el dueño se registra **antes** que el tercero y verifica con el código vigente |
| No cubre | Tercero que se registra primero (el dueño verifica con la contraseña ajena), código ya vencido y `change-email`. **No resuelve el problema** |

## Cuentas vinculadas con Google (todas las alternativas)

- Cuenta ya vinculada: está verificada, así que un registro responde `409` y no cambia nada. Para tener contraseña, recuperación.
- Cuenta sin verificar que entra con Google: se vincula, se anula la contraseña y se borra el código pendiente. Con A no hay contraseña que anular.
- Cuenta verificada por código y vinculada después: conserva su contraseña. Si se verificó con una contraseña ajena **antes** de este cambio, vincular Google no la quita.

## Lo que ninguna alternativa cubre

- Un tercero puede enviar correos al dueño, invalidar su código y agotar los límites de verificación (5 envíos por hora y correo). Salidas del dueño: esperar, recuperación (límites propios) o Google.
- Que el dueño entregue su código a otra persona, o que alguien lea su buzón.
- Cuentas ya verificadas con una contraseña ajena. En pruebas (solo lectura, 2026-11-28): 5 cuentas, **0 sin verificar**, 2 verificadas por código, 1 de Google y 2 sin prueba de propiedad (`email_verified_via` vacío). Las arregla la recuperación.
- Entornos con la bandera apagada: cualquiera registra cualquier correo. La bandera debe estar encendida antes de publicar.

## Comparación

| | A | C | B |
|---|---|---|---|
| Cierra los dos ataques | sí | sí | no |
| PBKDF2 por alta | 1 | 2 | 1 |
| Tamaño del cambio | mayor | menor | mínimo |
| Retira `change-email` | sí | no | no |

**Recomendación: A.** Elimina la causa (no existe contraseña antes de la prueba), cuesta un solo PBKDF2 y deja `register` cerca del límite de 10 ms. El precio es retirar «Cambiar correo» y el aviso `EMAIL_NOT_VERIFIED` del login. Las cifras de CPU son estimadas y se medirían tras implementar.

## Decisiones del usuario (2026-12-05)

Todas las opciones recomendadas:

1. **Diseño A:** una cuenta sin verificar no guarda contraseña; la fija quien envía el código correcto al verificar.
2. **Contraseña en la app:** se escribe en el registro y viaja en memoria hasta la pantalla del código. Condición: si la app se cierra o pierde esa memoria entre el registro y el código, la pantalla del código vuelve a pedirla (con test).
3. **«Cambiar correo»:** se retira (`POST /auth/verification/change-email`, `CambiarCorreoScreen`, `accesoApi.changeEmail` y su enlace). En su lugar, la pantalla del código ofrece «Usar otro correo», que lleva al registro.
4. **Login sin haber verificado:** error normal («Correo o contraseña incorrectos») más un enlace a la recuperación de contraseña.
5. **Nombre:** queda el que se envía al verificar.
6. **Momento:** ahora, antes de la introducción para usuarios nuevos.

## Contrato implementado

Fuente de verdad para quien implementa.

- **`POST /auth/register` (bandera encendida):** valida igual que hoy (campos requeridos, formato de correo, contraseña de al menos 8) pero **no calcula ni guarda hash**. Crea la cuenta con `password_hash` NULL y sin verificar o, si el correo ya pertenece a una cuenta activa sin verificar, solo actualiza el nombre y pone `password_hash` NULL (limpia hashes antiguos). Envía el código. Respuesta idéntica a la actual (409 `EMAIL_ALREADY_REGISTERED` si el correo ya está verificado; no se revela nada más). Con la bandera apagada, sin cambios (hash al registrar, cuenta verificada, token). La vía de prueba `X-Verification-Test-Code` sigue igual; la de `verified` (solo pruebas) sí calcula el hash porque crea la cuenta verificada.
- **`POST /auth/verification/verify`**, cuerpo `{ email, code, password, nombre? }`: exige correo, código de 6 dígitos y `password` de al menos 8. Errores `400 VALIDATION_ERROR`: «Correo, código y contraseña son requeridos», «El código debe tener 6 dígitos», «La contraseña debe tener al menos 8 caracteres», validados **antes** de contar intentos o límites. El hash PBKDF2 se calcula solo si el código es correcto (un solo cálculo). Con el código correcto, en una operación atómica y solo si la cuenta conserva el correo y sigue sin verificar: escribe `password_hash`, `nombre` (si se envió uno no vacío; si no, conserva el guardado), `email_verified_at` y marcador `CODE`, y borra los códigos. Devuelve sesión como hoy. Nunca se registra ni se devuelve contraseña, código ni hash.
- **`POST /auth/login`:** una cuenta sin verificar (bandera encendida) responde `401 INVALID_CREDENTIALS` sin calcular hash; `EMAIL_NOT_VERIFIED` deja de usarse.
- **`POST /auth/verification/change-email`:** retirado.
- **Migración:** ninguna (`password_hash` ya admite NULL; no se necesita `0015`). Recuperación de contraseña y Google: sin cambios; una cuenta sin verificar sigue pudiendo recuperarse (queda verificada con la contraseña del dueño del buzón).
- **App:** `RegistroScreen` pasa `password` y `nombre` en memoria a `VerificarCorreoScreen`; esta pide la contraseña si no la recibe, la valida (8 caracteres) y envía contraseña y nombre con el código, y ofrece «Usar otro correo» (lleva al registro). `LoginScreen` quita la rama `EMAIL_NOT_VERIFIED` y, tras `INVALID_CREDENTIALS`, muestra un enlace «Recuperar contraseña». Se mantiene el aviso de spam.
- **Hallazgo menor de `updateUnverifiedCredentials`** (sin filtro por correo): queda resuelto porque el correo de una cuenta ya no puede cambiar.
- **Pendiente de publicación:** `EMAIL_VERIFICATION_REQUIRED` debe estar en `true` en producción, asegurado por una prueba (`api/test/config.verificacion-produccion.test.ts`, que comprueba `api/wrangler.jsonc`: si existe un entorno `production`, su variable debe ser `"true"`); debe ampliarse al crear el entorno de producción.
- **Pruebas previstas:** registro con el correo de otro y verificación por el dueño (queda la contraseña del dueño y la del tercero no entra); correo ya verificado (409); cuenta de Google; pérdida de la contraseña en memoria (app); entrar sin verificar (error normal); recuperación de una cuenta sin verificar; verificación sin contraseña o con contraseña corta (400 sin gastar intento); código erróneo sin cálculo de hash; casos `18` y `19` de `/probar datos`; la bandera.
- **CPU prevista (sin correos reales):** registro 5–11 ms y verificación 22–28 ms (estimaciones; la medición real se anotará después).

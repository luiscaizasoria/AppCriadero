# Spec: Eliminar cuenta (auth-eliminar-cuenta)

> **Regla del proyecto (2026-10-29).** La app V1 conserva pantallas, lógica y comportamiento; solo cambia dónde guarda los datos. Esta spec **no tiene equivalente en V1** (la app local no tenía cuentas): es una **excepción técnica de V2/online** exigida por Google Play (eliminación de cuenta y de sus datos desde la app). No cambia ningún comportamiento de V1.

## Estado

**Implementado y probado en el Worker de pruebas** (2026-12-09; corrección del 401 el 2026-12-10). Sin probar en el teléfono (ni con Google) y flujo Maestro sin ejecutar. **Riesgo aceptado (Luis, 2026-12-10): la CPU del borrado no se mide.** Motivo: el borrado es idempotente (primero R2; si algo falla, D1 queda intacto y el usuario reintenta), ocurre una vez por cuenta y la comprobación de contraseña ya se midió en el login (15–32 ms, aceptado).

**Corrección 2026-12-10 (401 `ACCOUNT_DELETED`):** antes, cualquier 401 en la pantalla con el token vigente al empezar (incluido un token vencido o inválido) borraba todo `micriadero/fotos/<cuenta>/` (cola `pendientes.json` y originales sin subir). Ahora `auth.middleware.ts` responde 401 `ACCOUNT_DELETED` («La cuenta ya no existe.») solo cuando el usuario ya no existe; token vencido, firma ajena o sin token siguen con `INVALID_TOKEN`/`UNAUTHORIZED`. La app (`src/services/cuenta/limpiezaCuenta.js`, `debeLimpiarPorError`, usada por `EliminarCuentaScreen`) limpia solo con `ACCOUNT_DELETED`; con token vencido no toca la cola ni los originales, la sesión se expira y las subidas se reanudan al volver a entrar con la misma cuenta. Compatible con el APK 1.0.3 y la app actual (solo leen el status 401); el APK 1.0.3 conserva el defecto anterior (no usa esa ruta). Pruebas: 14 nuevas en `api/test/app-eliminar-cuenta-fotos.test.ts` (sin el arreglo fallan 6).

**Limpieza local ante `ACCOUNT_DELETED` en cualquier petición (decisión de Luis, 2026-12-10; solo app, sin cambios de servidor ni contrato, sin redespliegue):** sustituye lo dicho antes de que la limpieza solo ocurría en `EliminarCuentaScreen`; la limitación «fotos huérfanas» (cuenta borrada desde otro teléfono) queda resuelta.
- Ante un 401 `ACCOUNT_DELETED` en CUALQUIER petición, la app limpia los datos locales de ESA cuenta (carpeta `micriadero/fotos/<cuenta>/` con descargas, `pendientes.json` y originales sin subir; claves de introducción en SecureStore) y cierra la sesión.
- Con `INVALID_TOKEN`, `UNAUTHORIZED`, token vencido, firma ajena, otro error o sin conexión no se borra nada: solo se expira la sesión; la cola se conserva y se reanuda al volver a entrar con la misma cuenta.
- Punto central: `errorDeRespuesta` en `src/api/apiClient.js` (también la subida binaria `fotosApi.subirFoto`, que ahora pasa `auth: true, token`) llama a `procesarCuentaEliminada` en `src/services/cuenta/cuentaEliminada.js` (nuevo): valida con `debeLimpiarPorError`, toma el `sub` del token DE LA PETICIÓN, marca la cuenta y limpia con `limpiarDatosLocalesDeLaApp`. Si la sesión ya es otra, limpia solo la cuenta vieja y no cierra la sesión nueva ni descarta el criadero (cambio leve: un 401/403 tardío con token ya reemplazado ya no expira la sesión ni descarta el criadero).
- Carrera: marca en memoria por cuenta antes de borrar; `almacenFotos.js` y `motorFotos.js` no recrean carpeta, `pendientes.json` ni `.tmp` de una cuenta marcada (`vigente()` falso). Residual aceptado: ventana de milisegundos (la marca llega entre la comprobación y la escritura en `escribir`/`copiar`) y un `.part` de descarga puede quedar; `criaderoIds` solo lleva el criadero activo (las claves de «Primeros pasos» de otros criaderos quedan, sin datos sensibles).
- Pruebas: 35 nuevas en `api/test/app-cuenta-eliminada-central.test.ts`. Sin el punto central fallan 6 de 35; sin la protección de carrera falla 1 (la subida en vuelo). Las de `INVALID_TOKEN`/`UNAUTHORIZED`/sin conexión pasan también sin el cambio: son red de seguridad contra una limpieza excesiva. Revisión independiente: sin bloqueantes; menores sin cubrir: 403 tardío con otro token, TOCTOU, varios criaderos, `EliminarCuentaScreen` con doble limpieza (idempotente). Cifras: typecheck OK; unitarias 828/828 (58 archivos); integración 295/295; `expo export` Android OK.
- No comprobado: teléfono físico, `/probar smoke|completo` y el comportamiento real de `ACCOUNT_DELETED` desde otro dispositivo contra el Worker de pruebas (solo pruebas con dobles).

Lo implementado (sin migración; la siguiente sigue siendo `0016`):
- API: `POST /api/v1/auth/account/delete` (`api/src/auth/account.{service,repository}.ts`; `deleteAccountData` ejecuta el lote D1 de la tabla «Tabla D1» tras vaciar R2). Credencial incorrecta = 403; límite de 5 intentos cada 10 minutos.
- App (solo modo API): `EliminarCuentaScreen.js`, `src/api/cuentaApi.js`, `src/api/googleReautenticacion.js`, `src/services/cuenta/`, fila en `MasMenuScreen` y ruta en `MasStackNavigator`.
- Pruebas: unitarias 778, integración 295, `/probar datos` 149/149 VERDE en el Worker de pruebas (9 casos de eliminar cuenta: aislamiento, token viejo 401, R2 de A sin objeto, B intacta, 429 al sexto intento). Un borrado real de 40 aves, 15 fotos y 20 movimientos devolvió 200 con `fotosEliminadas = 15`. Revisión independiente: APROBADO.
- Flujo Maestro `pruebas/movil/flujos/esperado-fallar/106b-eliminar-cuenta.yaml`: escrito, sin ejecutar (no había emulador).

**Lo NO comprobado:** teléfono (sobre todo «Confirmar con Google»); CPU del endpoint (aceptado sin medir, ver arriba); número de subrequests con cuentas grandes (varias páginas de `list`); flujo Maestro `106b`; que `fetch` de React Native no se use con `DELETE` (no aplica: es `POST`).

**Menores de la revisión sin corregir:** el middleware añade una lectura D1 por petición autenticada y omite la comprobación si falta el binding `DB` (en producción siempre existe); (el 401 por token vencido limpiando la cola local quedó corregido el 2026-12-10).

**Límite conocido:** una subida de foto simultánea justo durante el borrado puede dejar un objeto huérfano en R2 (poco probable).

## Decisiones (resueltas)

- **D1: sí.** `jwtMiddleware` comprueba que el usuario existe (`usuarioExiste`, `auth.middleware.ts:20`, aplicado en `:91-115`); si no existe, 401 `ACCOUNT_DELETED` («La cuenta ya no existe.»; desde 2026-12-10, antes `INVALID_TOKEN`). Si falta el binding `DB` (pruebas HTTP sin base) se omite. Un error de lectura da 500 `INTERNAL_ERROR`. Cambia los routers que comparten el middleware: una lectura D1 por petición.
- **D2: no.** La palabra `ELIMINAR` se valida solo en la app; el servidor no la exige.
- **D3: no.** El servidor no exige que el ID token de Google sea reciente.
- **D4: sí.** Se borran las claves de `rate_limits` ligadas al correo y al usuario (las de IP no se pueden ligar y caducan solas).

La sección «Autenticación tras el borrado» y «Decisiones abiertas» más abajo conservan el análisis previo; prevalece esta sección.

## Fuente V1 / código real de V2 en el que se apoya

- V1 no tiene el flujo. Se reutiliza lo ya implementado: autenticación y hash (`api/src/auth/auth.repository.ts:243` PBKDF2 100 000 iteraciones, `:284` `verifyPassword`), Google (`api/src/auth/google-token.ts:88` `verificarIdTokenGoogle`; `GoogleDeps` en `auth.service.ts:100`), límites (`auth/rate-limit.repository.ts:28` `hit`; `verification.service.ts:19-27` buckets; `password-reset.service.ts:31-40` patrón de buckets propios), R2 (`fotos/fotos.types.ts:41` `BucketFotos`; `shared/fotos.ts:7` prefijo `criaderos/<id>/fotos/`).
- Orden de borrado D1 ya validado contra la base remota de pruebas: `pruebas/datos/lib/limpiar.mjs:17-40` (se reutiliza tal cual y se añaden `rate_limits`).
- El middleware `api/src/auth/auth.middleware.ts:59-80` solo verifica firma, `sub` y `email` del JWT; **no consulta D1**.

## Contrato del repositorio (cliente de la app)

No hay repositorio V1. Función nueva en `src/api/cuentaApi.js` (no sustituye nada):

```
eliminarCuenta({ password } | { idToken }) -> { eliminada: true, criaderoIds: string[], fotosEliminadas: number }
```

Lanza `ApiError` (`src/api/apiClient.js:19`) con `code` y `message` del servidor; `NETWORK_ERROR` si no hay conexión. Usa `apiFetch` con `timeoutMs: 30000` (el borrado en R2 tarda más que los 15 s por defecto). No cierra la sesión: lo hace la pantalla (ver «App»).

## Endpoints V2

### `POST /api/v1/auth/account/delete`

**Método: POST, no DELETE con cuerpo.** Motivos: la credencial viaja en el cuerpo y la semántica de un cuerpo en `DELETE` no está definida (proxies o clientes pueden descartarlo; que `fetch` de React Native lo envíe en el SDK actual es NO COMPROBADO); todos los demás endpoints de `auth` con credenciales ya son `POST` con cuerpo (`/login`, `/password/reset`, `/google`); `apiFetch` ya soporta ese patrón. Hono no presenta problema con ninguno de los dos.

- Autenticación: `Authorization: Bearer <JWT>` (`jwtMiddleware` aplicado solo a esta ruta dentro de `auth.routes.ts`; el resto de `/auth/*` sigue sin él). El `userId` sale **siempre** del JWT (`c.get('user').id`); nunca del cuerpo.
- Request (JSON, exactamente uno de los dos campos):
  - `{ "password": "<texto>" }`
  - `{ "idToken": "<ID token de Google nuevo>" }`
- Response 200: `{ "success": true, "data": { "eliminada": true, "criaderoIds": ["…"], "fotosEliminadas": 12 } }`. `criaderoIds` sirve a la app para borrar sus claves locales; `fotosEliminadas` para las pruebas.

| HTTP | `error` | Cuándo |
|---|---|---|
| 400 | `VALIDATION_ERROR` | cuerpo ausente o no JSON; ni `password` ni `idToken`; ambos a la vez; tipo distinto de texto o vacío |
| 401 | `UNAUTHORIZED` / `INVALID_TOKEN` | sin token o token inválido o vencido (middleware) |
| 401 | `ACCOUNT_DELETED` | con D1: usuario ya inexistente (middleware, desde 2026-12-10) |
| 403 | `INVALID_CREDENTIALS` | contraseña incorrecta, o la cuenta no tiene contraseña (`password_hash` NULL) |
| 403 | `INVALID_GOOGLE_TOKEN` | ID token inválido, `sub` distinto de `users.google_sub`, o la cuenta no está vinculada a Google |
| 429 | `RATE_LIMITED` | bucket `delete_account` agotado; lleva `retryAfterSeconds` y cabecera `Retry-After` (`auth.routes.ts:102-108`) |
| 503 | `GOOGLE_NOT_CONFIGURED` / `GOOGLE_UNAVAILABLE` | igual que `/auth/google` |
| 500 | `CONFIGURATION_ERROR` | falta `JWT_SECRET`; o falta el binding `FOTOS` y la cuenta tiene filas en `fotos` |
| 500 | `INTERNAL_ERROR` | fallo de R2 o de D1, o presupuesto de operaciones agotado; **sin tocar D1 si falló R2** |

**Por qué 403 y no 401 para credencial incorrecta:** `apiFetch` expira la sesión local ante cualquier 401 con `auth` (`apiClient.js:164-168`); un error de contraseña cerraría la sesión sin borrar nada. El 403 no activa `descartarCriadero` (solo para `FORBIDDEN` o `CRIADERO_NOT_FOUND`, `apiClient.js:172-190`). Es un mapeo propio de esta ruta (`statusFor` general no cambia, salvo añadir `UNAUTHORIZED` → 401). Códigos reutilizados; ninguno nuevo.

### Reautenticación por caso (decisión del usuario: contraseña, o ID token nuevo si solo Google)

1. Se cuenta el intento en `delete_account` (clave = `userId`) **antes** de calcular nada.
2. Se lee el usuario por `id` (sin filtrar `active` ni `deleted_at`: el titular siempre puede borrar sus datos). Si no existe: 401 `UNAUTHORIZED` («La cuenta ya no existe»).
3. `password`: exige `password_hash` no nulo y `verifyPassword` (PBKDF2 100 000, aceptado). Si no hay hash: `INVALID_CREDENTIALS` con mensaje «Esta cuenta no tiene contraseña. Confirma con Google.» (el titular ya está autenticado: no hay riesgo de enumeración).
4. `idToken`: `verificarIdTokenGoogle` con `GOOGLE_CLIENT_IDS`; exige `users.google_sub` no nulo y `identity.sub === users.google_sub`. No se aplica la compuerta `GOOGLE_REQUIRES_EMAIL_VERIFICATION` del login (aquí el `sub` ya vinculado es la prueba) ni `emailVerified`.

| Cuenta | `password` | `idToken` |
|---|---|---|
| Solo contraseña | sí | 403 `INVALID_GOOGLE_TOKEN` (sin `google_sub`) |
| Solo Google (`password_hash` NULL) | 403 `INVALID_CREDENTIALS` | sí, si el `sub` coincide |
| Ambos (Google vinculada con contraseña conservada, `auth.repository.ts:136`) | sí | sí |
| Sin verificar (`email_verified_at` NULL) | no puede tener JWT salvo vía recuperación; si lo tiene y hay hash, vale | idem |
| Cuenta Google sin hash | ver «Solo Google» | ver «Solo Google» |

No se comprueba `email_verified_at`: el JWT ya se emitió tras una prueba legítima de la cuenta.

### Orden de ejecución (idempotente)

1. Límite, usuario y reautenticación (arriba).
2. Resolver `criaderoIds` = `SELECT id FROM criaderos WHERE user_id = ?` (**sin** filtrar `deleted_at`).
3. **R2 primero:** por cada criadero, `FOTOS.list({ prefix: 'criaderos/<id>/', cursor, limit: 1000 })` y `FOTOS.delete(keys[])` por página (hasta 1000 claves por llamada) hasta `truncated=false`. El prefijo termina en `/`. Si `FOTOS` no existe: si hay filas en `fotos` del usuario → 500 `CONFIGURATION_ERROR` sin tocar D1; si no hay, se omite (sin binding no pudo subirse nada, `fotos.service.ts:77-78`).
4. Si R2 falla: 500 `INTERNAL_ERROR` y **D1 intacto**; el usuario reintenta y R2 continúa donde quedó (borrar es idempotente; lo ya borrado no aparece en `list`).
5. **D1 en un solo `db.batch`** (atómico: o se borra todo o nada), de hijos a padres (lista en «Tabla D1»).
6. Si el batch falla: nada cambió en D1; el usuario conserva su cuenta pero con fotos ya borradas en R2; el reintento completa. Se informa en el mensaje: «No se pudo completar. Vuelve a intentarlo.»
7. Si el usuario ya no existe (reintento tras éxito con respuesta perdida): 401 en el paso 2.
8. Presupuesto de operaciones R2: tope de 30 llamadas (`list`+`delete`) por invocación; si se agota con páginas pendientes → 500 `INTERNAL_ERROR` y el reintento sigue (no se toca D1).

Carrera aceptada: una subida de foto desde otro dispositivo entre el `list` y el batch deja un objeto huérfano en R2 (sin fila ni dueño). No se cubre (ver «Qué NO cubre»).

## Tabla D1

**Sin migración.** Origen: migraciones reales `0001`–`0015`.

- `criaderos.user_id`: `UNIQUE` en `0001:30`, **eliminado en `0003:90-112`** (reconstrucción sin `UNIQUE`). El esquema permite varios criaderos por usuario; hoy la app crea uno (`criaderos.service.ts:38-139` no limita). El borrado se escribe para **N criaderos** con subconsulta por `user_id`. (`CLAUDE.md` dice «un solo dueño por criadero»: eso es `criaderos.user_id` no nulo, no unicidad.)
- FK hacia `users`: solo `criaderos.user_id` (`RESTRICT`), `email_verification_codes.user_id` y `password_reset_codes.user_id` (`CASCADE`, `0012:37-39`, `0014:31-32`). Hacia `criaderos`: todas las demás (`RESTRICT`), salvo `criadero_configuracion` (`CASCADE`, `0003:261-264`, con `SET NULL` hacia `catalogo_items`). Entre hijas, todas `RESTRICT`: `aves` ⇄ `aves` (`padre_id`, `madre_id`), `aves`→`jaulas`, y las listadas abajo. D1 hace cumplir `foreign_keys` (la integración las activa: `test/helpers/local-d1.adapter.ts:30`).

Con `C = SELECT id FROM criaderos WHERE user_id = :u`, el batch ejecuta en este orden (23 sentencias):

| # | Sentencia | Nota |
|---|---|---|
| 1-3 | `DELETE FROM ave_historial`, `jaula_historial`, `ave_evolucion` `WHERE criadero_id IN (C)` | hijas de `aves`/`jaulas` |
| 4 | `huevos` | → `aves`, `jaulas` |
| 5-6 | `tratamientos_ave`, `diagnosticos_ave` | trat. → diag. → aves |
| 7-9 | `movimientos_financieros_historial`, `movimientos_financieros`, `bajas_ave` | contienen datos de compradores y dinero |
| 10 | `UPDATE aves SET padre_id = NULL, madre_id = NULL WHERE criadero_id IN (C)` | evita depender de la FK propia al borrar `aves` en una sola sentencia (ya usado en `limpiar.mjs:27`) |
| 11 | `aves` | |
| 12-14 | `alimentacion_jaula`, `bebida_jaula`, `sanidad_jaula` | → `jaulas` |
| 15 | `jaulas` | |
| 16-17 | `catalogo_items`, `criadero_configuracion` | los 42 ítems por criadero; `catalogos` (global) no se toca |
| 18 | `UPDATE fotos_uso SET bytes = bytes - (SELECT COALESCE(SUM(size_bytes),0) FROM fotos WHERE criadero_id IN (C)) WHERE ambito = 'global'` | **antes** de borrar `fotos`; incluye reservas sin confirmar (la reserva ya sumó bytes, `fotos.repository.ts:121-158`) |
| 19 | `DELETE FROM fotos_uso WHERE ambito IN (C)` | ámbito = `criadero_id` |
| 20 | `DELETE FROM fotos WHERE criadero_id IN (C)` | |
| 21 | `DELETE FROM rate_limits WHERE key IN (:emailKey, :userId)` | `emailKey = sha256('email:'+email)` (`verification.service.ts:65`; buckets `send_email`, `resend_cooldown`, `verify_email`, `reset_*`) y `userId` (`fotos_subida`, `delete_account`). Las claves por IP llevan sal y no se pueden ligar al usuario: **no se borran** (caducan solas; ver «NO cubre») |
| 22 | `DELETE FROM criaderos WHERE user_id = :u` | |
| 23 | `DELETE FROM users WHERE id = :u` | borrado **físico** (no `deleted_at`): libera `email` y `google_sub` (`UNIQUE`) y elimina el correo. `email_verification_codes` y `password_reset_codes` caen por `CASCADE`; la integración lo comprueba |

Sin cambios: `fotos_subidas_mensuales` (contador global del servicio, nunca se descuenta por diseño, `0015:48`) y `catalogos`.

## Autenticación tras el borrado (tokens)

Hoy el middleware no consulta D1 (`auth.middleware.ts:59-80`): un JWT vigente de un usuario borrado pasa el middleware (dura hasta 3600 s, `auth.service.ts:31`). Comportamiento actual por ruta, sin cambios: rutas con criadero → 403 `FORBIDDEN` (`fotos.routes.ts:78-96` y equivalentes; no hay 500), `GET /criaderos` → 200 con lista vacía (`criaderos.repository.ts:25-40`), `POST /criaderos` → 404 `USER_NOT_FOUND` (`criaderos.service.ts:49-57`). No hay fuga de datos ni resurrección de la cuenta, pero **no es 401**.

**Cambio mínimo (D1, aprobado e implementado el 2026-12-09; la descripción original sigue):** en `jwtMiddleware`, tras `jwtVerify`, `SELECT 1 FROM users WHERE id = ?`; si no existe → 401 (inicialmente `INVALID_TOKEN`; desde 2026-12-10 `ACCOUNT_DELETED`, «La cuenta ya no existe.»), que la app ya trata como sesión vencida (`apiClient.js:164-168`). Solo comprueba existencia (no `active`/`deleted_at`: no rechaza nada que hoy se acepte salvo cuentas ya inexistentes). Coste: una lectura D1 por petición autenticada en los 14 routers que lo comparten; las pruebas HTTP que montan el middleware sin `DB` necesitarán un `DB` falso o un comprobador inyectable (`crearJwtMiddleware({ usuarioExiste })`); cuántas pruebas rompe: NO COMPROBADO. Alternativa: no cambiar nada (comportamiento actual) y que la propia ruta de borrado responda 401 si el usuario no existe.

## Límite de intentos

Bucket nuevo `delete_account` en un mapa propio del módulo (patrón de `PASSWORD_RESET_LIMITS`), `{ windowMs: 600_000, max: 5 }`, clave = `userId`, usando `RateLimitRepository.hit` (`rate-limit.repository.ts:28`) y devolviendo `RATE_LIMITED` con `retryAfterSeconds`. Cuenta todas las peticiones (aciertos y fallos) y se aplica **antes** del PBKDF2 o de la verificación de Google, para que un JWT robado no queme CPU. Se borra con el resto de `rate_limits` del usuario (#21). Sin dependencia de `EMAIL_VERIFICATION_REQUIRED`.

## CPU y subrequests (Workers Free: 10 ms CPU; 50 subrequests por invocación)

- **CPU:** un único PBKDF2 de 100 000 iteraciones (igual coste que el login, medido 15 ms y aceptado como riesgo en `CLAUDE.md`) o una verificación RS256 de Google (JWKS en caché por isolate; la primera vez añade una petición de red). `list`/`delete` de R2 y D1 son E/S, no CPU. Riesgo: mismo nivel que el login.
- **Subrequests/consultas (estimación):** D1 individuales ≈ 4 (límite, usuario, criaderos, y conteo de `fotos` solo sin binding) + 1 batch (23 sentencias; si cada sentencia cuenta como consulta, ≈ 27) + R2: por criadero 1 `list` + 1 `delete` por cada 1000 objetos (con 100 MB de tope por criadero y fotos pequeñas, ≤ 10 llamadas). Total ≈ 15-40, bajo 50; el tope interno de 30 llamadas R2 evita pasarse. **Si el batch cuenta cada sentencia como consulta y hay varios criaderos, el margen es estrecho: NO COMPROBADO.**
- **Decisión 2026-12-10: la CPU no se mide (riesgo aceptado).** Lo siguiente queda como referencia, no como pendiente. Qué se podría medir en el Worker de pruebas (`--env test`, solo con aprobación): CPU del endpoint con contraseña y con Google (`wrangler tail`); número de subrequests con una cuenta de 1 criadero y ~300 fotos y otra con ~1500 objetos (2 páginas de `list`); si falla por «too many subrequests»; latencia total (el cliente espera hasta 30 s).

## App (solo modo API)

Pantalla nueva `src/screens/acceso/EliminarCuentaScreen.js`, ruta `EliminarCuenta` en la pila de Más. Patrón: pantalla de Más en modo API como `PrimerosPasosScreen.js`, con `CampoTexto`, `CampoContrasena` y `MensajeError` (`componentesAcceso.js:139,193`), `Boton`, `useGuardaEnvio` y `useValidacion` (como `NuevaContrasenaScreen.js`).

- **Textos de qué se borra** (visibles antes de confirmar): «Se eliminará tu cuenta y todos tus datos: criaderos, aves, jaulas, huevos, finanzas, clientes, catálogos y fotos. No se puede deshacer. No hay copia de seguridad ni período de gracia.»
- **Doble confirmación:** (1) escribir exactamente `ELIMINAR` (comparación en la app, sin distinguir mayúsculas ni espacios en los extremos); (2) reautenticación. El botón rojo «Eliminar mi cuenta» se habilita con la palabra correcta y una credencial rellena.
- **Cómo sabe la app el tipo de cuenta:** no lo sabe y **no se añade dato a la sesión ni endpoint** (`sesion.js` solo guarda token, expiración y criadero; las respuestas de login no traen el método). Opción más simple y correcta: la pantalla ofrece **dos métodos**: campo «Contraseña» y botón «Confirmar con Google» (visible con el mismo criterio que `BotonGoogle.js`). La cuenta solo-Google que escriba contraseña recibe `INVALID_CREDENTIALS` con el mensaje «Esta cuenta no tiene contraseña. Confirma con Google.» y la pantalla resalta el botón de Google.
- **Google:** nuevo `src/api/googleReautenticacion.js` (no modifica `googleAuth.js`; importa `GoogleNoDisponibleError` y `mensajeErrorGoogle`) con `obtenerIdTokenGoogle()`: misma librería y `webClientId` que `googleAuth.js:84-176`, pero devuelve el `idToken` sin llamar a `/auth/google` ni guardar sesión. Cancelado → vuelve sin error. Un `signIn` interactivo da un token recién emitido; el servidor no comprueba su antigüedad (ver D3). Opcional tras borrar: `GoogleSignin.signOut()` para que la próxima vez se pida cuenta.
- **Estados:** `guardando` bloquea doble toque (`useGuardaEnvio`) y vuelta atrás mientras dura (hasta 30 s); texto «Eliminando tu cuenta…». Error de red (`NETWORK_ERROR`): mensaje «Sin conexión. No se borró nada. Revisa tu internet e inténtalo de nuevo.»; nada local se toca ni se cierra sesión. Cualquier otro error de API (403, 429 con segundos de espera, 500, 503): mensaje del servidor, **sin cerrar sesión** y sin limpieza local.
- **Al terminar con éxito** (orden, cada paso en `try/catch` propio para que uno que falle no impida los demás; `sub` y token se leen **antes** de cerrar sesión):
  1. borrar caché, archivos propios y cola de subidas de la cuenta: nueva función del motor `eliminarCuenta(sub)` (más `almacen.eliminarCuenta(sub)`) que borra **todo** `micriadero/fotos/<sub>/` (incluye `pendientes.json` y fotos sin subir; `limpiarCuenta` nunca borra lo pendiente, `almacenFotos.js:300-315`), vacía su caché en memoria (`memoria`) y las pausas;
  2. borrar de SecureStore `claveRecorrido(sub)` y `claveTarjeta(sub, id)` para cada `criaderoIds` (`introduccionLogica.js:174-185`) con una función nueva `borrarDatosCuenta(sub, criaderoIds)` en `introduccionAlmacen.js` (usa `SecureStore.deleteItemAsync`, nunca lanza);
  3. `cerrarSesion()` (`sesion.js:291`): borra token y criadero y avisa a los oyentes; `App.js` vuelve a acceso al quedar sin token.
- **401 del propio endpoint (corregido 2026-12-10):** solo el 401 `ACCOUNT_DELETED` (la cuenta ya no existe, p. ej. respuesta de éxito perdida) ejecuta los pasos 1-3. Un 401 por token vencido, inválido o ausente no limpia nada (la sesión se expira y la cola de subidas se conserva). Desde el mismo día esa limpieza ocurre en el punto central del cliente para cualquier petición (ver «Estado»).
- Entrada: una fila «Eliminar mi cuenta» en `MasMenuScreen.js`, bajo «Cerrar sesión» (`:261-282`), solo con `USAR_API`, `testID="mas-eliminar-cuenta"`, color de peligro; y su `Stack.Screen` en `MasStackNavigator.js` (junto a `PrimerosPasos`, `:129-139`) con `require` diferido.

## Archivos (lista cerrada)

**Crear (API):** `api/src/auth/account.service.ts`, `api/src/auth/account.repository.ts`; pruebas `api/test/account.service.test.ts`, `api/test/helpers/fake-account.repository.ts` (con cubo R2 falso), `api/test/routes.account.test.ts`, `api/test/integration/account.d1.test.ts`.
**Modificar (API):** `api/src/auth/auth.routes.ts` (ruta, mapeo 403, `UNAUTHORIZED`→401, `FOTOS` en `Env`, inyección en `createAuthRouter`), `api/src/auth/auth.factory.ts` (`createAccountService`), `api/src/auth/auth.types.ts` (tipos de request/response y cubo con `list`/`delete(keys[])`), y, si se aprueba D1, `api/src/auth/auth.middleware.ts` (+ su prueba).
**Crear (app):** `src/screens/acceso/EliminarCuentaScreen.js`, `src/api/cuentaApi.js`, `src/api/googleReautenticacion.js`.
**Modificar (app):** `src/services/fotos/almacenFotos.js` y `motorFotos.js` (`eliminarCuenta`), `src/services/introduccion/introduccionAlmacen.js` (`borrarDatosCuenta`), y las dos pantallas V1: `src/screens/MasMenuScreen.js` y `src/navigation/MasStackNavigator.js` (**octava excepción aprobada a pantallas V1**, solo modo API).
**Pruebas de integración de plataforma:** caso nuevo en `pruebas/datos` y flujo Maestro nuevo en `pruebas/movil/flujos` (número libre siguiente).
No se toca ninguna migración, `wrangler.jsonc` ni secretos (el binding `FOTOS` solo existe en `env.test`, `wrangler.jsonc:16`).

## Excepciones técnicas por pasar a online

- Endpoint y borrado en la nube con R2 (no existía en V1; exigido por Google Play).
- Autenticación: reautenticación por contraseña o por ID token de Google.
- Errores de red: la pantalla distingue falta de conexión y no cierra sesión.
- Octava excepción a pantallas V1: fila en `MasMenuScreen` y ruta en `MasStackNavigator`.

## Casos de prueba (no hay paridad V1)

**Unitarias del service (fakes):** contraseña correcta borra y devuelve `criaderoIds`; contraseña incorrecta → `INVALID_CREDENTIALS` sin tocar R2 ni D1; cuenta sin hash + `password` → mensaje de Google; `idToken` con `sub` distinto → `INVALID_GOOGLE_TOKEN`; cuenta sin `google_sub` + `idToken`; ambos campos o ninguno → `VALIDATION_ERROR`; sexto intento en 10 min → `RATE_LIMITED` sin PBKDF2; fallo de `list`/`delete` de R2 → `INTERNAL_ERROR` y el repositorio de D1 **no** recibe el batch; fallo del batch → `INTERNAL_ERROR` y reintento correcto; varias páginas con `cursor`; presupuesto de 30 llamadas agotado; sin binding y con filas en `fotos` → `CONFIGURATION_ERROR`; usuario inexistente → 401; `userId` del cuerpo ignorado.
**HTTP (`app.request`):** sin token 401; token inválido 401; mapeo 403/429 (con `Retry-After`)/503; cuerpo no JSON → 400; el JWT de un usuario ya borrado → 401 (si se aprueba D1).
**Integración D1 (`foreign_keys` ON):** sembrar **todas** las tablas (usuario con 2 criaderos, aves con padre/madre, huevos, diagnósticos y tratamientos, baja con venta y sus 2 ingresos y su historial, jaulas con cuidados, 42 ítems de catálogo, configuración, fotos confirmadas y reservada, `fotos_uso` por criadero y global, códigos de verificación y de recuperación, `rate_limits` por correo y por usuario); tras borrar: cero filas del usuario en todas, `fotos_uso.global` restado exactamente, filas de otro usuario y `fotos_subidas_mensuales`/`catalogos` intactos, y el correo y el `google_sub` pueden registrarse otra vez. Un fallo forzado a mitad del batch deja todo intacto.
**`/probar datos` (dos cuentas A y B):** A sube fotos y las descarga por enlace; A elimina → 200; el objeto R2 de A ya no existe (el enlace firmado da 404; con los secretos S3 correctos); token viejo de A → 401 (con D1) o 403 en rutas de criadero (sin D1); B intacta y sus fotos descargables; `fotos_uso` coherente tras restar; A puede registrarse otra vez con el mismo correo; reintento tras éxito → 401. Aplican los límites de 5 `register`/hora por IP (`register_ip`): no encadenar dos corridas en una hora.
**Maestro (emulador):** cuenta desechable con bypass → Más → «Eliminar mi cuenta» → palabra incorrecta (botón deshabilitado) → `ELIMINAR` + contraseña errónea (error, sigue dentro) → contraseña correcta → pantalla de acceso → login con esa cuenta da «Correo o contraseña incorrectos». Google en emulador: NO COMPROBADO (solo teléfono con el build de EAS).

## Decisiones abiertas (históricas; resueltas arriba: D1 sí, D2 no, D3 no, D4 sí)

- **D1:** añadir al middleware JWT la comprobación de existencia del usuario (recomendada, cambia las 14 rutas con una lectura extra) o conservar el comportamiento actual (403/200 vacío/404, nunca 500).
- **D2:** si el servidor también exige `confirmacion: "ELIMINAR"`. Propuesta: **no**, la palabra es solo de la app (la reautenticación ya protege el endpoint).
- **D3:** si el servidor exige que el ID token de Google sea reciente (p. ej. `iat` dentro de 5 min). Propuesta: **no** (`verificarIdTokenGoogle` no devuelve `iat`; el riesgo exige JWT y token de Google robados a la vez).
- Se borran también las claves de `rate_limits` ligadas al correo y al usuario; la alternativa (dejarlas caducar) deja un hash de correo hasta 24 h porque la limpieza solo corre en `register`.

## Qué NO cubre

- Reversión, copia previa, período de gracia, tareas programadas o tabla de pendientes (decisión: borrado inmediato e irreversible).
- Objetos huérfanos en R2 por subidas concurrentes durante el borrado, o previos a la fila `fotos`; no hay barrido posterior.
- Sesiones de otros dispositivos en la app (el token vence solo ≤ 60 min; sin D1 no se invalida antes); los datos locales de otros teléfonos.
- Filas de `rate_limits` por IP (sal; no ligables) y el contador mensual global `fotos_subidas_mensuales`.
- Correos ya enviados, registros del Worker (`console.error`, sin datos personales) y copias de Cloudflare fuera del servicio.
- Revocar el acceso de la app en la cuenta de Google del usuario (`revokeAccess`): opcional, fuera de la primera versión.
- Datos de V1 en SQLite local (la app en modo API no los usa).
- Rechazar `ELIMINAR` en el servidor (D2) y la antigüedad del ID token (D3).

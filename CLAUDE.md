# Criadero Kikirikis

App móvil (React Native + Expo, V1 local con SQLite) en evolución a V2 **online-first**: backend en `api/` con TypeScript, Cloudflare Workers, Hono y D1. Idioma de trabajo: español.

## Estado actual

- `src/`, `App.js`, `app.json`: app móvil V1 (v1.0.3), funcional y local. Nombre visible **MiCriadero** y paquete de Android `com.luiscaizasoria.micriadero` (2026-11-24); el `slug`, el `projectId` de EAS y los nombres de infraestructura (Workers, D1, carpeta) conservan «Kikirikis». Es la **referencia funcional y el contrato**; no se reescribe ni se elimina hasta que existan y se validen los endpoints V2 equivalentes.
- `api/`: backend V2. Implementado: `GET /api/v1/health`, `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/criaderos`, `GET /api/v1/criaderos` y `GET /api/v1/criaderos/:criaderoId` (criaderos del usuario y detalle con el correo de la cuenta; las rutas de onboarding y configuración se retiraron el 2026-12-07 y la columna `onboarding_completado` queda sin uso) y, bajo `/api/v1/criaderos/:criaderoId/jaulas`, `GET` (activas o `?estado=INACTIVA`), `GET /:jaulaId`, `POST`, `PUT /:jaulaId` y `DELETE /:jaulaId` (baja lógica). Jaulas es el módulo piloto: el cliente REST de la app (`src/repositories/JaulaRepository.api.js`) se activa con `EXPO_PUBLIC_DATA_SOURCE=api`; sin esa variable la app usa SQLite como V1. **Catálogos** (rama `trabajo/migracion-nube`, 2026-10-31): bajo `/api/v1/criaderos/:criaderoId/catalogos`, `GET /`, `GET /:catalogoCodigo`, `GET` y `POST /:catalogoCodigo/items`, `PUT` y `DELETE /:catalogoCodigo/items/:itemId` (desactivar = `activo 0`); plantilla de 42 ítems por criadero; cliente `ConfiguracionRepository.api.js` con la misma bandera y, como excepción aprobada, las lecturas de catálogo de Alimentación, Bebida y Salud (`documents/specs/catalogos.md`).
- **Recuperación de contraseña** (2026-11-28): migración `0014` (`password_reset_codes`, solo aditiva; aplicada en integración y en la base remota de pruebas), `POST /auth/password/forgot` y `POST /auth/password/reset`, pantallas de acceso nuevas; los códigos de verificación y de recuperación van ligados al correo; sin probar aún en el teléfono (`documents/specs/auth-recuperacion-contrasena.md`).
- **Fotos en R2** (2026-12-06): migración `0015` (aplicada en integración y en la base remota de pruebas), `PUT /criaderos/:criaderoId/fotos/:fotoId` y `POST .../fotos/enlaces` en `api/src/fotos/`, binding `FOTOS` y topes solo en `env.test`; tope por usuario de 120 subidas por hora si el criadero tiene menos de 24 h (`criaderos.created_at`) y 60 en el resto, contando los rechazos (2026-12-07; Inicio puede esperar hasta 8 s y, con el dev client sin `expo-image-manipulator`, una foto grande se avisa y no se guarda). App en modo API: `src/api/fotosApi.js`, `src/services/ImageService.js` y `src/services/fotos/` (caché por cuenta, cola de subida y descarga; sin cambios en pantallas); verificadas de punta a punta en el Worker de pruebas el 2026-12-09 (descarga real, enlaces firmados, aislamiento; `/probar datos` 140/140; `R2_ACCESS_KEY_ID` son 32 hexadecimales); falta probar en dispositivo y un build nativo (`documents/specs/fotos-r2.md`).
- Pendiente (no asumir que existe): activar Google (exige la bandera de verificación encendida, proveedor de correo, clientes de Google Cloud y el build real con EAS, aún sin verificar), `/auth/me`, refresh token y probar las fotos en dispositivo.
- Migraciones D1 en `api/migrations/`: `0001` a `0004` aplicadas y `0005` (jaulas) aplicada en local, en pruebas y en la base remota de pruebas `criadero-kikirikis-test` (Worker `criadero-kikirikis-api-test`, `--env test`); la base remota `criadero-kikirikis-dev` llega a `0004` y no se toca sin orden expresa. **Aves** (rama `trabajo/migracion-nube`, 2026-11-01): migración `0006` (aves, ave_evolucion, ave_historial, jaula_historial, diagnosticos_ave), API bajo `/criaderos/:criaderoId/aves` y cliente `AveRepository.api.js` (más fachadas de CicloVida, EvolucionAve y EstadoSalud); `0006` aplicada en local, en pruebas en memoria y en la base remota de pruebas (Aves probado contra el Worker de pruebas y en el emulador; pendiente en el teléfono; `documents/specs/aves.md`). **Cuidados de jaula** (2026-11-02): migración `0007` (alimentacion_jaula, bebida_jaula, sanidad_jaula; aplicada también en la base remota de pruebas), API bajo `/criaderos/:criaderoId/jaulas/:jaulaId/{alimentacion,bebida,sanidad}` (más `GET /alimentacion` y `fechaCreacion` en el historial de jaula) y clientes con fachada (`Alimentacion`, `Bebida`, `SanidadJaula` e `Historial`); excepción aprobada a las pantallas V1: `try/catch` con `Alert` en `AlimentacionJaulaScreen` y `BebidaJaulaScreen` (errores de red; `documents/specs/cuidados-jaula.md`). **Salud** (2026-11-02): migración `0008` (`tratamientos_ave`; aplicada también en la base remota de pruebas), API en `api/src/salud/` (`POST /criaderos/:criaderoId/aves/:aveId/diagnosticos`, `GET .../salud`) y cliente `SaludRepository.{js,sqlite.js,api.js}` con fachada (`actualizarEstadoSaludAve` omitida por decisión del usuario); excepciones aprobadas a `SaludAveScreen`: dos `Alert.alert` en los `catch` y guarda de `ave` nula (`documents/specs/salud.md`). **Huevos** (2026-11-03): migración `0009` (`huevos`; aplicada también en la base remota de pruebas), API bajo `/criaderos/:criaderoId/aves/:aveId/huevos` y `/criaderos/:criaderoId/huevos/{siguiente-codigo,produccion/*}`, código `H`+6 dígitos por criadero, periodos en UTC, y clientes `HuevoRepository` y `ProduccionRepository` con fachada; excepción aprobada: un `Alert` de carga en `ProduccionHuevosScreen` (`documents/specs/huevos.md`). **Genealogía** (2026-11-03): sin endpoint ni migración; `GenealogiaRepository.{js,sqlite.js,api.js}` reutiliza el algoritmo de V1 y lee las aves con `GET /aves?estado=ACTIVA|VENDIDA|FALLECIDA`; sexta excepción aprobada a pantallas V1 (`GenealogiaAveScreen.js`, ids `String` por UUID; sin `Alert` en el `catch`) (`documents/specs/genealogia.md`). **Ciclo de vida** (2026-11-03): nuevo `GET /api/v1/criaderos/:criaderoId/aves/:aveId/evolucion` (solo lectura, sin migración); `CicloVidaRepository.api.js` reúne en el cliente historial, evolución, salud y huevos (ahora también las bajas); sin excepción de pantalla (`documents/specs/ciclo-vida.md`). **Bajas** (2026-11-04): migración `0010` (`bajas_ave`, `movimientos_financieros`; aplicada también en la base remota de pruebas), API en `api/src/aves/` (`POST /criaderos/:criaderoId/aves/:aveId/muerte`, `POST .../venta`, `GET .../bajas`; una venta escribe 2 ingresos en `movimientos_financieros`), `BajaAveRepository.{js,sqlite.js,api.js}` y `obtenerBajaAve` leyendo `GET /bajas`; sin excepción de pantalla (`documents/specs/bajas.md`). **Finanzas** (2026-11-04): migración `0011` (`movimientos_financieros_historial`; aplicada también en la base remota de pruebas), API en `api/src/finanzas/` (11 endpoints bajo `/criaderos/:criaderoId/finanzas`: resumen por periodo, movimientos, ingresos y egresos, edición con historial, corrección de venta y consolidados por categoría y mensual), `FinanzasRepository.{js,sqlite.js,api.js}` con fachada (`obtenerIngresos` y `obtenerEgresos` omitidas); importes `REAL` sin redondeo, periodos en UTC y paridad con V1 comprobada con el código real de V1; sin excepción de pantalla (`documents/specs/finanzas.md`); Clientes, Reportes, Alertas e Inicio (solo lectura, sin migración) ya tienen cliente `.api.js`. **Verificación de cuenta por código** (2026-11-16): migración `0012` (`email_verification_codes`, `rate_limits`; aplicada también en la base remota de pruebas), endpoints `POST /auth/verification/{verify,resend}` (desde 2026-12-05 la contraseña se fija al verificar, `register` no guarda hash, el login de una cuenta sin verificar da `INVALID_CREDENTIALS` y `change-email` está retirado; `documents/specs/auth-cuenta-sin-verificar.md`), bandera `EMAIL_VERIFICATION_REQUIRED` encendida solo en el Worker de pruebas (apagada en el resto), con correo real por Gmail SMTP (`EMAIL_PROVIDER=gmail-smtp`, probado el 2026-11-24; el paso a Resend con dominio propio queda pendiente) (`documents/specs/auth-verificacion-google.md`). **Google** (2026-11-17): `POST /auth/google` y botón «Continuar con Google»; responde 403 `GOOGLE_REQUIRES_EMAIL_VERIFICATION` mientras la bandera no sea `true`; migración `0013` (`users.email_verified_via`: `CODE`, `GOOGLE` o NULL; aplicada también en la base remota de pruebas) y al vincular Google a una cuenta con marcador NULL se anula su contraseña; librería `@react-native-google-signin/google-signin` fijada en 16.1.5 exacta y **sin plugin en `app.json`** (con opciones por defecto aplica Firebase y rompe el build de Android sin `google-services.json`; se enlaza por autolinking). Solo development build, no Expo Go (`expo-dev-client` instalado; `eas.json` con perfil `development`). Arranque: Expo Go `npx expo start --go --tunnel --port 8090`; dev client `npx expo start --dev-client` (sin `--go`, con dev-client, Expo arranca en dev client). `GOOGLE_CLIENT_IDS` lleva el ID del cliente Web (`azp` no se valida). Pasos manuales y estado: `documents/specs/auth-verificacion-google.md`.

## Decisiones vigentes (online-first)

- Escritura y lectura: app → API → D1/R2 → respuesta → UI. **D1 es la fuente de verdad** de datos estructurados y **R2** de imágenes y archivos. D1 guarda `r2_object_key` y metadatos, nunca binarios.
- SQLite de V1 es legado y no gobierna el negocio de V2.
- Identidad: email/contraseña hoy; objetivo Google ID Token → `POST /api/v1/auth/google` → el backend emite **JWT propio** (HS256, `jose`, 3600 s). No usar el token de Google en las demás llamadas.
- Multi-tenancy: `users 1—N criaderos 1—N entidades`. Las entidades llevan `criadero_id`; no duplicar `user_id` (la propiedad se resuelve por `criaderos.user_id`). `userId` nunca viene en el body.
- Solo propietario del criadero; sin roles ni membresías por ahora.
- IDs `TEXT` con UUID v7; `deleted_at` donde V1 da de baja o desactiva. Las peticiones de los módulos nuevos no exigen `version` (V1 no tiene concurrencia); ninguna petición actual la envía (las rutas de `criaderos` que la usaban se retiraron el 2026-12-07; las columnas se conservan).
- API versionada bajo `/api/v1`, JSON por HTTPS, sin .NET.

## Objetivo y regla del proyecto (decisión del usuario, 2026-10-29)

- La app móvil V1 **conserva pantallas, lógica y comportamiento** y solo cambia **dónde guarda los datos**: de SQLite local a la API en la nube (D1 + R2, con login). Cada repositorio de V1 (`src/repositories/`) se reemplaza por un **cliente REST con la misma interfaz** (mismos nombres de función, mismo objeto devuelto, mismos errores).
- **Regla por defecto: replicar V1 tal cual.** V2 empieza sin datos de usuario, solo con catálogos. Si V1 no lo hacía, V2 tampoco: no se añaden validaciones, límites, rechazos ni comportamientos más estrictos en el servidor. Se conservan los códigos y mensajes de error de V1 para que las pantallas muestren lo mismo.
- **Solo se permiten diferencias que exija el paso a online:** IDs UUID v7, `criadero_id`, imágenes en R2, autenticación y errores de red (las pantallas necesitan estados de carga y de error de red). Se anotan en la spec del módulo como "excepciones técnicas".
- No hay importación de datos de V1 ni mapeo de IDs en el alcance actual. Procedimiento de migración de un módulo: skill `migrar-repositorio-a-api`.

## Proceso de trabajo vigente (decisión del usuario, 2026-11-07)

- El usuario valida los cambios en su teléfono con Expo Go; Claude Code levanta Expo por túnel y le da la URL y el QR (URL del Worker solo en variables de entorno).
- El emulador, `/probar smoke` y `/probar completo` **solo si el usuario lo pide o el cambio es extremadamente grande**; no son rutina. Se mantienen: typecheck y unitarias antes de entregar, y `/probar datos` solo si se toca la API o el dinero.
- Flujo ligero por cambio: un implementador y una revisión; sin spec larga salvo necesidad; subagentes solo cuando aporten. Informes de máximo 25 líneas (qué cambió, qué probar, qué falló).
- Orden del plan: (1) prueba final del usuario en el teléfono, (2) fotos en R2, (3) login con Google, (4) ambientes de pruebas y producción, (5) retiro de SQLite con respaldo.
- **Fase UX CERRADA (2026-11-10):** variante «Pajarera tropical», fuentes Fredoka (títulos, botones, números) y Nunito (cuerpo), mascota SVG; dependencias añadidas: expo-font, expo-linear-gradient, react-native-svg y @expo-google-fonts/*. Reglas del tema: tokens en `src/theme/`, componentes en `src/components/`, máximo 2 degradados por pantalla, toques ≥44, contraste AA, sin verde ni amarillo como marca, avisos de éxito no bloqueantes (`Aviso`/`useAvisoExito`; los `Alert` de error y confirmación se mantienen). Lógica de negocio, datos, paridad y mensajes de error de las APIs no cambian; los cambios de texto o estructura rompen los flujos de `pruebas/movil`. Último `/probar completo` VERDE (2026-11-10, 29 PASO, 0 regresiones, 73,1 min). Detalle: `documents/ux/inventario-cambios.md`.

## Decisiones del usuario (2026-11-28; sustituyen al «Orden del plan» anterior)

- Todo gratis: Workers Free; CPU de registro (24 ms) y login (15 ms) como riesgo aceptado hasta una versión posterior. Sin dominio propio: Gmail SMTP (va a spam, 80 envíos/día; la app debe avisar de revisar spam). Prueba cerrada de Play al terminar el desarrollo (12 testers, 14 días).
- Orden: 1) recuperación de contraseña, 2) introducción para usuarios nuevos, 3) fotos en R2 antes de producción, 4) ficha de Play Console en paralelo (privacidad en GitHub Pages), 5) Google fuera de Testing, 6) ambientes y despliegue. Por comprobar: si R2 exige método de pago.
- **Introducción para usuarios nuevos** (2026-12-05, solo app, sin API ni migración): recorrido de 3 pantallas antes de crear el criadero (solo si `GET /criaderos` llega vacío y no se saltó) y tarjeta «Primeros pasos» en Inicio (criadero, jaula, ave) con fila en Más; estado «visto», «oculta» y «completada» en SecureStore por cuenta y criadero. **Séptima excepción aprobada a pantallas V1**, solo modo API: un bloque en `InicioScreen.js`, una fila en `MasMenuScreen.js` y su ruta en `MasStackNavigator.js` (`documents/specs/introduccion-usuario-nuevo.md`).
- **Eliminar mi cuenta** (2026-12-09, requisito de Google Play; spec `documents/specs/auth-eliminar-cuenta.md`; sin migración): `POST /api/v1/auth/account/delete` (credencial en el cuerpo: contraseña o ID token de Google; incorrecta = 403; 5 intentos/10 min), borrado inmediato e irreversible: R2 primero, después un `db.batch` de hijos a padres y por último `users`; `jwtMiddleware` comprueba ahora que el usuario existe (401 `ACCOUNT_DELETED` solo cuando la cuenta ya no existe; token vencido o inválido siguen con `INVALID_TOKEN`; ante `ACCOUNT_DELETED` en cualquier petición la app limpia las fotos y claves locales de esa cuenta y cierra la sesión, 2026-12-10). App: pantalla `EliminarCuentaScreen` (escribir ELIMINAR + reautenticación) y limpieza local. **Octava excepción aprobada a pantallas V1**, solo modo API: una fila en `MasMenuScreen.js` y su ruta en `MasStackNavigator.js`. Probado en el Worker de pruebas (`/probar datos` 149/149); CPU del endpoint sin medir (riesgo aceptado, sin medir, decisión 2026-12-10); sin probar en teléfono. El perfil `production` de `eas.json` fija `EXPO_PUBLIC_DATA_SOURCE=api` (falta fijar `EXPO_PUBLIC_API_URL` al construir).
- **Versión 1.0.4** (2026-12-31; sin migración; specs `ficha-ave-pdf.md` y `tutorial-guiado.md`). Excepciones aprobadas a pantallas V1, solo modo API:
  - Novena: `SeleccionCriaderoScreen`, provincia o estado, ciudad y teléfono (E.164 con selector de país) opcionales; sin correo de contacto.
  - Décima: `NuevaAveScreen` y ciclo de vida, la foto de alta es el primer registro de la evolución.
  - Undécima: `DetalleAveScreen`, botón «Generar ficha PDF».
  - Duodécima: `MasMenuScreen`, fila «Ver tutorial de nuevo».
  - Decimotercera: capa del tutorial sobre las pantallas principales (`App.js`, `BarraPestanas`, `AvesScreen`, `NuevaAveScreen`, `DetalleAveScreen`).

## Fuera de alcance (no implementar sin orden expresa)

- Sincronización SQLite ↔ D1, cola offline, resolución de conflictos, motor offline-first.
- Lotes de aves, otras especies o producto agropecuario genérico: las aves son registros individuales.
- Roles, invitaciones, hard delete de aves (se usa baja), guardar imágenes en D1.
- Reintroducir `@cloudflare/vitest-plugin` / `vitest-pool-workers` (falló con `node:process`/workerd).
- Migrar toda la app móvil de una vez: se reemplaza repositorio por repositorio.

## Arquitectura del backend

```text
routes -> factory -> service -> repository -> D1
```

- **routes** (`*.routes.ts`): parsean parámetros y body, aplican middleware, obtienen el usuario, validan ownership y mapean errores a HTTP. Sin SQL ni lógica de negocio.
- **factory** (`*.factory.ts`): construye repositorio y servicio; permite inyectar fakes en tests.
- **service** (`*.service.ts`): reglas de negocio, idempotencia y concurrencia. No importa Hono.
- **repository** (`*.repository.ts`): SQL con prepared statements y `batch` para operaciones atómicas. Sin lógica HTTP.
- **types** (`*.types.ts`): contratos de request/response y errores.
- `api/src/app.ts` compone Hono y monta routers (inyectables en tests); `api/src/index.ts` exporta el Worker. Módulos existentes: `auth/`, `criaderos/`, `catalogs/`, `jaulas/`, `aves/`, `cuidados/`, `salud/`, `huevos/`, `finanzas/`.
- Antes de consultar o modificar un recurso de un criadero, validar ownership (`criaderos.id = ? AND user_id = ? AND deleted_at IS NULL`); si no es propietario, `403 FORBIDDEN`. No filtrar datos de otro criadero.

## Comandos (ejecutar desde `api/`)

| Comando | Qué hace |
|---|---|
| `npm run dev` | `wrangler dev` (local, leer el puerto de `Ready on http://127.0.0.1:XXXX`; no asumir 8787/8788) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | `vitest --exclude test/integration/**` (unitarias y HTTP; usar `npm test -- --run` para una sola pasada) |
| `npm run test:integration` | `vitest --run test/integration` (D1 local con `better-sqlite3`) |
| `npm run deploy` | `wrangler deploy` — **solo con orden explícita** |

Validación antes de proponer un commit: `npm run typecheck`, `npm test -- --run`, `npm run test:integration` y `git diff --check`. Entorno validado: Node 22 (`nvm use 22`).

`test:integration` usa una base SQLite **en memoria** con las migraciones de `api/migrations/` aplicadas en cada ejecución (`LocalD1Adapter`): no toca la base local de desarrollo de Wrangler (`.wrangler/state`) ni ninguna remota. Requiere `better-sqlite3`, que trae binarios precompilados: instala `api/` con `npm ci --ignore-scripts` (su script de instalación intenta recompilar y falla sin Python ni Visual Studio, pero no hace falta). Pide confirmación antes de ejecutarlo.

Migraciones locales: `npx wrangler d1 migrations apply criadero-kikirikis-dev --local`. Cualquier comando con `--remote` requiere autorización expresa.

## Convenciones de código

- TypeScript explícito; sin `any` salvo en fronteras de test/adaptadores justificadas (`type AppRouter = Hono<any, any, any>` es la excepción conocida).
- Dominio y campos en español; **API en camelCase**, **SQL en snake_case**.
- Respuesta de éxito `{ "success": true, "data": … }`; error `{ "success": false, "error": "CODIGO", "message": "…" }`. Los códigos de error son estables (p. ej. `VALIDATION_ERROR`, `UNAUTHORIZED`, `INVALID_TOKEN`, `FORBIDDEN`, `CRIADERO_NOT_FOUND`); reutilizar los existentes antes de crear otros.
- No sobrediseñar ni eliminar funcionalidades para simplificar. Cambios pequeños y revisables.
- Migraciones D1: nunca editar una aplicada; todo cambio va en `NNNN_descripcion.sql` nueva (siguiente: `0016`). Ver `.claude/rules/api-migraciones-d1.md`.

## Pruebas

- Tres niveles: unitarias de service con fakes (`api/test/helpers/fake-*.repository.ts`), HTTP ligeras con `app.request()` y routers de prueba, e integración D1 local (`api/test/integration/`).
- Nombres de tests descriptivos en español: `debe …` (p. ej. `debe rechazar un token expirado`).
- Los tests unitarios/HTTP no tocan D1; la integración nunca se mezcla con ellos.
- **Probar con `/probar` antes de pedir pruebas manuales al usuario:** `/probar datos` (clientes REST reales contra el Worker de pruebas, con aislamiento entre cuentas), `/probar smoke` y `/probar completo` (flujos Maestro en el emulador). Detalle en `pruebas/README.md`; los informes quedan en `pruebas/informes/` (ignorado por Git). Al teléfono físico solo va lo que el emulador no cubre.

## Git

- **Conventional Commits** en español, con scope: `feat(api): …`, `test(api): …`, `refactor(api): …`, `fix(api): …`, `docs: …`, `chore: …`.
- **Una sola rama de trabajo** (decisión del usuario, 2026-10-31): hoy `trabajo/migracion-nube`, creada desde `main`. Commits locales frecuentes en ella; **push a esa rama solo con aprobación del usuario**; sin PR y **sin fusionar a `main` hasta que el usuario lo pida**, cuando haya algo probado y funcionando. No se abren ramas por módulo (la rama `v2` se retirará más adelante).
- Commits pequeños y funcionales; no mezclar una feature con limpieza grande.
- **Deploy y migraciones remotas solo con orden explícita del usuario** (cada comando `--remote`, `deploy` o `secret` con su aprobación individual). Los commits locales los hace únicamente el `orquestador-proyecto` al cerrar un módulo cuyo plan aprobó el usuario (ningún otro agente hace commit); fuera de ese caso, solo con orden explícita. Revisar `git status` y `git diff --stat` antes de `git add`; nunca `git add .` a ciegas.
- No versionar secretos: `api/.dev.vars`, `.env*` están ignorados. Solo `api/.dev.vars.example` (variable actual: `JWT_SECRET`). No leer ni imprimir `.dev.vars`.
- Barrera **parcial**: `.claude/settings.json` niega `Read` sobre `api/.dev.vars`, `.env`, `.env.local` y `.env.production`, y `Bash` con `cat`, `type`, `Get-Content` y `less` sobre esos archivos. No cubre otras formas de lectura (`more`, `head`, `tail`, `Select-String`, `node`, `python`, redirecciones, copiar el archivo, `.env.*` distintos de esos tres) ni subagentes con otras herramientas; no sustituye al sandbox ni a la disciplina de no abrirlos.
- `documents/traspaso/` es **solo local**: está en `.gitignore` (respaldo en un `.zip` fuera del repositorio); no se versiona ni se modifica.

## PowerShell, CRLF y archivos

- Shell principal: PowerShell en Windows. `core.autocrlf=true`; no hay `.gitattributes`.
- Preferir reescribir/editar archivos con las herramientas de edición, no con `Set-Content` ni reemplazos por regex (generaron `^M`, espacios finales y un literal `` `r`n `` dentro de TypeScript).
- Si se usa here-string, que sea `@' … '@` (literal) y con la comilla de cierre en la columna 0. Codificación UTF-8.
- Después de editar: `git diff --check`.

## Aplicación móvil V1 (solo si la tarea la toca)

Reglas aplicables a `src/` (detalle en `.claude/rules/app-movil-v1.md`): no modificar migraciones SQLite antiguas (V7 → V8 solo para la app), no tocar `BackupRepository.js` ni servicios de imágenes sin analizar impacto, no romper los cinco tabs raíz (Inicio, Jaulas → `ListaJaulas`, Aves → `ListaAves`, Finanzas, Más).

## Regla de sesión (ahorro de contexto)

- Estado actual (se carga solo con el import de abajo):

@documents/estado-actual.md

- Al empezar, el estado se carga solo (import) y el hook `SessionStart` muestra las últimas entradas de la bitácora; si no aparecen, ejecutar `/retomar`. Al terminar una sesión o un módulo, ejecutar `/cerrar-dia`. Las specs solo se leen para el módulo en curso.

## Flujo de trabajo

1. `git status --short` y rama actual; no asumir árbol limpio.
2. Para migrar un módulo: leer su spec en `documents/specs/<modulo>.md`; si no existe, pedir al agente `analista-codigo-v1` que la redacte desde el código V1 con `documents/specs/plantilla-spec.md`. Procedimiento completo: skill `migrar-repositorio-a-api` (API + cliente REST con la misma interfaz que el repositorio V1).
3. Analizar impacto (archivos, tablas, riesgo sobre datos) antes de programar; explicar los archivos que se modificarán.
4. Implementar siguiendo las capas; validar con la skill `verificar-api`.
5. Revisar el diff y reportar qué se validó y qué no.

## Documentación (leer solo lo necesario, por ruta)

Orden de autoridad ante contradicciones: **código real > este `CLAUDE.md` > `documents/arquitectura/` > specs > `documents/historico/`**. Mapa completo en `documents/README.md`.

| Ruta | Contenido |
|---|---|
| `documents/README.md` | Mapa del proyecto, autoridad y flujo para migrar un módulo |
| `documents/estado-actual.md` | Estado resumido y siguiente paso (se carga con el import de CLAUDE.md) |
| `documents/bitacora.md` | Registro de sesiones, la más nueva arriba (lo escribe `/cerrar-dia`; el hook de inicio muestra las 3 últimas) |
| `documents/arquitectura/arquitectura-v2.md` | Arquitectura online-first, identidad y riesgos |
| `documents/arquitectura/modelo-datos-v2.md` | Estado real de D1 (`0001`–`0015`) y modelo futuro en **borrador** (DDL literal) |
| `documents/arquitectura/roadmap-v2.md` | Siete fases de trabajo y su estado |
| `documents/referencia-v1/baseline-v1.md` | Funciones y restricciones de V1 |
| `documents/referencia-v1/analisis-v1-mapeo-api.md` | Análisis de V1 y mapeo repositorio → endpoint (muy largo: leer solo la sección necesaria; su Anexo B es literal) |
| `documents/specs/plantilla-spec.md` | Plantilla ligera de especificación por módulo |
| `documents/specs/*.md` | Specs: `aves`, `catalogos`, `jaulas`, `cuidados-jaula`, `salud`, `huevos`, `genealogia`, `ciclo-vida`, `bajas`, `finanzas`, `auth-verificacion-google`, `auth-recuperacion-contrasena`, `auth-cuenta-sin-verificar`, `introduccion-usuario-nuevo` |
| `documents/historico/` | Documentos antiguos y la copia de las reglas antiguas de la app móvil; solo si se pide o falta un detalle |
| `documents/traspaso/` | Traspaso (handoff, cierre, respuestas): **solo local**, ignorado por Git y respaldado fuera del repositorio |

## Equipo de agentes y flujo

- Hilo principal: **`orquestador-proyecto`** (fijado con `"agent"` en `.claude/settings.json`; coordina y no escribe código). Si la sesión no arrancó con él, actúa según `.claude/agents/orquestador-proyecto.md` o inicia con `claude --agent orquestador-proyecto`. **Desactivarlo:** quitar la clave `agent` de `.claude/settings.json` (o arrancar con `claude --agent <otro>`) y reiniciar la sesión; los cambios de agentes y del ajuste se aplican al reiniciar.
- Subagentes (`.claude/agents/`; el orquestador solo puede lanzar estos): `analista-codigo-v1` (specs), `especialista-base-datos-d1` (esquema y migraciones), `implementador-api` (backend), `implementador-cliente-app` (cliente REST de la app), `revisor-arquitectura-v2` (veredicto APROBADO o RECHAZADO), `revisor-de-cambios` (detalle del diff), `ejecutor-de-pruebas` (typecheck y pruebas), `probador-integracion-api` (Worker local con D1 temporal), `probador-movil` (emulador y teléfono) y `redactor-documentacion` (`documents/`) y `mantenimiento-claude` (edita solo `.claude/agents|skills|rules` con el cambio exacto que le den; nunca su propio archivo, `hooks/` ni `settings*.json`; Bash solo lectura de git; lo invoca el usuario) y `disenador-ux` (fase UX: pantallas, componentes, tema y navegación; guardia con perfil `ux`; método por bloques con aprobación del usuario y registro en `documents/ux/inventario-cambios.md`; no se ejecuta sin orden del usuario) y `validador-ux` (auditor independiente de la fase UX: navegación, orientación, toques, consistencia y no-regresión; escribe solo en `documents/ux/` y `pruebas/movil/flujos/`; veredicto por bloque).
- Flujo por módulo: spec y V1 → diseño de tabla → **plan aprobado por el usuario** → implementar (API y cliente) → revisar → probar → probar la app → documentar → commit local y resumen corto.
- **Al usuario solo le toca:** aprobar el plan de cada módulo, el push, los despliegues (y todo comando `--remote` o que cree o borre recursos en Cloudflare), las decisiones de producto y la comprobación mínima en el teléfono. Los subagentes no pueden preguntar al usuario: sus dudas las pregunta el orquestador.
- Cumplimiento técnico: el hook `PreToolUse` registrado en `.claude/settings.json` (matcher `Write|Edit|MultiEdit|NotebookEdit|Bash`) ejecuta `.claude/hooks/guardia-agentes.ps1`, que lee `agent_type` del JSON de entrada y aplica a cada subagente conocido su perfil de `.claude/hooks/guardia.ps1` (dónde escribe y qué comandos Bash admite). Cualquier otro origen (usuario, orquestador) se permite. `.claude/settings.json` también pregunta antes de push, deploy y comandos remotos. Es comparación de texto, no una frontera de seguridad; lo que el guardia no cubre son reglas de conducta de cada agente.
  - **Hooks de `settings.json` confirmados como protección técnica (2026-10-31).** Fuente: https://code.claude.com/docs/en/hooks — los hooks de `settings.json` también se ejecutan dentro de los subagentes y su entrada incluye `agent_id` y `agent_type`. Prueba real con subagentes: el redactor pudo escribir en `documents/` y fue bloqueado en `api/src/`; el implementador del cliente pudo escribir en `src/repositories/`; el revisor de cambios pudo ejecutar `git status`; el probador de integración fue bloqueado en `rm -rf` sin el prefijo `kikirikis-it-`. Los casos que los agentes rechazaron por su propia conducta (pantallas V1, `rm`, `echo >`, `touch` del revisor) se comprobaron con JSON simulado y devolvieron bloqueo. Los hooks del frontmatter de los agentes se retiraron (no corrían). **Desactivarlo:** quitar la entrada `hooks.PreToolUse` de `.claude/settings.json`.
- Skills (`.claude/skills/`): `nuevo-modulo-api`, `verificar-api`, `migrar-repositorio-a-api`, `limpiar-pruebas` (solo el usuario) y `probar` (`/probar datos|smoke|completo`; solo el usuario u orquestador, ver `pruebas/README.md`).
- Reglas por ruta en `.claude/rules/`. Preferencias personales en `CLAUDE.local.md` y `.claude/settings.local.json` (ignorados por Git).

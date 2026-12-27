# Mapa del proyecto Criadero Kikirikis

## Objetivo y regla del proyecto (2026-10-29)

La app móvil V1 conserva pantallas, lógica y comportamiento y solo cambia **dónde guarda los datos**: de SQLite local a la API en la nube (D1 + R2, con login). Cada repositorio de V1 se reemplaza por un cliente REST con la misma interfaz. Por defecto se replica V1 tal cual; solo se permiten las diferencias que exija el paso a online (IDs UUID v7, `criadero_id`, imágenes en R2, autenticación y errores de red). Si V1 no lo hacía, V2 tampoco; se conservan los códigos y mensajes de error de V1.

## Orden de autoridad

Ante una contradicción prevalece, de mayor a menor:

1. Código real.
2. `CLAUDE.md` (raíz).
3. `documents/arquitectura/`.
4. `documents/specs/`.
5. `documents/historico/` (y `documents/referencia-v1/` como referencia de V1).

`documents/traspaso/` es contexto local (ignorado por Git, respaldado fuera del repositorio): no es fuente de autoridad.

## Qué hay en cada carpeta

| Ruta | Contenido |
|---|---|
| `CLAUDE.md` | Única guía para Claude: estado, regla del proyecto, arquitectura, comandos, convenciones, Git |
| `src/` | App móvil V1 (React Native + Expo): `screens/`, `repositories/` (acceso a SQLite; se reemplazan uno a uno por clientes REST: `JaulaRepository.js`, `ConfiguracionRepository.js`, `AveRepository.js`, `CicloVidaRepository.js`, `EvolucionAveRepository.js` `EstadoSaludRepository.js`, `SaludRepository.js`, `HuevoRepository.js`, `ProduccionRepository.js`, `ClientesRepository.js`, `ReportesRepository.js`, `AlertasRepository.js` y `DashboardRepository.js` eligen entre `.sqlite.js` y `.api.js`), `api/` (cliente HTTP y sesión del modo API), `screens/acceso/` (registro, inicio de sesión, verificación de correo, recuperación de contraseña y selección de criadero, solo en modo API), `database/` (migraciones y seeders SQLite V1–V7), `navigation/`, `components/`, `services/` (imágenes), `models/`, `config/` (`dataSource.js`: interruptor SQLite/API) |
| `App.js`, `index.js`, `app.json`, `eas.json`, `assets/` | Entrada y configuración de la app Expo |
| `api/src/` | Backend V2 (TypeScript, Cloudflare Workers, Hono): `app.ts` compone los routers, `index.ts` exporta el Worker; módulos `auth/`, `criaderos/`, `jaulas/`, `aves/`, `cuidados/`, `salud/`, `huevos/`, `finanzas/`, `clientes/`, `reportes/`, `alertas/`, `inicio/` y `catalogs/` con el patrón routes → factory → service → repository. Catálogos implementado (2026-10-31): plantilla de criadero de 42 ítems (ALIMENTOS y BEBIDAS con 2 cada uno) |
| `api/migrations/` | Migraciones D1 `0001`–`0015` (siguiente `0016`; `0015` = fotos en R2, aplicada en integración y base remota de pruebas; `0014` = `password_reset_codes`, aplicada en integración y base remota de pruebas; `0013` = `users.email_verified_via`, aplicada en local, integración y base remota de pruebas; `0012` = verificación de cuenta: `email_verification_codes` y `rate_limits`, aplicada en local, integración y base remota de pruebas; `0011` = movimientos_financieros_historial, aplicada en local, integración y base remota de pruebas; `0010` = bajas_ave y movimientos_financieros, aplicada en local, integración y base remota de pruebas; `0009` = huevos y `0008` = tratamientos_ave, ambas aplicadas en local, integración y base remota de pruebas; `0005` = jaulas, aplicada en local y pruebas; `0006` = aves, ave_evolucion, ave_historial, jaula_historial y diagnosticos_ave, aplicada en local e integración; `0007` = alimentacion_jaula, bebida_jaula y sanidad_jaula, aplicada en local, integración y base remota de pruebas) |
| `api/test/` | Pruebas: unitarias y HTTP (`*.test.ts`), `helpers/` (fakes, adaptador D1 local) e `integration/` (SQLite en memoria con las migraciones aplicadas, vía better-sqlite3) |
| `.claude/` | Configuración de Claude Code: `settings.json`, `agents/`, `rules/`, `skills/` (ver abajo) |
| `documents/estado-actual.md` | Resumen de sesión: rama, módulos hechos y pendientes, limitaciones, cómo arrancar y siguiente paso (actualizar al cerrar cada módulo) |
| `documents/bitacora.md` | Registro de sesiones, la más nueva arriba (lo escribe `/cerrar-dia`); al pasar de 300 líneas se archiva en `historico/bitacora-AAAA-MM.md` |
| `documents/arquitectura/` | `arquitectura-v2.md` (arquitectura online-first, identidad, riesgos), `modelo-datos-v2.md` (estado real de D1 y borrador del modelo futuro) y `roadmap-v2.md` (siete fases) |
| `documents/referencia-v1/` | `baseline-v1.md` (funciones y restricciones de V1) y `analisis-v1-mapeo-api.md` (análisis de V1 y mapeo repositorio → endpoint; el Anexo B es literal) |
| `documents/specs/` | Una spec por módulo (`aves`, `catalogos`, `jaulas`, `cuidados-jaula`, `salud`, `huevos`, `genealogia`, `ciclo-vida`, `bajas`, `finanzas`, `clientes`, `reportes`, `alertas` e `inicio`), `alertas-del-dia.md` (alertas de Salud solo el día del plazo; excepción a la paridad, 2026-11-16), `auth-verificacion-google.md` (verificación de cuenta por código y login con Google) y `plantilla-spec.md` (plantilla ligera) |
| `documents/specs/auth-recuperacion-contrasena.md` | Recuperar o crear contraseña con código por correo (implementada el 2026-11-28, decisiones D1–D8; pendiente la prueba en el teléfono) |
| `documents/specs/auth-cuenta-sin-verificar.md` | Propuesta sin implementar: impedir que un tercero deje su contraseña en una cuenta sin verificar (decisiones abiertas) |
| `documents/specs/introduccion-usuario-nuevo.md` | Implementada (solo app); probada en emulador, pendiente el teléfono: recorrido de 3 pantallas y tarjeta «Primeros pasos» para usuarios nuevos |
| `documents/specs/auth-eliminar-cuenta.md` | Eliminar cuenta (`POST /auth/account/delete`, pantalla «Eliminar mi cuenta»): implementada y probada en el Worker de pruebas; sin probar en teléfono ni CPU medida |
| `documents/specs/fotos-r2.md` | Fotos en R2: servidor en pruebas y app implementada; sin probar en dispositivo |
| `documents/specs/ambiente-produccion.md` | Diseño del ambiente de producción (Cloudflare, secretos, migraciones, GitHub Actions, EAS, Google Cloud); recursos, migraciones, Worker y `JWT_SECRET` de producción hechos, faltan secretos de correo y R2 (2026-12-26) |
| `documents/historico/bitacora-2026-11.md` | Entradas antiguas de la bitácora (hasta el 2026-11-17) |
| `documents/historico/bitacora-2026-12.md` | Entradas antiguas de la bitácora (2026-11-24 a 2026-12-10) |
| `documents/ux/inicio-navegable.md` | Fase UX: Inicio navegable, cada tarjeta o métrica abre su destino dentro de la pila de Inicio (2026-11-16) |
| `documents/ux/colores-estado.md` | Fase UX: colores por estado en tarjetas de jaulas y aves, contraste AA (2026-11-16) |
| `documents/ux/inventario-actual.md` | Fase UX: inventario de pantallas, componentes y estados de la app antes de los cambios |
| `documents/ux/diagnostico-navegacion.md` | Fase UX: diagnóstico de los problemas de navegación y orientación |
| `documents/ux/mapa-navegacion.md` | Fase UX: mapa de navegación de la app |
| `documents/ux/propuesta.md` | Fase UX: propuesta de mejoras (opciones A/B) |
| `documents/ux/plan-bloques.md` | Fase UX: plan de trabajo por bloques |
| `documents/ux/toques-antes.md` | Fase UX: conteo de toques por tarea antes de los cambios |
| `documents/ux/toques-despues-bloque-a.md` | Fase UX: conteo de toques por tarea tras el bloque A |
| `documents/ux/inventario-cambios.md` | Fase UX: registro de los cambios aplicados por bloque |
| `documents/ux/validacion-propuesta.md` | Fase UX: validación de la propuesta |
| `documents/ux/validacion-bloque-c0.md` | Fase UX: validación del bloque C0 (base del tema y componentes comunes) |
| `documents/ux/rendimiento.md` | Fase UX: análisis de rendimiento |
| `documents/ux/pendiente-en-telefono.md` | Fase UX: puntos sin verificar que requieren el teléfono del usuario |
| `documents/ux/validacion-cierre-total.md` | Fase UX: validación del cierre total |
| `documents/ux/validacion-correcciones-usuario.md` | Fase UX: validación de las correcciones tras la prueba del usuario |
| `documents/ux/validacion-ronda2.md` | Fase UX: validación de la segunda ronda de correcciones |
| `documents/ux/validacion-bloque-a.md` | Fase UX: validación del bloque A (navegación y orientación) |
| `documents/ux/propuesta-visual.md` | Fase UX: propuesta visual  |
| `documents/ux/muestrario-visual.html` | Fase UX: muestrario visual  |
| `documents/ux/propuesta-visual-v2.md` y `muestrario-visual-v2.html` | Fase UX: propuesta visual v2 (tres variantes vivas: Pajarera tropical, Atardecer andino y Fiesta de colores; fuentes, componentes, rendimiento y flujos afectados) y su muestrario HTML (abre en el navegador; las fuentes vienen de Google Fonts solo ahí). Sustituye a la v1 descartada por el usuario. Validaciones: `validacion-propuesta-visual-v2.md` |
| `documents/historico/` | Documentos antiguos (contexto V1 y V2 previo a online-first, estado de V1) y la copia de las reglas antiguas de la app móvil; no se edita |
| `documents/publicacion/` | Publicación en Play: `privacidad.html` y `eliminar-cuenta.html` (ES/EN, se publicarán en `docs/` con GitHub Pages) `play-console-borradores.md` (seguridad de los datos, IARC, declaraciones, ficha ES/EN; borradores a revisar por el usuario) y `procedimiento-eliminacion-manual.md` (interno, respaldo solo si falla la función de la app) (2026-12-09), y `pasos-manuales-produccion.md` (guía ordenada de pasos manuales de Luis para producción, 2026-12-25) |
| `pruebas/README.md` | Pruebas automáticas (`/probar datos`, `smoke`, `completo`): capa de datos contra el Worker de pruebas y flujos Maestro en el emulador |
| `documents/traspaso/` | Handoff, cierre y respuestas del traspaso: solo local, ignorado por Git |

## Equipo de agentes (`.claude/agents/`)

- **`orquestador-proyecto`** (hilo principal, fijado con `"agent"` en `.claude/settings.json`): coordina a los demás agentes y es el único que habla con el usuario.
- `revisor-arquitectura-v2`: lista de comprobación de arquitectura con veredicto APROBADO o RECHAZADO.
- `analista-codigo-v1`: lee el código de V1 y redacta las specs en `documents/specs/`.
- `especialista-base-datos-d1`: analiza el esquema D1 real, diseña migraciones nuevas y revisa índices, límites del plan gratuito y paridad con V1 (solo local).
- `implementador-api`: escribe el backend (`api/`) y sus pruebas a partir de la spec aprobada.
- `implementador-cliente-app`: escribe el cliente REST de la app con la misma interfaz que el repositorio V1, sin tocar las pantallas V1.
- `revisor-de-cambios`: revisa el diff (capas, propiedad del criadero, paridad con V1) sin editar.
- `ejecutor-de-pruebas`: ejecuta typecheck y las pruebas de `api/` (unitarias, HTTP e integración en memoria) y reporta los resultados reales.
- `probador-integracion-api`: levanta el Worker local con una D1 temporal, hace llamadas HTTP reales, comprueba D1 y los errores de la spec, limpia y reporta.
- `probador-movil`: evalúa y define cómo validar la app contra la API (emulador Android, adb, Maestro) y reduce lo que exige el teléfono físico a una lista corta.
- `redactor-documentacion`: mantiene `documents/` coherente con el código y con la regla del proyecto.
- `disenador-ux`: fase UX (aún no ejecutado): propone y aplica por bloques mejoras visuales, de navegación y de estados de carga/vacío/error en `src/screens/`, `src/components/`, `src/theme/`, `src/navigation/` y `App.js`, sin cambiar procesos ni lógica; registra los cambios en `documents/ux/inventario-cambios.md`. Perfil `ux` del guardia.
- `mantenimiento-claude`: aplica cambios concretos en `.claude/agents/`, `.claude/skills/` y `.claude/rules/` (nunca su propio archivo, `hooks/` ni `settings*.json`; Bash solo lectura de git). Lo invoca el usuario cuando hace falta; el perfil `claude` de `.claude/hooks/guardia.ps1` lo restringe.

### Proceso vigente desde 2026-11-07

El usuario valida en su teléfono con Expo Go (túnel levantado por Claude Code). Emulador, `/probar smoke` y `/probar completo` solo a petición o con cambios extremadamente grandes; se mantienen typecheck, unitarias y `/probar datos` (solo si se toca la API o el dinero). Flujo ligero (un implementador y una revisión; informes de máximo 25 líneas). Orden: (1) pruebas en el teléfono, (2) refinamiento UX (`disenador-ux`), (3) fotos en R2, (4) login con Google, (5) ambientes de pruebas y producción. Durante la fase UX las pantallas V1 sí se pueden modificar; la lógica de negocio, los datos, la paridad y los mensajes de error de las APIs no cambian. Los flujos de `pruebas/movil` buscan por texto y se rompen con cambios de texto o estructura. Lo que sigue describe el flujo por módulo (migración, ya completada salvo R2 y Google).

### Flujo por módulo y qué le toca al usuario

1. Spec y V1 (`analista-codigo-v1`) → 2. diseño de tabla (`especialista-base-datos-d1`) → 3. **plan del módulo aprobado por el usuario** → 4. implementar (`implementador-api`, luego `implementador-cliente-app`) → 5. revisar (`revisor-arquitectura-v2` y `revisor-de-cambios`; si rechazan, vuelve al paso 4, máximo dos vueltas) → 6. probar (`ejecutor-de-pruebas` y `probador-integracion-api`) → 7. probar la app (`probador-movil`) → 8. documentar (`redactor-documentacion`) → 9. commit local y resumen corto.

**Al usuario solo le toca:** aprobar el plan de cada módulo, el push, los despliegues (y todo comando `--remote` o que cree o borre recursos en Cloudflare), las decisiones de producto y la comprobación mínima en el teléfono. Los subagentes no pueden preguntar al usuario: sus dudas las pregunta el orquestador.

**Cumplimiento técnico y reinicio:** el hook `PreToolUse` de `.claude/settings.json` ejecuta `.claude/hooks/guardia-agentes.ps1`, que identifica al subagente por `agent_type` y aplica su perfil de `.claude/hooks/guardia.ps1` (dónde escribe y qué comandos Bash admite); al usuario y al orquestador no los restringe. `.claude/settings.json` pregunta antes de push, deploy y comandos remotos. Es comparación de texto, no una frontera de seguridad. Para desactivar el guardia, quitar `hooks.PreToolUse` de `.claude/settings.json`. Para activar el orquestador hay que reiniciar la sesión (o recargar la ventana de VS Code); para desactivarlo, quitar la clave `agent`. La extensión de VS Code puede no aplicar el ajuste `agent` (no confirmado): en ese caso, iniciar con `claude --agent orquestador-proyecto` o actuar según `.claude/agents/orquestador-proyecto.md`.

**Hooks confirmados como protección técnica (2026-10-31).** Los hooks de `settings.json` se ejecutan dentro de los subagentes y reciben `agent_type` (https://code.claude.com/docs/en/hooks); se verificó con subagentes reales (bloqueo del redactor fuera de `documents/` y del probador de integración en `rm -rf` sin `kikirikis-it-`). Los hooks del frontmatter de los agentes se retiraron. La seguridad adicional siguen siendo las ramas, los PR y las reglas `ask`/`deny`.

**Regla de trabajo con ramas (decisión del usuario, 2026-10-31).** Una sola rama de trabajo (hoy `trabajo/migracion-nube`, desde `main`), commits locales frecuentes, push a esa rama solo con aprobación del usuario, sin PR y fusión a `main` únicamente cuando el usuario la pida con algo probado y funcionando. Cada comando remoto de Cloudflare sigue necesitando su aprobación individual.

## Reglas (`.claude/rules/`)

- `api-capas`: flujo routes → factory → service → repository y reglas de código de `api/src`.
- `api-migraciones-d1`: cómo escribir y aplicar migraciones D1 (`api/migrations`).
- `api-tests`: niveles de prueba y estilo (`debe …`) de `api/test`.
- `app-movil-v1`: reglas de la app móvil V1 (SQLite V7 → V8, cinco tabs, backup e imágenes, áreas críticas).
- `secretos`: manejo de secretos (`.dev.vars`, `.env`).
- `specs`: cómo redactar specs (replicar V1, plantilla ligera, evidencia archivo:línea).
- `documentacion`: estructura de `documents/` y regla de mantener este índice.

## Skills (`.claude/skills/`)

- `nuevo-modulo-api`: crea un módulo de la API siguiendo las capas.
- `verificar-api`: typecheck y pruebas unitarias/HTTP de `api/` (la integración solo con confirmación).
- `migrar-repositorio-a-api`: migra un repositorio de V1 a la API y a un cliente REST con la misma interfaz.

## Flujo para migrar un módulo

1. Leer la spec del módulo (`documents/specs/<modulo>.md`) y el repositorio V1 con sus pantallas; si no hay spec, pedirla a `analista-codigo-v1` con `plantilla-spec.md`.
2. Definir los endpoints y la tabla D1 equivalentes (migración nueva `NNNN_*.sql`; jaulas `0005`, aves `0006`; cuidados de jaula `0007`; salud `0008`; huevos `0009`; bajas `0010`; finanzas `0011`; verificación de cuenta `0012`; marcador de verificación `0013`; recuperación de contraseña `0014`; fotos `0015`; la siguiente, `0016`).
3. Implementar en `api/` siguiendo routes → factory → service → repository.
4. Crear el cliente REST de la app con la misma interfaz que el repositorio V1 (mismos nombres, mismo objeto devuelto, mismos errores).
5. Pruebas unitarias, HTTP e integración, más las pruebas de paridad con V1.
6. Comprobar que las pantallas no cambiaron y que la app sigue funcionando.

Procedimiento detallado: skill `migrar-repositorio-a-api`.

## Notas

- Las specs de módulo se redactan desde el código real de V1, no desde el DDL borrador de `arquitectura/modelo-datos-v2.md`.
- En las specs, las reglas abiertas y decisiones de producto están marcadas como *resuelta: replicar V1*, *técnica, se mantiene* o *revocada* (regla del proyecto 2026-10-29); cada spec lista arriba sus decisiones revocadas.
- El comentario de `api/src/catalogs/defaultCatalogItems.ts` (línea 8) aún cita el nombre antiguo del modelo de datos; es código y no se tocó en esta reorganización.

## Estado de módulos (2026-11-01)

- Aves: implementado (API y cliente), probado en local e integración; pendiente Worker de pruebas y teléfono. Spec `specs/aves.md` (estado, excepciones técnicas y limitaciones).
- Salud (`0008`) y Huevos (`0009`): implementados (2026-11-02 y 2026-11-03); specs `specs/salud.md` y `specs/huevos.md`.
- Genealogía (sin endpoint ni migración) y Ciclo de vida (`GET /aves/:aveId/evolucion`): implementados (2026-11-03); specs `specs/genealogia.md` y `specs/ciclo-vida.md`.
- Bajas (`0010`): implementadas (2026-11-04); spec `specs/bajas.md`; pendiente solo el teléfono.
- Finanzas (`0011`): implementada (2026-11-04); spec `specs/finanzas.md`; pendiente solo el teléfono y la fase 6.
- Clientes (sin migración): implementada (2026-11-05); API de solo lectura en `api/src/clientes/`; spec `specs/clientes.md`; pendiente el teléfono.
- Reportes (sin migración): implementada (2026-11-05); API de solo lectura en `api/src/reportes/` (10 `GET` bajo `/reportes`) y cliente `ReportesRepository.{js,sqlite.js,api.js}`; spec `specs/reportes.md`; pendiente el teléfono.
- Alertas (sin migración): implementada (2026-11-07); un solo `GET /criaderos/:criaderoId/alertas` en `api/src/alertas/` y cliente `AlertasRepository.{js,sqlite.js,api.js}`; spec `specs/alertas.md`; pendiente el teléfono.
- Inicio (sin migración): implementado (2026-11-07), último de la fase 6; un solo `GET /criaderos/:criaderoId/dashboard` en `api/src/inicio/` (6 llamadas D1) y cliente `DashboardRepository.{js,sqlite.js,api.js}`; spec `specs/inicio.md`; pendiente el teléfono. El `/probar completo` del 2026-11-07 no es válido: el cierre de la fase 6 espera uno limpio.
- Orden siguiente: arreglar el flujo `94`, repetir `/probar completo`; después, a la espera de indicación del usuario (candidatos: teléfono, R2, Google Sign-In).
- R2 va como módulo aparte; propuesta de claves de objeto: `criaderos/{criaderoId}/aves/{aveId}/{evolucionId}.jpg`. Hoy `foto_r2_key` guarda la ruta local.

- Paquete del 2026-11-16 (commits locales): Inicio navegable, colores por estado, alertas de Salud del día, verificación por código (`0012`) y login con Google; detalle en `estado-actual.md`.

## Pendientes

- [ ] Aplicar la regla del proyecto al código: `analisis-v1-mapeo-api.md` y el resto de la documentación describen diferencias (versión, CHECK, validaciones nuevas) que la regla revoca; los documentos de arquitectura no se han reescrito.
- [ ] `baseline-v1.md`: su apartado "Alcance aún no implementado en V1" todavía menciona la sincronización offline como trabajo de V2.
- [ ] Specs de los módulos restantes (Evolución, etc.) con `plantilla-spec.md`.
- [ ] Decidir el destino de `BackupRepository` en V2.
- [ ] Resolver los riesgos de `arquitectura-v2.md` (PBKDF2: hoy 100000 iteraciones, CPU medido 13-20 ms por hash frente a 10 ms del plan gratuito, sin confirmar el plan de la cuenta; rate limiting, CORS, CI, refresh token, `active` en el registro).

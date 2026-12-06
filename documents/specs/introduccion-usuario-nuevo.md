# Spec: introducción para usuarios nuevos

> **Regla del proyecto (2026-10-29).** La app V1 conserva pantallas, lógica y comportamiento; solo cambia dónde guarda los datos. Se replica V1 tal cual; solo se permiten diferencias que exija el paso a online. Esta spec describe una **función nueva** (no existe en V1), por eso va acotada: no cambia ningún dato, regla ni mensaje de V1, y cualquier toque a una pantalla V1 se pide como excepción en la tabla final.

## Estado

borrador

## Resumen para decidir

Hoy, quien crea su cuenta pasa directo del formulario «Crea tu primer criadero» a la pantalla Inicio vacía, sin explicación. La propuesta añade un recorrido corto (antes de crear el criadero) y una tarjeta de «Primeros pasos» en Inicio. Las dudas de producto están en la tabla final; el diseño recomendado va justo antes.

## Alcance y fuera de alcance

Dentro:
- Recorrido de 3 pantallas, saltable, solo en modo API.
- Tarjeta «Primeros pasos» (criadero, jaula, ave) con estado derivado de los datos reales.
- Forma de volver a abrirla.

Fuera:
- Tutoriales interactivos (resaltados sobre la pantalla real, «toca aquí»).
- Vídeos, animaciones nuevas, analítica o medición de uso.
- Validaciones nuevas en el servidor, cambios a pantallas de V1 más allá de lo pedido en la tabla de decisiones.
- Asistente de configuración del criadero (especie, raza, tipo, finalidad): hoy no existe en la app y no se crea aquí.
- Sincronización offline.

## Fuente V1 y código actual (proceso real hoy)

### Flujo de acceso del modo API

1. `App.js:284-312`: con `USAR_API`, si falta token **o** criadero, se monta `AccesoNavigator`; si hay ambos, `AppNavigator` (cinco pestañas).
2. `src/navigation/AccesoNavigator.js:74-126`: sin sesión, pantallas `Login`, `Registro`, `VerificarCorreo`, `RecuperarContrasena`, `NuevaContrasena`; con sesión, una sola: `SeleccionCriadero`.
3. Cualquier vía de entrada (login, registro con código, Google, recuperación) termina en `guardarSesion` (`src/api/sesion.js:213-238`), que **descarta el criadero** guardado y deja al usuario en `SeleccionCriadero`.
4. `SeleccionCriaderoScreen.js:112-138` (`cargar`): llama `GET /criaderos`; si la lista está vacía abre directo el formulario (`setCreando(lista.length === 0)`, línea 124) con el subtítulo «Crea tu primer criadero para empezar.» (líneas 262-266). Con criaderos muestra una tarjeta por cada uno y «Crear otro criadero».
5. Tras crear: `crearCriadero` (`POST /criaderos`, `accesoApi.js:174-186`) y de inmediato `seleccionarCriadero` (`SeleccionCriaderoScreen.js:207-209`, guarda el id en SecureStore). App.js ve token y criadero y monta `AppNavigator`: el usuario **aterriza en Inicio** (primera pestaña, `AppNavigator.js:64-72`) sin ninguna pantalla intermedia.

### Datos mínimos de cada paso

| Paso | Pantalla y ruta | Obligatorio en la pantalla | Obligatorio en la API |
|---|---|---|---|
| Crear criadero | `SeleccionCriadero` (`SeleccionCriaderoScreen.js:176-199`) | Los 6: nombre, país (viene «Ecuador»), provincia, ciudad, teléfono, correo de contacto. Mensaje «Completa todos los datos del criadero.» | `POST /criaderos` (`criaderos.service.ts:43-52`): los mismos 6 (`VALIDATION_ERROR`). `descripcion` y `direccion` son opcionales y la app no los envía. |
| Crear jaula | Inicio → Jaulas → `NuevaJaula` (`NuevaJaulaScreen.js:80-93`); ruta compartida en las pilas de Inicio, Jaulas y Más (`pantallasCompartidas.js:47`) | Solo **código** («Ingresa un código para la jaula.»). Nombre, ubicación y tipo (por defecto «General») opcionales. | Misma regla que V1 (spec de jaulas). |
| Registrar ave | `NuevaAve` (`pantallasCompartidas.js:31`; `NuevaAveScreen.js:874-917`) | **Código, raza y sexo**. Según el origen puede exigir edad en meses, criadero de origen y método de envío (líneas 1072-1112). No exige jaula. | Misma regla que V1 (spec de aves). |

### Qué pasa tras crear el criadero y qué existe de «ajustes iniciales»

- `POST /criaderos` crea en un solo lote el criadero, los **42 ítems de catálogo** (`DEFAULT_CATALOG_ITEMS`, razas, enfermedades, medicamentos, alimentos, bebidas, categorías financieras…) y una fila vacía de `criadero_configuracion` (`criaderos.service.ts:64-146`). Es decir, **los catálogos ya llegan sembrados**; el usuario no tiene que configurarlos para trabajar (puede editarlos en Más → Configuración → Catálogo, `ConfiguracionScreen.js`).
- La app **nunca** llama a los endpoints de onboarding: `grep -i onboarding` en `src/` da cero resultados. No hay pantalla que rellene `criadero_configuracion` (especie, raza principal, tipo y finalidad) ni que llame a `POST /criaderos/:id/onboarding/complete`. Por tanto `criaderos.onboarding_completado` queda en `0` para todos los criaderos creados desde la app y la API lo devuelve (`onboardingCompletado`, `criaderos.service.ts:37`) sin que nadie lo lea. Además `complete` exige los 4 ítems de configuración (`criaderos.service.ts:431-452`), que la app no puede producir hoy.
- «Configuración» en la app es solo la administración de catálogos (`ConfiguracionScreen.js:29-67`), no un asistente.

### Lo que NO existe y la propuesta daría por supuesto

| Supuesto de la propuesta | Realidad en el código |
|---|---|
| «Configuración del criadero» como paso inicial | No existe pantalla ni flujo; el servidor tiene la tabla y los endpoints, la app no. |
| «Ajustes iniciales de catálogos» | Ya vienen 42 ítems sembrados; no hay señal para saber si el usuario «los revisó». |
| `onboardingCompletado` sirve de «completado» | Nunca llega a verdadero desde la app; no sirve. |
| Se activa cuando `GET /criaderos` es vacío | Eso solo ocurre **antes** de entrar a la app (en `SeleccionCriadero`); una vez creado el criadero la lista deja de estar vacía. Sirve como disparador del **recorrido**, no de la tarjeta en Inicio. |
| «Crear criadero» como paso pendiente de la tarjeta | La tarjeta solo se ve con criadero ya elegido: ese paso siempre estaría «hecho». |
| Hay un menú «Ajustes» | No existe; el equivalente es la pestaña **Más** (`MasMenuScreen.js`, ya tiene la fila «Cerrar sesión» como excepción aprobada). |
| Se puede «borrar lo creado» | No hay borrado de criaderos ni de aves (baja). Las jaulas se desactivan (baja lógica). |
| Jaula antes que ave | La ficha de ave no exige jaula; el orden no es obligatorio. |
| Inicio es un sitio libre | `InicioScreen.js` es pantalla V1 y su `data` ya trae `aves.activas`, `aves.vendidas`, `aves.fallecidas` y `jaulas.total` (V1: `DashboardRepository.sqlite.js:157-185` y el cliente devuelve el mismo objeto, `DashboardRepository.api.js`); **ver duda técnica 1**. |

## Diseño recomendado

1. Recorrido de 3 pantallas **antes de crear el criadero**, solo cuando la lista de criaderos llega vacía y no se saltó antes; vive en `AccesoNavigator` (pantallas nuevas, sin tocar V1). «Saltar» y el botón «atrás» de Android van directo al formulario.
2. Tarjeta «Primeros pasos» arriba en Inicio con 3 líneas: criadero (siempre hecho), jaula y ave; el estado sale de los datos que Inicio ya carga, sin llamadas nuevas.
3. Se oculta con «Ocultar» o sola al completar los tres; se vuelve a abrir desde una fila nueva en Más.
4. «Saltado» y «ocultada» se guardan **en el teléfono** (SecureStore, ya en uso): sin migración `0015`, sin endpoint, 0 ms de CPU en el servidor.
5. Sin paso de catálogos ni de configuración: ya están sembrados / no existen. Nada bloquea la app ni es modal.

## Textos en español

Tono: tuteo, frases cortas, sin jerga.

### Recorrido (3 pantallas)

| Pantalla | Título | Texto | Botón primario | Botón secundario |
|---|---|---|---|---|
| 1 de 3 | Te damos la bienvenida | MiCriadero te ayuda a llevar el control de tus aves, tus jaulas y tus ventas en un solo lugar. | Siguiente | Saltar |
| 2 de 3 | Así se organiza | Primero creas tu criadero. Luego armas tus jaulas y registras cada ave con su código. Lo harás paso a paso. | Siguiente | Saltar |
| 3 de 3 | Todo queda en tu cuenta | Tus datos se guardan en línea: podrás entrar desde otro teléfono con tu correo. Ten a mano el nombre, la ciudad y el teléfono de tu criadero. | Crear mi criadero | Atrás |

Indicador visible y leíble: «1 de 3», «2 de 3», «3 de 3». «Saltar» está en las tres pantallas, también la última en forma de «Crear mi criadero» (que es salir del recorrido).

### Tarjeta «Primeros pasos» (Inicio) y pantalla reabierta

| Elemento | Texto |
|---|---|
| Título | Primeros pasos |
| Subtítulo con avance | 1 de 3 listos / 2 de 3 listos |
| Paso 1 (siempre hecho) | Crear tu criadero · Listo |
| Paso 2 pendiente | Crear tu primera jaula · Pendiente · botón «Crear jaula» |
| Paso 3 pendiente | Registrar tu primera ave · Pendiente · botón «Registrar ave» |
| Paso hecho | Listo (con marca visible y texto, no solo color) |
| Estado «saltado» | No hay salto por paso. «Saltado» = tarjeta oculta; en Más la fila dice «Primeros pasos · Los ocultaste, toca para verlos» |
| Botón de la tarjeta | Ocultar |
| Etiqueta de accesibilidad de «Ocultar» | Ocultar primeros pasos. Puedes verlos de nuevo en Más. |
| Todo listo | ¡Listo! Ya tienes criadero, jaula y ave. Botón «Cerrar» |
| Pantalla reabierta con todo hecho | Ya completaste todos los pasos. |
| Fila nueva en Más | Título «Primeros pasos», descripción «Revisa qué te falta para empezar» |
| Sin conexión al cargar | Reutiliza el estado de error de Inicio; la tarjeta no aparece sin datos (nunca bloquea). |

## Dónde se guarda «saltado» y «completado»

Estado que existe: **«completado» se deriva de los datos reales** (hay criadero seleccionado; `jaulas.total > 0`; `aves.activas + vendidas + fallecidas > 0`). Solo hace falta persistir dos cosas: «recorrido saltado o visto» y «tarjeta oculta».

| | En el teléfono (recomendada) | En el servidor |
|---|---|---|
| Dónde | `expo-secure-store` (ya usado en `sesion.js`; no hay `AsyncStorage` instalado, añadirlo sería una dependencia nueva). Claves: una de dispositivo para el recorrido y una por criadero (`criaderoId`) para la tarjeta. | Columnas aditivas, migración `0015` (solo `ALTER TABLE ... ADD COLUMN`, sin reconstruir tablas): `criaderos.primeros_pasos_ocultos_at TEXT` (nulo = visible) y, si el recorrido también va al servidor, `users.recorrido_visto_at TEXT`. Reutiliza `GET /criaderos` (añade un campo en cada criadero, misma fila, sin consulta extra) y exige un `PUT` nuevo bajo `/criaderos/:criaderoId/` y, para el recorrido, otro bajo el usuario. **No reutiliza** `onboarding_completado` (nunca llega a verdadero, ver arriba). |
| CPU añadida | 0 ms en el Worker. | Campo extra en `GET /criaderos`: ~0–1 ms; cada `PUT`: ~1–3 ms. **No hay medición**; sale de la regla de que un D1 simple cuesta 1–3 ms, dentro de los 10 ms del plan Free. |
| Qué se pierde | Al reinstalar o cambiar de teléfono: se vuelve a ver el recorrido (solo si aún no hay criaderos) y la tarjeta reaparece **solo si los pasos siguen incompletos** (si están hechos, se oculta sola por los datos). Al cerrar sesión no se pierde. Nueva cuenta en el mismo teléfono: no ve el recorrido (clave de dispositivo; decisión 3). | No se pierde nada entre dispositivos. |
| Coste de trabajo | Código solo en la app. | Migración, endpoints, tests de integración, `/probar datos`, despliegue en pruebas (y aprobación), cambios de contrato. |

**Recomendación: teléfono.** Lo único que se pierde es un «Ocultar» o «Saltar»: ver el recorrido o la tarjeta una vez más, nunca datos ni el uso de la app. No justifica una migración, un endpoint y CPU en un plan con 10 ms. El servidor solo compensa si se quiere que ocultar valga en todos los dispositivos de forma garantizada.

## Tres usuarios

**1. Entra con Google por primera vez.** Pulsa «Continuar con Google» y entra directo a `SeleccionCriadero` (Google no crea criaderos, verificado 2026-11-26): lista vacía y recorrido no visto → ve las 3 pantallas del recorrido → «Crear mi criadero» → formulario de 6 datos → Inicio vacío con la tarjeta «Primeros pasos» (1 de 3 listos).

**2. Se registra con correo y código.** Registro → «Revisa tu correo (y la carpeta de spam)» → escribe el código → `guardarSesion` → mismo `SeleccionCriadero` vacío → mismo recorrido y mismo final. Nada cambia en Registro ni en VerificarCorreo.

**3. Vuelve después de saltarse todo.** Saltó el recorrido y no creó criadero, o lo creó y ocultó la tarjeta: al volver con lista vacía **no** ve el recorrido (se guardó el salto); va directo al formulario. Con criadero: entra a Inicio sin tarjeta. Lo reabre en **Más → Primeros pasos** (el recorrido de 3 pantallas no se reabre; decisión 6). Si tiene una cuenta con criaderos y nunca vio nada: no ve el recorrido y la tarjeta sí aparece (si faltan pasos), decisión 5.

## Criadero creado y resto a medias

| Caso | Qué muestra la tarjeta | Cómo se recupera |
|---|---|---|
| Creó criadero, sin jaulas | 1 de 3: jaula y ave pendientes (aunque el ave puede crearse sin jaula) | Botón «Crear jaula» o «Registrar ave» |
| Creó jaula, sin aves | 2 de 3: ave pendiente | Botón «Registrar ave» |
| Cerró la app a mitad | Igual: el estado sale de los datos, no del recorrido | Al abrir de nuevo ve la tarjeta; si cerró durante el recorrido (antes de crear), lo ve de nuevo (aún no se guardó el salto) |
| Desactivó la jaula | `jaulas.total` cuenta solo activas: vuelve a «Pendiente» **solo si la tarjeta no se había ocultado ni completado** | Crear otra jaula; si ya se completó una vez, no reaparece (se guarda al completar) |
| Aves dadas de baja (vendida, fallecida) | Siguen contando como «registrada» (se suman las tres estados) | — |
| Cambió de dispositivo | Tarjeta reaparece solo si faltan pasos; recorrido solo si no hay criaderos | «Ocultar» de nuevo (aceptado, ver almacenamiento) |
| Criadero con datos, introducción nunca vista | Si faltan pasos: tarjeta; si están todos hechos: nada (y se marca oculta) | — |
| Dos criaderos | La tarjeta es por criadero (clave por `criaderoId`); el segundo criadero la mostraría de nuevo | Ocultar en ese criadero (decisión 5) |

## Accesibilidad y no bloqueo

- **No bloquea nunca:** el recorrido es pantalla de pila con «Saltar» siempre visible; la tarjeta es un bloque del `ScrollView`, no modal ni superpuesto; si fallan la lectura de SecureStore o la carga, se omite la introducción y la app sigue (si no se puede leer el estado, no se muestra). Sin temporizadores ni pasos obligatorios.
- **Botón «atrás» de Android:** en el recorrido, «atrás» de la pantalla 1 sale al formulario (equivale a «Saltar»); en las 2 y 3 vuelve a la anterior. No cierra la app ni deja en pantalla en blanco.
- **Toques:** todos los botones y la fila de Más ≥ 44 de alto (`spacing.touchMin`, `src/theme/spacing.js:12`), separados entre sí.
- **Lector de pantalla:** botones con `accessibilityRole="button"` y `accessibilityLabel` completo («Siguiente, pantalla 2 de 3»); título de pantalla con `accessibilityRole="header"`; la tarjeta se lee en orden: título, avance, cada paso con su estado en texto («Listo» / «Pendiente»), botones, «Ocultar». El indicador «1 de 3» se lee como texto.
- **Estado por texto y marca**, no solo por color; contraste AA con los tokens de `src/theme` (sin verde ni amarillo como marca, reglas del tema en `CLAUDE.md` y `documents/ux/`).
- **Fuente grande:** textos con `Text` sin altura fija; las pantallas del recorrido dentro de `ScrollView`; probar con la fuente al máximo (como el punto 10 de `pendiente-en-telefono.md`).
- **Rotación y pantalla pequeña:** contenido desplazable; el botón primario siempre alcanzable.
- Ilustración opcional con `Mascota` (SVG existente) marcada como decorativa (`accessible={false}`).

## Plan de tests

- **Unitarias (lógica pura):** función de pasos (datos del dashboard → 3 estados y conteo; valores ausentes o `null` → pendiente y sin romper); función «¿mostrar recorrido?» (lista vacía + no saltado); «¿mostrar tarjeta?» (oculta, completada, sin datos); ruta de lectura que falla → no mostrar.
- **Pantallas con el patrón esbuild** de `api/test/app-verificar-correo.test.ts`: recorrido (Siguiente avanza, Saltar guarda y navega al formulario, «Atrás» y la 3 «Crear mi criadero»); tarjeta (estados, botones llevan a `NuevaJaula` y `NuevaAve`, «Ocultar» guarda); fila de Más.
- **Integración de API:** no hay endpoint si se acepta la recomendación. Si se elige servidor: `GET /criaderos` devuelve el campo, `PUT` lo cambia, ownership 403, cuenta ajena no filtra; `/probar datos` con los casos nuevos.
- **Maestro (solo a petición):** `introduccion-recorrido-saltar`, `introduccion-recorrido-completo-y-crear-criadero`, `primeros-pasos-tarjeta-y-ocultar`, `primeros-pasos-reabrir-desde-mas` (nombres propuestos; actualizar los flujos de acceso existentes que buscan «Crea tu primer criadero…» si el recorrido va antes).
- **Prueba conjunta en el teléfono** (numeración desde 27; formato de `documents/ux/pendiente-en-telefono.md`):

27. Recorrido en cuenta nueva.
    Hacer: registrarse (o entrar con Google) con un correo sin criaderos.
    Esperado: aparecen 3 pantallas con «1 de 3»… «3 de 3»; «Siguiente» avanza; al final «Crear mi criadero» abre el formulario.

28. Saltar el recorrido.
    Hacer: en la pantalla 1 tocar «Saltar»; cerrar sesión y volver a entrar sin crear criadero.
    Esperado: va directo al formulario y no vuelve a mostrar el recorrido.

29. Botón «atrás» de Android en el recorrido.
    Hacer: en la pantalla 2 pulsar «atrás» y luego, en la 1, «atrás».
    Esperado: de la 2 vuelve a la 1; de la 1 sale al formulario; la app no se cierra.

30. Tarjeta tras crear el criadero.
    Hacer: completar el formulario.
    Esperado: Inicio muestra «Primeros pasos», «1 de 3 listos», criadero «Listo», jaula y ave «Pendiente».

31. Los pasos se marcan solos.
    Hacer: tocar «Crear jaula», guardarla; volver a Inicio; tocar «Registrar ave» y guardarla.
    Esperado: tras la jaula «2 de 3»; tras el ave «¡Listo!…»; no se pidió ninguna confirmación en la tarjeta.

32. Ocultar y reabrir.
    Hacer: con pasos pendientes tocar «Ocultar»; ir a Más → «Primeros pasos».
    Esperado: Inicio sin tarjeta y la fila de Más abre la lista con el estado actual.

33. Fuente grande y lector de pantalla.
    Hacer: fuente del teléfono al máximo y TalkBack encendido; recorrer recorrido y tarjeta.
    Esperado: sin textos cortados; se leen título, estado de cada paso y botones en orden.

34. Sin conexión.
    Hacer: modo avión al abrir Inicio.
    Esperado: error de Inicio con «Reintentar» como siempre; no aparece tarjeta ni bloqueo.

35. Reinstalar o segundo teléfono (cuenta con pasos pendientes).
    Esperado: la tarjeta reaparece una vez; no se pierde ningún dato; «Ocultar» funciona.

## DECISIONES ABIERTAS

El recorrido y la tarjeta no tocan datos de V1. Leyenda de CPU: «0» = sin cambios en el Worker; «~1–3 ms» = estimación sin medir.

| N.º | Pregunta | Recomendación | Alternativa | Consecuencias (CPU, app, datos y cuentas existentes, riesgo) |
|---|---|---|---|---|
| 1 | ¿Dónde se guarda «saltado» y «ocultada»? | En el teléfono (SecureStore), claves por dispositivo y por criadero. | En el servidor: columnas nuevas en `criaderos` (y `users`), migración `0015` aditiva, endpoint `PUT` y campo extra en `GET /criaderos`. | Teléfono: CPU 0, sin migración ni despliegue; se pierde el «Ocultar» al reinstalar o cambiar de teléfono (la tarjeta reaparece solo si faltan pasos). Servidor: CPU ~1–3 ms por llamada (sin medir), migración y despliegue con aprobación, tests y `/probar datos`; no se pierde nada. Cuentas existentes: sin cambio en ambos (columna nula = visible). Riesgo bajo en ambos. |
| 2 | ¿Se necesita excepción a una pantalla V1? | Sí, dos mínimas y solo en modo API: **Inicio** (`InicioScreen.js`): añadir un bloque «Primeros pasos» al inicio del `ScrollView`, sin tocar lo demás; **Más** (`MasMenuScreen.js`): añadir una fila «Primeros pasos» (como la de «Cerrar sesión», ya aprobada) que abre una pantalla nueva. El recorrido va en `AccesoNavigator` y `SeleccionCriaderoScreen` (pantallas nuevas del modo API, no V1). | Sin excepción: una pantalla nueva «Primeros pasos» (pestaña o acceso fuera de Inicio y Más) o una franja por encima de las pestañas en `AppNavigator`. | Con excepción: se añade la séptima excepción a pantallas V1 en `CLAUDE.md` y los flujos Maestro que miran Inicio deben tolerar el bloque nuevo. Sin excepción: la tarjeta aparece en todas las pestañas o hay que cambiar los cinco tabs raíz (prohibido); es más intrusivo y menos visible. CPU 0 en ambos. |
| 3 | ¿Recorrido de 3 pantallas u otro número? | 3 pantallas (bienvenida, cómo se organiza, tus datos quedan en tu cuenta). | 1 pantalla (más corta) o 4–5 (más detalle por módulo). | Cambia solo los textos de la tabla y las pruebas; CPU 0. Más pantallas = más gente que salta. Nota: la clave de dispositivo implica que una **cuenta nueva en un teléfono donde ya se vio no lo vuelve a ver**; la alternativa es clave por cuenta, que exige guardar el id de usuario en el teléfono (hoy solo se guarda el token). |
| 4 | ¿Qué pasos entran en la lista? | Solo criadero (siempre «Listo»), jaula y ave. Catálogos y configuración **fuera**. | Añadir «Revisar catálogos» (42 ítems ya sembrados) y/o «Configurar el criadero» (especie, raza, tipo, finalidad). | Los catálogos vienen sembrados y no hay señal de «revisados» (habría que guardar un marcador). La configuración **no existe en la app**: añadirla es una pantalla nueva y usar endpoints de onboarding aún sin cliente. Fuera de la regla «replicar V1» si se exigiera. Riesgo: pasos que no se pueden marcar solos y confunden. |
| 5 | ¿A quién se muestra la tarjeta (cuentas existentes)? | A cualquier criadero con pasos sin completar y no oculto, incluidos los de cuentas ya existentes (si ya tiene jaula y ave, no aparece y se marca oculta). Recorrido solo si la lista de criaderos llega vacía. | Solo cuentas creadas después del cambio (exige fecha de alta o columna) o solo criaderos sin jaulas. | Recomendada: las cuentas de prueba existentes con criadero pero sin jaulas verán la tarjeta una vez. Un segundo criadero nuevo también la muestra. Alternativa: lógica extra y, si usa fecha, lectura de `users.created_at` en el servidor (cambio de API). Riesgo bajo. |
| 6 | ¿Se puede reabrir, y dónde? | Sí, la **tarjeta/lista** desde **Más → «Primeros pasos»** (no existe «Ajustes»). El recorrido de 3 pantallas no se reabre. | Reabrir también el recorrido desde esa pantalla («Ver la introducción»); o dentro de Más → Configuración (solo catálogos). | Más: fila nueva en la pantalla V1 (ver 2). Reabrir el recorrido añade un botón y una ruta. «Configuración» mezclaría catálogos con otra cosa; confunde. CPU 0. |
| 7 | ¿Recorrido antes o después de crear el criadero? | **Antes** (cuando la lista llega vacía): es el único momento en que se sabe que es un usuario nuevo y no necesita criadero seleccionado ni tocar pantallas V1. | Después, como primera vista de Inicio (superpuesta) o dentro de la tarjeta. | Después implica una pantalla antes de las pestañas o un modal sobre Inicio (excepción V1 mayor y contra «nada modal»). Antes: el usuario ve explicación y luego el formulario de 6 datos; si cierra la app a mitad lo ve de nuevo. Riesgo bajo. |
| 8 | ¿Se aprueban los textos? | Los de la sección «Textos en español». | Variantes de la persona de producto. | Solo cambia copia y los flujos Maestro que buscan texto (el subtítulo «Crea tu primer criadero para empezar.» no cambia). Hay que mantener la advertencia del spam solo donde ya existe (verificación y recuperación). |
| 9 | ¿«Saltado» por paso o solo para toda la tarjeta? | Solo toda la tarjeta («Ocultar»). | «Saltar este paso» en jaula y ave. | Por paso: más estado a guardar (otra clave o campo), más tests y texto «Saltado». Con una sola tarjeta oculta basta y no bloquea. |
| 10 | ¿Qué cuenta como «jaula hecha» y «ave hecha»? | Jaula: al menos una jaula activa (`jaulas.total`). Ave: al menos una en cualquier estado (activa, vendida, fallecida). Al completar los tres, se oculta y no reaparece. | Contar jaulas inactivas también; o no guardar «completada» y derivarlo siempre. | Con la recomendada, desactivar la jaula antes de ocultar devuelve el paso a «Pendiente»; si ya se completó, no reaparece. Sin guardar «completada», podría reaparecer. Depende de la duda técnica 1. |

## Dudas técnicas (no confirmadas en el código)

1. Se asume que `obtenerDashboard()` en modo API devuelve el mismo objeto que V1 (`jaulas.total` y `aves.activas/vendidas/fallecidas`). Se ve la consulta de V1 (`DashboardRepository.sqlite.js:157-185`) pero no se leyó el endpoint `/dashboard` de la API; hay que confirmar que `jaulas.total` existe y cuenta solo activas. Si no, la alternativa es `obtenerJaulas()` y `obtenerAvesActivas()` (dos lecturas de lista; CPU de D1 con muchos registros sin medir).
2. Si `expo-secure-store` conserva sus valores al reinstalar en Android (copia automática): se asume que no; se perdería igual al cambiar de teléfono.
3. Si el usuario puede entrar al formulario `SeleccionCriadero` con criaderos existentes pero **otro** criadero sin datos (varios criaderos): comportamiento de la tarjeta por criadero (decisión 5).
4. Los flujos Maestro existentes de acceso (`pruebas/movil/flujos/`) buscan texto del formulario; no se revisó cuáles se verían afectados por el recorrido.

## Excepciones técnicas por pasar a online

Ninguna nueva. El recorrido y la tarjeta solo existen en modo API; en modo SQLite la app no cambia. La lectura de estado usa los clientes y repositorios ya existentes.

## Casos de paridad

No aplica (función nueva, sin comportamiento de V1). Caso de no regresión: en modo SQLite, el arranque, Inicio y Más quedan idénticos; en modo API, un usuario que salta todo ve lo mismo que hoy más una tarjeta ocultable.

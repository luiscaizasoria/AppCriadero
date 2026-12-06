# Spec: introducción para usuarios nuevos

> **Regla del proyecto (2026-10-29).** La app V1 conserva pantallas, lógica y comportamiento; solo cambia dónde guarda los datos. Se replica V1 tal cual; solo se permiten diferencias que exija el paso a online. Esta spec describe una **función nueva** (no existe en V1), por eso va acotada: no cambia ningún dato, regla ni mensaje de V1. Los toques a pantallas V1 están aprobados como excepción (ver «Excepciones técnicas»).

## Estado

implementada (2026-12-05), solo app, sin API, sin migración y sin despliegue. Probada en emulador (smoke y flujos `94`, `100`, `86`, `103`, `104`, `105` en VERDE); pendiente el teléfono físico (puntos 35-50 de `documents/ux/pendiente-en-telefono.md`) y la limpieza del onboarding sin uso antes de publicar. Commits: `84280ad`…`a2981f1` en remoto (`dd11ada`); `988a688` (textos corregidos) solo local, sin push.

## Resumen

Hoy, quien crea su cuenta pasa directo del formulario «Crea tu primer criadero» a la pantalla Inicio vacía, sin explicación. Se añade un recorrido corto (antes de crear el criadero) y una tarjeta «Primeros pasos» en Inicio, con la lista reabrible desde Más. Todo el estado de la función vive en el teléfono; no hay endpoints ni migración.

## Alcance y fuera de alcance

Dentro:
- Recorrido de 3 pantallas, saltable, solo en modo API.
- Tarjeta «Primeros pasos» (criadero, jaula, ave) con estado derivado de los datos reales.
- Reabrir la lista desde Más → «Primeros pasos», con enlace «Ver el recorrido» (modo «reabierto»).

Fuera:
- Tutoriales interactivos (resaltados sobre la pantalla real, «toca aquí»).
- Vídeos, animaciones nuevas, analítica o medición de uso.
- Validaciones nuevas en el servidor, cambios a pantallas de V1 más allá de lo aprobado.
- Asistente de configuración del criadero (especie, raza, tipo, finalidad): hoy no existe en la app y no se crea aquí.
- Sincronización offline.
- Cualquier cambio de API o de D1.

## Fuente V1 y código actual (proceso real hoy)

### Flujo de acceso del modo API

1. `App.js:284-312`: con `USAR_API`, si falta token **o** criadero, se monta `AccesoNavigator`; si hay ambos, `AppNavigator` (cinco pestañas).
2. `src/navigation/AccesoNavigator.js:74-126`: sin sesión, pantallas `Login`, `Registro`, `VerificarCorreo`, `RecuperarContrasena`, `NuevaContrasena`; con sesión, una sola: `SeleccionCriadero`.
3. Cualquier vía de entrada (login, registro con código, Google, recuperación) termina en `guardarSesion` (`src/api/sesion.js:213-238`), que **descarta el criadero** guardado y deja al usuario en `SeleccionCriadero`. La sesión guarda token, expiración y criadero, **no el id de usuario**.
4. `SeleccionCriaderoScreen.js:112-138` (`cargar`): llama `GET /criaderos`; si la lista está vacía abre directo el formulario (`setCreando(lista.length === 0)`, línea 124) con el subtítulo «Crea tu primer criadero para empezar.» (líneas 262-266). Con criaderos muestra una tarjeta por cada uno y «Crear otro criadero».
5. Tras crear: `crearCriadero` (`POST /criaderos`, `accesoApi.js:174-186`) y de inmediato `seleccionarCriadero` (`SeleccionCriaderoScreen.js:207-209`). App.js ve token y criadero y monta `AppNavigator`: el usuario **aterriza en Inicio** (`AppNavigator.js:64-72`) sin pantalla intermedia.

### Datos mínimos de cada paso

| Paso | Pantalla y ruta | Obligatorio en la pantalla | Obligatorio en la API |
|---|---|---|---|
| Crear criadero | `SeleccionCriadero` (`SeleccionCriaderoScreen.js:176-199`) | Los 6: nombre, país (viene «Ecuador»), provincia, ciudad, teléfono, correo de contacto. Mensaje «Completa todos los datos del criadero.» | `POST /criaderos` (`criaderos.service.ts:43-52`): los mismos 6 (`VALIDATION_ERROR`). `descripcion` y `direccion` opcionales; la app no los envía. |
| Crear jaula | Inicio → Jaulas → `NuevaJaula` (`NuevaJaulaScreen.js:80-93`); ruta compartida en las pilas de Inicio, Jaulas y Más (`pantallasCompartidas.js:47`) | Solo **código** («Ingresa un código para la jaula.»). Nombre, ubicación y tipo (por defecto «General») opcionales. | Misma regla que V1 (spec de jaulas). |
| Registrar ave | `NuevaAve` (`pantallasCompartidas.js:31`; `NuevaAveScreen.js:874-917`) | **Código, raza y sexo**. Según el origen puede exigir edad en meses, criadero de origen y método de envío (líneas 1072-1112). No exige jaula. | Misma regla que V1 (spec de aves). |

### Qué pasa tras crear el criadero y qué existe de «ajustes iniciales»

- `POST /criaderos` crea en un solo lote el criadero, los **42 ítems de catálogo** y una fila vacía de `criadero_configuracion` (`criaderos.service.ts:64-146`). Los catálogos ya llegan sembrados; el usuario puede editarlos en Más → Configuración → Catálogo (`ConfiguracionScreen.js`).
- **Hallazgo (onboarding sin uso):** la app **nunca** llama a los endpoints de onboarding (`PUT .../configuracion`, `POST .../onboarding/complete`, `GET .../onboarding`): `grep -i onboarding` en `src/` da cero resultados. No hay pantalla que rellene `criadero_configuracion` ni que complete el onboarding, de modo que `criaderos.onboarding_completado` queda en `0` en todos los criaderos creados desde la app y la API lo devuelve (`onboardingCompletado`, `criaderos.service.ts:37`) sin que nadie lo lea. `complete` exige los 4 ítems de configuración (`criaderos.service.ts:431-452`), que la app no puede producir hoy. Decidido el 2026-12-05: se dejan como están y quedan como **pendiente de limpieza antes de publicar**. Esta función no los usa.
- «Configuración» en la app es solo la administración de catálogos (`ConfiguracionScreen.js:29-67`), no un asistente.

### Lo que NO existe y la propuesta inicial daba por supuesto

| Supuesto | Realidad en el código |
|---|---|
| «Configuración del criadero» como paso inicial | No existe pantalla ni flujo; el servidor tiene tabla y endpoints, la app no. |
| «Ajustes iniciales de catálogos» | Ya vienen 42 ítems sembrados; no hay señal de «revisados». |
| `onboardingCompletado` sirve de «completado» | Nunca llega a verdadero desde la app. |
| Se activa cuando `GET /criaderos` es vacío | Solo ocurre **antes** de entrar a la app; sirve de disparador del **recorrido**, no de la tarjeta. |
| «Crear criadero» como paso pendiente | La tarjeta solo se ve con criadero elegido: ese paso siempre está «Listo». |
| Hay un menú «Ajustes» | No existe; el equivalente es la pestaña **Más** (`MasMenuScreen.js`). |
| Se puede «borrar lo creado» | No hay borrado de criaderos ni de aves (baja). Las jaulas se desactivan (baja lógica). |
| Jaula antes que ave | La ficha de ave no exige jaula. |
| El dashboard trae lo necesario | **Confirmado** (ver «Dudas técnicas», 1). |

## Diseño decidido

1. Recorrido de 3 pantallas **antes de crear el criadero**, solo cuando `GET /criaderos` llega vacío y el usuario no lo saltó ni lo vio; vive en `AccesoNavigator` (pantallas nuevas, sin tocar V1). «Saltar» y el botón «atrás» de Android en la pantalla 1 van directo al formulario.
2. Tarjeta «Primeros pasos» arriba en Inicio con 3 líneas: criadero (siempre «Listo»), jaula y ave; el estado sale de `/dashboard` que Inicio ya carga, sin llamadas nuevas. Se muestra en cualquier criadero con pasos incompletos y no ocultado, incluidas cuentas existentes.
3. Solo se oculta toda la tarjeta («Ocultar»). Al completar los 3 pasos se oculta sola y se guarda «completada».
4. Se reabre la lista desde una fila nueva en Más → «Primeros pasos». En esa pantalla hay un enlace «Ver el recorrido» que reutiliza las mismas pantallas del recorrido en modo «reabierto»: el último botón es «Terminar» y vuelve atrás (no abre el formulario de criadero).
5. «Saltado» y «ocultada» se guardan **en el teléfono** (almacenamiento seguro, `expo-secure-store`, ya en uso): sin migración, sin endpoint, 0 ms de CPU en el servidor.
6. Sin paso de catálogos ni de configuración. Nada bloquea la app ni es modal.

## Textos en español

Tono: tuteo, frases cortas, sin jerga. Aprobados en principio; el usuario los revisa en el informe final.

### Recorrido (3 pantallas)

| Pantalla | Título | Texto | Botón primario | Botón secundario |
|---|---|---|---|---|
| 1 de 3 | Te damos la bienvenida | MiCriadero te ayuda a llevar el control de tus aves, tus jaulas y tus ventas en un solo lugar. | Siguiente | Saltar |
| 2 de 3 | Así se organiza | Primero creas tu criadero. Luego armas tus jaulas y registras cada ave con su código. Lo harás paso a paso. | Siguiente | Saltar |
| 3 de 3 | Todo queda en tu cuenta | Tus datos se guardan en línea: podrás entrar desde otro teléfono con tu misma cuenta. Ten a mano el nombre, la provincia, la ciudad, el teléfono y el correo de contacto de tu criadero. | Crear mi criadero | Atrás |

Indicador visible y leíble: «1 de 3», «2 de 3», «3 de 3». En modo «reabierto» el botón primario de la pantalla 3 dice «Terminar» y vuelve a la pantalla anterior a la que abrió el recorrido (Primeros pasos).

### Tarjeta «Primeros pasos» (Inicio) y pantalla reabierta

| Elemento | Texto |
|---|---|
| Título | Primeros pasos |
| Subtítulo con avance | 1 de 3 listos / 2 de 3 listos |
| Paso 1 (siempre hecho) | Crear tu criadero · Listo |
| Paso 2 pendiente | Crear tu primera jaula · Pendiente · botón «Crear jaula» |
| Paso 3 pendiente | Registrar tu primera ave · Pendiente · botón «Registrar ave» |
| Paso hecho | Listo (con marca visible y texto, no solo color) |
| Tarjeta oculta | No hay salto por paso. La fila de Más tiene descripción fija y no lee el estado; «Los ocultaste, toca para verlos» queda descartada (decisión del usuario, 2026-12-05) |
| Botón de la tarjeta | Ocultar |
| Etiqueta de accesibilidad de «Ocultar» | Ocultar primeros pasos. Puedes verlos de nuevo en Más. |
| Todo listo | ¡Listo! Ya tienes criadero, jaula y ave. Botón «Cerrar» |
| Pantalla reabierta con todo hecho | Ya completaste todos los pasos. |
| Enlace en la pantalla reabierta | Ver el recorrido |
| Fila nueva en Más | Título «Primeros pasos», descripción fija «Tu guía para empezar con tu criadero» (antes «Revisa qué te falta para empezar»; cambio del commit `988a688`) |
| Sin conexión al cargar | Reutiliza el estado de error de Inicio; la tarjeta no aparece sin datos (nunca bloquea). |

## Dónde se guarda «saltado», «oculta» y «completada»

«Completado» de cada paso **se deriva de los datos reales** de `/dashboard`: hay criadero seleccionado; `jaulas.total > 0` (jaulas activas); `aves.activas + aves.vendidas + aves.fallecidas > 0`. Solo se persiste en el teléfono (almacenamiento seguro):

- **Recorrido saltado o visto:** clave **por cuenta**.
- **Tarjeta:** clave **por cuenta y por criadero**, con valor `oculta` (la ocultó el usuario) o `completada` (los 3 pasos se cumplieron).
- **Identificador de cuenta:** la sesión (`src/api/sesion.js`) no guarda el id de usuario, pero el token JWT lo lleva en `sub`. Se obtiene **decodificando el token en el teléfono, sin verificarlo**, solo para formar la clave (sin cambios en la sesión ni en la API). Si el `sub` no se puede leer, se usa una clave **por dispositivo**. (La spec pedía además un aviso de desarrollo; el código **no lo escribe**, coherente con «sin logs». Divergencia aceptada.)
- **Claves de SecureStore implementadas:** `kikirikis.intro.recorrido.<sub>` = `visto`; `kikirikis.intro.tarjeta.<sub>.<criaderoId>` = `oculta` o `completada`. Código en `src/services/introduccion/` (lógica y almacén).
- Sin migración `0015`, sin endpoint, sin CPU en el Worker. Sin `AsyncStorage` (no está instalado; no se añaden dependencias).

Qué se pierde: al cambiar de teléfono (y, si se confirma la suposición de la duda 2, al reinstalar) se vuelve a ver el recorrido solo si aún no hay criaderos, y la tarjeta reaparece **solo si los pasos siguen incompletos**. Al cerrar sesión no se pierde nada. Una cuenta nueva en el mismo teléfono **sí ve** el recorrido (clave por cuenta).

## Tres usuarios

**1. Entra con Google por primera vez.** «Continuar con Google» → `SeleccionCriadero` con lista vacía (Google no crea criaderos) y recorrido no visto → 3 pantallas → «Crear mi criadero» → formulario de 6 datos → Inicio vacío con la tarjeta «Primeros pasos» (1 de 3 listos).

**2. Se registra con correo y código.** Registro → «Revisa tu correo (y la carpeta de spam)» → código → `guardarSesion` → mismo `SeleccionCriadero` vacío → mismo recorrido y final. Nada cambia en Registro ni en VerificarCorreo.

**3. Vuelve después de saltarse todo.** Saltó el recorrido sin crear criadero: al volver con lista vacía no lo ve, va directo al formulario. Con criadero y tarjeta oculta: entra a Inicio sin tarjeta; la reabre en **Más → Primeros pasos** y, desde ahí, puede ver el recorrido con «Ver el recorrido». Cuenta existente con criaderos que nunca vio nada: no ve el recorrido y la tarjeta aparece si faltan pasos.

## Criadero creado y resto a medias

| Caso | Qué muestra la tarjeta | Cómo se recupera |
|---|---|---|
| Creó criadero, sin jaulas | 1 de 3: jaula y ave pendientes (el ave puede crearse sin jaula) | Botón «Crear jaula» o «Registrar ave» |
| Creó jaula, sin aves | 2 de 3: ave pendiente | Botón «Registrar ave» |
| Cerró la app a mitad | Igual: el estado sale de los datos | Al abrir ve la tarjeta; si cerró durante el recorrido (antes de crear) lo ve de nuevo (aún no se guardó el salto) |
| Desactivó la jaula | `jaulas.total` cuenta solo activas: vuelve a «Pendiente» solo si la tarjeta no se había ocultado ni completado | Crear otra jaula; si ya se guardó `completada`, no reaparece |
| Aves dadas de baja (vendida, fallecida) | Siguen contando como «registrada» (se suman los tres estados) | — |
| Cambió de dispositivo | Reaparece solo si faltan pasos; recorrido solo si no hay criaderos | «Ocultar» de nuevo (aceptado) |
| Criadero con datos, introducción nunca vista | Si faltan pasos: tarjeta; si están todos hechos: nada (se guarda `completada`) | — |
| Dos criaderos | La tarjeta es por cuenta y criadero; el segundo criadero la muestra de nuevo | Ocultar en ese criadero |

## Accesibilidad y no bloqueo

- **No bloquea nunca:** el recorrido es pantalla de pila con «Saltar» siempre visible; la tarjeta es un bloque del `ScrollView`, no modal; si falla la lectura del almacenamiento o la carga, se omite la introducción y la app sigue (si no se puede leer el estado, no se muestra). Sin temporizadores ni pasos obligatorios.
- **Botón «atrás» de Android:** en el recorrido, «atrás» de la pantalla 1 sale al formulario (equivale a «Saltar»; en modo reabierto vuelve a Primeros pasos); en las 2 y 3 vuelve a la anterior. No cierra la app ni deja pantalla en blanco.
- **Toques:** todos los botones, el enlace «Ver el recorrido» y la fila de Más ≥ 44 de alto (`spacing.touchMin`, `src/theme/spacing.js:12`), separados entre sí.
- **Lector de pantalla:** botones con `accessibilityRole="button"` y `accessibilityLabel` completo («Siguiente, pantalla 2 de 3»); título con `accessibilityRole="header"`; la tarjeta se lee en orden: título, avance, cada paso con su estado en texto («Listo» / «Pendiente»), botones, «Ocultar». El indicador «1 de 3» se lee como texto.
- **Estado por texto y marca**, no solo por color; contraste AA con los tokens de `src/theme` (sin verde ni amarillo como marca).
- **Fuente grande:** `Text` sin altura fija; pantallas del recorrido dentro de `ScrollView`; probar con la fuente al máximo (como el punto 10 de `pendiente-en-telefono.md`).
- **Rotación y pantalla pequeña:** contenido desplazable; el botón primario siempre alcanzable.
- Ilustración opcional con `Mascota` (SVG existente) marcada como decorativa (`accessible={false}`).

## Plan de tests

No hay tests de API ni de integración: no hay API ni migración.

- **Tests de la lógica de pasos:** datos del dashboard → 3 estados y conteo; valores ausentes o `null` → pendiente sin romper; «¿mostrar recorrido?» (lista vacía + no saltado); «¿mostrar tarjeta?» (oculta, completada, sin datos); lectura que falla → no mostrar; `completada` se guarda al cumplir los 3 pasos.
- **Tests del almacén de claves:** clave por cuenta (recorrido) y por cuenta y criadero (tarjeta); decodificación de `sub` del token sin verificar; token ilegible o sin `sub` → clave por dispositivo; valores `oculta` y `completada`; fallo del almacenamiento → no rompe.
- **Pruebas de pantallas con el patrón esbuild** de `api/test/app-verificar-correo.test.ts`: recorrido (Siguiente avanza, Saltar guarda y navega al formulario, «Atrás», «Crear mi criadero», modo reabierto con «Terminar» que vuelve atrás); tarjeta (estados, botones llevan a `NuevaJaula` y `NuevaAve`, «Ocultar» guarda); pantalla de Primeros pasos con «Ver el recorrido»; fila de Más.
- **Typecheck** y **bundle de Android** sin errores.
- **Flujos Maestro actualizados:** todos los flujos con sesión usan `pruebas/movil/flujos/lib/iniciar-sesion.yaml`, que elige el criadero y espera «Jaulas»; las cuentas de prueba tienen criadero, así que el recorrido **no** aparece, pero la tarjeta sí en cuentas con criadero y sin jaulas o aves (puede desplazar el contenido o duplicar textos). Se añade a `iniciar-sesion.yaml` un paso opcional que oculta la tarjeta si está visible, y se revisan los flujos de Inicio (`94-inicio`, `100-inicio-navegable`, `86-nav-inicio-alertas-atras`) y los de smoke. Flujos nuevos (ejecutados en emulador, VERDE) en `pruebas/movil/flujos/completo/`: `103-primeros-pasos` (tarjeta, ocultar, Más → Primeros pasos → Ver el recorrido), `104-recorrido-nuevo` (recorrido y formulario; `# SEMILLA: --sin-criadero`, opción nueva de `pruebas/movil/lib/preparar.mjs`: cuenta verificada sin criadero) y `105-recorrido-saltar`. `lib/iniciar-sesion.yaml` oculta la tarjeta si aparece tras entrar (afecta a todos los flujos con sesión). Riesgo conocido: la tarjeta se pinta tras una lectura asíncrona y, si tarda más que «Tus aves registradas», el `tapOn` opcional no la oculta.
- **`/probar smoke`** al terminar: VERDE (ver «Estado de las pruebas»).
- **Prueba conjunta en el teléfono:** los casos finales están en `documents/ux/pendiente-en-telefono.md` (puntos 35 en adelante). Los siguientes son el borrador original (numeración desde 27, ya superada):

27. Recorrido en cuenta nueva.
    Hacer: registrarse (o entrar con Google) con un correo sin criaderos.
    Esperado: aparecen 3 pantallas con «1 de 3»… «3 de 3»; «Siguiente» avanza; al final «Crear mi criadero» abre el formulario.

28. Saltar el recorrido.
    Hacer: en la pantalla 1 tocar «Saltar»; cerrar sesión y volver a entrar con la misma cuenta sin crear criadero.
    Esperado: va directo al formulario y no vuelve a mostrar el recorrido. Una cuenta nueva en el mismo teléfono sí lo ve.

29. Botón «atrás» de Android en el recorrido.
    Hacer: en la pantalla 2 pulsar «atrás» y luego, en la 1, «atrás».
    Esperado: de la 2 vuelve a la 1; de la 1 sale al formulario; la app no se cierra.

30. Tarjeta tras crear el criadero.
    Hacer: completar el formulario.
    Esperado: Inicio muestra «Primeros pasos», «1 de 3 listos», criadero «Listo», jaula y ave «Pendiente».

31. Los pasos se marcan solos.
    Hacer: tocar «Crear jaula», guardarla; volver a Inicio; tocar «Registrar ave» y guardarla.
    Esperado: tras la jaula «2 de 3»; tras el ave «¡Listo!…»; no se pidió confirmación; la tarjeta no reaparece.

32. Ocultar y reabrir.
    Hacer: con pasos pendientes tocar «Ocultar»; ir a Más → «Primeros pasos».
    Esperado: Inicio sin tarjeta y la fila de Más abre la lista con el estado actual.

33. Ver el recorrido de nuevo.
    Hacer: en Más → «Primeros pasos» tocar «Ver el recorrido»; avanzar hasta el final.
    Esperado: el último botón dice «Terminar» y vuelve a Primeros pasos, sin abrir el formulario de criadero.

34. Fuente grande y lector de pantalla.
    Hacer: fuente del teléfono al máximo y TalkBack encendido; recorrer recorrido y tarjeta.
    Esperado: sin textos cortados; se leen título, estado de cada paso y botones en orden.

35. Sin conexión.
    Hacer: modo avión al abrir Inicio.
    Esperado: error de Inicio con «Reintentar» como siempre; no aparece tarjeta ni bloqueo.

36. Cuenta existente con pasos pendientes.
    Hacer: entrar con una cuenta que ya tenía criadero sin jaulas ni aves.
    Esperado: la tarjeta aparece una vez; «Ocultar» funciona; no se pierde ningún dato.

## Decisiones del usuario (2026-12-05)

| N.º | Tema | Decisión |
|---|---|---|
| 1 | Dónde se guardan «saltado» y «ocultada» | En el teléfono (almacenamiento seguro). Clave por cuenta (recorrido) y por cuenta y criadero (tarjeta); el id de cuenta sale de `sub` del token decodificado sin verificar; si no se puede leer, clave por dispositivo (sin aviso de desarrollo). |
| 2 | Excepción a pantallas V1 | Aprobada en `InicioScreen.js` y `MasMenuScreen.js`, solo en modo API: **séptima excepción** a pantallas V1 (la anota el orquestador en `CLAUDE.md`). |
| 3 | Número de pantallas del recorrido | 3. |
| 4 | Pasos de la lista | Criadero (siempre «Listo»), jaula y ave; sin catálogos ni configuración. |
| 5 | A quién se muestra la tarjeta | A cualquier criadero con pasos incompletos y no ocultado, incluidas cuentas existentes. |
| 6 | Reabrir | Lista desde Más → «Primeros pasos»; en esa pantalla un enlace «Ver el recorrido» (si es trivial) que reutiliza las pantallas del recorrido en modo «reabierto», con último botón «Terminar» que vuelve atrás. |
| 7 | Cuándo va el recorrido | Antes de crear el criadero, cuando `GET /criaderos` llega vacío y no se saltó. |
| 8 | Textos | Aprobados en principio; el usuario los revisa pegados en el informe final. |
| 9 | «Saltado» | Solo se oculta toda la tarjeta. |
| 10 | Qué cuenta como hecho | Jaula: al menos una activa. Ave: al menos una en cualquier estado. Al completar los 3 pasos se oculta y se guarda «completada» (valores guardados: `oculta` o `completada`). |

## Decisiones abiertas

1. **Limitación:** la clave por cuenta depende de poder leer `sub` del token en el teléfono; si no se puede, se cae a clave por dispositivo (una cuenta nueva en ese teléfono no vería el recorrido).
2. **Suposición sin confirmar:** la documentación de `expo-secure-store` no dice nada sobre desinstalar en Android; se asume que los datos no sobreviven a una reinstalación.
3. **Decidido (2026-12-05): se deja como está; PENDIENTE DE LIMPIEZA ANTES DE PUBLICAR.** Endpoints de onboarding (`PUT .../configuracion`, `POST .../onboarding/complete`, `GET .../onboarding`) y columna `criaderos.onboarding_completado` sin uso por la app (0 referencias en `src/`; el campo queda en 0 en todo criadero creado desde la app; `complete` exige 4 ítems de configuración que la app no puede producir).
4. **Divergencia:** sin aviso de desarrollo cuando no se puede leer el `sub` (ver «Dónde se guarda…»). Actualizada aquí; sin acción.
5. **Resuelta (2026-12-05):** la descripción de la fila de Más es fija («Tu guía para empezar con tu criadero») y no se lee el estado en `MasMenuScreen`; «Los ocultaste, toca para verlos» queda descartada.
6. **Limitaciones conocidas de la implementación:**
   - «¡Listo!» solo sale si la tarjeta se vio incompleta en esta sesión (conjunto en memoria); si se cierra la app entre el último paso y volver a Inicio, no sale y se marca `completada` sin aviso.
   - La pantalla «Primeros pasos» de Más no permite volver a mostrar la tarjeta de Inicio: solo muestra la lista con el estado actual.
   - El recorrido interrumpido (app cerrada) no se marca visto y vuelve a salir.
   - Las pruebas de las pantallas V1 con `USAR_API` falso son lectura de código con regex, no ejecución.

## Estado de las pruebas (2026-12-05, Node 24)

- Hecho: typecheck OK; unitarias y HTTP 626/626 (antes 539; 101 de pantallas y lógica de la introducción: lógica 35, almacén 6, pantallas 47 y las 14 anteriores de acceso y recuperación); integración 261/261; bundle de Android HTTP 200.
- Revisión: `revisor-arquitectura-v2` APROBADO; `revisor-de-cambios` sin bloqueantes y un importante corregido (carrera en `TarjetaPrimerosPasos`: guardaba `completada` antes de comprobar la cancelación y el aviso «¡Listo!» podía perderse; ahora conserva `mostrandoListo` hasta «Cerrar» y guarda una sola vez por criadero). También corregidos: carga y parpadeo y `setState` tras desmontar en `PrimerosPasosScreen`, y doble guardado de «visto» en `RecorridoScreens`. `git diff --check` marca falsos positivos en archivos CRLF.
- **Emulador (2026-12-05, continuación):** el primer `/probar smoke` dio FALLO DE ENTORNO («System UI isn't responding»). Con permiso del usuario se mató solo `emulator-5554` y se arrancó en frío; Metro de pruebas en el puerto 8091 (el Expo del usuario no se tocó). Resultados: `/probar smoke` VERDE (110 s; incluye el paso opcional de `lib/iniciar-sesion.yaml` que oculta la tarjeta); `completo/94-inicio`, `100-inicio-navegable`, `86-nav-inicio-alertas-atras`, `103-primeros-pasos`, `104-recorrido-nuevo` y `105-recorrido-saltar` PASO, 0 regresiones (informes locales en `pruebas/informes/`). El riesgo de que la tarjeta tarde en pintarse no se confirmó. **Sin ejecutar:** `/probar completo` entero y el teléfono físico. Los textos corregidos (`988a688`) no se volvieron a probar en el teléfono.
- Implementación: `src/services/introduccion/`, `RecorridoPaso`, `RecorridoScreens`, `ListaPrimerosPasos`, `TarjetaPrimerosPasos`, `PrimerosPasosScreen`, `SeleccionCriaderoScreen`, `AccesoNavigator`; excepción V1 en `InicioScreen.js`, `MasMenuScreen.js` y `MasStackNavigator.js`. «Ver el recorrido» fue trivial: modo reabierto dentro de `PrimerosPasosScreen`, último botón «Terminar».

## Dudas técnicas

1. **Resuelta.** `/dashboard` (`api/src/inicio/inicio.service.ts` e `inicio.repository.ts`) devuelve `jaulas.total` = jaulas activas (`j.activa = 1`) y `aves.activas/vendidas/fallecidas` por criadero. Se deriva el estado sin llamadas nuevas.
2. **Abierta (suposición sin confirmar).** Ver «Decisiones abiertas», 2: se supone que `expo-secure-store` no conserva datos al reinstalar en Android; la documentación del paquete no lo dice.
3. **Resuelta.** Comportamiento con varios criaderos: la tarjeta es por cuenta y criadero (decisiones 1 y 5).
4. **Resuelta.** Flujos Maestro: todos los flujos con sesión usan `pruebas/movil/flujos/lib/iniciar-sesion.yaml` (elige el criadero y espera «Jaulas»). El recorrido no aparece en las cuentas de prueba (tienen criadero), pero la tarjeta sí en cuentas sin jaulas o aves. Se actualiza como indica el plan de tests.

## Excepciones técnicas por pasar a online

- **Séptima excepción a pantallas V1 (aprobada 2026-12-05), solo en modo API:** `InicioScreen.js` (bloque «Primeros pasos» al inicio del `ScrollView`, sin tocar lo demás), `MasMenuScreen.js` (fila «Primeros pasos», como la de «Cerrar sesión») y la ruta en `MasStackNavigator.js` (commit `003d941`). Anotada en `CLAUDE.md` por el orquestador.
- El recorrido (antes del formulario) y la pantalla «Primeros pasos» son pantallas nuevas del modo API; `SeleccionCriaderoScreen` y `AccesoNavigator` ya son del modo API, no V1.
- En modo SQLite la app no cambia. La lectura de estado usa el cliente de dashboard ya existente.

## Casos de paridad

No aplica (función nueva, sin comportamiento de V1). Caso de no regresión: en modo SQLite, el arranque, Inicio y Más quedan idénticos; en modo API, un usuario que salta todo ve lo mismo que hoy más una tarjeta ocultable.

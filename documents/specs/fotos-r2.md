# Spec: fotos en R2

> **Regla del proyecto (2026-10-29).** La app V1 conserva pantallas, lógica y comportamiento; solo cambia dónde guarda los datos (SQLite local → API en la nube con D1 + R2 y login). Se replica V1 tal cual; solo se permiten las diferencias que exija el paso a online (IDs UUID v7, `criadero_id`, imágenes en R2, autenticación y errores de red).

## Estado

revisada. 12 decisiones cerradas más A, B y C (usuario, 2026-12-06). **Servidor desplegado en pruebas y app implementada (2026-12-06; tope por hora ampliado y redesplegado el 2026-12-07), sin probar en teléfono ni emulador.** **Fotos en pruebas:** **servidor verificado de punta a punta en el Worker de pruebas (2026-12-09)**: subida, enlace firmado y descarga real funcionan tras recargar `R2_ACCOUNT_ID` y `R2_ACCESS_KEY_ID` (ver «Verificación de punta a punta»). Sin probar en teléfono ni emulador (APK 1.0.3 pendiente de instalar).

Según el usuario (no comprobado desde el repositorio): R2 está activado con tarjeta registrada, topes y una alerta de gasto de 1 USD, y el bucket privado `micriadero-fotos-test` (clase Standard, sin acceso público) ya existe en la cuenta.
## Resumen del diseño

1. Solo **ave y evolución** tienen foto.
2. El teléfono **reduce** la foto (lado largo 1024 px, JPEG calidad 0,7, 150-300 KB) y la guarda en un archivo local.
3. **Primero se guarda el ave o la evolución** y después la app **sube la foto por el Worker** (binding de R2, sin claves S3 para subir). La subida vincula la clave a la fila.
4. Si la subida falla, la foto queda en el teléfono, en una **cola persistente**, y se reintenta.
5. Para leer, `ImageService.js` busca primero el **archivo local**; solo si falta pide **enlaces firmados por tandas** y descarga (unas 4 a la vez).
6. Las pantallas reciben siempre una ruta `file://` o `null`. **No cambia ninguna pantalla V1.**
7. Cada foto tiene una **clave única e inmutable**; una foto cambiada tiene clave nueva y así otro dispositivo la detecta.
8. Topes configurables en el servidor; servidor rechaza más de 1 MB.

## Decisiones cerradas (usuario, 2026-12-06)

| N.º | Decisión |
|---|---|
| 1 | R2 activado; bucket privado `micriadero-fotos-test` (Standard) creado, sin acceso público; alerta de gasto de 1 USD |
| 2 | Subida por el Worker con el binding del bucket (sin claves S3 para subir) |
| 3 | Lectura con enlace firmado de R2 más caché local: archivo local primero; si falta, enlace firmado y descarga a archivo. La foto nueva o cambiada se sube y se guarda en local. Pantallas con ruta `file://`. Clave única e inmutable. Caché separada por cuenta. Si la subida falla, se conserva y se reintenta. Cola de descarga con concurrencia limitada (unas 4) y marcador mientras llegan |
| 4 | Reducir a 1024 px, JPEG 0,7 (150-300 KB); el servidor rechaza más de 1 MB |
| 5 | Sin miniaturas, condicionado a la medición de memoria y descarga; si sale mal, se proponen |
| 6 | Foto solo en ave y evolución |
| 7 | Aprobado tocar `src/services/ImageService.js` (área crítica) y añadir `src/api/fotosApi.js`. Sin excepciones nuevas a pantallas V1 |
| 8 | Aprobado `expo-image-manipulator`; un solo build nativo junto con quitar `RECORD_AUDIO`, más adelante |
| 9 | Las rutas locales antiguas en `foto_r2_key` se dejan; la API las trata como sin foto. No se escribe en la base remota |
| 10 | Topes: 100 MB por criadero, 60 subidas por hora y usuario (ampliado el 2026-12-07 a 120 en criaderos de menos de 24 h), freno global al 80 % de 10 GB y contador mensual de subidas para no pasar del millón gratis. Valores en configuración |
| 11 | Al reemplazar una foto se borra la anterior en el mismo momento, con la condición de A; si el borrado falla queda huérfana. No se tocan las fotos de aves dadas de baja |
| 12 | Plan escalonado: firmar solo lo visible y lo que falta, por tandas. Si no basta, detenerse, mostrar cifras y preguntar antes de servir las fotos por la API |
| A | La anterior se borra de R2 **solo si ningún ave ni ninguna evolución la usa** (se conserva el historial de fotos del ciclo de vida) |
| B | Primera carga en un teléfono nuevo: «Cargando» hasta unos 8 segundos y luego lo que haya; el resto al volver a entrar. Sin tocar pantallas (fase de la app) |
| C | Si un tope rechaza una foto, `ImageService.js` avisa con el motivo y que la foto sigue en el teléfono (fase de la app). La API da un código distinto por tope |
| Valores | Freno de 900.000 subidas al mes, tandas de 20 enlaces, enlaces de 10 minutos y solo JPEG |

Decisiones del 2026-12-07 (usuario):

- Tope por hora de 120 en criaderos nuevos y 60 en el resto (ver [Topes](#topes)); sin migración.
- La política de qué cuenta para el tope por hora se queda como está (decisión cerrada; detalle en [Topes](#topes)).
- Inicio puede esperar hasta 8 s en un teléfono nuevo; no se toca `InicioScreen`.
- Con el development build actual una foto grande no se puede reducir: se avisa y se guarda el resto sin la foto; sin arreglo temporal.
- Aprobados el push y un build EAS development (sin ejecutar al anotarlo).

Descartado: subida directa a R2 con URL prefirmada (más pasos, claves para subir y el servidor no ve el contenido), URL firmadas dentro de las respuestas de listas (gastan CPU y cambian la URL de caché), bucket público (enlace permanente) y servir las fotos por la API (solo con nueva consulta, decisión 12).

## Alcance y fuera de alcance

- Dentro: fotos de ave y de evolución (cámara o galería, como V1), reducción, subida, reintento, descarga, caché local, borrado al reemplazar y topes.
- Fuera: miniaturas, fotos en otras entidades, quitar foto (V1 no tiene botón), vídeo, sincronización offline del resto de datos, importación de fotos de V1, limpieza de huérfanos, limpieza de la caché local antigua y respaldo de fotos (`BackupRepository.js`, solo SQLite local, no se toca).
- La cola de reintento cubre **solo la subida de la foto** de un guardado que ya llegó a la API. Sin red, el guardado del ave falla como el resto de la app (online-first); no hay cola de datos.

## Fuente V1

- Captura: `src/services/ImageService.js` — `seleccionarFotoGaleria` (:8-53) y `tomarFotoCamara` (:56-101), con `allowsEditing: true`, `aspect [1,1]`, `quality: 0.85`; errores `PERMISO_GALERIA_DENEGADO` y `PERMISO_CAMARA_DENEGADO`. `guardarFotoAve(uriTemporal, codigoAve)` (:104-177) copia a `documentDirectory/kikirikis/aves/<codigo>/` y devuelve la ruta local.
- Pantallas que capturan: `NuevaAveScreen.js` (guardado de foto :1193-1215, `actualizarAve` :1220, `crearAve` :1304) y `EvolucionAveScreen.js` (:463-512).
- Pantallas que muestran (`foto_uri` condicional): `AveCard.js:95` (lista, en `AvesScreen.js`), `DetalleAveScreen.js:411`, `DetalleJaulaScreen.js:1070`, `DetalleJaulaInactivaScreen.js:242`, `DetalleClienteScreen.js:387`, `CicloVidaAveScreen.js:301` y `:604`, `GenealogiaAveScreen.js:985`, `SeleccionarAveJaulaScreen.js:435`, y las vistas previas de las dos pantallas de captura.
- Evolución en V1: cada registro copia la foto al ave y a la fila de evolución (`EvolucionAveRepository.sqlite.js:200-254`); el alta crea además una fila «Registro inicial» con la foto (en D1, `aves.repository.ts:475-485`). Editar el ave (`PUT`) no crea fila de evolución (`aves.repository.ts:513-557`).
- V1 nunca borra archivos de fotos.

## Estado de las fotos hoy (modo API)

| Entidad | Columna D1 | Capturada en |
|---|---|---|
| Ave | `aves.foto_r2_key` (`0006_aves.sql:28`) | `NuevaAveScreen`, `EvolucionAveScreen` |
| Evolución | `ave_evolucion.foto_r2_key` (`0006_aves.sql:71`) | `EvolucionAveScreen` y alta del ave |

La API guarda en `foto_r2_key` el texto que envía la app y lo devuelve como `fotoUri` (`aves.service.ts:107` y `:550`; `aves.repository.ts:89,123,303,323,643`; `clientes.repository.ts:52`; `jaulas.repository.ts:258`). Ese texto es la **ruta local del teléfono** (`AveRepository.api.js:9`), así que la foto solo se ve en el teléfono que la tomó.

## Contrato del repositorio (sin cambios para las pantallas)

| Función | Firma y retorno | Cambio interno |
|---|---|---|
| `seleccionarFotoGaleria`, `tomarFotoCamara` | iguales, mismos errores | ninguno |
| `guardarFotoAve(uriTemporal, codigoAve)` | devuelve una ruta | modo API: reduce, guarda en la caché y anota un borrador en la cola; **no usa la red** |
| `crearAve`, `actualizarAve`, `registrarEvolucionAve` | iguales | no envían `fotoUri`; envían `fotoNueva` y después suben |
| Lecturas con foto | mismos objetos (`foto_uri`, `fotoUri`, `ave_foto_uri`) | traducen clave → ruta `file://` |

Sin `EXPO_PUBLIC_DATA_SOURCE=api`, `ImageService.js` y los repositorios se comportan exactamente como V1.

## Datos y claves

- **Clave:** `criaderos/<criaderoId>/fotos/<fotoId>.jpg`. Sin código de ave ni datos personales.
- **`fotoId`:** formato UUID v7, lo genera la app al reducir la foto y es el mismo en todos los reintentos (así la subida es idempotente). Se prevé una función propia, sin dependencia nueva (por comprobar).
- **Migración `0015` (aditiva):**
  - `fotos`: `id TEXT` (= `fotoId`), `criadero_id` (FK), `r2_object_key` (único), `content_type`, `size_bytes`, `created_at` y `subida_at` (NULL = cuota reservada, objeto sin confirmar). Sin `user_id`. La fila se elimina solo si el objeto se borró de R2.
  - `fotos_uso`: `ambito` (criadero o `global`) y `bytes`. La mantiene el repositorio en el mismo `batch` que la fila (sin triggers).
  - `fotos_subidas_mensuales`: `mes TEXT` (`AAAA-MM`, UTC) y `subidas INTEGER`. No puede ir en `rate_limits`: esa tabla se purga a las 24 horas (`verification.service.ts:75`).
- `aves.foto_r2_key` y `ave_evolucion.foto_r2_key` guardan la clave (o `NULL`). No se renombran.
- **Rutas locales antiguas y valores ajenos:** al leer, si el valor no empieza por `criaderos/<criaderoId>/fotos/`, la API devuelve `fotoUri: null`. No se actualiza la base. No se firman ni se borran.

## Endpoints

Bajo `/api/v1/criaderos/:criaderoId`, con JWT propio y propiedad por `criaderos.user_id`.

| Método y ruta | Entrada | Respuesta | Errores |
|---|---|---|---|
| `PUT /fotos/:fotoId?aveId=…&evolucionId=…&fotoAnterior=…` | Bytes JPEG (`Content-Type: image/jpeg`). `evolucionId` puede repetirse o faltar; `fotoAnterior` vacío si no había foto | `{ fotoKey, vinculada }` | `401`, `403 FORBIDDEN`, `404 AVE_NO_ENCONTRADA`, `400 VALIDATION_ERROR` (no es JPEG, vacío, más de 1 MB), `409 FOTO_CUOTA_CRIADERO`, `429 FOTO_LIMITE_HORA`, `503 FOTO_ALMACEN_LLENO`, `503 FOTO_LIMITE_MENSUAL` |
| `POST /fotos/enlaces` | `{ claves: [...] }`, tanda con máximo configurable | `{ enlaces: [{ clave, url, caducaEn }] }`; las claves ajenas o inexistentes se omiten | `401`, `403`, `400 VALIDATION_ERROR` |

Cambios en endpoints existentes:

- **Lecturas** (aves, evolución, jaulas, clientes): `fotoUri` es la clave o `null`. No firman nada.
- **Escrituras** (`POST /aves`, `PUT /aves/:aveId`, `POST /aves/:aveId/evolucion`): **ignoran `fotoUri`**. El alta queda sin foto; la edición y la evolución conservan la clave actual del ave. Así una ruta local nunca llega a la base y guardar sin cambiar la foto (o antes de que se haya descargado) no la borra.
- Aceptan `fotoNueva: true` para que el historial siga diciendo «fotografía» y «Fotografía actualizada» como hoy (`aves.service.ts:178` y `:579-581`).
- Devuelven además `fotoActual` (clave que tenía la fila) y, en alta y evolución, `evolucionId`.
- Solo `PUT /fotos/:fotoId` escribe `foto_r2_key`.

Orden en `PUT /fotos/:fotoId`:

1. JWT, propiedad, tipo y tamaño (cabecera y bytes leídos).
2. Comprobar que el ave es del criadero y que las evoluciones indicadas son de esa ave. Si `fotoId` ya existe **confirmada** (reintento o repetición), no hay `put` ni se suman bytes ni contador mensual, y no cuenta para el tope por hora: si alguien usa la foto, se asocia a las filas indicadas que sigan en `fotoAnterior` (la anterior se borra solo si nadie la usa) y responde `vinculada: true`; si nadie la usa, responde `vinculada: false` sin vincular. Aquí termina la repetición.
3. Si ni el ave ni las evoluciones indicadas tienen todavía `fotoAnterior` (otra foto más nueva ganó), no guardar nada y responder `vinculada: false` (`true` si esa clave ya está en uso).
4. Comprobar los [topes](#topes): primero el de la hora y después, si el `fotoId` es nuevo, reservar en `fotos` dentro de la cuota del criadero, el almacén global y el límite mensual.
5. `bucket.put`; después, en un `batch`, confirmar la fila de `fotos` y actualizar el ave y las evoluciones indicadas solo donde la clave siga siendo `fotoAnterior`.
6. Borrar la foto anterior según la regla de [reemplazo](#reemplazo-y-borrado).

## Topes

Se leen de variables del Worker (`env.test` en `api/wrangler.jsonc`): cambiarlos no toca código, pero requiere un despliegue autorizado.

| Variable | Valor inicial | Qué hace al superarse |
|---|---|---|
| `FOTOS_MAX_BYTES` | 1 MB | `400 VALIDATION_ERROR` |
| `FOTOS_CUOTA_CRIADERO_BYTES` | 100 MB | `409 FOTO_CUOTA_CRIADERO` |
| `FOTOS_SUBIDAS_POR_HORA` | 60 por usuario | `429 FOTO_LIMITE_HORA` con `Retry-After` |
| `FOTOS_SUBIDAS_POR_HORA_CRIADERO_NUEVO` | 120 por usuario (valor por defecto del código; no está en `wrangler.jsonc`) | Igual; aplica si el criadero de la subida tiene menos de 24 h |
| `FOTOS_ALMACEN_GLOBAL_BYTES` y `FOTOS_FRENO_PORCENTAJE` | 10 GB y 80 | `503 FOTO_ALMACEN_LLENO` al llegar a 8 GB |
| `FOTOS_SUBIDAS_POR_MES` | 900 000 | `503 FOTO_LIMITE_MENSUAL` hasta el mes siguiente |
| `FOTOS_ENLACES_POR_TANDA` | 20 (propuesto, ajustar al medir) | `400 VALIDATION_ERROR` |
| `FOTOS_ENLACE_SEGUNDOS` | 600 | Validez del enlace de lectura |
| `R2_BUCKET_NAME` | `micriadero-fotos-test` | Bucket que se firma |

Tope por hora (política decidida por el usuario el 2026-12-07: se queda como está; contrastada con `fotos.service.ts` y `fotos.routes.ts`). Límites vigentes: 60 por hora y usuario (`FOTOS_SUBIDAS_POR_HORA` en `env.test`) y 120 si el criadero tiene menos de 24 h (valor por defecto de `fotos.factory.ts`).

- La antigüedad sale de `criaderos.created_at` (UTC, lo pone D1). Con 24 h exactas o más, o si la fecha no se puede leer, el tope es 60.
- El contador es uno por usuario, compartido entre sus criaderos; el tope lo decide el criadero de cada subida.
- **Cuentan** los intentos que llegan a la comprobación del tope: las subidas correctas, los reintentos de reservas sin confirmar, los rechazos por hora, por cuota del criadero, por almacén global o por límite mensual, y los fallos al guardar en R2.
- **No cuentan** los rechazos por formato, tamaño, ave o evolución inválidos, la repetición de una foto ya confirmada ni la foto descartada porque otra más nueva ganó.
- **Discrepancia con lo anterior (solo en carreras; no se cambia el código):** las dos últimas exenciones valen cuando el caso se detecta antes de comprobar el tope. Si otra foto más nueva gana, u otra petición confirma el mismo `fotoId`, mientras la subida está en curso, ese intento ya contó.
- También cuenta el rechazo por reutilizar con otro tamaño el `fotoId` de una reserva sin confirmar (llega a la comprobación del tope).
- Mensaje del servidor: «Solo se permiten N fotos por hora. Espera un poco para subir la siguiente tanda.». La app lo muestra en el aviso «Foto sin subir», seguido de « La foto sigue en este teléfono.».

La suma global y el contador mensual solo ven la base del entorno; si más adelante pruebas y producción comparten cuenta, comparten la cuota gratis (a tener en cuenta en «ambientes»).

## Teléfono: caché local, traducción y cola

### Reparto

| Pieza | Responsabilidad |
|---|---|
| `src/services/ImageService.js` | Reducir, rutas de la caché, `resolver claves → rutas`, cola de descarga y cola de subidas |
| `src/api/fotosApi.js` (nuevo) | HTTP: pedir enlaces y subir el archivo (`apiFetch` solo envía JSON; la subida binaria usa `expo-file-system`, con el mismo trato de sesión, tiempo de espera y errores de red) |
| Repositorios `.api.js` | Traducir al devolver filas y asociar la foto pendiente tras guardar |

### Traducción clave → archivo

La ruta es determinista: `documentDirectory/micriadero/fotos/<cuenta>/<criaderoId>/{descargas,propias}/<fotoId>.jpg` (cuenta = `sub` del token). Traducen: `AveRepository.api.js` (listas y detalle), `JaulaRepository.api.js` (`:162`), `ClientesRepository.api.js` (compras), `CicloVidaRepository.api.js` y `GenealogiaRepository.api.js`.

- `CicloVidaRepository.api.js` compara la foto entre evoluciones (`:411-425`): debe comparar **claves** y traducir después; si no, dos fotos sin descargar parecerían iguales.
- `GenealogiaRepository.api.js` descarga las aves de los tres estados: solo traduce los nodos que devuelve en el árbol (`:808`).
- Si hay una subida pendiente para esa ave o evolución, se devuelve la ruta de la foto pendiente.

### Caché y cola de descarga

1. Si el archivo existe y no está vacío, se usa. No hay petición.
2. Si falta, la clave entra en la cola. Se piden enlaces **solo de las claves que faltan** en la respuesta que la pantalla acaba de pedir, en tandas.
3. Descargas con **máximo 4 a la vez**, sin duplicar una clave ya en curso, a un archivo `.part` que se renombra al terminar con éxito.
4. Enlace de vida corta (propuesto 10 minutos, configurable); si caduca o falla, la clave se vuelve a pedir en la siguiente carga.
5. Un error de descarga o de firma nunca rompe la lectura: la fila sale con `foto_uri: null`.

«Visible» significa lo que devuelve la consulta de la pantalla abierta: el repositorio no sabe qué filas de una lista se están viendo.

### Marcador y refresco de la pantalla

- Con `foto_uri: null` las pantallas muestran el avatar o el hueco que ya usan para «sin foto» (por ejemplo `AveCard.js:95-111`). Sirve como marcador visual; no distingue «descargando» de «sin foto».
- **Sin tocar pantallas no se refresca una pantalla abierta.** Según la decisión B, la lectura espera las descargas hasta unos 8 segundos (la pantalla sigue en «Cargando») y devuelve lo que haya llegado; el resto aparece al volver a entrar.

### Aislamiento por cuenta

- La carpeta y la cola se separan por **cuenta y criadero**.
- Al **cerrar sesión** (explícito) o entrar con **otra cuenta** se borran las fotos descargadas y las ya subidas. Las **pendientes de subir nunca se borran** y solo se suben con su cuenta y criadero.
- La caducidad automática de la sesión (cada hora, o un `401`) **no borra nada**: `sesion.js` la separa del cierre explícito.
- Los archivos quedan en el almacenamiento privado de la app; desinstalar los elimina, incluidas las pendientes.

## Flujo de subida con reintento

1. Elegir la foto (igual que V1).
2. Al guardar, `guardarFotoAve` genera `fotoId`, reduce a 1024 px y JPEG 0,7, guarda el archivo en la caché, anota un **borrador** y devuelve la ruta.
3. El repositorio reconoce que la ruta recibida es un borrador y guarda con `fotoNueva: true`, sin `fotoUri`. Cualquier otro valor (ruta ya descargada, foto pendiente anterior o `null`) significa «sin cambio de foto».
4. Con la respuesta (`aveId`, `evolucionId`, `fotoActual`) el borrador pasa a **pendiente** y se sube enseguida. La función no devuelve hasta que la subida termina o falla.
5. Si la subida falla, el repositorio **no lanza error**: el ave ya está guardada y la pantalla muestra su aviso de éxito. La foto se ve en ese teléfono.
6. Se reintenta, sin bloquear, en la siguiente lectura de aves con fotos y tras iniciar sesión, con espera creciente entre intentos. No se añaden dependencias de detección de red ni temporizadores en pantallas.

Si el guardado del ave falla (sin red, código duplicado), la pantalla muestra el error de siempre y no se sube nada. El archivo del borrador **se conserva 30 días** (el guardado pudo llegar al servidor), pero no se sube solo: hay que volver a elegir la foto.

**Persistencia de la cola:** un archivo JSON por criadero (`…/fotos/<cuenta>/<criaderoId>/pendientes.json`), reescrito vía archivo temporal. Cada entrada: `fotoId`, `estado` (borrador, pendiente, rechazada), `aveId`, `evolucionIds`, `fotoAnterior`, intentos y fecha.

- Las entradas de una misma ave se suben en orden; la `fotoAnterior` de la segunda es la clave de la primera.
- Una evolución registrada **sin cambiar** la foto mientras hay una pendiente añade su `evolucionId` a esa entrada, para que herede la foto.
- Si la app se cierra entre la respuesta del guardado y la anotación, la foto queda solo en el teléfono como borrador y se pierde la asociación (riesgo menor aceptable; por comprobar al implementar).
- Rechazo por un tope (decisión C): `ImageService.js` avisa con el motivo y que la foto sigue en el teléfono. El límite por hora y los errores de red se reintentan.

### Comportamiento implementado en la app (2026-12-06)

- Rechazo por un tope: la foto queda en cola y se reintenta con espera de 1 a 24 h; un solo aviso por foto.
- Cada subida toma su turno del ave: un guardado sin foto nueva espera solo a la subida en curso; con foto nueva no devuelve hasta que se procesa la cola del ave (ver pendientes menores).
- Desde el 2026-12-07 (`34f1420`) el servidor asocia las evoluciones nuevas al repetir una foto ya confirmada (paso 2 de [Endpoints](#endpoints)). La app no cambió: conserva su comprobación y, si alguna evolución quedara atrás, sube la misma imagen con un `fotoId` nuevo.
- Sin el módulo nativo `expo-image-manipulator` (development build actual), una foto que no sea JPEG o supere 1 MB no se guarda y se avisa; el resto del guardado continúa.
- `InicioScreen`, `SaludAve` y `RegistrarHuevo` leen aves con foto aunque no la muestren: en un teléfono nuevo pueden esperar hasta 8 s.
- Sin conexión los datos no cargan (la app es online-first), así que la caché solo evita volver a descargar.

### Pendientes menores (revisión del 2026-12-07; sin corregir, por decidir)

1. Con foto nueva el guardado espera toda la cola del ave (más de 75 s con 3 pendientes lentas).
2. Un segundo guardado reintenta enseguida la entrada que acaba de fallar.
3. Si `moveAsync` falla sin cerrarse la app, la siguiente escritura pisa el único `.tmp`.
4. Si la sesión expira o cambia el criadero durante una subida, la foto no se copia a la caché y desaparece de ese teléfono hasta descargarla.
5. Una subida que termina tras el cierre explícito de sesión deja el original en `propias/`.
6. Un cierre de sesión durante la copia puede rehacer la caché.

Riesgo menor del servidor (`34f1420`): carrera teórica si otro dispositivo deja la clave sin uso justo entre la comprobación y la vinculación de una repetición. La vinculación en una repetición no se ha probado contra el Worker ni en teléfono.

## Reemplazo y borrado

- Una foto cambiada siempre crea un objeto y una clave nuevos.
- Tras vincular la nueva, la anterior se borra de R2 en la misma petición y, si el borrado tiene éxito, también su fila en `fotos`. Si falla, queda huérfana (aceptado) y sigue contando para la cuota.
- La baja de un ave (venta o muerte) no toca sus fotos.
- Solo se borran claves con el prefijo del propio criadero.
- **Condición de borrado (decisión A):** solo si la clave anterior no figura en `aves.foto_r2_key` ni en `ave_evolucion.foto_r2_key`.
- Los archivos antiguos de la caché del teléfono no se limpian en esta entrega.

## Enlaces firmados, seguridad y privacidad

- Firmar requiere credenciales S3 de R2 (clave de acceso, secreto e identificador de cuenta) como secretos del Worker. La decisión 2 las evita para **subir**; para **leer** son necesarias. Se propone un token de **solo lectura** limitado al bucket. Firma con Web Crypto, sin dependencia nueva en `api/`.
- Secretos del Worker (los crea el usuario): `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID` y `R2_SECRET_ACCESS_KEY`. Sin ellos, `POST /fotos/enlaces` responde `500 CONFIGURATION_ERROR`; la subida y el borrado no los usan.
- Solo se firman claves con el prefijo del criadero y presentes en `fotos`.
- No registrar claves completas, URL firmadas, `Authorization`, credenciales ni contenido.
- Un enlace filtrado deja de servir al caducar; no se puede revocar antes.
- La política de privacidad de Play debe mencionar que las fotos se suben a la nube.

## Dependencias y build

- `expo-image-manipulator` (versión de la SDK 57, con `npx expo install`): no está en `package.json` ni en `package-lock.json`.
- `expo-file-system` y `expo-image-picker` ya están instaladas.
- Un solo build nativo, más adelante, junto con quitar `RECORD_AUDIO`. Hasta entonces el development build actual no incluye el módulo nuevo; si Expo Go (SDK 57) sirve para las pruebas está **por comprobar**.

## Mediciones del prototipo (2026-12-06)

Prototipo de usar y tirar (sin commit, ya retirado). **Medido** en el Worker de pruebas (`wrangler tail`) y en un emulador Android.

| Petición (milisegundos, mínimo / mediana / máximo) | CPU | Tiempo total | Muestras |
|---|---|---|---|
| Subir 250 KB a R2 | 0 / 0 / 1 | 378 / 446 / 580 | 5 |
| Subir 1 MB a R2 | 1 / 1 / 1 | 360 / 427 / 489 | 5 |
| Leer 250 KB | 0 / 0 / 0 | 407 / 432 / 512 | 5 |
| Leer 1 MB | 0 / 0 / 1 | 370 / 398 / 530 | 5 |
| Firmar 1 enlace | 0 / 0 / 0 | 0 (ver nota) | 5 |
| Firmar 10 enlaces | 0 / 0 / 0 | 0 | 9 |
| Firmar 20 enlaces | 0 / 0 / 0 | 0 | 9 |
| Firmar 50 enlaces | 0 / 1 / 2 | 1 a 2 | 7 |

- Objetivo (subida y 20 enlaces por debajo de 8 ms de CPU): **cumplido**.
- Límites: el prototipo no incluía JWT, propiedad del criadero en D1 ni contadores de topes (se suman al implementar). Firma SigV4 escrita a mano con WebCrypto y credenciales falsas; con una librería la CPU podría cambiar. El tiempo total 0 se debe a que el reloj del Worker no avanza sin E/S.

| Memoria: FlatList de 50 fotos a 64 dp (MiB, mediana de 3) | PSS total | Native heap | Decodificada a |
|---|---|---|---|
| Sin fotos | 202 | 89 | — |
| Archivo local de 1024 px | 214 | 98 | 128 × 128 |
| Archivo local de 256 px | 211 | 95 | 160 × 160 |
| Control: 1024 px por `http` | 264 | 144 | 1024 × 1024 |

- Con archivos locales, la foto de 1024 px cuesta unos 3 MiB más que la de 256 px en 50 aves: **no se justifican miniaturas por memoria** (decisión 5). A 64 dp se decodifica a 128 px para un hueco de 168 px: la nitidez se comprueba en el teléfono.
- Sin medir: teléfono físico, pantallas sin virtualización (genealogía, seleccionar ave), más de 50 fotos y la descarga con fotos reales.

## Mediciones del servidor real (2026-12-06, Worker de pruebas)

| Milisegundos (mínimo / mediana / máximo) | CPU | Muestras |
|---|---|---|
| Subir 1 MB, leyendo por trozos (antes) | 7 / 7 / 9 | 6 |
| Subir 250 KB, leyendo de una vez | 3 / 3 / 4 | 6 |
| Subir 1 MB, leyendo de una vez | 3 / 4 / 5 | 6 |
| Firmar 1 enlace (credenciales falsas) | 1 / 1 / 1 | 7 |
| Firmar 20 enlaces (credenciales falsas) | 1 / 2 / 3 | 7 |

- Antes de la corrección, subir 250 KB costaba 2 / 4 / 4. El tope sigue en 1 MB.
- Sin probar: enlaces con credenciales reales (descarga).
- Riesgos aceptados tras la revisión: una reserva sin confirmar sigue contando cuota si la app no reintenta; existe una carrera teórica de borrado con tres peticiones cruzadas sobre el mismo `fotoId`. (La falta de vinculación de `evolucionId` nuevos en un reintento, anotada entonces, se corrigió el 2026-12-07.)
- Reintento de una reserva con otro tamaño: `400 VALIDATION_ERROR`.

## Presupuesto del plan gratis (estimado)

Supuestos: 250 KB por foto; 50 aves y unas 100 fotos por criadero (unos 25 MB).

| Recurso | Cálculo | Observación |
|---|---|---|
| Almacenamiento R2 (10 GB-mes) | Freno en 8 GB: unos 320 criaderos de 25 MB, u 80 si todos llenan sus 100 MB | El borrado al reemplazar reduce el consumo (decisión A: solo las que nada usa) |
| Escrituras Clase A (1 M/mes) | Una por subida; 400 usuarios con 30 al mes = 12 000 | Contador mensual como red de seguridad |
| Lecturas Clase B (10 M/mes) | Una por foto y dispositivo, solo la primera vez | La caché local evita repetirlas |
| Peticiones del Worker (100 000/día) | 1 por subida y 1 por tanda de enlaces (100 fotos en un teléfono nuevo = 5 tandas de 20); caché llena = 0 extra | Las descargas van directas a R2 |
| CPU (10 ms) | Subida y firma de 20 enlaces: 1 ms o menos, **medido** en el prototipo | Volver a medir con el endpoint real (JWT, D1 y topes) |
| Memoria y descarga en el teléfono | Memoria medida en emulador (ver Mediciones). Descarga: 50 fotos de 150-300 KB = 7,5-15 MB la primera vez por dispositivo (calculado) | Descarga real sin medir |

**Plan escalonado (decisión 12):** medir la CPU de `POST /fotos/enlaces`. Si pasa de lo aceptable, ajustar la tanda y pedir menos. Si aun así no basta (o aparece error 1102), **detenerse, mostrar las cifras y preguntar** antes de servir las fotos por la API.

## Excepciones técnicas por pasar a online

- Imágenes en R2 con caché local en vez de un archivo solo local.
- Reducción en el teléfono, solo JPEG y tope de 1 MB.
- Topes de cuota y de abuso, exigidos por el plan gratis.
- Una foto puede tardar en verse y mostrar entre tanto el hueco de «sin foto».
- Una foto puede quedar temporalmente solo en el teléfono hasta que se suba.
- Cambio de `ImageService.js` solo en modo API. Ninguna pantalla cambia.

## Casos de paridad

| id | dado | cuando | entonces | evidencia V1 |
|---|---|---|---|---|
| F-01 | Ave nueva sin foto | Guardar | Clave `NULL`; avatar | `NuevaAveScreen.js:1193-1195` |
| F-02 | Ave nueva con foto | Guardar | Objeto en R2; clave en el ave y en «Registro inicial» | `NuevaAveScreen.js:1209` |
| F-03 | Editar sin cambiar la foto (descargada o no) | Guardar | No se sube nada y la clave no cambia | `NuevaAveScreen.js:1198-1206` |
| F-04 | Editar eligiendo otra | Guardar | Clave nueva; historial menciona la fotografía; anterior borrada solo si nada la usa (A) | `aves.service.ts:178` |
| F-05 | Evolución sin cambiar la foto | Guardar | La evolución repite la clave del ave; sin subida | `EvolucionAveScreen.js:463-465` |
| F-06 | Evolución con otra foto | Guardar | Ave y evolución con la clave nueva; «Fotografía actualizada» | `aves.service.ts:579-581` |
| F-07 | Permiso denegado | Pulsar el botón | Mensajes actuales | `ImageService.js:17-19` y `:65-67` |
| F-08 | Ruta local antigua en la base | Leer o editar | Sin foto, sin error; no se modifica la base salvo que se elija otra foto | decisión 9 |
| F-09 | Clave de otro criadero | Leer o pedir enlace | No se entrega | propiedad por criadero |
| F-10 | Sin red al guardar | Guardar | Error de red actual; no se guarda ni se sube nada | excepción por red |
| F-11 | Guardado correcto y subida fallida | Guardar | Éxito; foto visible en el teléfono; se sube después | excepción por red |

## Plan de pruebas

- **Unitarias (API, repositorio y bucket falsos):** tipo, cuerpo vacío, más de 1 MB, cada tope, contador mensual, idempotencia, `fotoAnterior` desfasada, borrado al reemplazar y borrado fallido, firma con vectores conocidos, filtrado de valores ajenos, escrituras que ignoran `fotoUri` y `fotoNueva` en el historial.
- **HTTP (`app.request()`):** sin token, token inválido, criadero ajeno, subida y enlaces correctos.
- **Integración (D1 en memoria):** `0015`, vinculación a ave y evoluciones, aislamiento entre criaderos; R2 con doble en memoria.
- **App (patrón esbuild de `api/test/app-verificar-correo.test.ts`):** traducción sin petición si el archivo existe, tandas, concurrencia máxima 4, `.part` fallido, cola persistida y reintento, orden de subidas, aislamiento por criadero y que nunca se envíe una ruta local.
- **Pruebas existentes a revisar** porque envían o esperan `fotoUri`: `api/test/aves.service.test.ts`, `aves-evolucion.test.ts`, `integration/aves-evolucion.d1.test.ts` y `pruebas/datos/casos/10`, `11` y `14`.
- **`/probar datos`:** subida, descarga por enlace, dos cuentas sin fuga, ruta antigua `null`, cuerpo de más de 1 MB rechazado, límite por hora y mediciones de CPU de subida y de enlaces. Sin el bucket y los secretos, los casos de R2 se marcan omitidos, no pasados.

### Prueba conjunta en el teléfono

1. Ave nueva con foto de cámara: se ve en detalle y lista, y sigue tras cerrar y abrir la app.
2. Ave nueva con foto de galería: igual.
3. Denegar permiso de cámara y de galería: aviso actual, sin foto. Cancelar el selector: sin cambios.
4. Editar un ave sin tocar la foto: la foto se conserva.
5. Cambiar la foto desde Editar y comprobarlo en **otro dispositivo** con la misma cuenta: aparece la nueva (volviendo a entrar en la pantalla).
6. Registrar evolución con y sin foto nueva; revisar el ciclo de vida, incluidas las fotos anteriores (deben seguir viéndose, decisión A).
7. Entrar en un dispositivo sin caché: aparece el hueco de «sin foto» y las fotos llegan («Cargando» hasta unos 8 s, decisión B).
8. **Dos cuentas en el mismo teléfono:** cada una ve solo sus fotos, también al alternar y con una subida pendiente.
9. **Modo avión antes de guardar:** error de red, nada se guarda; al volver la red, guardar funciona.
10. **Cortar la red justo después de pulsar Guardar** (difícil de provocar; la prueba automatizada es la garantía): el ave queda guardada con foto local; al recuperar la red y recargar la lista, la foto llega al otro dispositivo.
11. **Muchas fotos a la vez** (30 o más): la app no se bloquea ni se cierra; la segunda apertura no descarga.
12. **Foto original de más de 1 MB** (12 MP): se sube reducida sin error y se ve nítida en el detalle.
13. **Ave antigua con ruta local:** se ve sin foto y sin error; elegir una foto nueva la corrige.
14. Con la sesión caducada y una foto pendiente: tras iniciar sesión se sube.

## Secuencia y aprobaciones

Cada comando `--remote`, `deploy` o `secret` requiere orden individual y siempre `--env test`.

| Paso | Qué | Quién |
|---|---|---|
| 1 | Aprobar el plan (hecho: servidor, 2026-12-06) | Usuario |
| 2 | Código local, `0015`, pruebas y dependencia nueva | Agentes, tras el plan |
| 3 | Binding del bucket y variables de topes en `env.test` | Usuario autoriza (configuración) |
| 4 | Token de R2 de solo lectura y secretos del Worker | Usuario |
| 5 | `0015` en la base remota de pruebas y despliegue | Usuario |
| 6 | `/probar datos`, mediciones (CPU; memoria y descarga en emulador, a petición) | Usuario autoriza el emulador |
| 7 | Prueba conjunta en el teléfono | Usuario |
| 8 | Build nativo único (manipulador y sin `RECORD_AUDIO`) | Usuario, más adelante |
| 9 | Bucket, token y topes de producción | Usuario, en «ambientes y despliegue» |

## Procedimiento al cargar los secretos de R2

1. **Carga (la hace el usuario).** Crea un token de R2 de solo lectura (Object Read) limitado al bucket `micriadero-fotos-test` y ejecuta desde `api/`, escribiendo cada valor en el prompt y nunca en el chat:
   - `npx wrangler secret put R2_ACCOUNT_ID --env test`
   - `npx wrangler secret put R2_ACCESS_KEY_ID --env test`
   - `npx wrangler secret put R2_SECRET_ACCESS_KEY --env test`
2. **Presencia.** Con su aprobación, `npx wrangler secret list --env test`: se comprueban solo los nombres. No hace falta redesplegar.
3. **`/probar datos` completo** (dejar 1 hora entre pasadas). Las dos comprobaciones hoy omitidas pasan a ejecutarse: enlaces solo de claves propias con descarga real, y conservación o borrado al reemplazar.
4. **Comprobaciones reales extra, con una cuenta desechable:**
   - subir un JPEG, pedir el enlace, descargar y comparar los bytes por hash;
   - firma alterada y URL sin firma: rechazadas;
   - enlace caducado (más de 10 minutos): rechazado;
   - clave de otra cuenta: no se entrega enlace;
   - tras reemplazar una foto que queda sin uso, el enlace antiguo da `404`;
   - medir la CPU de los enlaces (límite 8 ms) con un `wrangler tail` propio, guardando su PID y parándolo al terminar;
   - borrar los objetos de prueba.
5. **No imprimir secretos.** Ningún script ni log imprime valores ni URL firmadas completas (llevan el identificador de clave, la firma y el identificador de cuenta): solo estado, tamaño y hash. La salida de `tail` se filtra en memoria. Antes de dar por buena la tarea se busca `X-Amz-` en los informes locales y en el diff.
6. **Después:** prueba conjunta en el teléfono.

### Resultado de la primera ejecución (2026-12-07): incompleta, la descarga falla (superada por la verificación del 2026-12-09, más abajo)

- **Presencia:** los tres secretos están en el Worker de pruebas (comprobado solo por nombre).
- **Subida:** un JPEG de 1024x1024 (204 707 bytes) se subió a R2 y quedó vinculado (200).
- **Enlace:** el Worker devolvió el enlace firmado (200).
- **Descarga:** falla al establecer TLS con el host del enlace. Desde el mismo equipo, con el identificador real de la cuenta la conexión TLS funciona: el valor cargado en `R2_ACCOUNT_ID` no corresponde a la cuenta.
- **Pendiente (usuario):** recargar el secreto desde `api/` con `npx wrangler secret put R2_ACCOUNT_ID --env test`. `R2_ACCESS_KEY_ID` y `R2_SECRET_ACCESS_KEY` **todavía no se han podido validar**.
- **`/probar datos`:** 139/140, sin fugas. Falla solo la descarga real del caso de fotos; el de conservar o borrar pasa porque solo mira la lista, no descarga.
- **Sin verificar:** descarga idéntica a lo subido, enlace alterado, enlace caducado, aislamiento por descarga, enlace de solo lectura, borrado visto por el enlace y CPU con claves reales.
- **Para repetirlo:** el script quedó sin commit en `api/test/_r2_tmp/verificar-r2.mjs`; ejecutarlo tras recargar el secreto y borrarlo después.
- **Limpieza:** la sesión creó 4 objetos de prueba y borró los 4 por clave exacta; el bucket muestra 0 objetos (los 4 huérfanos antiguos ya no aparecen; esta sesión no los borró). `api/.env` tenía tres líneas `R2_*` añadidas a mano: se comprobó que está ignorado y que nunca entró en un commit, y se quitaron esas líneas.

### Verificación de punta a punta (2026-12-09, Worker de pruebas): VERDE

Tras recargar `R2_ACCOUNT_ID` (identificador de cuenta, 32 caracteres) y `R2_ACCESS_KEY_ID`. Script temporal ya borrado; sin cambios de código ni de la app, sin build.

- **Lección del Access Key ID:** debe ser el **Access Key ID de 32 hexadecimales**, no el valor del token ni el secreto de 64 caracteres. Con 64 caracteres R2 respondía `400 InvalidArgument` («Credential access key has length 64, should be 32»).
- **Token de solo lectura a propósito:** basta para descargar; la subida y el borrado van por el binding `FOTOS` del Worker, no por S3.
- **Descarga real:** 200 con bytes idénticos (sha256 igual, 204 847 bytes, `image/jpeg`).
- **Enlace alterado:** firma, clave y fecha cambiadas y expiración alterada dan `403 SignatureDoesNotMatch`; sin query, `400 InvalidArgument`.
- **Aislamiento entre cuentas:** la cuenta B no obtiene enlaces de la clave de A (0 enlaces); pedir en el criadero de A da 403; subir al criadero de A da 403.
- **Solo lectura:** `PUT` y `DELETE` con el enlace dan `403 AccessDenied`; la foto sigue idéntica.
- **Reemplazo:** el enlace antiguo da `404 NoSuchKey`.
- **Caducado:** `403 ExpiredRequest`; un enlace nuevo de la misma clave descarga 200.
- **CPU del Worker con claves reales:** 1 clave 1 / 1 / 1 ms (mín / med / máx); 20 claves med 2, máx 2 ms; lote de 40 claves (2 x 20) 2 a 3 ms por petición. Todo muy por debajo de 10 ms (objetivo de 8 ms cumplido).
- **Única marca FALLO del script:** la medición agregada del lote de 40 claves no encontró eventos de `wrangler tail` (n = 0): fallo del método de medición, no funcional; los 2 a 3 ms por petición sí se midieron.
- **`/probar datos` completo:** VERDE 140/140, sin fuga, limpieza ok, 280,8 s, con la descarga real incluida.
- **Limpieza:** 40 objetos de prueba borrados por su clave exacta del bucket de pruebas; script y lista de claves eliminados.
- **Sigue sin verificar:** teléfono físico (descarga, memoria, tiempos), emulador y flujos `106`-`110`.

## Dudas técnicas

- Memoria en teléfono físico y tiempos de descarga: sin medir (la firma con credenciales reales sí se midió, ver arriba).
- Límite de cuerpo por petición de Workers Free y qué operaciones de R2 (por ejemplo, borrar) cuentan en la cuota gratis: sin verificar en esta sesión.
- Si una subida pendiente termina después de dar de baja el ave, el diseño la vincula igualmente (completa un guardado ya hecho y no borra fotos del ave de baja); confirmar al implementar que no choca con la decisión 11.

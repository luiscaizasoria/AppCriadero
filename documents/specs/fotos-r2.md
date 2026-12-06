# Spec: fotos en R2

> **Regla del proyecto (2026-10-29).** La app V1 conserva pantallas, lógica y comportamiento; solo cambia dónde guarda los datos (SQLite local → API en la nube con D1 + R2 y login). Se replica V1 tal cual; solo se permiten las diferencias que exija el paso a online (IDs UUID v7, `criadero_id`, imágenes en R2, autenticación y errores de red).

## Estado

borrador

> Nota sobre el encargo: el mensaje original del usuario llegó cortado tras «sin» (probablemente «sin pagar», «sin salirse del plan gratis» o similar). Supuesto adoptado: **todo debe caber en el plan gratis de Cloudflare, sin gasto**. Si faltaba otra restricción, hay que indicarla antes de aprobar.

## Diseño recomendado

1. La foto se **reduce en el teléfono** (lado largo de 1024 px, JPEG, objetivo de 150-300 KB) antes de subirla.
2. La **subida pasa por el Worker** (un `POST` con la imagen; el Worker la guarda en R2 mediante el enlace `binding`, sin claves de acceso) y D1 guarda la clave `r2_object_key` y los metadatos.
3. La **lectura usa URL prefirmada de R2 de corta vida** (el Worker las pone en `fotoUri` al responder), con caducidad redondeada para que la URL se repita y la caché de la imagen funcione. Así las pantallas V1 siguen usando `foto_uri` como una URL y las lecturas no cuentan como peticiones al Worker.
4. Solo **aves y evoluciones** llevan foto (es lo único que V1 tiene); no hay miniatura aparte en la primera versión.
5. Las pantallas V1 **no cambian**: el cambio va en `ImageService.js` (solo modo API), en un cliente nuevo `src/api/fotosApi.js` y en los repositorios `.api.js` (solo traducen URL ↔ clave).
6. No se borran objetos de R2 (V1 tampoco borra archivos); reemplazar una foto crea otro objeto y el anterior sigue ligado al historial de evolución.
7. Dependencia nueva a aprobar: `expo-image-manipulator`. Secretos nuevos (solo para URL prefirmadas): credenciales de R2, solo con orden expresa.
8. Plan B si firmar consume demasiada CPU: lectura por el Worker con URL firmada por el propio Worker (sin credenciales de R2).

## Alcance y fuera de alcance

- Dentro: fotos de ave (ficha) y de evolución, captura con cámara o galería (como V1), subida, lectura, reemplazo y límites del plan gratis.
- Fuera: edición avanzada de imágenes (solo el recorte 1:1 que ya hace el selector), vídeo, sincronización offline o cola de subidas pendientes, lotes, borrado físico en R2, importación de fotos de V1, respaldo de fotos de la app (`BackupRepository.js`, solo SQLite local).

## Fuente V1

- Captura: `src/services/ImageService.js` — `seleccionarFotoGaleria` (:8-53) y `tomarFotoCamara` (:56-101), con `allowsEditing: true`, `aspect [1,1]`, `quality: 0.85`; errores `PERMISO_GALERIA_DENEGADO` y `PERMISO_CAMARA_DENEGADO`. `guardarFotoAve(uriTemporal, codigoAve)` (:104-177) copia el archivo a `documentDirectory/kikirikis/aves/<codigo>/foto_<Date.now()>_<azar>.<ext>` y devuelve la ruta local; las extensiones permitidas son jpg, jpeg, png y webp (`obtenerExtension` :196-239). No hay borrado de archivos en `src/` fuera del respaldo (búsqueda de `deleteAsync` sin resultados): V1 nunca elimina fotos antiguas.
- Pantallas que capturan: `NuevaAveScreen.js` (galería :805, cámara :828, guardado :1193-1215, `fotoUri` a `crearAve`/`actualizarAve` :1264 y :1345, errores `manejarErrorFoto` :2622-2676, botones `testID` `foto-camara` y `foto-galeria` :1721 y :1736) y `EvolucionAveScreen.js` (galería :263, cámara :286, guardado :463-489, `registrarEvolucionAve({ fotoUri })`).
- Pantallas que muestran (`<Image source={{ uri }}>`): `components/AveCard.js:95` (lista de aves), `DetalleAveScreen.js:411`, `DetalleJaulaScreen.js:1070`, `DetalleJaulaInactivaScreen.js:242`, `DetalleClienteScreen.js:387` (`ave_foto_uri`), `CicloVidaAveScreen.js:301` y `:604` (foto de cada evento), `GenealogiaAveScreen.js:985`, `SeleccionarAveJaulaScreen.js:435`, `NuevaAveScreen.js:1663` y `EvolucionAveScreen.js:674` (vista previa).
- Esquema V1: `aves.foto_uri` y `ave_evolucion.foto_uri` (`src/database/migrations.js:63` y `:95`). Jaulas, clientes y las demás entidades **no tienen foto**; solo muestran la del ave.
- Regla de evolución V1: `EvolucionAveRepository.sqlite.js:200-254` copia la foto al ave **y** a la fila de evolución en cada registro; si la foto no cambia, la pantalla reenvía la misma ruta (`EvolucionAveScreen.js:463-465`).
- Respaldo: `BackupRepository.js:594-937` (`obtenerReferenciasImagenes`, `generarManifestImagenes`) copia las imágenes que existan; omite las que no (`:801`, `:828`). Es de la app local y no se toca.
- Reglas: `.claude/rules/app-movil-v1.md` (no asumir que una `foto_uri` implica que el archivo existe; servicios de imágenes son área crítica).

## Estado de las fotos hoy (V1, D1 y modo API)

| Entidad | Tabla / columna V1 | Tabla / columna D1 hoy | Dónde se captura | Dónde se muestra |
|---|---|---|---|---|
| Ave (ficha) | `aves.foto_uri` | `aves.foto_r2_key` (`0006_aves.sql:28`) | `NuevaAveScreen` | Lista de aves, detalle, jaulas, clientes, ciclo de vida, genealogía, selector de ave |
| Evolución | `ave_evolucion.foto_uri` | `ave_evolucion.foto_r2_key` (`0006_aves.sql:71`) | `EvolucionAveScreen` | `CicloVidaAveScreen` y `EvolucionAveScreen` |

Qué hace hoy el modo API: la API guarda en `foto_r2_key` el texto que envía el cliente, sin interpretarlo (`api/src/aves/aves.types.ts:3-4`, `aves.service.ts:107` y `:550`, `aves.repository.ts:465-483`), y lo devuelve como `fotoUri` (`aves.repository.ts:89,123,303,323,643`, `clientes.repository.ts:52`, `jaulas.repository.ts:258`). `ImageService.guardarFotoAve` sigue copiando a la carpeta del teléfono, así que **`foto_r2_key` contiene la ruta local del teléfono** (`AveRepository.api.js:9`, `EvolucionAveRepository.api.js:5`).

Consecuencias que hoy fallan o mienten:
- La foto solo se ve **en el teléfono que la tomó**; en otro teléfono o tras reinstalar, la imagen sale vacía aunque la fila diga que hay foto.
- La nube guarda una ruta que no sirve para nada fuera de ese teléfono: el nombre «R2» es engañoso, no hay ningún objeto en R2.
- Si el usuario cierra sesión y entra en otro dispositivo, las aves aparecen «con foto» pero sin imagen.
- `api/wrangler.jsonc` no tiene ningún bucket enlazado; no hay código de R2 en `api/src/`.

## Diseño recomendado y alternativas

### Subir

| Opción | CPU del Worker (10 ms) | Límite de cuerpo | Complejidad | Veredicto |
|---|---|---|---|---|
| (a) Subir por el Worker con el enlace R2 (`bucket.put` con el cuerpo en flujo) | Solo cuenta el cálculo (JWT, comprobar criadero, escribir en D1); la espera por la red no cuenta. Estimado 3-6 ms, **sin medir** (verificación de correo midió 3 ms) | En Workers Free el cuerpo de una petición admite 100 MB (dato de Cloudflare, **no verificado en esta sesión**); con fotos de ≤1 MB sobra | Baja: sin secretos nuevos, el Worker conoce la clave y el tamaño reales | **Recomendada** |
| (b) URL prefirmada de subida directa del teléfono a R2 | Firmar SigV4 con HMAC-SHA256 nativo: estimado <1 ms por URL, **sin medir**; el cuerpo no pasa por el Worker | Hasta 5 GiB (dato verificado de R2) | Alta: dos pasos (pedir URL, subir, confirmar), credenciales de R2 como secretos (solo con orden expresa), el Worker no ve el contenido ni puede comprobar tipo y tamaño reales; CORS no aplica a apps nativas | Alternativa si algún día se suben fotos grandes o vídeo |

Como las fotos se reducen a ≤300 KB en el teléfono, (a) es suficiente y evita secretos para la subida. Límite de R2 relevante: una sola escritura por segundo sobre la misma clave; no aplica porque cada foto lleva una clave nueva con UUID v7.

### Leer

| Opción | Peticiones al Worker (100.000/día) | CPU | Privacidad | Cambios en pantallas V1 |
|---|---|---|---|---|
| (c1) Por el Worker, autenticada (`GET .../fotos/:fotoId` con `Authorization`) | Una por foto y dispositivo hasta que la caché la guarde; una lista de 30 aves sin caché = 30 peticiones | Poca (JWT + D1 + `bucket.get`), ~2-4 ms estimado | Alta: solo con sesión válida | **Sí**: `<Image>` necesitaría enviar cabecera de autorización en ~10 pantallas |
| (c2) URL prefirmada de lectura de corta vida, emitida por el Worker en `fotoUri` | **Cero** por foto (la descarga va directo a R2) | Firmar cada URL en cada respuesta con fotos: estimado ~0,1-0,3 ms por foto, una lista de 50 aves puede costar hasta ~10 ms: **hay que medirlo** (la clave de firma derivada se reutiliza dentro de la petición) | Media-alta: la URL es secreta mientras no caduque; no se registra | **No**: `foto_uri` sigue siendo una URL |
| (c3) Bucket público con claves no adivinables | Cero | Cero | Baja: quien tenga el enlace (o lo filtre) la ve para siempre; sin dominio propio solo existe el dominio de desarrollo público de R2, que Cloudflare no recomienda para producción y tiene limitaciones | No |
| (c4) URL de lectura firmada por el propio Worker (HMAC con `JWT_SECRET`, sirve el Worker) | Igual que (c1) | Muy poca | Media-alta | No |

**Recomendación: (c2).** Es la única que no gasta peticiones del Worker por foto, mantiene privacidad razonable (la URL caduca) y no obliga a tocar pantallas. Para que la caché del teléfono funcione, la caducidad se **redondea** (p. ej. a bloques de 24 h con validez de 7 días): durante el bloque la URL es idéntica y `Image` no la vuelve a descargar. Si la medida de CPU de la firma supera lo aceptable, o activar credenciales de R2 resulta un problema, el plan B es (c4): misma ventaja para las pantallas, pero cada primera visualización por dispositivo cuenta como una petición del Worker.

Credenciales: (c2) exige un token de API de R2 (clave de acceso y secreto) y el identificador de cuenta como secretos/variables del Worker; solo con orden expresa y por `--env test` (ver Secuencia).

## Imágenes en el teléfono

- **Tamaño máximo y peso:** lado largo 1024 px (el recorte 1:1 de V1 queda en 1024×1024), JPEG calidad ~0,7; objetivo 150-300 KB. V1 hoy guarda el recorte a resolución original con `quality: 0.85`, que en un teléfono moderno puede pesar de 1 a 3 MB (no medido en el repositorio).
- **Librería:** `expo-image-picker` (ya instalada, `package.json`) **no** limita el tamaño en píxeles, solo la calidad. `expo-image-manipulator` **no está instalada**; es una dependencia nueva (versión de la SDK 57, vía `npx expo install`) y requiere aprobación. Sin ella habría que bajar `quality` a ~0,4 y aceptar fotos de 0,5-1 MB: la cuenta de almacenamiento se multiplica por 3-4.
- **Formatos:** el teléfono convierte todo a JPEG antes de subir (así se evita HEIC y PNG pesados); el servidor acepta JPEG, PNG y WebP como la lista de V1.
- **Miniaturas:** primera versión sin segunda copia. Todas las pantallas dibujan la foto en un círculo o cuadro pequeño (`AveCard` 64 px) pero con 150-300 KB y caché por URL estable el coste es aceptable. Una miniatura de 256 px (~15-25 KB) aparte duplicaría escrituras y objetos por poco ahorro; queda como decisión abierta.
- **Caché local:** la de `Image` de React Native, que usa la URL como clave; por eso se redondea la caducidad (arriba). No se guarda copia propia ni se sustituye `documentDirectory`.
- **Sin conexión:** la app V1 en modo API es online-first: si falla la subida, `guardarFotoAve` lanza un error de red y el `catch` de guardado de la pantalla lo trata como el resto de errores (a verificar al implementar qué mensaje muestra el `catch` de `NuevaAveScreen` más allá de los errores conocidos); el usuario reintenta guardando de nuevo. Sin cola ni subida diferida. Orden de operaciones: primero se sube la foto, luego se crea o edita el ave; si esto último falla queda un objeto sin referencia (ver ciclo de vida).
- **Si el archivo local ya no existe:** al subir, si el URI temporal del selector no se puede leer, se lanza error y se muestra «No fue posible obtener la fotografía» como hoy (`manejarErrorFoto`); no se asume que un `foto_uri` local exista. Las rutas locales antiguas guardadas en D1 no se intentan leer (ver Migración).
- **Permisos denegados:** no cambia; mismos errores `PERMISO_CAMARA_DENEGADO` y `PERMISO_GALERIA_DENEGADO` y mismos avisos.

## Datos y claves

- **Clave R2:** `criaderos/<criaderoId>/fotos/<fotoId>.jpg`, con `fotoId` UUID v7 generado por el Worker. Sin código del ave, sin nombres, sin correo ni otros datos personales. La clave no lleva el id del ave porque en V1 la foto se sube **antes** de crear el ave (`NuevaAveScreen.js:1209` precede a `crearAve`).
- **Tabla nueva (migración `0015`, aditiva):** `fotos` con `id TEXT` (UUID v7, igual a `fotoId`), `criadero_id` (FK a `criaderos`), `r2_object_key` (único), `content_type`, `size_bytes`, `created_at`. Motivo: llevar cuenta de lo que hay en R2 por criadero (cuota, auditoría, detección de huérfanos) y comprobar que la clave pertenece al criadero. No lleva `deleted_at` porque V1 no borra fotos; no lleva `user_id` (la propiedad es por `criaderos.user_id`).
- **Columnas existentes que se reutilizan:** `aves.foto_r2_key` y `ave_evolucion.foto_r2_key` pasan a guardar la clave real de R2 (o NULL). No se renombran ni se añaden columnas a esas tablas.
- **Propiedad:** solo el dueño del criadero sube y lee. Las URL se firman únicamente para claves que empiezan por `criaderos/<criaderoId>/`; si una fila trae cualquier otro valor (ruta local antigua, clave de otro criadero), el servidor devuelve `fotoUri: null`. Esta comprobación la exige el almacenamiento para no filtrar fotos de otro criadero.
- **Reemplazar:** se sube un objeto nuevo y la fila de ave apunta a la nueva clave; el objeto anterior queda en R2 porque la evolución previa lo referencia (igual que V1 conserva los archivos antiguos). **Borrar:** V1 no tiene botón de quitar foto ni borra archivos; V2 tampoco (no hay endpoint `DELETE`). Baja de ave (venta o muerte) no toca la foto.
- **Huérfanos:** objetos subidos y nunca ligados (el usuario cancela el guardado, o el guardado falla tras subir). Se detectan comparando `fotos` con las dos columnas `foto_r2_key`; la limpieza es un trabajo manual posterior, **no incluido** en esta entrega y que requeriría orden expresa. Impacto estimado pequeño (ver presupuesto).
- **Evolución:** en V1 cada registro de evolución repite la foto actual del ave; en V2 repite la **misma clave** (no se duplica el objeto).

## Endpoints previstos

Todos bajo `/api/v1/criaderos/:criaderoId`, con el JWT propio y propiedad por `criaderos.user_id`. Respuesta `{ success, data }`; errores con códigos existentes.

| Método y ruta | Qué hace | Respuesta | Errores |
|---|---|---|---|
| `POST /fotos` (cuerpo = bytes de la imagen; cabecera `Content-Type` `image/jpeg`, `image/png` o `image/webp`) | Guarda el objeto en R2 y una fila en `fotos` | `201` `{ fotoId, fotoKey, contentType, tamanoBytes, creadoEn }` | `401 UNAUTHORIZED`, `401 INVALID_TOKEN`, `403 FORBIDDEN`, `400 VALIDATION_ERROR` (tipo no admitido o cuerpo vacío o por encima del tope) |
| Endpoints existentes de aves, jaulas, clientes y evolución | Siguen igual; al **leer** devuelven `fotoUri` = URL prefirmada (o `null`) y se añade `fotoKey` (clave, solo lectura); al **escribir** reciben `fotoUri` = la clave | Sin cambio de forma salvo `fotoKey` adicional | Sin errores nuevos |
| (solo plan B, c4) `GET /fotos/:fotoId?exp=…&sig=…` | Sirve el objeto desde R2 | Bytes de la imagen con `Cache-Control` largo | `404 FOTO_NOT_FOUND` (código nuevo) |

La única validación nueva es la que exige el almacenamiento: tipo de imagen admitido (lista de V1) y un tope de tamaño para proteger el plan gratis (decisión abierta 3). No hay `DELETE` ni `PUT` de fotos.

### Qué cambia en la app

- `src/services/ImageService.js` (área crítica; requiere aprobación): con `EXPO_PUBLIC_DATA_SOURCE=api`, `guardarFotoAve(uriTemporal, codigoAve)` mantiene su firma pero reduce la imagen, la sube con `fotosApi.js` y **devuelve la clave** en lugar de la ruta local. Sin esa variable sigue exacta como V1.
- `src/api/fotosApi.js` (nuevo): subida binaria (`apiFetch` solo envía JSON, `apiClient.js:62-66`), con sesión, tiempo de espera y mismos errores de red.
- `AveRepository.api.js`, `EvolucionAveRepository.api.js` y fachadas de ciclo de vida: mantienen una tabla en memoria URL → clave para enviar la clave cuando la pantalla devuelve la URL de la foto sin cambios (`NuevaAveScreen.js:1204` conserva `foto_uri` si `fotoTemporal === fotoOriginal`; `EvolucionAveScreen.js:463-465` reenvía `ave.foto_uri`).
- **Pantallas V1 que tendrían que cambiar: ninguna** con este diseño (todas leen `foto_uri` como URL y pasan el valor de `guardarFotoAve` a `fotoUri`). Si se eligiera (c1), serían ~10 pantallas (`AveCard`, `DetalleAve`, `DetalleJaula`, `DetalleJaulaInactiva`, `DetalleCliente`, `CicloVidaAve`, `GenealogiaAve`, `SeleccionarAveJaula`, `NuevaAve`, `EvolucionAve`) para enviar la cabecera de autorización. Excepción mínima a pedir solo si hiciera falta: ninguna; el aviso de error de red de subida ya lo cubre el `catch` y `manejarErrorFoto`.

## Presupuesto del plan gratis

Supuestos explícitos (a revisar con el usuario): foto de 250 KB (rango 150-300); cada ave tiene 1 foto de ficha y, en promedio, 1 foto nueva más por evolución (2 objetos/ave); 50 aves por criadero (100 objetos, ~25 MB por criadero); 1 criadero por usuario; un usuario activo abre ~10 listas con ~30 fotos al día y sube ~1 foto al día.

| Recurso (límite gratis) | Cálculo | Se rompería con aprox. | Qué se haría entonces |
|---|---|---|---|
| Almacenamiento R2 (10 GB-mes) | 25 MB por criadero → 10 GB / 25 MB | **~400 criaderos** (200 si fotos de 300 KB y 4 fotos por ave; ~130 si no se comprime y pesan ~1 MB) | Bajar a 800 px o calidad 0,6; cuota por criadero; pasar a plan de pago con coste pequeño |
| Escrituras Clase A (1 M/mes) | 1 subida diaria por usuario = ~30/mes; 400 usuarios = 12.000/mes | Más de **30.000 usuarios** activos | No es el cuello de botella |
| Lecturas Clase B (10 M/mes) | Peor caso sin caché: 10 listas × 30 fotos × 30 días = 9.000/mes/usuario | **~1.100 usuarios**; con caché de URL estable (mitad o menos de fallos) ~2.000+ | Miniaturas; caducidad más larga; carga perezosa en listas |
| Peticiones del Worker (100.000/día) | Con (c2) las fotos casi no suman (solo 1 subida/día/usuario); el tráfico depende del resto de la app: con ~100 llamadas por usuario y día, tope ~1.000 usuarios | **~1.000 usuarios activos al día** (límite ya existente, no de fotos); con (c1) o (c4) cada lista de 30 fotos sin caché añadiría hasta 30 peticiones: tope bajaría a ~300 usuarios | Mantener (c2); si falla, caché larga; pasar a Workers de pago |
| CPU por petición (10 ms) | Subida (a): estimado 3-6 ms; firma por foto estimada ~0,1-0,3 ms, de modo que una lista de 50 aves añadiría ~5-15 ms: **riesgo real** en `GET /aves` y similares | Listas de más de ~30-50 fotos firmadas en una respuesta | Firmar menos (solo las visibles), bajar iteraciones de otras tareas, plan B (c4), o paginar |
| Egress | Gratis en R2 | Nunca | — |

Todas las cifras de CPU son **estimaciones sin medir**; debe medirse con el Worker de pruebas antes de aprobar el diseño definitivo (ver Plan de tests). Huérfanos: ~1 de cada 20 subidas estimado (cancelaciones) ≈ 5 % de almacenamiento.

## Migración de fotos existentes

- No hay importación de datos de V1 (regla vigente). Las filas de ave y evolución hoy en D1 (solo cuentas de prueba) guardan en `foto_r2_key` una **ruta local del teléfono** (`file://…/kikirikis/aves/…`).
- Recomendación: no tocar esas filas. El servidor devuelve `fotoUri: null` para cualquier valor que no empiece por `criaderos/<criaderoId>/` (el avatar sin foto aparece, como en un ave sin foto) y la app no intenta leerlas. Al editar el ave y elegir una foto, la fila pasa a la clave nueva.
- No hay datos de producción afectados (V2 empieza sin datos de usuario). Una limpieza opcional a NULL de las rutas locales de las cuentas de prueba requeriría orden expresa.

## Seguridad y privacidad

- **Acceso:** subida y lectura solo con JWT válido y dueño del criadero; las URL se firman por clave comprobada. Ningún endpoint lista fotos de otro criadero.
- **Caducidad (c2):** URL válida ~7 días (redondeada a bloques de 24 h); no se pueden revocar antes. Lo que se logra es que un enlace filtrado deja de servir pasado ese tiempo.
- **Logs:** no registrar claves de objeto completas, URL firmadas, cabecera `Authorization`, credenciales de R2 ni el contenido; si hace falta traza, solo `criaderoId` y tamaño.
- **Tipo y tamaño:** tipos `image/jpeg`, `image/png`, `image/webp`; tope de servidor propuesto 1 MB por foto (muy por encima del objetivo de 300 KB; decisión abierta 3). Se valida el `Content-Type` y la longitud real leída, no solo la cabecera.
- **Abuso y cuota:** V1 no tenía límites, pero el plan gratis sí. Propuesta mínima (decisión abierta): tope de fotos por criadero (p. ej. 2.000 o 500 MB) con `VALIDATION_ERROR` y límite de subidas por hora reutilizando `rate_limits`, sin cambiar el resto de comportamiento.
- **Datos personales:** las fotos de aves no son datos personales; si una foto incluye personas el usuario es responsable. La política de privacidad de Play debe mencionar fotos subidas a la nube.
- **Credenciales de R2:** son secretos del Worker (solo con orden expresa); nunca en el repositorio ni en la documentación.

## Plan de tests y prueba conjunta

- **Unitarias (`api/test/`):** servicio de fotos con repositorio y bucket falsos: tipo no admitido, cuerpo vacío, exceso de tamaño, clave generada (`criaderos/<id>/fotos/<uuid>.jpg`), fila en `fotos`; función de firma con vectores conocidos y caducidad redondeada; traducción de `fotoUri` (clave válida → URL; ruta local u otra clave → `null`).
- **HTTP ligeras (`app.request()`):** sin token `401`, token inválido, criadero ajeno `403`, subida correcta `201`.
- **Integración (D1 en memoria):** migración `0015`; subida y vinculación a ave y evolución; aislamiento entre criaderos (la clave de otro criadero no se firma ni se lee); R2 simulado con un doble en memoria que implementa `put` y `get` (el entorno local de integración no tiene R2).
- **`/probar datos`:** casos nuevos contra el Worker de pruebas con bucket de pruebas (un caso por: subida, lectura por URL firmada del objeto, ave con foto en dos cuentas distintas sin fuga, ruta local antigua devuelve `null`, tope de tamaño, límite por hora). Mediciones de CPU de subida y de `GET /aves` con 50 fotos. Sin el bucket real los casos de R2 se omiten explícitamente, no se dan por pasados.
- **Pantallas:** nuevo test con el patrón esbuild de `api/test/app-verificar-correo.test.ts` para `ImageService`/`fotosApi` (subida correcta, error de red, permiso denegado, archivo inexistente) y para la traducción URL ↔ clave en `AveRepository.api.js`.
- **Teléfono (Hacer / Esperado):**

| Hacer | Esperado |
|---|---|
| Nueva ave, tomar foto con cámara, guardar | La ficha muestra la foto; se ve igual tras cerrar y abrir la app |
| Nueva ave, elegir foto de galería | Igual |
| Denegar permiso de cámara o de galería | Aviso «Debes permitir el acceso…» como hoy; no se guarda foto |
| Cancelar el selector | Sin cambios |
| Foto muy grande (12 MP) | Se sube sin error visible, en pocos segundos; la foto se ve nítida en el detalle |
| Guardar sin red | Error de red entendible; el ave no se guarda a medias con una foto inexistente |
| Reemplazar la foto del ave desde Editar | La ficha muestra la nueva; el ciclo de vida conserva la anterior en su evento |
| Registrar evolución sin cambiar la foto | Mismo objeto, ninguna subida nueva |
| Abrir la lista de aves con ~30 fotos, volver a abrirla | La segunda vez carga sin esperar |
| Entrar con la misma cuenta en otro teléfono | Las fotos aparecen |
| Ave de una cuenta de prueba antigua con ruta local | Se ve el avatar sin foto, sin error |

## Secuencia de trabajo y aprobaciones

Nada de esto se ejecuta ahora; cada paso con `--remote`, secretos o recursos de Cloudflare exige orden expresa y siempre `--env test`.

| Paso | Qué | Quién autoriza |
|---|---|---|
| 1 | Comprobar en el panel si activar R2 exige método de pago (supuesto abierto) | Usuario |
| 2 | Aprobar esta spec y la dependencia `expo-image-manipulator` | Usuario |
| 3 | Código local: servicio, repositorio, rutas, tests con doble de R2, migración `0015`, `fotosApi.js`, `ImageService.js` (modo API) | Orquestador y agentes, tras plan aprobado |
| 4 | Aplicar `0015` en local: `npx wrangler d1 migrations apply criadero-kikirikis-dev --local` | Sin riesgo remoto |
| 5 | Crear el bucket de pruebas (`wrangler r2 bucket create …`) | Usuario (crea recurso en Cloudflare) |
| 6 | Añadir el enlace del bucket en `api/wrangler.jsonc` solo en `env.test` | Usuario (cambia configuración de Cloudflare) |
| 7 | Crear token de API de R2 y cargar secretos con `wrangler secret put … --env test` por entrada estándar (solo si se elige c2) | Usuario, cada comando individual |
| 8 | Aplicar `0015` en la base remota de pruebas con `--remote` y desplegar con `--env test` | Usuario, cada comando individual |
| 9 | `/probar datos` y prueba conjunta en el teléfono | Usuario (teléfono) |
| 10 | Más adelante: bucket y secretos de producción dentro del paso «ambientes y despliegue» | Usuario |

## Excepciones técnicas por pasar a online

- Imágenes en R2 en lugar de archivo local (`foto_uri` → `foto_r2_key` con clave de R2): exigido por el paso a online.
- Reducción de la imagen antes de subir y tipo/tamaño máximo en el servidor: exigidos por el almacenamiento y el plan gratis (V1 guardaba el original en el teléfono sin límite).
- `fotoUri` devuelta como URL prefirmada y `fotoKey` adicional: necesario para mostrar fotos desde la nube sin tocar pantallas.
- Estados de error de red al subir: ya cubiertos por los `catch` actuales (a verificar al implementar).
- Cambio de `ImageService.js` (área crítica) solo en modo API.

## Casos de paridad

| id | dado | cuando | entonces | evidencia V1 |
|---|---|---|---|---|
| F-01 | Nueva ave sin foto | Guardar | `foto_r2_key` NULL; se ve el avatar | `NuevaAveScreen.js:1193-1195`, `AveCard.js:95-110` |
| F-02 | Nueva ave con foto de cámara o galería | Guardar | El objeto existe en R2, la fila guarda la clave y todas las pantallas la muestran | `NuevaAveScreen.js:1209`, `ImageService.js:104-177` |
| F-03 | Editar ave sin cambiar la foto | Guardar | No se sube nada; la clave no cambia | `NuevaAveScreen.js:1198-1206` |
| F-04 | Editar ave eligiendo otra foto | Guardar | Nueva clave en el ave; la anterior sigue en la evolución | `NuevaAveScreen.js:1204`, V1 sin borrado |
| F-05 | Registrar evolución sin cambiar la foto | Guardar | La evolución repite la clave del ave; sin objeto nuevo | `EvolucionAveScreen.js:463-465`, `EvolucionAveRepository.sqlite.js:200-254` |
| F-06 | Registrar evolución con otra foto | Guardar | Ave y evolución apuntan a la nueva clave; detalle `Fotografía actualizada` | `aves.service.ts:579-581`, `EvolucionAveRepository.sqlite.js:330-339` |
| F-07 | Permiso de cámara o galería denegado | Pulsar el botón | Mensajes `Permiso requerido` actuales | `NuevaAveScreen.js:2622-2662` |
| F-08 | Ave con ruta local antigua en `foto_r2_key` | Leer | `fotoUri: null`; no hay error | `.claude/rules/app-movil-v1.md` (no asumir que el archivo existe) |
| F-09 | Clave de otro criadero en una fila | Leer | `fotoUri: null`; no se firma | Regla de propiedad por criadero |
| F-10 | Sin red al subir | Guardar | Error de red; no se crea el ave con una foto inexistente | Excepción por red |

## Dudas técnicas

- El tope exacto de cuerpo por petición de Workers Free y los costes reales de CPU de subida y firma no están medidos ni verificados en el código; hay que medirlos en el Worker de pruebas.
- Qué muestra el `catch` de `NuevaAveScreen` para un error de red distinto de los códigos conocidos (se leyó hasta `:1469`); y si `EvolucionAveScreen` tiene un `catch` equivalente.
- Si `BackupScreen` sigue accesible en modo API (no se encontró referencia en los menús al buscar `Respaldo`/`BackupScreen` en archivos «Menu»); no afecta al diseño, pero su manifiesto de imágenes no tendrá sentido con claves de R2.
- Si activar R2 exige método de pago: **sin confirmar**, a comprobar por el usuario en el panel de Cloudflare.
- Falta confirmar que `expo-image-manipulator` no llega ya como dependencia indirecta (solo se comprobó `package.json`).

## DECISIONES ABIERTAS

| N.º | Pregunta | Recomendación | Alternativa | Consecuencias |
|---|---|---|---|---|
| 1 | ¿Cómo se sube la foto? | Por el Worker con enlace R2 | URL prefirmada de subida directa | Recomendada: CPU ~3-6 ms estimada, 1 petición por foto, sin secretos para subir, el servidor valida tipo y tamaño. Alternativa: sin CPU de cuerpo pero con dos pasos, secretos de R2, sin validación real del contenido, más código. Cuentas existentes y privacidad iguales. |
| 2 | ¿Cómo se lee la foto? | URL prefirmada de R2 con caducidad redondeada (c2) | Por el Worker autenticado (c1), por el Worker con URL firmada (c4) o bucket público (c3) | Recomendada: 0 peticiones del Worker por foto, pantallas sin cambios, necesita 2 secretos y firmar (CPU por medir). (c1): ~10 pantallas cambian y cada foto sin caché cuenta contra las 100.000 diarias. (c4): pantallas sin cambios, peticiones al Worker por foto. (c3): sin CPU ni peticiones, privacidad baja (enlace permanente) y sin dominio propio solo el dominio de pruebas de R2. |
| 3 | ¿Tamaño, compresión y tope de servidor? | Lado largo 1024 px, JPEG ~0,7, 150-300 KB; tope 1 MB en servidor | 800 px (menos peso) o 1600 px (más calidad); sin reducción | Recomendada: ~400 criaderos en 10 GB. 800 px: ~600; 1600 px: ~150; sin reducir (~1 MB): ~130. El tope en servidor es una validación nueva exigida por el almacenamiento; riesgo: foto rechazada si el teléfono no reduce. |
| 4 | ¿Miniaturas? | No en la primera versión | Una copia de 256 px (~20 KB) por foto | Con miniatura: +1 escritura y +1 objeto por foto (+10 % almacenamiento), listas más rápidas y con menos lecturas; más código (la clave de la miniatura, dos URL por fila) y más CPU de firma. Sin ella: descarga de 150-300 KB por foto en listas, gratis en egress. |
| 5 | ¿Qué entidades llevan foto? | Solo ave y evolución (lo que tiene V1) | Añadir jaulas, clientes u otras | Añadir otras sería una función nueva que V1 no tiene; no se recomienda. |
| 6 | ¿Excepción a pantallas V1? | Ninguna pantalla cambia; se cambia `ImageService.js` y se añade `fotosApi.js` | Aceptar cambiar ~10 pantallas (si se elige c1) | Recomendada: menos riesgo para los flujos de `pruebas/movil`. `ImageService.js` es área crítica y exige aprobación. Alternativa: más superficie de cambio y de prueba. |
| 7 | ¿Dependencias nuevas? | Aprobar `expo-image-manipulator` | No añadirla y bajar `quality` a ~0,4 | Recomendada: peso controlado, requiere nuevo build de desarrollo en EAS. Alternativa: sin build nuevo, fotos de 0,5-1 MB, almacenamiento 3-4 veces mayor (~130 criaderos). |
| 8 | ¿Qué hacer con las rutas locales actuales en `foto_r2_key`? | Dejarlas; el servidor devuelve `null` para ellas | Ponerlas a NULL con una sentencia remota | Recomendada: sin tocar datos remotos, el avatar aparece. Alternativa: base más limpia, exige orden expresa y toca las cuentas de prueba. Producción: no hay datos. |
| 9 | ¿Activar R2 exige método de pago? | El usuario debe comprobarlo en el panel antes de aprobar | — | Si lo exige, la restricción de «todo gratis» impide R2 y habría que replantear (p. ej. posponer fotos o alojar de otro modo). Supuesto **no verificado**. |
| 10 | ¿Cuota y límite de abuso? | Tope de fotos por criadero (p. ej. 2.000 o 500 MB) y límite de subidas por hora con `rate_limits` | Sin límites (como V1) | Recomendada: protege el plan gratis frente a un usuario que llene el bucket; es una validación nueva que V1 no tenía. Alternativa: más simple pero riesgo de agotar los 10 GB con una cuenta. |
| 11 | ¿Qué hacer con los objetos huérfanos y el borrado? | No borrar nada ahora; detectar huérfanos con la tabla `fotos` | Endpoint o tarea de limpieza | Recomendada: igual que V1 (nunca borra). Estimado ~5 % de almacenamiento perdido. Alternativa: más código y riesgo de borrar fotos aún usadas en el historial. |
| 12 | Plan B si firmar consume demasiada CPU | Pasar a URL firmada por el propio Worker (c4) | Firmar solo las fotos visibles o paginar | Cambia el presupuesto: cada foto vista por primera vez cuenta como petición del Worker; sin credenciales de R2. |

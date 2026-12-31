# Ficha del ave en PDF

Estado: implementada en la 1.0.4 y rediseñada en la 1.0.5 (solo modo API). Excepción aprobada por Luis al detalle del ave de V1. Sin migración.

## Qué hace

Botón «Generar ficha PDF» (`accion-ficha-pdf`) en la tarjeta Acciones de `DetalleAveScreen`, para aves en cualquier estado. Genera el PDF en el teléfono y abre una hoja con dos opciones:

- **Compartir:** menú nativo de Android (`expo-sharing`), sirve para WhatsApp.
- **Guardar en el teléfono:** la persona elige la carpeta (Storage Access Framework). No pide permisos. Android 11 o superior no deja elegir la raíz de Descargas; hay que elegir o crear una subcarpeta.

## Contenido (certificado de pedigrí, A4)

Ejemplo con datos ficticios: `documents/publicacion/ficha-ejemplo.pdf`.

- **Portada:** logo (mascota y «MiCriadero»), criadero y ciudad, foto grande en marco degradado, código, raza, estado, edad y una tarjeta con icono por dato (sexo, nacimiento, origen, compra, peso, altura, largo). Los vacíos se omiten.
- **Árbol:** solo padre y madre, con su última foto en círculo, código, raza, sexo y edad, unidos con líneas al ave. Sin foto: dibujo. Sin registrar: «Desconocido». Si la foto existe pero no se pudo preparar: «Foto no disponible».
- **Información adicional**, solo si existe: edad, estado, fecha de registro, hijos registrados, hermanos del mismo padre y madre (cantidad y códigos) y características. Hijos y hermanos se cuentan entre las aves activas, vendidas y fallecidas.
- **Historial:** línea de tiempo de la foto más antigua a la más reciente, con fecha («15 dic 2026») y edad del ave en cada foto.
- **Pie:** criadero, ciudad, correo de la cuenta (`users.email`, no `correo_contacto`), fecha de generación y «Página X de Y».
- **No incluye** jaula, sanidad, alimentación, salud, huevos, comprador, importes ni causa de muerte. No existen campos de nombre ni de color en el ave: el color va en «Características».

## Reglas

- **Edad:** «Edad actual», también en las vendidas; «Edad al fallecer» en las fallecidas (la fecha de muerte no se imprime). En las compradas toda edad lleva «(aprox.)» y la fecha se rotula «Nacimiento estimado», porque la app la calcula con la edad declarada al comprar.
- **Fechas:** las que tienen hora se muestran en la fecha local del teléfono. Ciclo de vida sigue en UTC, así que una foto tomada de noche puede diferir un día entre la pantalla y la ficha.
- **«Foto inicial»:** solo la evolución «Registro inicial». **«Más reciente»:** solo si es la foto actual del ave.
- Si falla una lectura opcional (padres, familia o baja), la ficha sale con el aviso «Algunos datos no se pudieron cargar». Un 401 no genera ficha.

## Fotos y límites

- 1 destacada (1000 px), hasta **12** de historial (700 px, 3 por página) y las del árbol (400 px), en JPEG y procesadas de una en una. Con más de 12 se conservan la primera y la última y el resto se reparte; el PDF lo indica. Máximo 6 páginas, 7 si las características son muy largas.
- Salen de la caché de fotos existente, que pide los enlaces firmados y descarga. Se incrustan como `data:image/jpeg`; el PDF no lleva enlaces.
- Espera máxima: unos 30 s para las fotos y 60 s para el PDF. Las que falten se omiten y se avisa. Si falta la destacada, se usa la más reciente disponible.
- Fuentes Fredoka y Nunito recortadas e incrustadas (89 KB). El diseño no depende del tamaño de letra del sistema.

## Servidor

`GET /api/v1/criaderos/:criaderoId` (JWT y propiedad; 403 `FORBIDDEN` si es ajeno o no existe) devuelve `data.criadero`: `id`, `nombre`, `pais`, `provincia`, `ciudad`, `telefono` y `correoCuenta`.

## Archivos

`src/services/fichaAve/` (datos, edad, HTML, estilos, iconos, fuentes, errores y servicio), `src/components/FichaPdfAve.js` y `fichaPdfTexto.js`. El texto del usuario se escapa en el HTML. El PDF se guarda en `<caché>/fichas/`, que se vacía al generar otra ficha, al cerrar sesión y al eliminar la cuenta. No se vacía cuando la sesión caduca sola: la última ficha queda en la caché privada hasta entonces.

Librería: `expo-print` (módulo nativo, sin permisos de Android). Un build sin ella no muestra el botón.

## Solo comprobable en el teléfono

Aspecto y cortes de página, compartir por WhatsApp, guardar y cancelar, y tiempo con muchas fotos.

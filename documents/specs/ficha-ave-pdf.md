# Ficha del ave en PDF

Estado: implementada en la versión 1.0.4 (solo modo API). Excepción aprobada por Luis al detalle del ave de V1. Sin migración.

## Qué hace

Botón «Generar ficha PDF» (`accion-ficha-pdf`) en la tarjeta Acciones de `DetalleAveScreen`, para aves en cualquier estado. Genera el PDF en el teléfono y abre una hoja con dos opciones:

- **Compartir:** menú nativo de Android (`expo-sharing`), sirve para WhatsApp.
- **Guardar en el teléfono:** la persona elige la carpeta (Storage Access Framework). No pide permisos. Android 11 o superior no deja elegir la raíz de Descargas; hay que elegir o crear una subcarpeta.

## Contenido

- **Encabezado:** nombre del criadero, ciudad si existe y correo de la cuenta (`users.email`, no `correo_contacto`).
- **Datos del ave:** código, raza, sexo, fecha de nacimiento, origen, datos de compra (edad, ingreso, criadero de origen), peso, altura, largo y características. Los vacíos se omiten. No existen campos de nombre ni de color en el ave: el color va en «Características».
- **Última foto** destacada e **historial de fotos** en orden de fecha, incluida la foto inicial, sin repetir la misma foto.
- **Árbol:** solo padre y madre; «Desconocido» si no están registrados.
- **No incluye** jaula, sanidad, alimentación, salud, huevos, ventas ni importes.

## Fotos y límites

- 1 destacada (hasta 1000 px) y hasta **12** de historial (hasta 500 px), en JPEG y procesadas de una en una. Si hay más de 12 se conservan la primera y la última y el resto se reparte; el PDF lo indica.
- Salen de la caché de fotos existente, que pide los enlaces firmados y descarga. Se incrustan como `data:image/jpeg`; el PDF no lleva enlaces.
- Espera máxima: unos 30 s para las fotos y 60 s para el PDF. Las que falten se omiten y se avisa.

## Servidor

`GET /api/v1/criaderos/:criaderoId` (JWT y propiedad; 403 `FORBIDDEN` si es ajeno o no existe) devuelve `data.criadero`: `id`, `nombre`, `pais`, `provincia`, `ciudad`, `telefono` y `correoCuenta`.

## Archivos

`src/services/fichaAve/` (datos, HTML, errores y servicio), `src/components/FichaPdfAve.js` y `fichaPdfTexto.js`. El texto del usuario se escapa en el HTML. El PDF se guarda en `<caché>/fichas/`, que se vacía al generar otra ficha, al cerrar sesión y al eliminar la cuenta.

Librería: `expo-print` (módulo nativo, sin permisos de Android). Un build sin ella no muestra el botón.

## Solo comprobable en el teléfono

Aspecto y cortes de página, compartir por WhatsApp, guardar y cancelar, y tiempo con muchas fotos.

# Tutorial guiado

Estado: implementado en la versión 1.0.4 (solo modo API). Excepción aprobada por Luis: capa sobre las pantallas principales y fila en Más. Sin API ni migración.

## Qué hace

Recorrido de 12 pasos sobre las pantallas reales: se oscurece la pantalla, se resalta el elemento y un globo lo explica, con «Siguiente» y «Saltar». Pasa por la barra inferior (Inicio, Jaulas, Aves, Finanzas, Más), crear un ave, dónde poner la foto, «Evolución», «Ciclo de vida» y «Generar ficha PDF».

- **Primera vez por cuenta:** sale solo al entrar con criadero. Saltar, terminar o el botón Atrás lo marcan como visto. La marca vive en SecureStore (`kikirikis.tutorial.<cuenta>`), así que en otro teléfono o tras reinstalar vuelve a salir una vez.
- **Repetir:** Más, «Ver tutorial de nuevo» (`mas-ver-tutorial`). Descarta formularios a medio llenar.
- **Ave de ejemplo:** una cuenta nueva no tiene aves, así que el detalle se abre con un ave en memoria. No consulta la API ni guarda nada, y se retira al terminar. El formulario de crear ave tampoco guarda durante el recorrido.
- **Convivencia:** el recorrido previo a crear el criadero y la tarjeta «Primeros pasos» no cambian.
- **Si algo falla:** un elemento que no aparece en unos 4 s se explica en el centro; cualquier error cierra el tutorial sin afectar a la app.

## Implementación propia

En `src/components/tutorial/` y `src/services/tutorial/`, sin librería. Motivo: `react-native-copilot` y `react-native-spotlight-tour` no resuelven bien el cambio entre pestañas y pilas de React Navigation, y añadirían dependencias. `tutorialPasos.js` contiene la lógica pura.

testIDs: `tutorial-capa`, `tutorial-siguiente`, `tutorial-saltar`. Los flujos Maestro con cuenta nueva deben pulsar `tutorial-saltar`.

## Solo comprobable en el teléfono

Que el hueco caiga sobre cada elemento, que nada de debajo responda, botón Atrás, letra grande, TalkBack y otra cuenta en el mismo teléfono.

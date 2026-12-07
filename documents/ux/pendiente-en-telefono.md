# Pendiente de comprobar solo en el teléfono (Android, Expo Go)

Lo que el emulador y esbuild no demuestran. Cada punto: qué hacer y qué resultado esperar.

1. Scroll automático al campo con error (`useValidacion`: `measureLayout` y `getInnerViewRef`).
   Hacer: en Nueva ave, Nuevo movimiento y Criadero nuevo, dejar vacío un campo lejano y guardar.
   Esperado: la pantalla se desplaza hasta el primer campo con borde rojo y su mensaje queda visible.

2. Foco que llega ~350 ms después y puede perderse bajo el Alert nativo de Android.
   Hacer: provocar un error que muestre Alert y cerrarlo con «Aceptar».
   Esperado: el borde rojo y el mensaje siguen visibles; si el teclado no sube solo, es aceptable (anotar si pasa).

3. Liberación del botón y del guard tras guardar y tras error.
   Hacer: guardar con éxito (el botón dice «Guardando...» y se apaga); luego provocar un fallo (modo avión) en Nuevo movimiento, Salud y Eliminar jaula, y reintentar.
   Esperado: tras el error aparece el Alert «Error», el botón vuelve a su texto y un segundo toque funciona; el doble toque rápido no duplica el registro.

4. Textos de progreso: «Cerrando...» (Más y Tu criadero) y «Eliminando...» (jaula).
   Esperado: el texto cambia, el botón queda inerte y al terminar se navega como antes.

5. Aviso de Salud en la ficha del ave.
   Hacer: ficha del ave, Salud, registrar diagnóstico y guardar.
   Esperado: vuelve a la ficha y aparece «Registro guardado» (se cierra solo); al abrir otra pantalla y volver a la ficha no reaparece.

6. «Padres inválidos» en Nueva ave: elegir la misma ave como padre y madre no es posible por filtro de sexo; probar el aviso de la API si se puede forzar.
   Esperado: bordes rojos en Padre y Madre con el mensaje, además del Alert; al elegir otro padre o madre el rojo desaparece.

7. Acceso con varios campos vacíos (Login, Registro, Criadero nuevo).
   Esperado: todos los vacíos con borde rojo y mensaje; foco y scroll al primero.

8. Corrección de venta: teclear letras o coma en «Valor del ave» o «Valor de envío».
   Esperado: la coma se vuelve punto, las letras se ven y al guardar sale «Valor inválido»; «Valor» de un movimiento sigue ignorando letras.

9. Iconos nuevos: jaula (pestañas Jaulas, listas), ciclo de vida (reloj de arena) y limpieza (brocha).
   Esperado: se reconocen a tamaño normal y en la pestaña activa (jaula rellena con barras claras).

10. Tarjetas de alertas con fuente grande (Ajustes del teléfono: tamaño de fuente al máximo).
    Esperado: textos y cifras sin cortarse y sin solaparse.

11. Fluidez en gama baja: desplazar las listas de Aves y Jaulas con muchos elementos.
    Esperado: sin saltos notorios; avisos y transiciones sin tirones.

12. Ausencia de LogBox: recorrer las pantallas tocadas.
    Esperado: sin avisos amarillos ni pantallas rojas.

Puntos añadidos el 2026-11-24 (cambios posteriores a la fase UX; no hay evidencia de que se hayan comprobado en el teléfono).
Arranque de Expo Go: `npx expo start --go --tunnel --port 8090`.

13. Botón «Continuar con Google» en Expo Go.
    Hacer: en Login o Registro, tocar el botón.
    Esperado: solo aparece un aviso (Google real exige el development build con EAS); la app no se cierra. Con la bandera de verificación apagada, la API respondería 403 si se llegara a llamar.

14. Inicio navegable.
    Hacer: tocar los accesos y tarjetas de Inicio.
    Esperado: cada uno lleva a su pantalla; al volver, Inicio sigue mostrando datos.

15. Colores por estado en Jaulas y Aves.
    Hacer: recorrer las listas con jaulas y aves en distintos estados (incluida una ave con Quemadura).
    Esperado: cada estado tiene su color; Quemadura sale en naranja; texto legible.

16. Alertas de Salud.
    Hacer: abrir Alertas con un ave cuyo último control cumple 7 días.
    Esperado: la alerta aparece solo el día (UTC) en que se cumplen los 7 días, no los días siguientes.

17. Verificación de cuenta por código (bandera apagada).
    Hacer: registrar una cuenta nueva.
    Esperado: entra sin pedir código, igual que antes.

18. Icono cuadrado nuevo.
    Esperado: solo se ve en el launcher de un build (no en Expo Go); comprobarlo cuando exista el development build.

19. Módulos de la fase 6 (Bajas, Finanzas, Clientes, Reportes, Alertas, Inicio), sin probar aún en teléfono.
    Hacer: registrar una baja por venta y otra por muerte; revisar Finanzas, Clientes, Reportes (exportar) y Alertas.
    Esperado: mismos resultados que en V1; con modo avión, las pantallas de lectura muestran error con «Reintentar».

Puntos añadidos el 2026-11-28 (recuperación de contraseña; prueba conjunta, sin probar en emulador ni teléfono; solo modo API).

20. Recuperación completa.
    Hacer: en Login, «¿Olvidaste tu contraseña?», pedir el código, revisar spam, escribir código y contraseña nueva.
    Esperado: el correo llega (puede estar en spam); al cambiar, entra directo a la selección de criadero con el aviso «Contraseña actualizada».

21. Código erróneo.
    Hacer: escribir un código equivocado.
    Esperado: «Código incorrecto o vencido. Revisa el código o solicita uno nuevo.»; no cambia la contraseña.

22. Reenvío antes y después de 60 s.
    Esperado: antes, el botón está desactivado con cuenta atrás; después, envía un código nuevo y el anterior deja de valer. Volver atrás y usar «Ya tengo un código»: abre la pantalla del código sin enviar nada y permite cambiar la contraseña con el código recibido; si se reenvía antes de 60 s, muestra la espera.

23. Creación de contraseña en una cuenta de Google.
    Hacer: crear una contraseña con la recuperación y entrar de las dos formas.
    Esperado: entra con la contraseña y Google sigue entrando a la misma cuenta, con sus datos.

24. Sin red.
    Hacer: modo avión al pedir el código y al cambiar la contraseña.
    Esperado: «No fue posible conectar con el servidor.»; se puede reintentar.

25. Botón atrás de Android y pantalla pequeña.
    Esperado: la navegación vuelve sin quedar bloqueada; campos, botones y enlaces se alcanzan con el teclado abierto.

26. CPU y tiempo de respuesta (con `wrangler tail --env test`, solo con aprobación).
    Hacer: `forgot` y `reset` con envíos reales; comparar `forgot` con un correo existente y otro inexistente.
    Esperado: `forgot` hasta 8 ms; `reset` igual que un login de la misma sesión (medir también uno; observado: login 15-32 ms, registro 22-31 ms, `reset` 22-28 ms), sin 1102; tiempo de respuesta similar en ambos correos.

27. Revisión de los textos nuevos (aprobados provisionalmente).
    Hacer: leer títulos, avisos y errores de «Recuperar contraseña», «Nueva contraseña», el aviso de spam y «Ya tengo un código» (lista en `inventario-cambios.md`).
    Esperado: aprobarlos o dictar el cambio.

Puntos añadidos el 2026-12-05 (contraseña al verificar; commit `a8ce0e4`; sin probar en emulador ni teléfono; solo modo API).

28. Registro normal.
    Hacer: registrarse con una contraseña escrita una sola vez; esperar el código (revisar spam); escribirlo.
    Esperado: al verificar entra sin volver a pedir la contraseña.

29. Registro repetido (simula a un tercero).
    Hacer: registrar el mismo correo con otra contraseña y otro nombre y verificar con el último código.
    Esperado: entra solo con la contraseña de quien verifica; la del registro anterior no sirve.

30. Contraseña perdida de memoria.
    Hacer: matar la app tras el registro, volver a abrirla y registrarse de nuevo (o llegar a la pantalla del código por otro camino).
    Esperado: si la pantalla del código no tiene la contraseña, la pide dos veces («Repetir contraseña») y exige 8 caracteres; con el código correcto entra.

31. «Usar otro correo».
    Hacer: en la pantalla del código, pulsar «Usar otro correo».
    Esperado: vuelve al registro.

32. Entrar sin haber verificado.
    Hacer: iniciar sesión con una cuenta registrada pero sin verificar.
    Esperado: error normal «Correo o contraseña incorrectos» y enlace «Recuperar contraseña»; la recuperación permite crear la contraseña con el código y deja la cuenta verificada.

33. Cuenta de Google.
    Hacer: registrar con el correo de una cuenta ya creada con Google.
    Esperado: «ya registrado» y no cambia nada.

34. CPU con envíos reales (con `wrangler tail --env test`, solo con aprobación).
    Hacer: `register` y `verify` correcto con correos reales.
    Esperado: `register` 5–11 ms; `verify` correcto 22–28 ms (medido sin correos: 3–6 y 21–22 ms); sin 1102.

Antes de registrar una cuenta desde esta red: esperar 1 hora desde el último `/probar datos` (límite por IP de 5 registros por hora; si no, 429).

Puntos añadidos el 2026-12-05 (introducción para usuarios nuevos; commits `86f3855` y `003d941`; spec `documents/specs/introduccion-usuario-nuevo.md`; sin probar en emulador ni teléfono; solo modo API).

35. Recorrido en cuenta nueva de correo.
    Hacer: registrarse con un correo sin criaderos y verificar el código.
    Esperado: aparecen 3 pantallas con «1 de 3», «2 de 3» y «3 de 3»; «Siguiente» avanza; «Crear mi criadero» abre el formulario.

36. Recorrido en cuenta nueva de Google.
    Hacer: entrar con Google con una cuenta sin criaderos.
    Esperado: el mismo recorrido y el mismo final que con correo.

37. «Saltar» en las pantallas 1 y 2.
    Hacer: tocar «Saltar» en la 1; con otra cuenta nueva, tocar «Saltar» en la 2.
    Esperado: ambas llevan al formulario de criadero; al cerrar sesión y volver a entrar con la misma cuenta sin crear criadero, no se muestra el recorrido.

38. Botón «atrás» de Android en la pantalla 1.
    Hacer: en la pantalla 1 pulsar «atrás».
    Esperado: equivale a «Saltar» y lleva al formulario; la app no se cierra. En la 2 y la 3 vuelve a la anterior.

39. Tarjeta tras crear el criadero.
    Hacer: completar el formulario de criadero.
    Esperado: Inicio muestra «Primeros pasos», «1 de 3 listos», criadero «Listo», jaula y ave «Pendiente».

40. Pasos que se marcan solos y aviso final.
    Hacer: tocar «Crear jaula», guardarla y volver a Inicio; tocar «Registrar ave» y guardarla.
    Esperado: tras la jaula «2 de 3 listos»; tras el ave «¡Listo! Ya tienes criadero, jaula y ave.» con «Cerrar»; al cerrarlo la tarjeta no reaparece.

41. «Ocultar» persistente.
    Hacer: con pasos pendientes tocar «Ocultar»; cerrar y reabrir la app.
    Esperado: la tarjeta no reaparece.

42. Reabrir desde Más y ver el recorrido.
    Hacer: Más → «Primeros pasos»; tocar «Ver el recorrido» y avanzar hasta el final.
    Esperado: se ve la lista con el estado actual; el último botón dice «Terminar» y vuelve a Primeros pasos sin abrir el formulario. Con los tres pasos hechos, aparece «Ya completaste todos los pasos.».

43. Cuenta existente con criadero sin jaulas.
    Hacer: entrar con una cuenta que ya tenía criadero sin jaulas ni aves.
    Esperado: la tarjeta aparece; no se muestra el recorrido; «Ocultar» funciona y no se pierde ningún dato.

44. Cierre de la app a mitad del formulario y del recorrido.
    Hacer: cerrar la app a mitad del formulario de crear criadero y, con otra cuenta nueva, a mitad del recorrido.
    Esperado: al volver, la primera ve el formulario o el recorrido según lo guardado; la segunda vuelve a ver el recorrido.

45. Segundo criadero.
    Hacer: con una cuenta que ya ocultó o completó la tarjeta, crear un segundo criadero y elegirlo.
    Esperado: la tarjeta aparece de nuevo en el criadero nuevo (si faltan pasos).

46. Fuente grande y TalkBack.
    Hacer: fuente del teléfono al máximo y TalkBack encendido; recorrer recorrido y tarjeta.
    Esperado: sin textos cortados; se leen «Siguiente, pantalla 2 de 3», «Saltar la introducción», «Atrás, volver a la pantalla 2 de 3», el estado de cada paso («Listo» / «Pendiente») y «Ocultar primeros pasos. Puedes verlos de nuevo en Más.».

47. Pantalla pequeña.
    Esperado: el contenido se desplaza y el botón primario siempre es alcanzable en recorrido y tarjeta.

48. Sin red al cargar Inicio.
    Hacer: modo avión al abrir Inicio.
    Esperado: error de Inicio con «Reintentar» como siempre; la tarjeta no aparece y no bloquea.

49. Cambio de cuenta en el mismo teléfono.
    Hacer: ocultar la tarjeta, cerrar sesión y entrar con otra cuenta.
    Esperado: la otra cuenta no hereda «oculta» ni «visto»; al volver a la primera, sigue oculta.

50. Revisión de los textos nuevos (aprobados en principio).
    Hacer: leer los textos del recorrido, la tarjeta y la fila de Más (lista en `inventario-cambios.md`).
    Esperado: aprobarlos o dictar el cambio.

## Fotos (puntos 51-59)

Requiere el APK 1.0.3 del build de desarrollo nuevo (o Expo Go, por comprobar; el 59, con ese APK). Para descargar (52, 53, 55, 56, 57) hacen falta los tres secretos de R2 en el Worker de pruebas.

51. Subir una foto: ave nueva con foto de cámara y otra de galería; se ven en ficha y lista, también tras cerrar y abrir la app.
52. Verla desde otro teléfono con la misma cuenta; cambiarla en uno y comprobar la nueva en el otro al volver a entrar.
53. Primera carga en un teléfono nuevo o sin fotos (o tras cerrar sesión): «Cargando» hasta unos 8 s y el resto al volver a entrar. Inicio también puede tardar hasta 8 s aunque no muestre fotos (aceptado).
54. Tope de subidas por hora y usuario: 120 si el criadero de la subida tiene menos de 24 h; 60 en el resto. Aviso «Foto sin subir»: «Solo se permiten N fotos por hora. Espera un poco para subir la siguiente tanda. La foto sigue en este teléfono.» (N = 120 o 60), una vez por foto. Los rechazos por hora, cuota, almacén o límite mensual también cuentan; los de formato, tamaño, ave o evolución inválidos no (detalle en `documents/specs/fotos-r2.md`, Topes). Para provocarlo sin tantas subidas hay que bajar `FOTOS_SUBIDAS_POR_HORA` o `FOTOS_SUBIDAS_POR_HORA_CRIADERO_NUEVO` en `env.test` (requiere aprobación de despliegue).
55. Aislamiento: cerrar sesión y entrar con otra cuenta; no se ve ninguna foto de la primera. Volver a la primera y se descargan de nuevo.
56. Fotos ya vistas y sin conexión: sin red las listas **no cargan** (la app es online-first), así que tampoco se ven las fotos ya vistas. La caché solo evita descargarlas de nuevo: al volver la red y recargar, salen sin nueva descarga.
57. Historial de evoluciones: evolución con foto nueva y sin ella; el ciclo de vida conserva las fotos anteriores.
58. Subida que falla: cortar la red justo después de Guardar y cerrar y abrir la app; al volver la red y recargar la lista, la foto sigue en el teléfono y se sube.
59. Foto grande con el APK 1.0.3 (incluye el módulo de reducción): elegir una foto que no sea JPEG o que supere 1 MB y guardar. Esperado: se reduce a 1024 px (JPEG, calidad 0,7), se guarda y **no** aparece ningún aviso por tamaño. Si sale «Foto no preparada», anotarlo como fallo.

Nota sobre el 54: el tope de 120 por hora está solo en el valor por defecto del código, no en `api/wrangler.jsonc` (ahí solo figura `FOTOS_SUBIDAS_POR_HORA`); para bajarlo hay que añadir la variable en `env.test`.

## Menores conocidos de la revisión B

Sin corregir; vigilarlos durante la prueba y anotar si se ven.

1. Al guardar con foto nueva se espera a toda la cola del ave (puede tardar mucho con varias subidas lentas).
2. La foto que acaba de fallar se reintenta de inmediato en el siguiente guardado.
3. Si falla el renombrado del archivo de la cola sin cerrarse la app y esta se cierra en la siguiente escritura, se puede perder la cola (el único `.tmp` se pisa).
4. Sesión caducada o cambio de criadero durante una subida: la foto no se ve en el teléfono hasta poder descargarla.
5. Una subida que termina tras cerrar sesión deja el original en el teléfono.
6. Cerrar sesión durante la copia puede dejar la foto en la caché.

# Borradores para Play Console (MiCriadero)

Fecha: 2026-12-09. Borradores a revisar por Luis Caiza Soria antes de enviarlos. No son asesoría legal ni afirman cumplimiento normativo. Paquete: `com.luiscaizasoria.micriadero`. Contacto público: luis.caiza.soria@gmail.com.

## 1. Seguridad de los datos

**CAMBIA (2026-12-09), decisión 5 del dueño:** «no vendemos ni cedemos tus datos» (confirmado por Luis). Google, Cloudflare y Gmail son **proveedores de servicio que procesan datos por cuenta del desarrollador** y **no cuentan como «compartir»** en Play. Criterio de «compartir» en Play: transferir datos a un tercero que los usa para sus propios fines; enviar datos a un proveedor que los trata solo en nombre del desarrollador no lo es. Por tanto: Cloudflare (servidor, D1, R2), Gmail (envío de correos) y Google Sign-In (verifica la identidad) se declaran como proveedores de servicio, no compartir. La equivalencia exacta con la guía de Play no está verificada: revisar la guía al rellenar.

Comunes a todas las categorías: datos cifrados en tránsito (HTTPS al servidor; TLS en el correo); el usuario puede eliminar su cuenta y sus datos **desde la app** (Más → Eliminar mi cuenta; **CAMBIA**, ver sección 3) y por la URL web; sin analítica, publicidad ni rastreadores.

| Categoría / tipo | Se recoge | Se comparte | Obligatorio u opcional | Finalidad |
|---|---|---|---|---|
| Información personal: nombre | Sí | No (proveedores de servicio) | Obligatorio (cuenta) | Funcionalidad de la app; gestión de la cuenta |
| Información personal: correo | Sí | No (procesadores: Cloudflare, Gmail) | Obligatorio | Gestión de la cuenta, verificación y recuperación; funcionalidad |
| Información personal: otros datos (comprador: nombre, celular, ciudad, cooperativa; texto libre) | Sí, lo escribe el usuario sobre terceros | No (procesadores) | Opcional | Funcionalidad de la app (registro de ventas) |
| Identificadores de usuario (id de cuenta, `sub` de Google) | Sí | No | Obligatorio | Gestión de la cuenta; seguridad |
| Fotos y vídeos: fotos | Sí (fotos de aves) | No (procesador: Cloudflare R2) | Opcional | Funcionalidad de la app |
| Información de la app / actividad: datos del criadero (aves, jaulas, huevos, cuidados) | Sí | No (procesador) | Obligatorio para usar la app | Funcionalidad de la app |
| Información financiera: movimientos que el usuario registra (no son datos de pago) | Sí | No (procesador) | Opcional | Funcionalidad de la app |
| Ubicación | No | - | - | - |
| Contactos | No | - | - | - |
| Información de pago / compras | No | - | - | - |
| Audio (micrófono) | No (permiso bloqueado, no se usa) | - | - | - |

Notas:
- Contraseña: se guarda con hash (PBKDF2-SHA256 con sal). Si Play pide «credenciales», declarar según su definición al rellenar.
- Códigos de verificación y recuperación: hash, caducan a 10 min, se borran al usarse.
- Contadores de límite de peticiones: hash de correo o de IP; la IP en claro no se guarda en la base.
- Duda técnica: si Cloudflare conserva registros propios con IP no está comprobado; declararlo en la política como «puede registrar datos técnicos».
- EXIF (2026-12-09): no afirmar que se eliminan. La app re-codifica la foto con `expo-image-manipulator` (Android: `Bitmap.compress`, sin código que copie EXIF), pero si el módulo no está o falla se sube el JPEG original sin cambios (`src/services/ImageService.js:313`); la política dice que no se puede garantizar. Sin comprobación en dispositivo.
- Eliminación (**CAMBIA**): existe en la app (Más → Eliminar mi cuenta, borrado inmediato e irreversible) y por la URL web; el correo es solo alternativa. Pendiente de probar en teléfono con Google.

## 2. Cuestionario de clasificación de contenido (IARC), sugerido

Categoría sugerida: «Utilidad, productividad, comunicación u otra». Respuestas propuestas (revisar al rellenar):
- Violencia, sangre, contenido sexual, lenguaje soez, drogas, apuestas: No.
- Interacción entre usuarios o contenido generado visible a otros: No (cada usuario solo ve su criadero).
- Compras dentro de la app: No.
- Comparte la ubicación del usuario: No.
- Acceso a internet: Sí (necesario para guardar datos en la nube).
- Contenido de terceros no moderado: No.

## 3. Declaraciones

- Anuncios: ninguno.
- Audiencia objetivo: 18 años o más (recomendado). Justificación: es una herramienta de gestión comercial (ventas, finanzas, datos de compradores) y la cuenta requiere correo; la política indica que no se dirige a menores de 13 años. No dirigida a niños.
- No es una app de noticias ni de gobierno. Sin funciones de salud humana ni financieras reguladas (los movimientos son un registro propio del usuario).
- Permisos: INTERNET; CAMERA (fotografiar un ave); lectura/escritura de almacenamiento solo en Android 12 o anterior (elegir una foto). RECORD_AUDIO bloqueado y no usado. **No comprobado:** el manifiesto final del AAB de producción; verificarlo antes de enviar. Ningún permiso sensible (ubicación, SMS, llamadas, contactos).
- Política de privacidad: https://luiscaizasoria.github.io/AppCriadero/privacidad/
- Eliminación de cuenta (URL para Play): https://luiscaizasoria.github.io/AppCriadero/eliminar-cuenta/

**Eliminación de cuenta (CAMBIA 2026-12-09; se retira la ALERTA anterior):** Play exige eliminación desde la app y desde un enlace web. Ya existe en la app (solo modo nube): Más → «Eliminar mi cuenta» (escribir ELIMINAR, reautenticar con contraseña o «Confirmar con Google», aviso final; borrado inmediato e irreversible, sin periodo de gracia). Enlace web: la URL de arriba. Spec: `documents/specs/auth-eliminar-cuenta.md`. **Pendiente:** probarla en el teléfono con Google y ejecutar el flujo Maestro `106b`.

## 4. Ficha de la tienda (solo texto)

### Español

**Título (≤30):** `MiCriadero: gestión de aves` (27 caracteres)

**Descripción corta (≤80):** `Registra aves, jaulas, huevos y finanzas de tu criadero en un solo lugar.` (73 caracteres)

**Descripción larga (≤4000):**

```
MiCriadero te ayuda a llevar el control de tu criadero de aves de forma sencilla.

Con MiCriadero puedes:
- Registrar cada ave con su código, origen, fechas, raza, sexo, peso y medidas, y añadir una foto.
- Organizar tus jaulas y saber qué aves hay en cada una.
- Ver la genealogía de tus aves (padre y madre).
- Anotar alimentación, bebida y sanidad de cada jaula.
- Registrar diagnósticos y tratamientos de salud.
- Controlar la producción de huevos.
- Registrar ventas y bajas de aves, con los datos del comprador.
- Llevar tus ingresos y gastos, con resúmenes por periodo y reportes.
- Ver alertas e información del día en la pantalla de inicio.
- Seguir el ciclo de vida de cada ave en un solo lugar.

Tus datos se guardan en tu cuenta en la nube, por lo que necesitas conexión a internet para usar la aplicación. Puedes crear tu cuenta con correo y contraseña o continuar con Google.

Privacidad: no hay anuncios ni rastreadores. Puedes consultar la política de privacidad y cómo eliminar tu cuenta en los enlaces de esta ficha.
```

### English

**Title (≤30):** `MiCriadero: bird farm manager` (29 characters)

**Short description (≤80):** `Track birds, cages, eggs and finances of your bird farm in one place.` (69 characters)

**Full description (≤4000):**

```
MiCriadero helps you keep your bird farm organized in a simple way.

With MiCriadero you can:
- Record each bird with its code, origin, dates, breed, sex, weight and measurements, and add a photo.
- Organize your cages and see which birds are in each one.
- View the family tree of your birds (father and mother).
- Log feeding, water and sanitation for each cage.
- Record health diagnoses and treatments.
- Track egg production.
- Record sales and removals of birds, with the buyer's details.
- Keep your income and expenses, with summaries by period and reports.
- See alerts and daily information on the home screen.
- Follow each bird's life cycle in one place.

Your data is stored in your cloud account, so you need an internet connection to use the app. You can create your account with email and password or continue with Google.

Privacy: no ads and no trackers. You can read the privacy policy and how to delete your account at the links on this listing.
```

### Capturas recomendadas (teléfono, mínimo 2, ideal 6-8)
1. Pantalla de inicio con tarjetas y alertas.
2. Lista de jaulas.
3. Lista de aves.
4. Ficha de un ave con su foto.
5. Registro de huevos / producción.
6. Finanzas (resumen por periodo).
7. Genealogía de un ave.
8. Pantalla de acceso (correo o Google).

Usar datos de ejemplo, sin datos reales de personas ni marcas ajenas. No incluir promesas de uso sin conexión, copia de seguridad en la nube ni de precio permanente.

## 5. Lo que Luis debe aportar a mano

- Icono 512×512 px.
- Gráfico de funciones 1024×500 px.
- Capturas de pantalla.
- Cuenta de desarrollador y ficha en Play Console.
- Activar GitHub Pages sobre `docs/` y publicar `docs/privacidad/index.html` y `docs/eliminar-cuenta/index.html` (copias de estos HTML); URLs esperadas: https://luiscaizasoria.github.io/AppCriadero/privacidad/ y https://luiscaizasoria.github.io/AppCriadero/eliminar-cuenta/
- (Hecho) «Eliminar cuenta» ya existe en la app; falta probarla en el teléfono con Google.
- (Hecho) El perfil `production` de `eas.json` ya lleva `EXPO_PUBLIC_DATA_SOURCE=api`.
- **PENDIENTE:** al construir, fijar `EXPO_PUBLIC_API_URL` (URL del Worker de producción, que aún no existe) como variable de EAS, no en archivos; sin ella la app no conecta.
- **PENDIENTE:** probar «Eliminar mi cuenta» y el acceso con Google en el teléfono.
- ANTES de publicar: activar `EMAIL_VERIFICATION_REQUIRED` en producción.
- **PENDIENTE:** verificar el manifiesto final del AAB (permisos).
- Procedimiento interno de respaldo (solo si falla la función de la app): `procedimiento-eliminacion-manual.md` (no se publica).
- Revisar que los textos del cuestionario coinciden con el comportamiento real al enviar.

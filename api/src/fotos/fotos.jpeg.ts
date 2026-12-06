/**
 * Comprobacion barata de que los bytes son un JPEG: SOI, segmentos recorridos
 * por su longitud hasta SOF (dimensiones > 0) y SOS, y EOI al final. No recorre
 * los datos comprimidos.
 */

/** SOF0..SOF15 salvo DHT (C4), JPG (C8) y DAC (CC). */
function esSof(marcador: number): boolean {
  return marcador >= 0xc0 && marcador <= 0xcf && marcador !== 0xc4 && marcador !== 0xc8 && marcador !== 0xcc;
}

export function esJpeg(bytes: Uint8Array): boolean {
  const total = bytes.length;

  if (total < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  if (bytes[total - 2] !== 0xff || bytes[total - 1] !== 0xd9) return false;

  const fin = total - 2;
  let i = 2;
  let conDimensiones = false;

  while (i + 1 < fin) {
    if (bytes[i] !== 0xff) return false;

    const marcador = bytes[i + 1];

    // Relleno de FF entre segmentos.
    if (marcador === 0xff) {
      i += 1;
      continue;
    }

    // Marcadores sin longitud (TEM y RSTn).
    if (marcador === 0x01 || (marcador >= 0xd0 && marcador <= 0xd7)) {
      i += 2;
      continue;
    }

    if (marcador === 0x00 || marcador === 0xd8 || marcador === 0xd9 || i + 3 >= fin) return false;

    const longitud = (bytes[i + 2] << 8) | bytes[i + 3];
    const siguiente = i + 2 + longitud;

    if (longitud < 2 || siguiente > fin) return false;

    if (esSof(marcador)) {
      if (longitud < 11) return false;

      const alto = (bytes[i + 5] << 8) | bytes[i + 6];
      const ancho = (bytes[i + 7] << 8) | bytes[i + 8];

      if (alto === 0 || ancho === 0) return false;
      conDimensiones = true;
    }

    // SOS: debe haber SOF antes y datos comprimidos despues.
    if (marcador === 0xda) return conDimensiones && siguiente < fin;

    i = siguiente;
  }

  return false;
}

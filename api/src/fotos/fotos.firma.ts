/**
 * Firma SigV4 por query (GET) de la API S3 de R2 con WebCrypto, sin
 * dependencias. La clave de firma se deriva una sola vez por llamada.
 * No registrar aqui claves, URLs ni credenciales.
 */

export interface FirmaInput {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  claves: string[];
  expiraSegundos: number;
  /** epoch ms */
  ahora: number;
}

const codificador = new TextEncoder();

function hex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Codificacion URI de AWS (RFC 3986). */
function codificar(valor: string): string {
  return encodeURIComponent(valor).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

async function claveHmac(secreto: Uint8Array | ArrayBuffer): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', secreto, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

async function hmac(clave: CryptoKey, texto: string): Promise<ArrayBuffer> {
  return crypto.subtle.sign('HMAC', clave, codificador.encode(texto));
}

export async function firmarEnlacesLectura(input: FirmaInput): Promise<string[]> {
  const amzDate = `${new Date(input.ahora).toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
  const fecha = amzDate.slice(0, 8);
  const alcance = `${fecha}/auto/s3/aws4_request`;
  const host = `${input.accountId}.r2.cloudflarestorage.com`;

  let derivada = await claveHmac(codificador.encode(`AWS4${input.secretAccessKey}`));
  for (const paso of [fecha, 'auto', 's3', 'aws4_request']) {
    derivada = await claveHmac(await hmac(derivada, paso));
  }

  // Parametros ya en orden alfabetico.
  const query = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${input.accessKeyId}/${alcance}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(input.expiraSegundos)],
    ['X-Amz-SignedHeaders', 'host'],
  ]
    .map(([nombre, valor]) => `${nombre}=${codificar(valor)}`)
    .join('&');

  return Promise.all(
    input.claves.map(async (clave) => {
      const ruta = `/${[input.bucket, ...clave.split('/')].map(codificar).join('/')}`;
      const canonica = `GET\n${ruta}\n${query}\nhost:${host}\n\nhost\nUNSIGNED-PAYLOAD`;
      const resumen = hex(await crypto.subtle.digest('SHA-256', codificador.encode(canonica)));
      const firma = hex(await hmac(derivada, `AWS4-HMAC-SHA256\n${amzDate}\n${alcance}\n${resumen}`));

      return `https://${host}${ruta}?${query}&X-Amz-Signature=${firma}`;
    })
  );
}

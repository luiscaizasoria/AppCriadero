import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { vi } from "vitest";

/*
 * Arnés de las fotos de la app (src/): esbuild empaqueta ImageService, la sesión y los
 * repositorios .api reales; solo se sustituyen los módulos nativos y `fetch`.
 * `crearTelefono()` guarda archivos y SecureStore; cada `abrirApp()` sobre el mismo
 * teléfono es un arranque nuevo (sin nada en memoria).
 */

export const DOCS = "file:///doc/";
export const CACHE = "file:///cache/";
export const CARPETA_SAF = "content://carpeta-elegida/";
export const API = "https://api.test";

const ENTRADA = `
export * as imagen from './services/ImageService';
export * as sesion from './api/sesion';
export * as aves from './repositories/AveRepository.api';
export * as evolucion from './repositories/EvolucionAveRepository.api';
export * as jaulas from './repositories/JaulaRepository.api';
export * as clientes from './repositories/ClientesRepository.api';
export * as cicloVida from './repositories/CicloVidaRepository.api';
export * as genealogia from './repositories/GenealogiaRepository.api';
export * as eliminada from './services/cuenta/cuentaEliminada';
export * as limpieza from './services/cuenta/limpiezaCuenta';
export * as introduccion from './services/introduccion/introduccionLogica';
export * as ficha from './services/fichaAve/fichaAveService';
`;

const paquetes = new Map<string, Promise<string>>();

function empaquetar(modoApi: boolean) {
  const modo = modoApi ? "api" : "v1";
  let paquete = paquetes.get(modo);
  if (!paquete) {
    paquete = build({
      stdin: {
        contents: ENTRADA,
        resolveDir: fileURLToPath(new URL("../../../src/", import.meta.url)),
        loader: "js",
      },
      bundle: true,
      write: false,
      format: "cjs",
      platform: "node",
      resolveExtensions: [".native.js", ".js"],
      define: {
        "process.env.EXPO_PUBLIC_DATA_SOURCE": modoApi ? '"api"' : '""',
        "process.env.EXPO_PUBLIC_API_URL": JSON.stringify(API),
      },
      plugins: [
        {
          name: "nativos-externos",
          setup(b) {
            b.onResolve({ filter: /^[^./]/ }, (args) =>
              /^[a-zA-Z]:/.test(args.path) ? undefined : { path: args.path, external: true },
            );
          },
        },
      ],
    }).then((r) => r.outputFiles[0].text);
    paquetes.set(modo, paquete);
  }
  return paquete;
}

export function jpeg(marca = "foto", bytes = 2048) {
  const b = Buffer.alloc(bytes, 7);
  b.set([0xff, 0xd8, 0xff, 0xe0]);
  b.write(marca, 4);
  return b;
}

export const png = () => Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);

export type Telefono = {
  archivos: Map<string, Buffer>;
  seguro: Map<string, string>;
  /** Cierre brusco: la escritura deja el archivo a medias y falla. */
  corte?: boolean;
  /** Escrituras y borrados en orden, para comprobar qué ocurre tras una limpieza. */
  registro: Array<{ op: string; ruta: string }>;
};

export const crearTelefono = (): Telefono => ({
  archivos: new Map(),
  seguro: new Map(),
  registro: [],
});

export const rutas = (sub: string, criaderoId: string) => {
  const dir = `${DOCS}micriadero/fotos/${sub}/${criaderoId}/`;
  return {
    dir,
    cola: `${dir}pendientes.json`,
    propia: (id: string) => `${dir}propias/${id}.jpg`,
    descarga: (id: string) => `${dir}descargas/${id}.jpg`,
  };
};

export const clave = (id: string, criaderoId = "cri-1") =>
  `criaderos/${criaderoId}/fotos/${id}.jpg`;

export function leerCola(telefono: Telefono, sub = "ana", criaderoId = "cri-1") {
  const texto = telefono.archivos.get(rutas(sub, criaderoId).cola);
  return texto
    ? (JSON.parse(texto.toString()) as { entradas: any[]; subidas: string[] })
    : { entradas: [] as any[], subidas: [] as string[] };
}

export const archivosEn = (telefono: Telefono, trozo: string) =>
  [...telefono.archivos.keys()].filter((r) => r.includes(trozo)).sort();

// ---------------------------------------------------------------- servidor

export type Peticion = { metodo: string; ruta: string; cuerpo: any; token: string | null };

export type Subida = {
  url: string;
  fotoId: string;
  aveId: string;
  evolucionIds: string[];
  fotoAnterior: string;
  bytes: Buffer;
  headers: Record<string, string>;
  httpMethod: string;
};

type RespuestaSubida = { status: number; body: unknown; headers?: Record<string, string> };

const MARCA = Symbol("fallo");

export const fallo = (status: number, error: string) => ({ [MARCA]: true, status, error });

export const subidaCorrecta = (s: Subida, vinculada = true): RespuestaSubida => ({
  status: 200,
  body: { success: true, data: { fotoKey: clave(s.fotoId), vinculada } },
});

export const subidaFallida = (
  status: number,
  error: string,
  headers: Record<string, string> = {},
): RespuestaSubida => ({ status, body: { success: false, error, message: error }, headers });

export const sinRed = (): never => {
  throw new Error("Network request failed");
};

export function diferida<T = void>() {
  let resolver!: (v: T) => void;
  let rechazar!: (e: unknown) => void;
  const promesa = new Promise<T>((res, rej) => {
    resolver = res;
    rechazar = rej;
  });
  return { promesa, resolver, rechazar };
}

export function crearServidor() {
  const manejadores: Array<[string, RegExp, (p: Peticion) => unknown]> = [];

  const servidor = {
    peticiones: [] as Peticion[],
    subidas: [] as Subida[],
    descargas: [] as { url: string; destino: string }[],
    alSubir: (s: Subida): RespuestaSubida | Promise<RespuestaSubida> => subidaCorrecta(s),
    alDescargar: async (_url: string): Promise<{ status: number; bytes?: Buffer }> => ({
      status: 200,
    }),
    al(metodo: string, patron: RegExp, manejar: (p: Peticion) => unknown) {
      manejadores.unshift([metodo, patron, manejar]);
    },
    async atender(p: Peticion) {
      servidor.peticiones.push(p);
      const encontrado = manejadores.find(([m, r]) => m === p.metodo && r.test(p.ruta));
      if (!encontrado) throw new Error(`Sin manejador para ${p.metodo} ${p.ruta}`);
      return encontrado[2](p);
    },
    pedidas: (patron: RegExp) => servidor.peticiones.filter((p) => patron.test(p.ruta)),
    enlaces: () => servidor.pedidas(/\/fotos\/enlaces$/).map((p) => p.cuerpo.claves as string[]),
  };

  servidor.al("POST", /\/fotos\/enlaces$/, (p) => ({
    enlaces: p.cuerpo.claves.map((c: string) => ({ clave: c, url: `https://r2.test/${c}` })),
  }));
  servidor.al("POST", /\/aves$/, () => ({
    ave: { id: "ave-1" },
    fotoActual: null,
    evolucionId: "evo-1",
  }));

  return servidor;
}

export type Servidor = ReturnType<typeof crearServidor>;

// ---------------------------------------------------------------- módulos nativos

function sistemaDeArchivos(telefono: Telefono, servidor: Servidor) {
  const { archivos } = telefono;
  const hijos = (dir: string) => [...archivos.keys()].filter((r) => r.startsWith(dir));
  const exigir = (ruta: string) => {
    const datos = archivos.get(ruta);
    if (!datos) throw new Error(`No existe ${ruta}`);
    return datos;
  };

  return {
    documentDirectory: DOCS,
    cacheDirectory: CACHE,
    FileSystemUploadType: { BINARY_CONTENT: 0 },
    StorageAccessFramework: {
      requestDirectoryPermissionsAsync: vi.fn(
        async (): Promise<{ granted: boolean; directoryUri?: string }> => ({
          granted: true,
          directoryUri: CARPETA_SAF,
        }),
      ),
      createFileAsync: vi.fn(async (dir: string, nombre: string, _tipo: string) => {
        const ruta = `${dir}${nombre}.pdf`;
        archivos.set(ruta, Buffer.alloc(0));
        return ruta;
      }),
    },
    async getInfoAsync(ruta: string) {
      const datos = archivos.get(ruta);
      if (datos) return { exists: true, size: datos.length };
      return hijos(ruta.endsWith("/") ? ruta : `${ruta}/`).length
        ? { exists: true, isDirectory: true, size: 1 }
        : { exists: false };
    },
    async makeDirectoryAsync(ruta: string) {
      telefono.registro.push({ op: "mkdir", ruta });
    },
    async copyAsync({ from, to }: { from: string; to: string }) {
      telefono.registro.push({ op: "copy", ruta: to });
      archivos.set(to, Buffer.from(exigir(from)));
    },
    async moveAsync({ from, to }: { from: string; to: string }) {
      telefono.registro.push({ op: "move", ruta: to });
      archivos.set(to, exigir(from));
      archivos.delete(from);
    },
    async deleteAsync(ruta: string) {
      telefono.registro.push({ op: "delete", ruta });
      archivos.delete(ruta);
      if (ruta.endsWith("/")) hijos(ruta).forEach((r) => archivos.delete(r));
    },
    async readAsStringAsync(
      ruta: string,
      opciones?: { encoding?: string; position?: number; length?: number },
    ) {
      const datos = exigir(ruta);
      if (opciones?.encoding !== "base64") return datos.toString();
      const desde = opciones.position ?? 0;
      return datos.subarray(desde, desde + (opciones.length ?? datos.length)).toString("base64");
    },
    async writeAsStringAsync(ruta: string, texto: string, opciones?: { encoding?: string }) {
      telefono.registro.push({ op: "write", ruta });
      if (telefono.corte) {
        archivos.set(ruta, Buffer.from(texto.slice(0, 10)));
        throw new Error("Cierre brusco");
      }
      archivos.set(ruta, Buffer.from(texto, opciones?.encoding === "base64" ? "base64" : "utf8"));
    },
    async readDirectoryAsync(dir: string) {
      const nombres = new Set(hijos(dir).map((r) => r.slice(dir.length).split("/")[0]));
      if (!nombres.size) throw new Error(`No existe ${dir}`);
      return [...nombres];
    },
    async downloadAsync(url: string, destino: string) {
      servidor.descargas.push({ url, destino });
      const r = await servidor.alDescargar(url);
      archivos.set(destino, r.bytes ?? jpeg("descargada"));
      return { status: r.status, uri: destino };
    },
    async uploadAsync(url: string, uri: string, opciones: any) {
      const direccion = new URL(url);
      const subida: Subida = {
        url,
        fotoId: direccion.pathname.split("/").pop()!,
        aveId: direccion.searchParams.get("aveId")!,
        evolucionIds: direccion.searchParams.getAll("evolucionId"),
        fotoAnterior: direccion.searchParams.get("fotoAnterior")!,
        bytes: Buffer.from(exigir(uri)),
        headers: opciones.headers,
        httpMethod: opciones.httpMethod,
      };
      servidor.subidas.push(subida);
      const r = await servidor.alSubir(subida);
      return { status: r.status, body: JSON.stringify(r.body), headers: r.headers ?? {} };
    },
  };
}

export type OpcionesApp = {
  modoApi?: boolean;
  conManipulador?: boolean;
  conImpresion?: boolean;
};

export async function abrirApp(telefono: Telefono, servidor: Servidor, opciones: OpcionesApp = {}) {
  const { modoApi = true, conManipulador = true, conImpresion = true } = opciones;
  const codigo = await empaquetar(modoApi);
  const fs = sistemaDeArchivos(telefono, servidor);
  const alerta = vi.fn();
  const medidas: { valor: { width: number; height: number } | null } = {
    valor: { width: 4000, height: 3000 },
  };
  const manipulador = {
    SaveFormat: { JPEG: "jpeg" },
    bytes: jpeg("reducida"),
    contador: 0,
    manipulateAsync: vi.fn(async (_uri: string, _acciones: unknown, _opciones: unknown) => {
      manipulador.contador += 1;
      const uri = `file:///cache/reducida-${Date.now()}-${manipulador.contador}.jpg`;
      telefono.archivos.set(uri, manipulador.bytes);
      return { uri };
    }),
  };
  const selector = {};
  const impresion = {
    printToFileAsync: vi.fn(async (_o: { html: string; width: number; height: number }) => {
      const uri = `${CACHE}Print/temporal.pdf`;
      telefono.archivos.set(uri, Buffer.from("%PDF-prueba"));
      return { uri };
    }),
  };
  const compartir = {
    isAvailableAsync: vi.fn(async () => true),
    shareAsync: vi.fn(async (_uri: string, _opciones: unknown) => undefined),
  };

  const dobles: Record<string, unknown> = {
    "expo-file-system/legacy": fs,
    "expo-image-picker": selector,
    "expo-image-manipulator": manipulador,
    "react-native": {
      Alert: { alert: alerta },
      Image: {
        getSize: (_u: string, bien: (w: number, h: number) => void, mal: () => void) =>
          medidas.valor ? bien(medidas.valor.width, medidas.valor.height) : mal(),
      },
    },
    // Sin su módulo nativo, expo-print lanza al evaluarse: aquí no tiene doble.
    ...(conImpresion ? { "expo-print": impresion } : {}),
    "expo-sharing": compartir,
    expo: {
      requireOptionalNativeModule: (nombre: string) =>
        (nombre === "ExpoPrint" ? conImpresion : conManipulador) ? {} : null,
    },
    "expo-secure-store": {
      getItemAsync: async (k: string) => telefono.seguro.get(k) ?? null,
      setItemAsync: async (k: string, v: string) => void telefono.seguro.set(k, v),
      deleteItemAsync: async (k: string) => void telefono.seguro.delete(k),
    },
  };

  const fetchFalso = async (url: string, init: any) => {
    const direccion = new URL(url);
    const respuesta: any = await servidor.atender({
      metodo: init.method,
      ruta: direccion.pathname + direccion.search,
      cuerpo: init.body ? JSON.parse(init.body) : undefined,
      token: init.headers.Authorization ?? null,
    });
    const esFallo = !!respuesta?.[MARCA];
    const status = esFallo ? respuesta.status : 200;
    return {
      ok: !esFallo,
      status,
      json: async () =>
        esFallo
          ? { success: false, error: respuesta.error, message: respuesta.error }
          : { success: true, data: respuesta },
    };
  };

  const modulo = { exports: {} as Record<string, any> };
  new Function("module", "exports", "require", "fetch", codigo)(
    modulo,
    modulo.exports,
    (id: string) => {
      if (id in dobles) return dobles[id];
      throw new Error(`Falta un doble para «${id}»`);
    },
    fetchFalso,
  );

  return { ...(modulo.exports as any), alerta, manipulador, medidas, fs, impresion, compartir } as {
    imagen: any;
    sesion: any;
    aves: any;
    evolucion: any;
    jaulas: any;
    clientes: any;
    cicloVida: any;
    genealogia: any;
    eliminada: any;
    limpieza: any;
    introduccion: any;
    ficha: any;
    fs: typeof fs;
    impresion: typeof impresion;
    compartir: typeof compartir;
    alerta: typeof alerta;
    manipulador: typeof manipulador;
    medidas: typeof medidas;
  };
}

export type App = Awaited<ReturnType<typeof abrirApp>>;

// ---------------------------------------------------------------- utilidades

/** Deja terminar todo lo asíncrono que no dependa de un temporizador. */
export async function reposar() {
  for (let i = 0; i < 5; i += 1) {
    await new Promise((r) => setImmediate(r));
  }
}

export function relojFalso() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.setSystemTime(new Date("2026-12-06T12:00:00Z"));
}

export async function avanzar(ms: number) {
  await vi.advanceTimersByTimeAsync(ms);
  await reposar();
}

export function token(sub: string) {
  const parte = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${parte({ alg: "HS256" })}.${parte({ sub, iat: Date.now() })}.firma`;
}

export async function entrar(app: App, sub = "ana", criaderoId = "cri-1") {
  await app.sesion.guardarSesion({ accessToken: token(sub), expiresIn: 3600 });
  await app.sesion.guardarCriadero(criaderoId);
  await reposar();
}

/** Arranque de la app con la sesión ya guardada en el teléfono. */
export async function reabrirApp(telefono: Telefono, servidor: Servidor, opciones?: OpcionesApp) {
  const app = await abrirApp(telefono, servidor, opciones);
  await app.sesion.cargarSesion();
  await reposar();
  return app;
}

/** Elige una foto como la pantalla y devuelve la ruta que entrega guardarFotoAve. */
export async function prepararFoto(app: App, telefono: Telefono, marca = "reducida") {
  const original = `file:///cache/original-${marca}.jpg`;
  telefono.archivos.set(original, jpeg(`original-${marca}`));
  app.manipulador.bytes = jpeg(marca);
  return (await app.imagen.guardarFotoAve(original, "A-1")) as string;
}

export const idDeRuta = (ruta: string) => ruta.split("/").pop()!.replace(".jpg", "");

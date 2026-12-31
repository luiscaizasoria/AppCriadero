import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  abrirApp,
  archivosEn,
  avanzar,
  CACHE,
  CARPETA_SAF,
  clave,
  crearServidor,
  crearTelefono,
  entrar,
  fallo,
  idDeRuta,
  jpeg,
  prepararFoto,
  relojFalso,
  reposar,
  rutas,
  sinRed,
  type App,
  type OpcionesApp,
} from "./helpers/app-fotos";

/* Generación, compartir y guardar la ficha en PDF, con los módulos nativos sustituidos. */

beforeEach(() => {
  relojFalso();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const PDF = `${CACHE}fichas/Ficha_A-1.pdf`;
const TEMPORAL = `${CACHE}Print/temporal.pdf`;

async function preparar(opciones: OpcionesApp = {}) {
  const telefono = crearTelefono();
  const servidor = crearServidor();
  servidor.al("GET", /\/criaderos\/cri-1$/, () => ({
    criadero: { id: "cri-1", nombre: "El Gallo", ciudad: null, correoCuenta: "cuenta@ejemplo.test" },
  }));
  servidor.al("GET", /\/aves\/ave-1$/, () => ({
    ave: { id: "ave-1", codigo: "A-1", padreId: "p1", padreCodigo: "P-1", fotoUri: clave("c") },
  }));
  servidor.al("GET", /\/aves\/p1$/, () => ({ ave: { id: "p1", codigo: "P-1", raza: "Sebright" } }));
  servidor.al("GET", /\/aves\/ave-1\/evolucion$/, () => ({
    evolucion: ["a", "b", "c"].map((id, i) => ({
      id: `e${i}`,
      fecha: `2026-0${i + 1}-01T00:00:00.000Z`,
      fotoUri: clave(id),
    })),
  }));
  const app = await abrirApp(telefono, servidor, opciones);
  await entrar(app);
  return { telefono, servidor, app };
}

/** Resultado o error, dejando correr los reintentos y topes con el reloj falso. */
async function generar(app: App, opciones?: object, ms = 45_000) {
  const promesa = app.ficha.generarFichaAve("ave-1", opciones).then(
    (valor: any) => ({ valor }),
    (error: any) => ({ error }),
  );
  await reposar();
  await avanzar(ms);
  return (await promesa) as { valor?: any; error?: any };
}

const htmlImpreso = (app: App) => app.impresion.printToFileAsync.mock.calls[0][0].html;
const cuenta = (texto: string, trozo: string) => texto.split(trozo).length - 1;

describe("app: generar la ficha", () => {
  it("debe crear el PDF en A4 con todas las fotos y sin dejar temporales", async () => {
    const { telefono, app } = await preparar();
    expect(app.ficha.puedeGenerarFicha()).toBe(true);

    const { valor } = await generar(app);

    expect(valor).toEqual({ uri: PDF, nombreArchivo: "Ficha_A-1.pdf", fotosOmitidas: 0 });
    expect(archivosEn(telefono, CACHE)).toEqual([PDF]);
    const [impreso] = app.impresion.printToFileAsync.mock.calls[0];
    expect(impreso).toMatchObject({ width: 595, height: 842 });
    expect(cuenta(impreso.html, "<img")).toBe(4);
    expect(impreso.html).toContain("Sebright");
    expect(impreso.html).toContain("cuenta@ejemplo.test");
    expect(impreso.html).not.toMatch(/https?:\/\/|file:\/\/|criaderos\//);
  });

  it("debe reducir la destacada a 1000 px y las del historial a 500 px", async () => {
    const { app } = await preparar();
    await generar(app);
    expect(app.manipulador.manipulateAsync.mock.calls.map((c) => c[1])).toEqual([
      [{ resize: { width: 1000 } }],
      [{ resize: { width: 500 } }],
      [{ resize: { width: 500 } }],
      [{ resize: { width: 500 } }],
    ]);
  });

  it("debe avisar el avance y seguir aunque el aviso lance", async () => {
    const { app } = await preparar();
    const pasos: any[] = [];
    const { valor } = await generar(app, {
      alProgresar: (p: any) => {
        pasos.push(p);
        throw new Error("pantalla cerrada");
      },
    });

    expect(valor.uri).toBe(PDF);
    expect(pasos[0]).toEqual({ paso: "datos", hechas: 0, total: 0 });
    expect(pasos.filter((p) => p.paso === "fotos").map((p) => p.hechas)).toEqual([0, 1, 2, 3, 4]);
    expect(pasos.at(-1)).toEqual({ paso: "pdf", hechas: 4, total: 4 });
  });

  it("debe contar como omitida la foto que no se descarga y generar el PDF con el resto", async () => {
    const { servidor, app } = await preparar();
    servidor.alDescargar = async (url) => ({ status: url.includes("/b.jpg") ? 403 : 200 });

    const { valor } = await generar(app);

    expect(valor.fotosOmitidas).toBe(1);
    expect(cuenta(htmlImpreso(app), "<img")).toBe(3);
    expect(htmlImpreso(app)).toContain("Se muestran 2 de 3 fotos");
    expect(htmlImpreso(app)).toContain("No fue posible incluir 1 foto.");
  });

  it("debe contar una sola vez la foto que es destacada y del historial", async () => {
    const { servidor, app } = await preparar();
    servidor.alDescargar = async (url) => ({ status: url.includes("/c.jpg") ? 403 : 200 });

    const { valor } = await generar(app);

    expect(valor.fotosOmitidas).toBe(1);
    expect(htmlImpreso(app)).toContain("Sin fotografía");
  });

  it("debe terminar aunque ninguna descarga responda", async () => {
    const { servidor, app } = await preparar();
    servidor.alDescargar = () => new Promise(() => undefined);
    const { valor } = await generar(app);
    expect(valor.fotosOmitidas).toBe(3);
  });

  it("debe incluir la foto pendiente de subir sin borrar el original", async () => {
    const { telefono, servidor, app } = await preparar();
    servidor.alSubir = sinRed;
    const ruta = await prepararFoto(app, telefono, "alta");
    await app.aves.crearAve({ codigo: "A-1", fotoUri: ruta });
    await reposar();
    servidor.al("GET", /\/aves\/ave-1$/, () => ({ ave: { id: "ave-1", codigo: "A-1", fotoUri: null } }));
    servidor.al("GET", /\/evolucion$/, () => ({
      evolucion: [{ id: "evo-1", fecha: "2026-01-01", observacion: "Registro inicial", fotoUri: null }],
    }));

    const { valor } = await generar(app, undefined, 1_000);

    expect(valor.fotosOmitidas).toBe(0);
    expect(cuenta(htmlImpreso(app), "<img")).toBe(2);
    expect(telefono.archivos.get(rutas("ana", "cri-1").propia(idDeRuta(ruta)))).toEqual(jpeg("alta"));
  });

  it("debe omitir la raza de un padre si su lectura falla", async () => {
    const { servidor, app } = await preparar();
    servidor.al("GET", /\/aves\/p1$/, () => fallo(500, "INTERNAL_ERROR"));
    const { valor } = await generar(app);
    expect(valor.uri).toBe(PDF);
    expect(htmlImpreso(app)).toContain("P-1");
    expect(htmlImpreso(app)).not.toContain("Sebright");
  });

  it("debe dejar solo la última ficha en la caché y borrarla al cerrar sesión", async () => {
    const { telefono, app } = await preparar();
    telefono.archivos.set(`${CACHE}fichas/Ficha_vieja.pdf`, Buffer.from("x"));
    await generar(app);
    expect(archivosEn(telefono, "fichas/")).toEqual([PDF]);

    await app.sesion.cerrarSesion();
    await reposar();
    expect(archivosEn(telefono, "fichas/")).toEqual([]);
  });
});

describe("app: errores al generar la ficha", () => {
  it.each([
    ["falta expo-print", { conImpresion: false }],
    ["la app usa SQLite", { modoApi: false }],
  ])("debe responder FICHA_NO_DISPONIBLE si %s", async (_n, opciones) => {
    const app = await abrirApp(crearTelefono(), crearServidor(), opciones);
    expect(app.ficha.puedeGenerarFicha()).toBe(false);
    await expect(app.ficha.generarFichaAve("ave-1")).rejects.toMatchObject({
      name: "FichaAveError",
      code: "FICHA_NO_DISPONIBLE",
    });
  });

  it("debe responder FICHA_AVE_NO_ENCONTRADA si el ave no existe", async () => {
    const { servidor, app } = await preparar();
    servidor.al("GET", /\/aves\/ave-1$/, () => fallo(404, "AVE_NO_ENCONTRADA"));
    expect((await generar(app)).error.code).toBe("FICHA_AVE_NO_ENCONTRADA");
  });

  it("debe responder FICHA_PDF_FALLIDO si falla la impresión, sin dejar archivos", async () => {
    const { telefono, app } = await preparar();
    app.impresion.printToFileAsync.mockRejectedValue(new Error("vista web"));
    expect((await generar(app)).error.code).toBe("FICHA_PDF_FALLIDO");
    expect(archivosEn(telefono, CACHE)).toEqual([]);
  });

  it("debe borrar el PDF temporal si no se puede mover", async () => {
    const { telefono, app } = await preparar();
    const mover = app.fs.moveAsync;
    app.fs.moveAsync = async (o) => {
      if (o.from === TEMPORAL) throw new Error("disco lleno");
      return mover(o);
    };
    expect((await generar(app)).error.code).toBe("FICHA_PDF_FALLIDO");
    expect(app.impresion.printToFileAsync).toHaveBeenCalledTimes(1);
    expect(archivosEn(telefono, CACHE)).toEqual([]);
  });

  it("debe cortar a los 60 segundos si la impresión no termina", async () => {
    const { app } = await preparar();
    app.impresion.printToFileAsync.mockReturnValue(new Promise(() => undefined) as any);
    expect((await generar(app, undefined, 61_000)).error.code).toBe("FICHA_PDF_FALLIDO");
  });

  it("debe borrar el PDF de una impresión que termina después del tope", async () => {
    const { telefono, app } = await preparar();
    let terminar: (valor: unknown) => void = () => undefined;
    app.impresion.printToFileAsync.mockReturnValue(new Promise((r) => (terminar = r)) as any);
    expect((await generar(app, undefined, 61_000)).error.code).toBe("FICHA_PDF_FALLIDO");
    const tardio = `${CACHE}Print/tardio.pdf`;
    telefono.archivos.set(tardio, Buffer.from("%PDF"));
    terminar({ uri: tardio });
    await reposar();
    expect(telefono.archivos.has(tardio)).toBe(false);
  });

  it("debe no dejar la ficha en la caché si la sesión se cierra mientras se imprime", async () => {
    const { telefono, app } = await preparar();
    const temporal = `${CACHE}Print/a-medias.pdf`;
    app.impresion.printToFileAsync.mockImplementation((async () => {
      await app.sesion.cerrarSesion();
      telefono.archivos.set(temporal, Buffer.from("%PDF"));
      return { uri: temporal };
    }) as any);
    expect((await generar(app)).error.code).toBe("FICHA_PDF_FALLIDO");
    expect(archivosEn(telefono, "fichas/")).toEqual([]);
    expect(telefono.archivos.has(temporal)).toBe(false);
  });
});

describe("app: guardar la ficha en el teléfono", () => {
  async function conPdf() {
    const contexto = await preparar();
    contexto.telefono.archivos.set(PDF, Buffer.from("%PDF-prueba"));
    return contexto;
  }

  it("debe copiar el PDF a la carpeta elegida", async () => {
    const { telefono, app } = await conPdf();
    expect(await app.ficha.guardarFichaEnTelefono(PDF, "Ficha_A-1.pdf")).toBe(true);
    expect(app.fs.StorageAccessFramework.createFileAsync).toHaveBeenCalledWith(
      CARPETA_SAF,
      "Ficha_A-1",
      "application/pdf",
    );
    expect(telefono.archivos.get(`${CARPETA_SAF}Ficha_A-1.pdf`)).toEqual(Buffer.from("%PDF-prueba"));
  });

  it("debe devolver false sin crear nada si se cancela", async () => {
    const { telefono, app } = await conPdf();
    app.fs.StorageAccessFramework.requestDirectoryPermissionsAsync.mockResolvedValue({ granted: false });
    expect(await app.ficha.guardarFichaEnTelefono(PDF, "Ficha_A-1.pdf")).toBe(false);
    expect(app.fs.StorageAccessFramework.createFileAsync).not.toHaveBeenCalled();
    expect(archivosEn(telefono, CARPETA_SAF)).toEqual([]);
  });

  it("debe borrar el archivo creado si falla la escritura y conservar la ficha", async () => {
    const { telefono, app } = await conPdf();
    telefono.corte = true;
    await expect(app.ficha.guardarFichaEnTelefono(PDF, "Ficha_A-1.pdf")).rejects.toMatchObject({
      code: "FICHA_GUARDAR_FALLIDO",
    });
    expect(app.fs.StorageAccessFramework.createFileAsync).toHaveBeenCalledTimes(1);
    expect(archivosEn(telefono, CARPETA_SAF)).toEqual([]);
    expect(telefono.archivos.has(PDF)).toBe(true);
  });
});

describe("app: compartir la ficha", () => {
  it("debe abrir el menú de compartir con el tipo PDF", async () => {
    const { app } = await preparar();
    await app.ficha.compartirFicha(PDF);
    expect(app.compartir.shareAsync).toHaveBeenCalledWith(
      PDF,
      expect.objectContaining({ mimeType: "application/pdf" }),
    );
  });

  it("debe distinguir compartir no disponible y compartir fallido", async () => {
    const { app } = await preparar();
    app.compartir.shareAsync.mockRejectedValueOnce(new Error("x"));
    await expect(app.ficha.compartirFicha(PDF)).rejects.toMatchObject({ code: "FICHA_COMPARTIR_FALLIDO" });
    app.compartir.isAvailableAsync.mockResolvedValueOnce(false);
    await expect(app.ficha.compartirFicha(PDF)).rejects.toMatchObject({
      code: "FICHA_COMPARTIR_NO_DISPONIBLE",
    });
  });
});

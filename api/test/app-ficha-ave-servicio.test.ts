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
  type Servidor,
} from "./helpers/app-fotos";
// @ts-expect-error módulo JavaScript de la app, sin tipos
import { mensajeErrorFicha } from "../../src/services/fichaAve/fichaAveErrores.js";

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
  servidor.al("GET", /\/aves\?estado=\w+$/, () => ({ aves: [] }));
  const app = await abrirApp(telefono, servidor, opciones);
  await entrar(app);
  return { telefono, servidor, app };
}

/** Cambia el ave de la ficha conservando sus datos básicos. */
const conAve = (servidor: Servidor, extra: object) =>
  servidor.al("GET", /\/aves\/ave-1$/, () => ({
    ave: { id: "ave-1", codigo: "A-1", padreId: "p1", padreCodigo: "P-1", fotoUri: clave("c"), ...extra },
  }));

/** Trozos del árbol: padre, madre y ave. */
const personas = (documento: string) => documento.split('<div class="persona').slice(1);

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
    expect(impreso).toMatchObject({ width: 595, height: 842, textZoom: 100 });
    // Portada, árbol y tres del historial.
    expect(cuenta(impreso.html, "<img")).toBe(5);
    expect(impreso.html).toContain("Sebright");
    expect(impreso.html).toContain("cuenta@ejemplo.test");
    expect(impreso.html).not.toMatch(/https?:\/\/|file:\/\/|criaderos\//);
  });

  it("debe reducir la destacada a 1000 px, las del árbol a 400 px y las del historial a 700 px", async () => {
    const { servidor, app } = await preparar();
    servidor.al("GET", /\/aves\/p1$/, () => ({ ave: { id: "p1", codigo: "P-1", fotoUri: clave("papa") } }));
    await generar(app);
    expect(app.manipulador.manipulateAsync.mock.calls.map((c) => c[1])).toEqual(
      [1000, 400, 400, 700, 700, 700].map((width) => [{ resize: { width } }]),
    );
  });

  it("debe descargar e incrustar la foto de cada padre en su sitio", async () => {
    // Sin manipulador se incrustan los bytes originales: permite saber cuál es cada una.
    const { servidor, app } = await preparar({ conManipulador: false });
    conAve(servidor, { madreId: "m1", madreCodigo: "M-1" });
    for (const [id, foto] of [["p1", "papa"], ["m1", "mama"]]) {
      servidor.al("GET", new RegExp(`/aves/${id}$`), () => ({
        ave: { id, codigo: id.toUpperCase(), estado: "VENDIDA", fotoUri: clave(foto) },
      }));
    }
    const fotoDe = (url: string) => jpeg(url.split("/").pop());
    servidor.alDescargar = async (url) => ({ status: 200, bytes: fotoDe(url) });

    const { valor } = await generar(app);

    expect(valor.fotosOmitidas).toBe(0);
    const [padre, madre, ave] = personas(htmlImpreso(app));
    expect(padre).toContain(fotoDe("papa.jpg").toString("base64"));
    expect(madre).toContain(fotoDe("mama.jpg").toString("base64"));
    expect(ave).toContain(fotoDe("c.jpg").toString("base64"));
    expect(htmlImpreso(app)).not.toMatch(/https?:\/\/|file:\/\/|criaderos\//);
  });

  it("debe poner el icono al padre cuya foto no se descarga y contarla como omitida", async () => {
    const { servidor, app } = await preparar();
    servidor.al("GET", /\/aves\/p1$/, () => ({ ave: { id: "p1", codigo: "P-1", fotoUri: clave("papa") } }));
    servidor.alDescargar = async (url) => ({ status: url.includes("/papa.jpg") ? 403 : 200 });

    const { valor } = await generar(app);

    expect(valor.fotosOmitidas).toBe(1);
    const [padre] = personas(htmlImpreso(app));
    expect(padre).toContain("P-1");
    expect(padre).not.toContain("<img");
    expect(cuenta(htmlImpreso(app), "<img")).toBe(5);
    // Se avisa en su tarjeta, no en el historial, que está completo.
    expect(padre).toContain("Foto no disponible");
    expect(cuenta(htmlImpreso(app), "Foto no disponible")).toBe(1);
    expect(htmlImpreso(app)).not.toMatch(/No fue posible incluir|Se muestran/);
  });

  it("debe pedir y preparar una sola vez por tamaño la foto que sale en varios sitios", async () => {
    const { servidor, app } = await preparar();
    // El padre y la madre comparten la foto «a», que también está en el historial.
    conAve(servidor, { madreId: "p1", madreCodigo: "P-1" });
    servidor.al("GET", /\/aves\/p1$/, () => ({ ave: { id: "p1", codigo: "P-1", fotoUri: clave("a") } }));

    const { valor } = await generar(app);

    expect(valor.fotosOmitidas).toBe(0);
    expect(servidor.descargas.map((d) => d.url.split("/").pop()).sort()).toEqual(["a.jpg", "b.jpg", "c.jpg"]);
    expect(app.manipulador.manipulateAsync).toHaveBeenCalledTimes(6);
    expect(cuenta(htmlImpreso(app), "<img")).toBe(7);
  });

  it("debe contar una sola vez la foto omitida que sale en varios sitios", async () => {
    const { servidor, app } = await preparar();
    servidor.al("GET", /\/aves\/p1$/, () => ({ ave: { id: "p1", codigo: "P-1", fotoUri: clave("a") } }));
    servidor.alDescargar = async (url) => ({ status: url.includes("/a.jpg") ? 403 : 200 });
    expect((await generar(app)).valor.fotosOmitidas).toBe(1);
  });

  it("debe reunir hijos y hermanos de las aves activas, vendidas y fallecidas", async () => {
    const { servidor, app } = await preparar();
    conAve(servidor, { madreId: "p2", madreCodigo: "M-1" });
    servidor.al("GET", /\/aves\/p2$/, () => ({ ave: { id: "p2", codigo: "M-1" } }));
    const hermano = (id: string) => ({ id, codigo: `COD-${id}`, padreId: "p1", madreId: "p2" });
    const listas: Record<string, object[]> = {
      ACTIVA: [{ id: "ave-1", codigo: "A-1", padreId: "p1", madreId: "p2" }, hermano("h1")],
      VENDIDA: [hermano("h2"), { id: "hijo", codigo: "HIJO", padreId: "ave-1", madreId: null }],
      FALLECIDA: [hermano("h3"), hermano("h1"), { ...hermano("medio"), madreId: "otra" }],
    };
    servidor.al("GET", /\/aves\?estado=\w+$/, (p) => ({ aves: listas[p.ruta.split("=")[1]] }));

    await generar(app);

    const documento = htmlImpreso(app);
    expect(documento).toContain("Hermanos del mismo padre y madre: 3");
    for (const id of ["h1", "h2", "h3"]) expect(cuenta(documento, `COD-${id}`)).toBe(1);
    expect(documento).not.toContain("COD-medio");
    expect(documento).toMatch(/Hijos registrados<\/div><div class="valor">1</);
  });

  it("debe generar la ficha aunque falle la lista de aves", async () => {
    const { servidor, app } = await preparar();
    servidor.al("GET", /\/aves\?estado=VENDIDA$/, () => fallo(500, "INTERNAL_ERROR"));
    const { valor } = await generar(app);
    expect(valor.uri).toBe(PDF);
    expect(htmlImpreso(app)).not.toMatch(/Hermanos del mismo|Hijos registrados/);
  });

  it("debe usar solo la fecha de la baja en las aves fallecidas", async () => {
    const { servidor, app } = await preparar();
    conAve(servidor, { estado: "FALLECIDA", fechaNacimiento: "2024-01-10", estadoSalud: "PRIVADO-salud" });
    servidor.al("GET", /\/aves\/p1$/, () => ({
      ave: { id: "p1", codigo: "P-1", estado: "FALLECIDA", fechaNacimiento: "2020-01-10" },
    }));
    servidor.al("GET", /\/aves\/(ave-1|p1)\/bajas$/, () => ({
      bajas: [
        {
          id: "b1",
          tipo: "MUERTE",
          fecha: "2026-01-15T10:00:00.000Z",
          causa: "PRIVADO-causa",
          detalle: "PRIVADO-detalle",
          comprador: "PRIVADO-comprador",
          celular: "PRIVADO-celular",
          valorVenta: "PRIVADO-venta",
        },
      ],
    }));

    await generar(app);

    const documento = htmlImpreso(app);
    expect(documento).toContain("Edad al fallecer: 2 años");
    expect(personas(documento)[0]).toContain("Edad al fallecer: 6 años");
    expect(documento).not.toContain("Edad actual");
    expect(documento).not.toContain("PRIVADO");
  });

  it("debe omitir la edad de la fallecida si falla la lectura de la baja", async () => {
    const { servidor, app } = await preparar();
    conAve(servidor, { estado: "FALLECIDA", fechaNacimiento: "2024-01-10" });
    servidor.al("GET", /\/bajas$/, () => fallo(500, "INTERNAL_ERROR"));
    const { valor } = await generar(app);
    expect(valor.uri).toBe(PDF);
    expect(htmlImpreso(app)).not.toMatch(/Edad al fallecer|Edad actual/);
  });

  it("debe no pedir la baja de un ave vendida ni mostrar los datos de la venta", async () => {
    const { servidor, app } = await preparar();
    conAve(servidor, {
      estado: "VENDIDA",
      fechaNacimiento: "2024-12-06",
      comprador: "PRIVADO",
      celular: "PRIVADO",
      valorVenta: "PRIVADO",
    });
    await generar(app);
    expect(servidor.pedidas(/\/bajas$/)).toEqual([]);
    expect(htmlImpreso(app)).toContain("Edad actual: 2 años");
    expect(htmlImpreso(app)).toContain("Vendida");
    expect(htmlImpreso(app)).not.toContain("PRIVADO");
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
    expect(pasos.filter((p) => p.paso === "fotos").map((p) => p.hechas)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(pasos.filter((p) => p.paso === "fotos").every((p) => p.total === 5)).toBe(true);
    expect(pasos.at(-1)).toEqual({ paso: "pdf", hechas: 5, total: 5 });
  });

  it("debe contar como omitida la foto que no se descarga y generar el PDF con el resto", async () => {
    const { servidor, app } = await preparar();
    servidor.alDescargar = async (url) => ({ status: url.includes("/b.jpg") ? 403 : 200 });

    const { valor } = await generar(app);

    expect(valor.fotosOmitidas).toBe(1);
    expect(cuenta(htmlImpreso(app), "<img")).toBe(4);
    expect(htmlImpreso(app)).toContain("Se muestran 2 de 3 fotos");
    expect(htmlImpreso(app)).toContain("No fue posible incluir 1 foto.");
  });

  it("debe usar la más reciente disponible si falla la destacada, y contarla una sola vez", async () => {
    // Sin manipulador se incrustan los bytes originales: permite saber cuál es cada una.
    const { servidor, app } = await preparar({ conManipulador: false });
    const fotoDe = (url: string) => jpeg(url.split("/").pop());
    servidor.alDescargar = async (url) => ({
      status: url.includes("/c.jpg") ? 403 : 200,
      bytes: fotoDe(url),
    });

    const { valor } = await generar(app);

    expect(valor.fotosOmitidas).toBe(1);
    const documento = htmlImpreso(app);
    const b = fotoDe("b.jpg").toString("base64");
    expect(documento.split('<section class="pagina">')[1]).toContain(b);
    expect(personas(documento)[2]).toContain(b);
    expect(documento).not.toMatch(/Sin fotografía|Foto no disponible/);
    expect(documento).toContain("Se muestran 2 de 3 fotos. No fue posible incluir 1 foto.");
  });

  it("debe avisar en la ficha si la foto actual no está en el historial y no se descarga", async () => {
    const { servidor, app } = await preparar();
    conAve(servidor, { fotoUri: clave("d") });
    servidor.alDescargar = async (url) => ({ status: url.includes("/d.jpg") ? 403 : 200, bytes: jpeg("x") });
    const { valor } = await generar(app);
    expect(valor.fotosOmitidas).toBe(1);
    expect(htmlImpreso(app)).toContain("No fue posible incluir 1 foto.");
    expect(htmlImpreso(app)).not.toContain("Sin fotografía");
  });

  it("debe decir que la sesión terminó ante un 401, salvo si la cuenta ya no existe", () => {
    const error = (code: string, message: string) =>
      Object.assign(new Error(message), { name: "ApiError", status: 401, code });
    expect(mensajeErrorFicha(error("INVALID_TOKEN", "Token inválido"))).toBe(
      "Tu sesión terminó. Inicia sesión de nuevo.",
    );
    expect(mensajeErrorFicha(error("ACCOUNT_DELETED", "La cuenta ya no existe."))).toBe("La cuenta ya no existe.");
  });

  it("debe mostrar «Sin fotografía» en un ave sin ninguna foto", async () => {
    const { servidor, app } = await preparar();
    conAve(servidor, { fotoUri: null });
    servidor.al("GET", /\/evolucion$/, () => ({ evolucion: [] }));
    const { valor } = await generar(app);
    expect(valor.fotosOmitidas).toBe(0);
    expect(htmlImpreso(app)).toContain("Sin fotografía");
    expect(htmlImpreso(app)).not.toMatch(/<img|Foto no disponible|No fue posible incluir/);
  });

  it("debe etiquetar «Más reciente» solo la foto actual, y ninguna si se cambió al editar", async () => {
    const { servidor, app } = await preparar();
    await generar(app);
    expect(cuenta(htmlImpreso(app), "Más reciente")).toBe(1);

    app.impresion.printToFileAsync.mockClear();
    conAve(servidor, { fotoUri: clave("editada") });
    await generar(app);
    expect(htmlImpreso(app)).not.toContain("Más reciente");
  });

  // Cada lectura opcional, con el ave fallecida para que se pida su baja.
  const OPCIONALES: Array<[string, RegExp]> = [
    ["el padre", /\/aves\/p1$/],
    ["la familia", /\/aves\?estado=VENDIDA$/],
    ["la baja", /\/aves\/ave-1\/bajas$/],
  ];
  const conFallecida = async () => {
    const contexto = await preparar();
    conAve(contexto.servidor, { estado: "FALLECIDA", fechaNacimiento: "2024-01-10" });
    contexto.servidor.al("GET", /\/bajas$/, () => ({
      bajas: [{ id: "b1", tipo: "MUERTE", fecha: "2026-01-15T10:00:00.000Z" }],
    }));
    return contexto;
  };
  const AVISO = "Algunos datos no se pudieron cargar";

  it("debe no avisar de datos incompletos si todas las lecturas funcionan", async () => {
    const { app } = await conFallecida();
    await generar(app);
    expect(htmlImpreso(app)).toContain("Edad al fallecer: 2 años");
    expect(htmlImpreso(app)).not.toContain(AVISO);
  });

  it.each(OPCIONALES)("debe generar la ficha con un aviso si falla con 500 la lectura de %s", async (_n, ruta) => {
    const { servidor, app } = await conFallecida();
    servidor.al("GET", ruta, () => fallo(500, "INTERNAL_ERROR"));
    const { valor } = await generar(app);
    expect(valor.uri).toBe(PDF);
    expect(cuenta(htmlImpreso(app), AVISO)).toBe(1);
  });

  it.each(OPCIONALES)("debe propagar el 401 sin generar la ficha al leer %s", async (_n, ruta) => {
    const { telefono, servidor, app } = await conFallecida();
    servidor.al("GET", ruta, () => fallo(401, "INVALID_TOKEN"));
    const { valor, error } = await generar(app);
    expect(valor).toBeUndefined();
    expect(error.status).toBe(401);
    expect(app.impresion.printToFileAsync).not.toHaveBeenCalled();
    expect(archivosEn(telefono, "fichas/")).toEqual([]);
  });

  it("debe terminar aunque ninguna descarga responda", async () => {
    const { servidor, app } = await preparar();
    servidor.alDescargar = () => new Promise(() => undefined);
    const { valor } = await generar(app);
    expect(valor.fotosOmitidas).toBe(3);
    expect(htmlImpreso(app)).toContain("No fue posible incluir 3 fotos.");
    expect(htmlImpreso(app)).toContain("Foto no disponible");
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
    // La misma foto en la portada, el árbol y el historial.
    expect(cuenta(htmlImpreso(app), "<img")).toBe(3);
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

  it.each([
    ["se cierra", async (app: App) => app.sesion.cerrarSesion()],
    ["cambia a otra cuenta", async (app: App) => entrar(app, "eva", "cri-2")],
  ])("debe no imprimir si la sesión %s mientras se preparan las fotos", async (_n, cambiar) => {
    const { telefono, app } = await preparar();
    const reducir = app.manipulador.manipulateAsync.getMockImplementation()!;
    app.manipulador.manipulateAsync.mockImplementationOnce(async (...args) => {
      await cambiar(app);
      return reducir(...args);
    });
    expect((await generar(app)).error.code).toBe("FICHA_PDF_FALLIDO");
    expect(app.impresion.printToFileAsync).not.toHaveBeenCalled();
    expect(archivosEn(telefono, CACHE)).toEqual([]);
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

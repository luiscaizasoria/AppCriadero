import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cargarModulo } from "./helpers/app-harness";
import {
  abrirApp,
  archivosEn,
  avanzar,
  clave,
  crearServidor,
  crearTelefono,
  diferida,
  DOCS,
  entrar,
  fallo,
  idDeRuta,
  jpeg,
  leerCola,
  prepararFoto,
  relojFalso,
  reposar,
  rutas,
  sinRed,
  subidaCorrecta,
  subidaFallida,
  token,
  type App,
  type Servidor,
  type Telefono,
} from "./helpers/app-fotos";

/*
 * Cuenta eliminada: el 401 ACCOUNT_DELETED de CUALQUIER petición (apiFetch o subida de
 * fotos) limpia los datos locales de la cuenta del token de esa petición y cierra la sesión.
 * Cualquier otro error (INVALID_TOKEN, UNAUTHORIZED, red, 5xx...) no borra nada.
 */

beforeEach(() => {
  relojFalso();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const AVES = /\/aves\?estado=ACTIVA$/;

const carpeta = (sub: string) => `${DOCS}micriadero/fotos/${sub}/`;

const base64url = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");

// ---------------------------------------------------------------- procesarCuentaEliminada

async function cargarCentral() {
  const deleteAsync = vi.fn(async () => undefined);
  const deleteItemAsync = vi.fn(async () => undefined);
  const h = await cargarModulo("services/cuenta/cuentaEliminada.js", {
    reales: /(introduccionLogica|limpiezaCuenta|cuentaEliminada)$/,
    dobles: () => ({
      "expo-file-system/legacy": { documentDirectory: DOCS, deleteAsync },
      "expo-secure-store": { deleteItemAsync },
    }),
  });
  return { ...h.exports, deleteAsync, deleteItemAsync } as Record<string, any>;
}

describe("app: procesarCuentaEliminada", () => {
  it("debe devolver null y no limpiar si el estado no es 401", async () => {
    const c = await cargarCentral();
    const limpiar = vi.fn();
    for (const status of [200, 403, 404, 500, 0]) {
      expect(
        await c.procesarCuentaEliminada({ token: token("ana"), status, code: "ACCOUNT_DELETED" }, { limpiar }),
      ).toBeNull();
    }
    expect(limpiar).not.toHaveBeenCalled();
    expect(c.cuentaEliminada("ana")).toBe(false);
  });

  it.each(["INVALID_TOKEN", "UNAUTHORIZED", "FORBIDDEN", "", undefined])(
    "debe devolver null y no limpiar con el código %s",
    async (code) => {
      const c = await cargarCentral();
      const limpiar = vi.fn();
      const resultado = await c.procesarCuentaEliminada(
        { token: token("ana"), status: 401, code: code === undefined ? "" : code },
        { limpiar },
      );
      expect(resultado).toBeNull();
      expect(limpiar).not.toHaveBeenCalled();
      expect(c.cuentaEliminada("ana")).toBe(false);
    },
  );

  it.each([
    ["sin token", undefined],
    ["token mal formado", "abc"],
    ["token sin sub", `${base64url({ alg: "HS256" })}.${base64url({ iat: 1 })}.firma`],
    ["token con sub vacío", `${base64url({ alg: "HS256" })}.${base64url({ sub: "  " })}.firma`],
  ])("debe devolver null y no limpiar con %s", async (_n, tk) => {
    const c = await cargarCentral();
    const limpiar = vi.fn();
    expect(await c.procesarCuentaEliminada({ token: tk }, { limpiar })).toBeNull();
    expect(limpiar).not.toHaveBeenCalled();
  });

  it("debe marcar la cuenta antes de limpiar y devolver el sub", async () => {
    const c = await cargarCentral();
    let marcadaAlLimpiar: boolean | null = null;
    const limpiar = vi.fn(async () => {
      marcadaAlLimpiar = c.cuentaEliminada("ana");
    });

    const sub = await c.procesarCuentaEliminada(
      { token: token("ana"), criaderoIds: ["cri-1"] },
      { limpiar },
    );

    expect(sub).toBe("ana");
    expect(marcadaAlLimpiar).toBe(true);
    expect(limpiar).toHaveBeenCalledWith({ sub: "ana", criaderoIds: ["cri-1"] });
    expect(c.cuentaEliminada("otra")).toBe(false);
  });

  it("debe no lanzar si la limpieza falla y dejar la cuenta marcada", async () => {
    const c = await cargarCentral();
    const limpiar = vi.fn(async () => {
      throw new Error("disco lleno");
    });

    await expect(c.procesarCuentaEliminada({ token: token("ana") }, { limpiar })).resolves.toBe("ana");
    expect(c.cuentaEliminada("ana")).toBe(true);
  });

  it("debe borrar la carpeta y las claves de introducción de la cuenta con la limpieza real", async () => {
    const c = await cargarCentral();

    await c.procesarCuentaEliminada({ token: token("ana"), criaderoIds: ["cri-1"] });

    expect(c.deleteAsync).toHaveBeenCalledTimes(1);
    expect((c.deleteAsync.mock.calls[0] as any)[0]).toBe(carpeta("ana"));
    const claves = c.deleteItemAsync.mock.calls.map((x: any) => x[0]);
    expect([...claves].sort()).toEqual([
      "kikirikis.intro.recorrido.ana",
      "kikirikis.intro.tarjeta.ana.cri-1",
      "kikirikis.tutorial.ana",
    ]);
    expect(c.cuentaEliminada("ana")).toBe(true);
  });

  it("debe borrar además la carpeta de fichas de la caché cuando hay cacheDirectory", async () => {
    const h = await cargarModulo("services/cuenta/limpiezaCuenta.js", {
      reales: /(introduccionLogica|cuentaEliminada)$/,
    });
    const fs = {
      documentDirectory: DOCS,
      cacheDirectory: "file:///cache/",
      deleteAsync: vi.fn(async (_ruta: string, _opciones: unknown) => undefined),
    };
    const secureStore = { deleteItemAsync: vi.fn(async () => undefined) };

    const resultado = await h.exports.limpiarDatosLocalesCuenta(
      { sub: "ana", criaderoIds: ["cri-1"] },
      { fs, secureStore },
    );

    expect(fs.deleteAsync.mock.calls).toEqual([
      [carpeta("ana"), { idempotent: true }],
      ["file:///cache/fichas/", { idempotent: true }],
      ["file:///cache/Print/", { idempotent: true }],
    ]);
    expect(resultado).toEqual({ fotos: true, introduccion: true });
  });

  it("debe marcar la cuenta en limpiarDatosLocalesDeLaApp aunque no pase por procesarCuentaEliminada", async () => {
    const app = await abrirApp(crearTelefono(), crearServidor());
    expect(app.eliminada.cuentaEliminada("ana")).toBe(false);
    await app.limpieza.limpiarDatosLocalesDeLaApp({ sub: "ana", criaderoIds: [] });
    expect(app.eliminada.cuentaEliminada("ana")).toBe(true);
    expect(app.eliminada.cuentaEliminada("beto")).toBe(false);
  });

  it("debe levantar y reiniciar las marcas, con el nombre de carpeta saneado", async () => {
    const c = await cargarCentral();
    c.marcarCuentaEliminada("a/b c");
    expect(c.cuentaEliminada("a/b c")).toBe(true);
    expect(c.segmentoEliminado("a_b_c")).toBe(true);
    c.levantarMarca("a/b c");
    expect(c.cuentaEliminada("a/b c")).toBe(false);
    c.marcarCuentaEliminada("ana");
    c.marcarCuentaEliminada("");
    c.marcarCuentaEliminada(null);
    c.reiniciarMarcas();
    expect(c.cuentaEliminada("ana")).toBe(false);
    expect(c.segmentoEliminado("")).toBe(false);
  });
});

// ---------------------------------------------------------------- flujo completo

const entradaPendiente = (fotoId: string) => ({
  fotoId,
  estado: "pendiente",
  aveId: "ave-9",
  evolucionIds: [],
  fotoAnterior: "",
  intentos: 0,
  proximoIntento: 0,
  noAntes: 0,
  enviada: false,
  porVerificar: [],
  instancia: "otra",
  fecha: "2026-12-06T12:00:00.000Z",
});

/** Archivos y claves de introducción de una cuenta, como los deja un uso normal. */
function sembrar(app: App, telefono: Telefono, sub: string, criaderoId: string, conCola = true) {
  const r = rutas(sub, criaderoId);
  telefono.archivos.set(r.propia(`p-${sub}`), jpeg(`propia-${sub}`));
  telefono.archivos.set(r.descarga(`d-${sub}`), jpeg(`descarga-${sub}`));
  const entradas = conCola ? [entradaPendiente(`p-${sub}`)] : [];
  telefono.archivos.set(r.cola, Buffer.from(JSON.stringify({ entradas, subidas: [] })));
  const claves = [
    app.introduccion.claveRecorrido(sub) as string,
    app.introduccion.claveTarjeta(sub, criaderoId) as string,
  ];
  claves.forEach((k) => telefono.seguro.set(k, "visto"));
  return { r, claves };
}

async function preparar(sub = "ana", criaderoId = "cri-1") {
  const telefono = crearTelefono();
  const servidor = crearServidor();
  const app = await abrirApp(telefono, servidor);
  await entrar(app, sub, criaderoId);
  return { telefono, servidor, app };
}

const listaAves = (servidor: Servidor, respuesta: () => unknown) => servidor.al("GET", AVES, respuesta);

function comprobarLimpia(telefono: Telefono, claves: string[]) {
  expect(archivosEn(telefono, "fotos/ana/")).toEqual([]);
  claves.forEach((k) => expect(telefono.seguro.has(k)).toBe(false));
}

function comprobarIntacta(telefono: Telefono, claves: string[], r: ReturnType<typeof rutas>) {
  expect(telefono.archivos.has(r.cola)).toBe(true);
  expect(telefono.archivos.has(r.propia("p-ana"))).toBe(true);
  expect(telefono.archivos.has(r.descarga("d-ana"))).toBe(true);
  claves.forEach((k) => expect(telefono.seguro.has(k)).toBe(true));
  // Reescribir la cola (pendientes.json) es normal; no debe haber borrado de carpetas ni fotos.
  expect(
    telefono.registro.filter(
      (o) => o.op === "delete" && o.ruta.includes("fotos/ana/") && !o.ruta.endsWith("pendientes.json"),
    ),
  ).toEqual([]);
}

describe("app: ACCOUNT_DELETED en cualquier petición limpia la cuenta correcta y cierra la sesión", () => {
  it("debe limpiar carpeta e introducción de la cuenta y cerrar la sesión ante ACCOUNT_DELETED en la lista de aves", async () => {
    const { telefono, servidor, app } = await preparar();
    const { claves } = sembrar(app, telefono, "ana", "cri-1");
    listaAves(servidor, () => fallo(401, "ACCOUNT_DELETED"));

    await expect(app.aves.obtenerAves()).rejects.toMatchObject({ status: 401, code: "ACCOUNT_DELETED" });
    await reposar();

    comprobarLimpia(telefono, claves);
    expect(app.sesion.obtenerEstado().token).toBeNull();
    expect(app.eliminada.cuentaEliminada("ana")).toBe(true);
  });

  it("debe limpiar carpeta e introducción de la cuenta y cerrar la sesión ante ACCOUNT_DELETED en la subida de una foto", async () => {
    const { telefono, servidor, app } = await preparar();
    const { claves } = sembrar(app, telefono, "ana", "cri-1");
    servidor.alSubir = () => subidaFallida(401, "ACCOUNT_DELETED");

    const ruta = await prepararFoto(app, telefono, "alta");
    await app.aves.crearAve({ codigo: "A-1", fotoUri: ruta });
    await reposar();

    expect(servidor.subidas).toHaveLength(1);
    comprobarLimpia(telefono, claves);
    expect(app.sesion.obtenerEstado().token).toBeNull();
  });
});

describe("app: cualquier otro error conserva los datos locales", () => {
  it.each([
    [401, "UNAUTHORIZED"],
    [401, "INVALID_TOKEN"],
    [401, "TOKEN_EXPIRED"],
    [401, "SIGNATURE_INVALID"],
    [401, undefined],
    [403, "ACCOUNT_DELETED"],
    [500, "INTERNAL_ERROR"],
  ])("debe no borrar nada ante %s %s en la lista de aves", async (status, codigo) => {
    const { telefono, servidor, app } = await preparar();
    const { r, claves } = sembrar(app, telefono, "ana", "cri-1");
    listaAves(servidor, () => fallo(status, codigo as string));

    await expect(app.aves.obtenerAves()).rejects.toMatchObject({ status });
    await reposar();

    comprobarIntacta(telefono, claves, r);
    expect(app.eliminada.cuentaEliminada("ana")).toBe(false);
    // Solo el 401 cierra la sesión.
    expect(app.sesion.obtenerEstado().token === null).toBe(status === 401);
  });

  it.each(["UNAUTHORIZED", "INVALID_TOKEN", "TOKEN_EXPIRED"])(
    "debe no borrar nada y solo cerrar la sesión ante 401 %s en la subida de una foto",
    async (codigo) => {
      const { telefono, servidor, app } = await preparar();
      const { r, claves } = sembrar(app, telefono, "ana", "cri-1");
      servidor.alSubir = () => subidaFallida(401, codigo);

      const ruta = await prepararFoto(app, telefono, "alta");
      await app.aves.crearAve({ codigo: "A-1", fotoUri: ruta });
      await reposar();

      expect(servidor.subidas).toHaveLength(1);
      comprobarIntacta(telefono, claves, r);
      expect(telefono.archivos.has(r.propia(idDeRuta(ruta)))).toBe(true);
      expect(leerCola(telefono).entradas.some((e) => e.fotoId === idDeRuta(ruta))).toBe(true);
      expect(app.sesion.obtenerEstado().token).toBeNull();
    },
  );

  it("debe no borrar nada con un token vencido por el reloj", async () => {
    const { telefono, servidor, app } = await preparar();
    const { r, claves } = sembrar(app, telefono, "ana", "cri-1");
    listaAves(servidor, () => ({ aves: [] }));

    await avanzar(3_601_000);

    expect(app.sesion.obtenerEstado().token).toBeNull();
    await expect(app.aves.obtenerAves()).rejects.toThrow();
    expect(servidor.pedidas(AVES)).toHaveLength(0);
    comprobarIntacta(telefono, claves, r);
  });

  it("debe no limpiar nada ni cerrar la sesión sin conexión", async () => {
    const { telefono, servidor, app } = await preparar();
    const { r, claves } = sembrar(app, telefono, "ana", "cri-1");
    listaAves(servidor, sinRed);

    await expect(app.aves.obtenerAves()).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    await reposar();

    comprobarIntacta(telefono, claves, r);
    expect(app.sesion.obtenerEstado().token).not.toBeNull();
    expect(app.eliminada.cuentaEliminada("ana")).toBe(false);
  });

  it("debe no limpiar nada sin conexión en la subida y conservar la foto en cola", async () => {
    const { telefono, servidor, app } = await preparar();
    const { r, claves } = sembrar(app, telefono, "ana", "cri-1");
    servidor.alSubir = sinRed;

    const ruta = await prepararFoto(app, telefono, "alta");
    await app.aves.crearAve({ codigo: "A-1", fotoUri: ruta });
    await reposar();

    comprobarIntacta(telefono, claves, r);
    expect(leerCola(telefono).entradas.some((e) => e.fotoId === idDeRuta(ruta))).toBe(true);
    expect(app.sesion.obtenerEstado().token).not.toBeNull();
  });

  it("debe conservar la cola y reanudar la subida al volver a entrar con la misma cuenta tras un 401 INVALID_TOKEN", async () => {
    const { telefono, servidor, app } = await preparar();
    listaAves(servidor, () => ({ aves: [] }));
    const propias = rutas("ana", "cri-1");

    servidor.alSubir = sinRed;
    const ruta = await prepararFoto(app, telefono, "alta");
    await app.aves.crearAve({ codigo: "A-1", fotoUri: ruta });
    await reposar();
    const id = idDeRuta(ruta);
    expect(leerCola(telefono).entradas).toMatchObject([{ fotoId: id, estado: "pendiente" }]);

    // Vuelve la red, pero el servidor rechaza el token: la subida ocurre y da 401.
    servidor.alSubir = () => subidaFallida(401, "INVALID_TOKEN");
    await avanzar(31_000);
    await app.aves.obtenerAves();
    await reposar();

    expect(servidor.subidas).toHaveLength(2);
    expect(app.sesion.obtenerEstado().token).toBeNull();
    expect(leerCola(telefono).entradas).toMatchObject([{ fotoId: id, estado: "pendiente" }]);
    expect(telefono.archivos.has(propias.propia(id))).toBe(true);
    expect(app.eliminada.cuentaEliminada("ana")).toBe(false);

    // Misma cuenta otra vez: la subida se reanuda y termina.
    servidor.alSubir = (s) => subidaCorrecta(s);
    await entrar(app);
    await avanzar(1_000);

    expect(servidor.subidas).toHaveLength(3);
    expect(servidor.subidas.at(-1)).toMatchObject({ fotoId: id });
    expect(leerCola(telefono).entradas).toHaveLength(0);
  });
});

describe("app: subida o descarga en curso durante la limpieza", () => {
  function escriturasTrasLimpieza(telefono: Telefono, sub: string) {
    const indice = telefono.registro.findIndex((o) => o.op === "delete" && o.ruta === carpeta(sub));
    expect(indice).toBeGreaterThanOrEqual(0);
    return telefono.registro
      .slice(indice + 1)
      .filter((o) => o.ruta.includes(`fotos/${sub}/`) && o.op !== "delete");
  }

  it("debe no recrear carpeta, cola ni copias cuando la subida en vuelo termina después de la limpieza", async () => {
    const { telefono, servidor, app } = await preparar();
    const { claves } = sembrar(app, telefono, "ana", "cri-1", false);
    listaAves(servidor, () => fallo(401, "ACCOUNT_DELETED"));
    const subida = diferida<ReturnType<typeof subidaCorrecta>>();
    servidor.alSubir = () => subida.promesa;

    const ruta = await prepararFoto(app, telefono, "alta");
    const creacion = app.aves.crearAve({ codigo: "A-1", fotoUri: ruta });
    await reposar();
    expect(servidor.subidas).toHaveLength(1);
    expect(telefono.archivos.has(rutas("ana", "cri-1").cola)).toBe(true);

    // Otra petición descubre que la cuenta ya no existe mientras la foto sigue subiendo.
    await expect(app.aves.obtenerAves()).rejects.toMatchObject({ code: "ACCOUNT_DELETED" });
    comprobarLimpia(telefono, claves);

    subida.resolver(subidaCorrecta(servidor.subidas[0]));
    await reposar();
    await creacion;
    await reposar();

    expect(escriturasTrasLimpieza(telefono, "ana")).toEqual([]);
    comprobarLimpia(telefono, claves);
    expect(telefono.archivos.has(rutas("ana", "cri-1").cola)).toBe(false);
  });

  it("debe no recrear la carpeta cuando una descarga en vuelo termina después de la limpieza", async () => {
    const { telefono, servidor, app } = await preparar();
    const { claves } = sembrar(app, telefono, "ana", "cri-1", false);
    let llamadas = 0;
    listaAves(servidor, () =>
      (llamadas += 1) === 1 ? { aves: [{ id: "ave-1", fotoUri: clave("f1") }] } : fallo(401, "ACCOUNT_DELETED"),
    );
    const descarga = diferida<void>();
    servidor.alDescargar = async () => {
      await descarga.promesa;
      return { status: 200 };
    };

    const lectura = app.aves.obtenerAves();
    await reposar();
    expect(servidor.descargas).toHaveLength(1);

    await expect(app.aves.obtenerAves()).rejects.toMatchObject({ code: "ACCOUNT_DELETED" });
    comprobarLimpia(telefono, claves);

    descarga.resolver();
    await reposar();
    const filas = (await lectura) as Array<{ foto_uri: string | null }>;
    await reposar();

    expect(filas.map((f) => f.foto_uri)).toEqual([null]);
    expect(escriturasTrasLimpieza(telefono, "ana")).toEqual([]);
    comprobarLimpia(telefono, claves);
  });
});

describe("app: dos cuentas en el mismo teléfono", () => {
  it("debe limpiar solo la cuenta de la sesión y conservar carpeta, cola y claves de la otra", async () => {
    const { telefono, servidor, app } = await preparar("ana", "cri-1");
    const ana = sembrar(app, telefono, "ana", "cri-1");
    const beto = sembrar(app, telefono, "beto", "cri-2");
    listaAves(servidor, () => fallo(401, "ACCOUNT_DELETED"));

    await expect(app.aves.obtenerAves()).rejects.toMatchObject({ code: "ACCOUNT_DELETED" });
    await reposar();

    comprobarLimpia(telefono, ana.claves);
    expect(telefono.archivos.has(beto.r.propia("p-beto"))).toBe(true);
    expect(telefono.archivos.has(beto.r.descarga("d-beto"))).toBe(true);
    expect(leerCola(telefono, "beto", "cri-2").entradas).toHaveLength(1);
    beto.claves.forEach((k) => expect(telefono.seguro.has(k)).toBe(true));
    expect(app.eliminada.cuentaEliminada("beto")).toBe(false);
  });

  it("debe limpiar solo la cuenta vieja y no cerrar la sesión nueva ante un ACCOUNT_DELETED tardío", async () => {
    const { telefono, servidor, app } = await preparar("ana", "cri-1");
    const ana = sembrar(app, telefono, "ana", "cri-1", false);
    const beto = sembrar(app, telefono, "beto", "cri-2", false);
    const respuesta = diferida<unknown>();
    listaAves(servidor, () => respuesta.promesa);

    const tardia = app.aves.obtenerAves().then(
      () => null,
      (e: unknown) => e,
    );
    await reposar();
    expect(servidor.pedidas(AVES)).toHaveLength(1);

    // Entra otra cuenta mientras la petición de la anterior sigue en el aire.
    await app.sesion.guardarSesion({ accessToken: token("beto"), expiresIn: 3600 });
    await app.sesion.guardarCriadero("cri-2");
    await reposar();

    respuesta.resolver(fallo(401, "ACCOUNT_DELETED"));
    expect(await tardia).toMatchObject({ status: 401, code: "ACCOUNT_DELETED" });
    await reposar();

    expect(archivosEn(telefono, "fotos/ana/")).toEqual([]);
    expect(telefono.seguro.has(ana.claves[0])).toBe(false);
    expect(app.eliminada.cuentaEliminada("ana")).toBe(true);

    const estado = app.sesion.obtenerEstado();
    expect(app.introduccion.extraerSubDeToken(estado.token)).toBe("beto");
    expect(estado.criaderoId).toBe("cri-2");
    expect(telefono.archivos.has(beto.r.propia("p-beto"))).toBe(true);
    beto.claves.forEach((k) => expect(telefono.seguro.has(k)).toBe(true));
    expect(app.eliminada.cuentaEliminada("beto")).toBe(false);

    // La cuenta nueva sigue guardando y subiendo fotos con normalidad.
    const foto = await prepararFoto(app, telefono, "beto");
    await app.aves.crearAve({ codigo: "B-1", fotoUri: foto });
    await reposar();
    expect(servidor.subidas.at(-1)).toMatchObject({ fotoId: idDeRuta(foto) });
    expect(telefono.archivos.has(rutas("beto", "cri-2").descarga(idDeRuta(foto)))).toBe(true);
  });
});

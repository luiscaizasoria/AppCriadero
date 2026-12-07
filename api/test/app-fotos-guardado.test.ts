import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  abrirApp,
  API,
  archivosEn,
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
  png,
  prepararFoto,
  reabrirApp,
  relojFalso,
  reposar,
  rutas,
  subidaCorrecta,
  type OpcionesApp,
} from "./helpers/app-fotos";

beforeEach(() => {
  relojFalso();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function preparar(opciones?: OpcionesApp) {
  const telefono = crearTelefono();
  const servidor = crearServidor();
  const app = await abrirApp(telefono, servidor, opciones);
  await entrar(app);
  return { telefono, servidor, app };
}

const ORIGINAL = "file:///cache/elegida.jpg";

describe("app fotos: reducción en el teléfono", () => {
  it.each([
    ["apaisada", { width: 4000, height: 3000 }, [{ resize: { width: 1024 } }]],
    ["vertical", { width: 3000, height: 4000 }, [{ resize: { height: 1024 } }]],
    ["pequeña", { width: 800, height: 600 }, []],
    ["sin medidas", null, [{ resize: { width: 1024 } }]],
  ])("debe reducir una foto %s a JPEG 0.7 sin usar la red", async (_n, medidas, acciones) => {
    const { telefono, servidor, app } = await preparar();
    telefono.archivos.set(ORIGINAL, png());
    app.medidas.valor = medidas;

    const ruta = await app.imagen.guardarFotoAve(ORIGINAL, "A-1");

    expect(app.manipulador.manipulateAsync).toHaveBeenCalledWith(ORIGINAL, acciones, {
      compress: 0.7,
      format: "jpeg",
    });
    expect(ruta).toBe(rutas("ana", "cri-1").propia(idDeRuta(ruta)));
    expect(telefono.archivos.get(ruta)).toEqual(app.manipulador.bytes);
    expect(leerCola(telefono).entradas).toMatchObject([{ estado: "borrador" }]);
    expect(servidor.peticiones).toHaveLength(0);
    expect(servidor.subidas).toHaveLength(0);
  });

  it("debe usar el JPEG original de hasta 1 MB cuando no está el manipulador", async () => {
    const { telefono, app } = await preparar({ conManipulador: false });
    const original = jpeg("sin-manipulador", 1024 * 1024);
    telefono.archivos.set(ORIGINAL, original);

    const ruta = await app.imagen.guardarFotoAve(ORIGINAL, "A-1");

    expect(app.manipulador.manipulateAsync).not.toHaveBeenCalled();
    // Buffer.equals: la comparación profunda de 1 MB byte a byte agota el tiempo.
    expect(telefono.archivos.get(ruta)!.equals(original)).toBe(true);
    expect(app.alerta).not.toHaveBeenCalled();
  });

  it("debe usar el JPEG original si el manipulador falla", async () => {
    const { telefono, app } = await preparar();
    telefono.archivos.set(ORIGINAL, jpeg("respaldo"));
    app.manipulador.manipulateAsync.mockRejectedValueOnce(new Error("sin memoria"));

    const ruta = await app.imagen.guardarFotoAve(ORIGINAL, "A-1");

    expect(telefono.archivos.get(ruta)).toEqual(jpeg("respaldo"));
  });

  it("debe usar el JPEG original si la reducción sigue pesando más de 1 MB", async () => {
    const { telefono, app } = await preparar();
    telefono.archivos.set(ORIGINAL, jpeg("ligera"));
    app.manipulador.bytes = jpeg("enorme", 1024 * 1024 + 1);

    const ruta = await app.imagen.guardarFotoAve(ORIGINAL, "A-1");

    expect(telefono.archivos.get(ruta)).toEqual(jpeg("ligera"));
  });

  it.each([
    ["un PNG", png()],
    ["un JPEG de más de 1 MB", jpeg("grande", 1024 * 1024 + 1)],
  ])("debe avisar y guardar sin foto nueva si sin manipulador se elige %s", async (_n, datos) => {
    const { telefono, servidor, app } = await preparar({ conManipulador: false });
    telefono.archivos.set(ORIGINAL, datos);

    const ruta = await app.imagen.guardarFotoAve(ORIGINAL, "A-1");
    await app.aves.crearAve({ codigo: "A-1", fotoUri: ruta });
    await reposar();

    expect(ruta).toBeNull();
    expect(app.alerta).toHaveBeenCalledTimes(1);
    expect(app.alerta.mock.calls[0][0]).toBe("Foto no preparada");
    expect(servidor.peticiones[0].cuerpo).not.toHaveProperty("fotoNueva");
    expect(servidor.subidas).toHaveLength(0);
  });
});

describe("app fotos: guardado y subida", () => {
  it("debe guardar con fotoNueva, sin ninguna ruta local, y subir los bytes después", async () => {
    const { telefono, servidor, app } = await preparar();
    const ruta = await prepararFoto(app, telefono, "alta");
    const id = idDeRuta(ruta);

    await expect(app.aves.crearAve({ codigo: "A-1", fotoUri: ruta })).resolves.toBe("ave-1");

    const guardado = servidor.peticiones[0];
    expect(guardado.cuerpo.fotoNueva).toBe(true);
    expect(JSON.stringify(guardado.cuerpo)).not.toContain("file:");
    expect(servidor.subidas).toHaveLength(1);
    expect(servidor.subidas[0]).toMatchObject({
      fotoId: id,
      aveId: "ave-1",
      evolucionIds: ["evo-1"],
      fotoAnterior: "",
      httpMethod: "PUT",
    });
    expect(servidor.subidas[0].url.startsWith(`${API}/api/v1/criaderos/cri-1/fotos/${id}?`)).toBe(
      true,
    );
    expect(servidor.subidas[0].headers).toMatchObject({
      "Content-Type": "image/jpeg",
      Authorization: guardado.token,
    });
    expect(servidor.subidas[0].bytes).toEqual(jpeg("alta"));
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(leerCola(telefono).entradas).toHaveLength(0);
  });

  it("debe no devolver el guardado con foto nueva hasta que la subida termine", async () => {
    const { telefono, servidor, app } = await preparar();
    const respuesta = diferida<void>();
    servidor.alSubir = async (s) => {
      await respuesta.promesa;
      return subidaCorrecta(s);
    };
    const ruta = await prepararFoto(app, telefono);
    const terminado = vi.fn();

    const guardado = app.aves.crearAve({ codigo: "A-1", fotoUri: ruta }).then(terminado);
    await reposar();
    expect(terminado).not.toHaveBeenCalled();

    respuesta.resolver();
    await guardado;
    expect(terminado).toHaveBeenCalledWith("ave-1");
  });

  it("debe propagar el error del guardado sin subir y conservar el borrador 30 días", async () => {
    const { telefono, servidor, app } = await preparar();
    servidor.al("POST", /\/aves$/, () => fallo(409, "UNIQUE_AVES_CODIGO"));
    const ruta = await prepararFoto(app, telefono);

    await expect(app.aves.crearAve({ codigo: "A-1", fotoUri: ruta })).rejects.toThrow(
      "UNIQUE constraint failed: aves.codigo",
    );
    await reposar();
    expect(servidor.subidas).toHaveLength(0);
    expect(telefono.archivos.has(ruta)).toBe(true);

    const nueva = await reabrirApp(telefono, servidor);
    await prepararFoto(nueva, telefono, "otra");

    // El guardado pudo llegar al servidor aunque la app viera un error.
    expect(telefono.archivos.has(ruta)).toBe(true);

    vi.setSystemTime(Date.now() + 31 * 24 * 60 * 60 * 1000);
    const despues = await reabrirApp(telefono, servidor);
    await entrar(despues); // la sesión de una hora ya caducó
    await prepararFoto(despues, telefono, "tercera");

    expect(telefono.archivos.has(ruta)).toBe(false);
    expect(servidor.subidas).toHaveLength(0);
  });

  it("debe editar sin cambiar la foto sin enviar fotoNueva ni subir nada", async () => {
    const { telefono, servidor, app } = await preparar();
    const descargada = rutas("ana", "cri-1").descarga("anterior");
    telefono.archivos.set(descargada, jpeg());
    servidor.al("PUT", /\/aves\/ave-1$/, () => ({
      ave: { id: "ave-1" },
      fotoActual: clave("anterior"),
    }));

    await app.aves.actualizarAve({ id: "ave-1", codigo: "A-1", fotoUri: descargada });
    await reposar();

    expect(servidor.peticiones[0].cuerpo).not.toHaveProperty("fotoNueva");
    expect(servidor.peticiones[0].cuerpo).not.toHaveProperty("fotoUri");
    expect(servidor.subidas).toHaveLength(0);
  });
});

describe("app fotos: modo V1 (sin EXPO_PUBLIC_DATA_SOURCE=api)", () => {
  it("debe copiar la foto como V1, sin reducir, sin cola y sin peticiones", async () => {
    const telefono = crearTelefono();
    const servidor = crearServidor();
    const app = await abrirApp(telefono, servidor, { modoApi: false });
    telefono.archivos.set("file:///cache/elegida.PNG", png());

    const ruta = await app.imagen.guardarFotoAve("file:///cache/elegida.PNG", " AV 1/x ");
    await reposar();

    expect(ruta.startsWith(`${DOCS}kikirikis/aves/AV_1_x/foto_${Date.now()}_`)).toBe(true);
    expect(ruta.endsWith(".png")).toBe(true);
    expect(telefono.archivos.get(ruta)).toEqual(png());
    expect(app.manipulador.manipulateAsync).not.toHaveBeenCalled();
    expect(archivosEn(telefono, "micriadero")).toHaveLength(0);
    expect(app.alerta).not.toHaveBeenCalled();
    expect(servidor.peticiones).toHaveLength(0);
    expect(servidor.subidas).toHaveLength(0);
    await expect(app.imagen.guardarFotoAve(null, "A-1")).resolves.toBeNull();
  });

  it("debe no tocar archivos ni pedir nada al iniciar o cerrar sesión", async () => {
    const telefono = crearTelefono();
    const servidor = crearServidor();
    const ajeno = rutas("ana", "cri-1").descarga("vieja");
    telefono.archivos.set(ajeno, jpeg());
    const app = await abrirApp(telefono, servidor, { modoApi: false });

    await entrar(app, "otra-cuenta");
    await app.sesion.cerrarSesion();
    await reposar();

    expect([...telefono.archivos.keys()]).toEqual([ajeno]);
    expect(servidor.peticiones).toHaveLength(0);
    expect(servidor.subidas).toHaveLength(0);
  });
});

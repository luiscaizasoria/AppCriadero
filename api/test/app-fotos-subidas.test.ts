import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  abrirApp,
  archivosEn,
  avanzar,
  clave,
  crearServidor,
  crearTelefono,
  diferida,
  entrar,
  idDeRuta,
  jpeg,
  leerCola,
  prepararFoto,
  reabrirApp,
  relojFalso,
  reposar,
  rutas,
  sinRed,
  subidaCorrecta,
  subidaFallida,
  type App,
  type Servidor,
  type Subida,
  type Telefono,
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

const propias = rutas("ana", "cri-1");

async function preparar() {
  const telefono = crearTelefono();
  const servidor = crearServidor();
  servidor.al("GET", /\/aves\?estado=ACTIVA$/, () => ({ aves: [] }));
  const app = await abrirApp(telefono, servidor);
  await entrar(app);
  return { telefono, servidor, app };
}

/** Alta de un ave con foto nueva; devuelve el fotoId. */
async function altaConFoto(app: App, telefono: Telefono, marca = "alta") {
  const ruta = await prepararFoto(app, telefono, marca);
  await app.aves.crearAve({ codigo: "A-1", fotoUri: ruta });
  await reposar();
  return idDeRuta(ruta);
}

/** Una lectura de aves es la que dispara el reintento en segundo plano. */
async function leer(app: App) {
  await app.aves.obtenerAves();
  await reposar();
}

const responderAve = (servidor: Servidor, fotoActual: string | null) =>
  servidor.al("PUT", /\/aves\/ave-1$/, () => ({ ave: { id: "ave-1" }, fotoActual }));

describe("app fotos: cola persistente", () => {
  it("debe sobrevivir a un reinicio y reintentar con los mismos bytes y fotoId", async () => {
    const { telefono, servidor, app } = await preparar();
    servidor.alSubir = sinRed;
    const id = await altaConFoto(app, telefono);

    expect(app.alerta).not.toHaveBeenCalled();
    expect(leerCola(telefono).entradas).toMatchObject([
      { fotoId: id, estado: "pendiente", aveId: "ave-1", intentos: 1 },
    ]);

    servidor.alSubir = (s) => subidaCorrecta(s);
    await reabrirApp(telefono, servidor);

    expect(servidor.subidas).toHaveLength(2);
    expect(servidor.subidas[1].url).toBe(servidor.subidas[0].url);
    expect(servidor.subidas[1].bytes).toEqual(servidor.subidas[0].bytes);
    expect(servidor.subidas[1].bytes).toEqual(jpeg("alta"));
    expect(leerCola(telefono)).toEqual({ entradas: [], subidas: [id] });
    expect(telefono.archivos.has(propias.descarga(id))).toBe(true);
  });

  it("debe no perder el archivo tras varios reinicios sin red", async () => {
    const { telefono, servidor, app } = await preparar();
    servidor.alSubir = sinRed;
    const id = await altaConFoto(app, telefono);

    await reabrirApp(telefono, servidor);
    await reabrirApp(telefono, servidor);
    await reabrirApp(telefono, servidor);

    expect(telefono.archivos.get(propias.propia(id))).toEqual(jpeg("alta"));
    expect(leerCola(telefono).entradas).toMatchObject([{ fotoId: id, estado: "pendiente" }]);
  });

  it("debe borrar el original ya subido solo en el siguiente arranque", async () => {
    const { telefono, servidor, app } = await preparar();
    const id = await altaConFoto(app, telefono);
    expect(telefono.archivos.has(propias.propia(id))).toBe(true);

    await reabrirApp(telefono, servidor);

    expect(telefono.archivos.has(propias.propia(id))).toBe(false);
    expect(telefono.archivos.has(propias.descarga(id))).toBe(true);
  });

  it("debe recuperar la cola del temporal si la app se cerró al reescribirla", async () => {
    const { telefono, servidor, app } = await preparar();
    servidor.alSubir = sinRed;
    const id = await altaConFoto(app, telefono);
    telefono.archivos.set(`${propias.cola}.tmp`, telefono.archivos.get(propias.cola)!);
    telefono.archivos.delete(propias.cola);

    servidor.alSubir = (s) => subidaCorrecta(s);
    await reabrirApp(telefono, servidor);

    expect(servidor.subidas.at(-1)).toMatchObject({ fotoId: id, aveId: "ave-1" });
  });

  it("debe conservar la cola tras dos cierres bruscos seguidos", async () => {
    const { telefono, servidor, app } = await preparar();
    servidor.alSubir = sinRed;
    const id = await altaConFoto(app, telefono);
    // Primer cierre: entre borrar la cola y renombrar el temporal.
    telefono.archivos.set(`${propias.cola}.tmp`, telefono.archivos.get(propias.cola)!);
    telefono.archivos.delete(propias.cola);

    // Segundo cierre: a media escritura de la siguiente cola.
    telefono.corte = true;
    await reabrirApp(telefono, servidor);
    telefono.corte = false;

    servidor.subidas.length = 0;
    servidor.alSubir = (s) => subidaCorrecta(s);
    await reabrirApp(telefono, servidor);

    expect(servidor.subidas).toMatchObject([{ fotoId: id, aveId: "ave-1" }]);
  });

  it("debe apartar una cola ilegible sin borrar ninguna foto", async () => {
    const { telefono, servidor, app } = await preparar();
    servidor.alSubir = sinRed;
    const id = await altaConFoto(app, telefono);
    telefono.archivos.set(propias.cola, Buffer.from("{roto"));

    await reabrirApp(telefono, servidor);

    expect(telefono.archivos.has(propias.propia(id))).toBe(true);
    expect(archivosEn(telefono, ".corrupta")).toHaveLength(1);
  });
});

describe("app fotos: reintentos", () => {
  it("debe esperar 30 s y luego 60 s entre reintentos de una lectura", async () => {
    const { telefono, servidor, app } = await preparar();
    servidor.alSubir = sinRed;
    await altaConFoto(app, telefono);

    await avanzar(29_000);
    await leer(app);
    expect(servidor.subidas).toHaveLength(1);

    await avanzar(2_000);
    await leer(app);
    expect(servidor.subidas).toHaveLength(2);

    await avanzar(59_000);
    await leer(app);
    expect(servidor.subidas).toHaveLength(2);

    await avanzar(2_000);
    await leer(app);
    expect(servidor.subidas).toHaveLength(3);
  });

  it("debe respetar Retry-After incluso al reabrir la app o volver a guardar", async () => {
    const { telefono, servidor, app } = await preparar();
    servidor.alSubir = () => subidaFallida(429, "FOTO_LIMITE_HORA", { "retry-after": "600" });
    const id = await altaConFoto(app, telefono);

    servidor.alSubir = (s) => subidaCorrecta(s);
    await avanzar(599_000);
    await leer(app);
    const nueva = await reabrirApp(telefono, servidor);
    responderAve(servidor, null);
    await nueva.aves.actualizarAve({ id: "ave-1", codigo: "A-1", fotoUri: null });
    await reposar();
    expect(servidor.subidas).toHaveLength(1);

    await avanzar(2_000);
    await leer(nueva);

    expect(servidor.subidas).toHaveLength(2);
    expect(servidor.subidas[1].fotoId).toBe(id);
  });

  it("debe subir en orden dos fotos de la misma ave encadenando fotoAnterior", async () => {
    const { telefono, servidor, app } = await preparar();
    servidor.alSubir = sinRed;
    const primera = await altaConFoto(app, telefono, "primera");
    responderAve(servidor, null);
    const ruta = await prepararFoto(app, telefono, "segunda");
    await app.aves.actualizarAve({ id: "ave-1", codigo: "A-1", fotoUri: ruta });
    await reposar();

    servidor.subidas.length = 0;
    servidor.alSubir = (s) => subidaCorrecta(s);
    await reabrirApp(telefono, servidor);

    expect(servidor.subidas.map((s) => [s.fotoId, s.fotoAnterior])).toEqual([
      [primera, ""],
      [idDeRuta(ruta), clave(primera)],
    ]);
    expect(leerCola(telefono).entradas).toHaveLength(0);
  });

  it("debe terminar de editar el ave sin esperar al resto de la cola", async () => {
    const { telefono, servidor, app } = await preparar();
    servidor.alSubir = sinRed;
    await altaConFoto(app, telefono, "primera");
    responderAve(servidor, null);
    const ruta = await prepararFoto(app, telefono, "segunda");
    await app.aves.actualizarAve({ id: "ave-1", codigo: "A-1", fotoUri: ruta });
    await reposar();

    // Reintento en segundo plano: la primera tarda y la segunda no responde.
    const primeraEnCurso = diferida<void>();
    servidor.subidas.length = 0;
    servidor.alSubir = async (s) => {
      if (servidor.subidas.length === 1) {
        await primeraEnCurso.promesa;
        return subidaCorrecta(s);
      }
      return new Promise<never>(() => undefined);
    };
    await avanzar(61_000);
    await leer(app);
    expect(servidor.subidas).toHaveLength(1);

    let guardado = false;
    void app.aves
      .actualizarAve({ id: "ave-1", codigo: "A-2", fotoUri: null })
      .then(() => {
        guardado = true;
      });
    await reposar();
    primeraEnCurso.resolver();
    await reposar();

    expect(servidor.subidas).toHaveLength(2);
    expect(guardado).toBe(true);
  });

  it("debe conservar la pendiente ante un 401 de la subida y subirla al volver a entrar", async () => {
    const { telefono, servidor, app } = await preparar();
    servidor.alSubir = () => subidaFallida(401, "INVALID_TOKEN");
    const id = await altaConFoto(app, telefono);

    expect(app.sesion.obtenerEstado().token).toBeNull();
    expect(telefono.archivos.has(propias.propia(id))).toBe(true);
    expect(leerCola(telefono).entradas).toMatchObject([{ fotoId: id, estado: "pendiente" }]);

    servidor.alSubir = (s) => subidaCorrecta(s);
    await avanzar(1_000);
    await entrar(app);

    expect(servidor.subidas).toHaveLength(2);
    expect(leerCola(telefono).entradas).toHaveLength(0);
  });
});

const TEXTO_LIMITE_HORA =
  "Solo se permiten 60 fotos por hora. Espera un poco para subir la siguiente tanda.";

/** El tope por hora con el texto del servidor, distinto del de respaldo. */
const MENSAJE_SERVIDOR =
  "Solo se permiten 120 fotos por hora. Espera un poco para subir la siguiente tanda.";

const topeHoraDelServidor = (headers: Record<string, string> = {}) => ({
  status: 429,
  body: { success: false, error: "FOTO_LIMITE_HORA", message: MENSAJE_SERVIDOR },
  headers,
});

const avisoDe = (texto: string) => ["Foto sin subir", `${texto} La foto sigue en este teléfono.`];

describe("app fotos: topes y rechazos", () => {
  it.each([
    [409, "FOTO_CUOTA_CRIADERO", "El criadero alcanzó su espacio máximo para fotos."],
    [429, "FOTO_LIMITE_HORA", TEXTO_LIMITE_HORA],
    [503, "FOTO_ALMACEN_LLENO", "El almacenamiento de fotos del servicio está lleno."],
    [503, "FOTO_LIMITE_MENSUAL", "El servicio alcanzó su límite de fotos de este mes."],
  ])("debe avisar una sola vez del tope %s %s y conservar la foto", async (status, codigo, texto) => {
    const { telefono, servidor, app } = await preparar();
    // El tope por hora va sin `message`: cubre el texto de respaldo de la app.
    servidor.alSubir = () =>
      codigo === "FOTO_LIMITE_HORA"
        ? { status, body: { success: false, error: codigo }, headers: {} }
        : subidaFallida(status, codigo);

    const id = await altaConFoto(app, telefono);

    expect(app.alerta.mock.calls).toEqual([avisoDe(texto)]);

    // Pasada la espera (y la sesión de 1 h), se vuelve a entrar y se reintenta.
    await avanzar(3_601_000);
    await entrar(app);
    await leer(app);

    expect(servidor.subidas.length).toBeGreaterThan(1);
    expect(app.alerta).toHaveBeenCalledTimes(1);
    expect(telefono.archivos.get(propias.propia(id))).toEqual(jpeg("alta"));
    expect(leerCola(telefono).entradas).toMatchObject([{ fotoId: id, estado: "pendiente" }]);
  });

  it("debe avisar del tope por hora con el mensaje del servidor", async () => {
    const { telefono, servidor, app } = await preparar();
    servidor.alSubir = () => topeHoraDelServidor();

    await altaConFoto(app, telefono);

    expect(app.alerta.mock.calls).toEqual([avisoDe(MENSAJE_SERVIDOR)]);
  });

  it("debe repetir el mensaje del servidor cuando una foto nueva espera detrás de la rechazada", async () => {
    const { telefono, servidor, app } = await preparar();
    servidor.alSubir = () => topeHoraDelServidor({ "retry-after": "600" });
    const primera = await altaConFoto(app, telefono, "primera");

    responderAve(servidor, null);
    const ruta = await prepararFoto(app, telefono, "segunda");
    await app.aves.actualizarAve({ id: "ave-1", codigo: "A-1", fotoUri: ruta });
    await reposar();

    // Sin otra subida (Retry-After): el segundo aviso solo puede salir de lo anotado en la cola.
    expect(servidor.subidas).toHaveLength(1);
    expect(leerCola(telefono).entradas).toMatchObject([
      { fotoId: primera, estado: "pendiente", motivo: "FOTO_LIMITE_HORA" },
      { fotoId: idDeRuta(ruta), estado: "pendiente", intentos: 0 },
    ]);
    expect(app.alerta.mock.calls).toEqual([avisoDe(MENSAJE_SERVIDOR), avisoDe(MENSAJE_SERVIDOR)]);
  });

  it("debe avisar de VALIDATION_ERROR, no reintentar y seguir mostrando la foto", async () => {
    const { telefono, servidor, app } = await preparar();
    servidor.alSubir = () => subidaFallida(400, "VALIDATION_ERROR");
    const id = await altaConFoto(app, telefono);

    await reabrirApp(telefono, servidor);
    servidor.al("GET", /\/aves\?estado=ACTIVA$/, () => ({
      aves: [{ id: "ave-1", fotoUri: null }],
    }));
    const otra = await reabrirApp(telefono, servidor);
    const [fila] = await otra.aves.obtenerAves();

    expect(app.alerta.mock.calls).toEqual([
      ["Foto sin subir", "El servidor no aceptó la foto. La foto sigue en este teléfono."],
    ]);
    expect(servidor.subidas).toHaveLength(1);
    expect(fila.foto_uri).toBe(propias.propia(id));
  });
});

/** Doble del servidor: vincula como PUT /fotos/:fotoId (idempotente por fotoId). */
function modeloServidor(servidor: Servidor) {
  const estado = {
    ave: "",
    evoluciones: new Map<string, string>(),
    confirmadas: new Set<string>(),
  };
  const aplicar = (s: Subida) => {
    if (!estado.confirmadas.has(s.fotoId)) {
      estado.confirmadas.add(s.fotoId);
      if (estado.ave === s.fotoAnterior) estado.ave = clave(s.fotoId);
      for (const id of s.evolucionIds) {
        if (estado.evoluciones.get(id) === s.fotoAnterior) {
          estado.evoluciones.set(id, clave(s.fotoId));
        }
      }
    }
    return subidaCorrecta(s);
  };
  let n = 1;
  servidor.al("POST", /\/aves$/, () => {
    estado.evoluciones.set("evo-1", "");
    return { ave: { id: "ave-1" }, fotoActual: null, evolucionId: "evo-1" };
  });
  servidor.al("POST", /\/aves\/ave-1\/evolucion$/, () => {
    n += 1;
    estado.evoluciones.set(`evo-${n}`, estado.ave);
    return { fotoActual: estado.ave || null, evolucionId: `evo-${n}` };
  });
  servidor.al("GET", /\/aves\/ave-1\/evolucion$/, () => ({
    evolucion: [...estado.evoluciones].map(([id, foto]) => ({ id, fotoUri: foto || null })),
  }));
  return { estado, aplicar };
}

describe("app fotos: evolución con una subida en curso", () => {
  it("debe esperar a la subida y no duplicar nada si la respuesta se pierde", async () => {
    const { telefono, servidor, app } = await preparar();
    const modelo = modeloServidor(servidor);
    const respuesta = diferida<void>();
    servidor.alSubir = async (s) => {
      modelo.aplicar(s);
      await respuesta.promesa;
      return sinRed();
    };
    const ruta = await prepararFoto(app, telefono, "alta");
    const alta = app.aves.crearAve({ codigo: "A-1", fotoUri: ruta });
    await reposar();

    const evolucion = app.evolucion.registrarEvolucionAve({ aveId: "ave-1", fotoUri: ruta });
    await reposar();
    expect(servidor.pedidas(/\/evolucion$/)).toHaveLength(0);

    servidor.alSubir = (s) => modelo.aplicar(s);
    respuesta.resolver();
    await Promise.all([alta, evolucion]);
    await reposar();

    const id = idDeRuta(ruta);
    expect(new Set(servidor.subidas.map((s) => s.fotoId))).toEqual(new Set([id]));
    expect([...modelo.estado.evoluciones.values()]).toEqual([clave(id), clave(id)]);
    expect(leerCola(telefono).entradas).toHaveLength(0);
  });

  it("debe incluir la evolución nueva en la pendiente que no llegó al servidor", async () => {
    const { telefono, servidor, app } = await preparar();
    const modelo = modeloServidor(servidor);
    servidor.alSubir = sinRed;
    const id = await altaConFoto(app, telefono);

    servidor.alSubir = (s) => modelo.aplicar(s);
    await app.evolucion.registrarEvolucionAve({ aveId: "ave-1", fotoUri: null });
    await reposar();

    expect(servidor.subidas.at(-1)).toMatchObject({
      fotoId: id,
      evolucionIds: ["evo-1", "evo-2"],
    });
    expect([...modelo.estado.evoluciones.values()]).toEqual([clave(id), clave(id)]);
    expect(servidor.subidas).toHaveLength(2);
  });

  it("debe reparar la evolución si el servidor confirmó la foto después de crearla", async () => {
    const { telefono, servidor, app } = await preparar();
    const modelo = modeloServidor(servidor);
    servidor.alSubir = sinRed;
    const id = await altaConFoto(app, telefono);
    const perdida = servidor.subidas[0];

    // La primera petición se confirma justo después de crear la evolución nueva.
    servidor.alSubir = (s) => {
      modelo.aplicar(perdida);
      return modelo.aplicar(s);
    };
    await app.evolucion.registrarEvolucionAve({ aveId: "ave-1", fotoUri: null });
    await reposar();

    const reparacion = servidor.subidas.at(-1)!;
    expect(reparacion.fotoId).not.toBe(id);
    expect(reparacion).toMatchObject({ evolucionIds: ["evo-2"], fotoAnterior: "" });
    expect(reparacion.bytes).toEqual(jpeg("alta"));
    expect(modelo.estado.ave).toBe(clave(id));
    expect(modelo.estado.evoluciones.get("evo-2")).toBe(clave(reparacion.fotoId));
    expect(leerCola(telefono).entradas).toHaveLength(0);
  });
});

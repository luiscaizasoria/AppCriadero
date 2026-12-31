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
  type App,
  type Servidor,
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
  const app = await abrirApp(telefono, servidor);
  await entrar(app);
  return { telefono, servidor, app };
}

function listaDeAves(servidor: Servidor, fotos: Array<string | null>) {
  servidor.al("GET", /\/aves\?estado=ACTIVA$/, () => ({
    aves: fotos.map((fotoUri, i) => ({ id: `ave-${i + 1}`, fotoUri })),
  }));
}

const fotosDe = async (app: App) =>
  ((await app.aves.obtenerAves()) as Array<{ foto_uri: string | null }>).map((a) => a.foto_uri);

const claves = (n: number) => Array.from({ length: n }, (_, i) => clave(`f${i}`));

/** Descargas que se resuelven a mano; devuelve el máximo simultáneo visto. */
function descargasManuales(servidor: Servidor) {
  const abiertas: Array<() => void> = [];
  const control = { abiertas, activas: 0, maximo: 0 };
  servidor.alDescargar = async () => {
    control.activas += 1;
    control.maximo = Math.max(control.maximo, control.activas);
    const d = diferida<void>();
    abiertas.push(() => d.resolver());
    await d.promesa;
    control.activas -= 1;
    return { status: 200 };
  };
  return control;
}

async function subidaPendiente(app: App, telefono: Telefono, servidor: Servidor) {
  servidor.alSubir = sinRed;
  const ruta = await prepararFoto(app, telefono, "pendiente");
  await app.aves.crearAve({ codigo: "A-1", fotoUri: ruta });
  await reposar();
  return idDeRuta(ruta);
}

describe("app fotos: lectura y caché", () => {
  it("debe usar el archivo local sin pedir enlaces ni descargar", async () => {
    const { telefono, servidor, app } = await preparar();
    telefono.archivos.set(propias.descarga("a"), jpeg());
    listaDeAves(servidor, [clave("a")]);

    expect(await fotosDe(app)).toEqual([propias.descarga("a")]);
    expect(servidor.enlaces()).toHaveLength(0);
    expect(servidor.descargas).toHaveLength(0);
  });

  it("debe descargar a un .part, renombrar y no volver a pedir la foto", async () => {
    const { telefono, servidor, app } = await preparar();
    listaDeAves(servidor, [clave("a")]);

    expect(await fotosDe(app)).toEqual([propias.descarga("a")]);
    expect(servidor.descargas[0].destino).toMatch(/descargas\/a\.jpg\.\d+\.part$/);
    expect(archivosEn(telefono, ".part")).toHaveLength(0);
    expect(await fotosDe(app)).toEqual([propias.descarga("a")]);
    expect(servidor.enlaces()).toHaveLength(1);
    expect(servidor.descargas).toHaveLength(1);
  });

  it("debe devolver null sin dejar restos si la descarga falla y reintentarla después", async () => {
    const { telefono, servidor, app } = await preparar();
    listaDeAves(servidor, [clave("a")]);
    servidor.alDescargar = async () => ({ status: 403 });

    expect(await fotosDe(app)).toEqual([null]);
    expect(archivosEn(telefono, "descargas/")).toHaveLength(0);

    servidor.alDescargar = async () => ({ status: 200 });
    expect(await fotosDe(app)).toEqual([propias.descarga("a")]);
  });

  it("debe pedir los enlaces en tandas de 20", async () => {
    const { servidor, app } = await preparar();
    listaDeAves(servidor, claves(45));

    const fotos = await fotosDe(app);

    expect(servidor.enlaces().map((t) => t.length)).toEqual([20, 20, 5]);
    expect(fotos.every(Boolean)).toBe(true);
  });

  it("debe descargar como máximo 4 a la vez y no duplicar una clave en curso", async () => {
    const { servidor, app } = await preparar();
    const control = descargasManuales(servidor);
    listaDeAves(servidor, [...claves(10), ...claves(3)]);

    const primera = fotosDe(app);
    await reposar();
    const segunda = fotosDe(app);
    await reposar();
    expect(control.abiertas).toHaveLength(4);

    for (let i = 0; i < 10; i += 1) {
      control.abiertas[i]();
      await reposar();
    }

    expect(await primera).toEqual(await segunda);
    expect((await primera).every(Boolean)).toBe(true);
    expect(control.maximo).toBe(4);
    expect(servidor.descargas).toHaveLength(10);
    expect(servidor.enlaces().flat()).toHaveLength(10);
  });

  it("debe esperar unos 8 segundos y devolver lo que haya; el resto al volver a entrar", async () => {
    const { servidor, app } = await preparar();
    const control = descargasManuales(servidor);
    listaDeAves(servidor, claves(3));
    const resultado = vi.fn();

    fotosDe(app).then(resultado);
    await reposar();
    control.abiertas[0]();
    await avanzar(7_999);
    expect(resultado).not.toHaveBeenCalled();
    await avanzar(1);

    expect(resultado).toHaveBeenCalledWith([propias.descarga("f0"), null, null]);

    control.abiertas[1]();
    control.abiertas[2]();
    await reposar();

    expect(await fotosDe(app)).toEqual(["f0", "f1", "f2"].map(propias.descarga));
    expect(servidor.enlaces()).toHaveLength(1);
  });

  it("debe cortar a los 8 segundos aunque los enlaces no respondan", async () => {
    const { servidor, app } = await preparar();
    listaDeAves(servidor, claves(1));
    servidor.al("POST", /\/fotos\/enlaces$/, () => new Promise(() => undefined));
    const resultado = vi.fn();

    fotosDe(app).then(resultado);
    await reposar();
    await avanzar(8_000);

    expect(resultado).toHaveBeenCalledWith([null]);
  });

  it("debe no romper ni esperar con CONFIGURATION_ERROR y no insistir en 5 minutos", async () => {
    const { servidor, app } = await preparar();
    listaDeAves(servidor, claves(25));
    servidor.al("POST", /\/fotos\/enlaces$/, () => fallo(500, "CONFIGURATION_ERROR"));

    expect(await fotosDe(app)).toEqual(Array(25).fill(null));
    expect(await fotosDe(app)).toEqual(Array(25).fill(null));
    expect(servidor.enlaces()).toHaveLength(1);
    expect(app.alerta).not.toHaveBeenCalled();

    await avanzar(5 * 60_000);
    await fotosDe(app);

    expect(servidor.enlaces()).toHaveLength(2);
  });

  it("debe tratar una ruta local antigua o una clave de otro criadero como sin foto", async () => {
    const { telefono, servidor, app } = await preparar();
    const antigua = "file:///doc/kikirikis/aves/A-1/foto_1.jpg";
    telefono.archivos.set(antigua, jpeg());
    listaDeAves(servidor, [antigua, clave("a", "cri-2"), null]);

    expect(await fotosDe(app)).toEqual([null, null, null]);
    expect(servidor.enlaces()).toHaveLength(0);
    expect(telefono.archivos.has(antigua)).toBe(true);
  });

  it("debe no descargar fotos para el selector de padres", async () => {
    const { servidor, app } = await preparar();
    servidor.al("GET", /candidatas-padres/, () => ({ aves: [{ id: "p", fotoUri: clave("a") }] }));

    const [fila] = await app.aves.obtenerAvesActivasParaPadres();

    expect(fila.foto_uri).toBeNull();
    expect(servidor.enlaces()).toHaveLength(0);
  });

  it("debe mostrar la foto pendiente, salvo que otro dispositivo la haya cambiado", async () => {
    const { telefono, servidor, app } = await preparar();
    listaDeAves(servidor, [null]);
    const id = await subidaPendiente(app, telefono, servidor);

    expect(await fotosDe(app)).toEqual([propias.propia(id)]);

    listaDeAves(servidor, [clave("de-otro")]);
    expect(await fotosDe(app)).toEqual([propias.descarga("de-otro")]);
  });
});

describe("app fotos: lecturas de los demás repositorios", () => {
  it("debe traducir las aves históricas de una jaula y las compras de un cliente", async () => {
    const { telefono, servidor, app } = await preparar();
    telefono.archivos.set(propias.descarga("a"), jpeg());
    servidor.al("GET", /\/aves-historicas$/, () => ({
      aves: [{ id: "ave-1", fotoUri: clave("a") }],
    }));
    servidor.al("GET", /\/compras$/, () => ({
      compras: [{ aveId: "ave-1", aveFotoUri: clave("a") }],
    }));

    const [historica] = await app.jaulas.obtenerAvesHistoricasJaula("j1");
    const [compra] = await app.clientes.obtenerComprasCliente("099");

    expect(historica.foto_uri).toBe(propias.descarga("a"));
    expect(compra.ave_foto_uri).toBe(propias.descarga("a"));
  });

  it("debe descargar en genealogía solo las fotos de los nodos devueltos", async () => {
    const { servidor, app } = await preparar();
    servidor.al("GET", /\/aves\?estado=/, (p) => ({
      aves: p.ruta.endsWith("ACTIVA")
        ? [
            { id: "hijo", codigo: "H", padreId: "padre", fotoUri: clave("hijo") },
            { id: "padre", codigo: "P", fotoUri: clave("padre") },
            { id: "ajena", codigo: "Z", fotoUri: clave("ajena") },
          ]
        : [],
    }));

    const arbol = await app.genealogia.obtenerGenealogiaAve("hijo");

    expect(arbol.ave.foto_uri).toBe(propias.descarga("hijo"));
    expect(JSON.stringify(arbol)).toContain(propias.descarga("padre"));
    expect(JSON.stringify(arbol)).not.toContain("criaderos/");
    expect(servidor.enlaces().flat().sort()).toEqual([clave("hijo"), clave("padre")]);
  });

  it("debe comparar claves en el ciclo de vida aunque ninguna foto se descargue", async () => {
    const { servidor, app } = await preparar();
    servidor.al("GET", /\/aves\/ave-1$/, () => ({ ave: { id: "ave-1", fotoUri: clave("c") } }));
    servidor.al("GET", /\/(historial|salud|huevos|bajas)$/, () => ({
      historial: [],
      huevos: [],
      bajas: [],
    }));
    servidor.al("GET", /\/evolucion$/, () => ({
      evolucion: [
        { id: "e1", fecha: "2026-01-01", observacion: "Registro inicial", fotoUri: clave("a") },
        { id: "e2", fecha: "2026-02-01", observacion: "", fotoUri: clave("b") },
        { id: "e3", fecha: "2026-03-01", observacion: "", fotoUri: clave("b") },
      ],
    }));
    servidor.al("POST", /\/fotos\/enlaces$/, () => fallo(500, "CONFIGURATION_ERROR"));

    const eventos = await app.cicloVida.obtenerCicloVidaAve("ave-1");
    const evento = (id: string) => eventos.find((e: any) => e.id === `evolucion-${id}`);

    expect(evento("e2").detalle).toBe("Fotografía actualizada.");
    expect(evento("e3").detalle).toBe("Se actualizó la evolución del ave.");
    expect(evento("e2").fotoUri).toBeNull();
    // La foto inicial también se pide: el «Registro inicial» con foto se muestra.
    expect(evento("e1").titulo).toBe("Registro inicial");
    expect(servidor.enlaces().flat().sort()).toEqual([clave("a"), clave("b")]);
  });
});

describe("app fotos: cuentas y sesión", () => {
  async function conDescargaYPendiente() {
    const contexto = await preparar();
    const { telefono, servidor, app } = contexto;
    listaDeAves(servidor, [null, clave("vista")]);
    const pendiente = await subidaPendiente(app, telefono, servidor);
    await fotosDe(app);
    expect(telefono.archivos.has(propias.descarga("vista"))).toBe(true);
    return { ...contexto, pendiente };
  }

  it("debe borrar las descargas y conservar las pendientes al cerrar sesión", async () => {
    const { telefono, app, pendiente } = await conDescargaYPendiente();

    await app.sesion.cerrarSesion();
    await reposar();

    expect(archivosEn(telefono, "descargas/")).toHaveLength(0);
    expect(telefono.archivos.get(propias.propia(pendiente))).toEqual(jpeg("pendiente"));
    expect(leerCola(telefono).entradas).toMatchObject([{ fotoId: pendiente, estado: "pendiente" }]);
  });

  it("debe borrar al cerrar sesión los originales que ya estaban subidos", async () => {
    const { telefono, app } = await preparar();
    const ruta = await prepararFoto(app, telefono);
    await app.aves.crearAve({ codigo: "A-1", fotoUri: ruta });

    await app.sesion.cerrarSesion();
    await reposar();

    expect(archivosEn(telefono, "micriadero/fotos/").filter((r) => r.endsWith(".jpg"))).toEqual([]);
  });

  it("debe no guardar una descarga que termina después de cerrar sesión", async () => {
    const { telefono, servidor, app } = await preparar();
    const control = descargasManuales(servidor);
    listaDeAves(servidor, claves(1));
    const lectura = fotosDe(app);
    await reposar();

    await app.sesion.cerrarSesion();
    control.abiertas[0]();

    expect(await lectura).toEqual([null]);
    expect(archivosEn(telefono, "descargas/")).toHaveLength(0);
  });

  it("debe no dejar descargas si una subida termina después de cerrar sesión", async () => {
    const { telefono, servidor, app } = await preparar();
    const respuesta = diferida<void>();
    servidor.alSubir = async (s) => {
      await respuesta.promesa;
      return subidaCorrecta(s);
    };
    const ruta = await prepararFoto(app, telefono);
    const guardado = app.aves.crearAve({ codigo: "A-1", fotoUri: ruta });
    await reposar();

    await app.sesion.cerrarSesion();
    respuesta.resolver();
    await guardado;
    await reposar();

    expect(archivosEn(telefono, "descargas/")).toEqual([]);
  });

  it("debe no borrar nada cuando la sesión expira por el temporizador", async () => {
    const { telefono, app } = await conDescargaYPendiente();
    const antes = archivosEn(telefono, "micriadero");

    await avanzar(3_600_000);

    expect(app.sesion.obtenerEstado().token).toBeNull();
    expect(archivosEn(telefono, "micriadero")).toEqual(antes);
  });

  it("debe no borrar nada cuando la sesión expira por un 401", async () => {
    const { telefono, servidor, app } = await conDescargaYPendiente();
    const antes = archivosEn(telefono, "micriadero");
    servidor.al("GET", /\/aves\?estado=ACTIVA$/, () => fallo(401, "INVALID_TOKEN"));

    await expect(app.aves.obtenerAves()).rejects.toMatchObject({ status: 401 });
    await reposar();

    expect(app.sesion.obtenerEstado().token).toBeNull();
    expect(archivosEn(telefono, "micriadero")).toEqual(antes);
  });

  it("debe separar por cuenta: otra no ve ni sube las fotos, y la dueña las recupera", async () => {
    const { telefono, servidor, app, pendiente } = await conDescargaYPendiente();
    await app.sesion.cerrarSesion();
    servidor.subidas.length = 0;
    servidor.descargas.length = 0;
    servidor.alSubir = (s) => subidaCorrecta(s);

    await entrar(app, "beto");
    listaDeAves(servidor, [null, clave("vista")]);
    const deBeto = await fotosDe(app);
    await reposar();

    expect(deBeto).toEqual([null, rutas("beto", "cri-1").descarga("vista")]);
    expect(servidor.descargas).toHaveLength(1);
    expect(servidor.subidas).toHaveLength(0);
    expect(telefono.archivos.has(propias.propia(pendiente))).toBe(true);

    await app.sesion.cerrarSesion();
    await entrar(app, "ana");

    expect(servidor.subidas.map((s) => s.fotoId)).toEqual([pendiente]);
  });

  it("debe no subir la pendiente de un criadero mientras se usa otro", async () => {
    const { servidor, app, pendiente } = await conDescargaYPendiente();
    servidor.subidas.length = 0;
    servidor.alSubir = (s) => subidaCorrecta(s);

    await app.sesion.guardarCriadero("cri-2");
    await reposar();
    listaDeAves(servidor, [null]);
    expect(await fotosDe(app)).toEqual([null]);
    expect(servidor.subidas).toHaveLength(0);

    await app.sesion.guardarCriadero("cri-1");
    await reposar();
    expect(servidor.subidas.map((s) => s.fotoId)).toEqual([pendiente]);
  });
});

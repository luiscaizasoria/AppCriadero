import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  abrirApp,
  clave,
  crearServidor,
  crearTelefono,
  entrar,
  idDeRuta,
  prepararFoto,
  relojFalso,
  reposar,
  rutas,
  sinRed,
} from "./helpers/app-fotos";

/* La foto del alta («Registro inicial») en la línea de tiempo del ave (solo modo API). */

beforeEach(() => {
  relojFalso();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const propias = rutas("ana", "cri-1");

type Datos = { ave?: object; historial?: object[]; evolucion: object[] };

async function preparar({ ave = {}, historial = [], evolucion }: Datos) {
  const telefono = crearTelefono();
  const servidor = crearServidor();
  servidor.al("GET", /\/aves\/ave-1$/, () => ({ ave: { id: "ave-1", ...ave } }));
  servidor.al("GET", /\/historial$/, () => ({ historial }));
  servidor.al("GET", /\/(salud|huevos|bajas)$/, () => ({ historial: [], huevos: [], bajas: [] }));
  servidor.al("GET", /\/evolucion$/, () => ({ evolucion }));
  const app = await abrirApp(telefono, servidor);
  await entrar(app);
  return { telefono, servidor, app };
}

/** Eventos de más antiguo a más nuevo (la pantalla los recibe al revés). */
async function cronologia(datos: Datos) {
  const { app } = await preparar(datos);
  return [...(await app.cicloVida.obtenerCicloVidaAve("ave-1"))].reverse() as any[];
}

const inicial = (extra: object = {}) => ({
  id: "e1",
  fecha: "2026-01-01T10:00:00.000Z",
  observacion: "Registro inicial",
  pesoGramos: 100,
  fotoUri: clave("a"),
  ...extra,
});

describe("app: foto inicial en el ciclo de vida", () => {
  it("debe mostrar el «Registro inicial» con foto como primer evento de evolución", async () => {
    const eventos = await cronologia({
      evolucion: [
        { id: "e2", fecha: "2026-02-01T10:00:00.000Z", observacion: "Creció", fotoUri: clave("b") },
        inicial(),
      ],
    });
    const evoluciones = eventos.filter((e) => e.tipo === "EVOLUCION");

    expect(evoluciones.map((e) => e.id)).toEqual(["evolucion-e1", "evolucion-e2"]);
    expect(evoluciones[0]).toMatchObject({
      titulo: "Registro inicial",
      detalle: "Foto inicial del ave.",
      fecha: "2026-01-01T10:00:00.000Z",
      fotoUri: propias.descarga("a"),
    });
  });

  it.each([[null], [""]])("debe no mostrar el «Registro inicial» sin foto (%j)", async (fotoUri) => {
    expect(await cronologia({ evolucion: [inicial({ fotoUri })] })).toEqual([]);
  });

  it("debe seguir comparando con el registro inicial aunque no tenga foto", async () => {
    const eventos = await cronologia({
      evolucion: [
        inicial({ fotoUri: null }),
        { id: "e2", fecha: "2026-02-01T10:00:00.000Z", pesoGramos: 150, fotoUri: clave("b") },
      ],
    });

    expect(eventos.map((e) => e.id)).toEqual(["evolucion-e2"]);
    expect(eventos[0].detalle).toBe("Peso: 100 g → 150 g\nFotografía actualizada.");
  });

  it("debe ordenar varias evoluciones y anunciar «Fotografía actualizada» solo si cambió", async () => {
    const eventos = await cronologia({
      evolucion: [
        { id: "e3", fecha: "2026-03-01T10:00:00.000Z", pesoGramos: 200, fotoUri: clave("b") },
        inicial(),
        { id: "e2", fecha: "2026-02-01T10:00:00.000Z", pesoGramos: 150, fotoUri: clave("a") },
      ],
    });

    expect(eventos.map((e) => e.id)).toEqual(["evolucion-e1", "evolucion-e2", "evolucion-e3"]);
    expect(eventos[1].detalle).toBe("Peso: 100 g → 150 g");
    expect(eventos[2].detalle).toBe("Peso: 150 g → 200 g\nFotografía actualizada.");
  });

  it("debe ordenar nacimiento, alta, foto inicial y evolución cuando comparten fecha", async () => {
    const fecha = "2026-01-01T00:00:00";
    const eventos = await cronologia({
      ave: { origen: "NACIDA_CRIADERO", fechaNacimiento: "2026-01-01" },
      historial: [{ id: "h1", tipoEvento: "ALTA", fecha, detalle: "Ave registrada." }],
      evolucion: [{ id: "e2", fecha, observacion: "", fotoUri: clave("b") }, inicial({ fecha })],
    });

    expect(eventos.map((e) => e.id)).toEqual([
      "nacimiento-ave-1",
      "hist-h1",
      "evolucion-e1",
      "evolucion-e2",
    ]);
  });

  it("debe mostrar la foto inicial que aún está pendiente de subir", async () => {
    const { telefono, servidor, app } = await preparar({
      evolucion: [inicial({ id: "evo-1", fotoUri: null })],
    });
    servidor.alSubir = sinRed;
    const ruta = await prepararFoto(app, telefono, "alta");
    await app.aves.crearAve({ codigo: "A-1", fotoUri: ruta });
    await reposar();

    const eventos = await app.cicloVida.obtenerCicloVidaAve("ave-1");

    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toMatchObject({
      id: "evolucion-evo-1",
      titulo: "Registro inicial",
      fotoUri: propias.propia(idDeRuta(ruta)),
    });
  });
});

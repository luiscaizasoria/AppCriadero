import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buscar, cargarModulo, porDefecto } from "./helpers/app-harness";
import {
  abrirApp,
  avanzar,
  crearServidor,
  crearTelefono,
  entrar,
  idDeRuta,
  leerCola,
  prepararFoto,
  relojFalso,
  reposar,
  rutas,
  sinRed,
  subidaCorrecta,
  subidaFallida,
  token,
} from "./helpers/app-fotos";

/*
 * Eliminar cuenta: solo un 401 ACCOUNT_DELETED autoriza a borrar los datos locales.
 * Un 401 por token vencido o inválido debe conservar la cola de fotos sin subir.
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

const error401 = (code?: string) => Object.assign(new Error(code ?? "x"), { status: 401, code });

async function cargarLogica() {
  const h = await cargarModulo("services/cuenta/limpiezaCuenta.js", {
    reales: /(introduccionLogica|cuentaEliminada)$/,
  });
  return h.exports.debeLimpiarPorError as (err: unknown, sub: unknown) => boolean;
}

describe("app: debeLimpiarPorError", () => {
  it("debe autorizar la limpieza solo con 401 ACCOUNT_DELETED y cuenta conocida", async () => {
    const decidir = await cargarLogica();
    expect(decidir(error401("ACCOUNT_DELETED"), "ana")).toBe(true);
  });

  it.each([
    ["UNAUTHORIZED", error401("UNAUTHORIZED"), "ana"],
    ["INVALID_TOKEN", error401("INVALID_TOKEN"), "ana"],
    ["401 sin code", error401(undefined), "ana"],
    ["403 ACCOUNT_DELETED", Object.assign(new Error("x"), { status: 403, code: "ACCOUNT_DELETED" }), "ana"],
    ["403", Object.assign(new Error("x"), { status: 403, code: "FORBIDDEN" }), "ana"],
    ["NETWORK_ERROR", Object.assign(new Error("x"), { code: "NETWORK_ERROR" }), "ana"],
    ["sub vacío", error401("ACCOUNT_DELETED"), ""],
    ["sub con espacios", error401("ACCOUNT_DELETED"), "  "],
    ["sub null", error401("ACCOUNT_DELETED"), null],
    ["error nulo", null, "ana"],
  ])("debe no limpiar con %s", async (_n, err, sub) => {
    const decidir = await cargarLogica();
    expect(decidir(err, sub)).toBe(false);
  });
});

describe("app: eliminar cuenta con token vencido y fotos pendientes", () => {
  it("debe conservar la cola y el original ante 401 INVALID_TOKEN y reanudar la subida al volver a entrar", async () => {
    const decidir = await cargarLogica();
    const telefono = crearTelefono();
    const servidor = crearServidor();
    servidor.al("GET", /\/aves\?estado=ACTIVA$/, () => ({ aves: [] }));
    const app = await abrirApp(telefono, servidor);
    await entrar(app);
    const propias = rutas("ana", "cri-1");

    // Foto sin conexión: queda en cola.
    servidor.alSubir = sinRed;
    const ruta = await prepararFoto(app, telefono, "alta");
    await app.aves.crearAve({ codigo: "A-1", fotoUri: ruta });
    await reposar();
    const id = idDeRuta(ruta);
    expect(leerCola(telefono).entradas).toMatchObject([{ fotoId: id, estado: "pendiente" }]);

    // Vuelve la red, pero el token venció: la subida da 401.
    servidor.alSubir = () => subidaFallida(401, "INVALID_TOKEN");
    await avanzar(1_000);
    await app.aves.obtenerAves().catch(() => undefined);
    await reposar();

    expect(leerCola(telefono).entradas).toMatchObject([{ fotoId: id, estado: "pendiente" }]);
    expect(telefono.archivos.has(propias.propia(id))).toBe(true);

    // El borrado de cuenta falla con el mismo 401 y la decisión es no limpiar.
    const sub = "ana";
    expect(decidir(error401("INVALID_TOKEN"), sub)).toBe(false);
    expect(telefono.archivos.has(propias.cola)).toBe(true);

    // Con ACCOUNT_DELETED sí se limpia.
    expect(decidir(error401("ACCOUNT_DELETED"), sub)).toBe(true);

    // Se entra de nuevo con la misma cuenta y la subida termina.
    servidor.alSubir = (s) => subidaCorrecta(s);
    await avanzar(1_000);
    await entrar(app);
    await avanzar(1_000);

    expect(leerCola(telefono).entradas).toHaveLength(0);
    expect(servidor.subidas.at(-1)).toMatchObject({ fotoId: id });
    expect(token("ana")).toContain(".");
  });
});

describe("app: pantalla EliminarCuentaScreen y el 401", () => {
  async function montar(errorEliminar: unknown) {
    const alerta = vi.fn();
    const deleteAsync = vi.fn(async () => undefined);
    const deleteItemAsync = vi.fn(async () => undefined);
    const cerrarSesion = vi.fn(async () => undefined);
    const eliminarCuenta = vi.fn(async () => {
      throw errorEliminar;
    });
    const jwt = token("ana");

    const h = await cargarModulo("screens/acceso/EliminarCuentaScreen.js", {
      reales: /(limpiezaCuenta|introduccionLogica|cuentaEliminada)$/,
      dobles: () => ({
        "react-native": {
          Text: "Text",
          ScrollView: "ScrollView",
          StyleSheet: { create: (e: unknown) => e },
          BackHandler: { addEventListener: vi.fn(() => ({ remove: vi.fn() })) },
          Alert: { alert: alerta },
        },
        "../../api/cuentaApi": { eliminarCuenta },
        "../../api/sesion": {
          obtenerEstado: () => ({ criaderoId: "cri-1" }),
          obtenerToken: async () => jwt,
          cerrarSesion,
        },
        "../../api/googleReautenticacion": {
          obtenerIdTokenGoogle: async () => null,
          cerrarSesionGoogle: async () => undefined,
        },
        "../../components/useGuardaEnvio": porDefecto(() => (f: unknown) => f),
        "../../components/useValidacion": porDefecto(() => ({
          fallar: vi.fn(),
          limpiarTodo: vi.fn(),
          props: () => ({}),
        })),
        "./componentesAcceso": { CampoContrasena: "CampoContrasena", MensajeError: "MensajeError" },
        "expo-file-system/legacy": { documentDirectory: "file:///doc/", deleteAsync },
        "expo-secure-store": { deleteItemAsync },
      }),
    });

    const navigation = { addListener: vi.fn(() => vi.fn()) };
    const { arbol } = h.render(h.exports.default, { navigation }, ["ELIMINAR", "clave"]);
    buscar(arbol, "eliminar-cuenta-confirmar")?.props.onPress();
    const botones = (alerta.mock.calls[0] as any)[2] as Array<{ text: string; onPress?: () => Promise<void> }>;
    await botones.find((b) => b.text === "Eliminar")!.onPress!();
    await reposar();
    return { deleteAsync, deleteItemAsync, eliminarCuenta, alerta };
  }

  it("debe no borrar nada local ante 401 INVALID_TOKEN", async () => {
    const { deleteAsync, deleteItemAsync, eliminarCuenta } = await montar(error401("INVALID_TOKEN"));
    expect(eliminarCuenta).toHaveBeenCalledTimes(1);
    expect(deleteAsync).not.toHaveBeenCalled();
    expect(deleteItemAsync).not.toHaveBeenCalled();
  });

  it("debe borrar la carpeta de fotos de la cuenta ante 401 ACCOUNT_DELETED", async () => {
    const { deleteAsync } = await montar(error401("ACCOUNT_DELETED"));
    expect(deleteAsync).toHaveBeenCalledTimes(1);
    expect((deleteAsync.mock.calls[0] as any)[0]).toBe("file:///doc/micriadero/fotos/ana/");
  });
});

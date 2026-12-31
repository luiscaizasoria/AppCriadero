import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cargarModulo } from "./helpers/app-harness";

/* Errores del inicio con Google: código visible, sin mensajes internos, tokens ni correos. */

const CLIENTE = "cliente-de-prueba.apps.example.test";
const TOKEN_FALSO = "eyJhbGciOi.FALSO.firma";
const CORREO_FALSO = "persona@ejemplo.test";
const STATUS = {
  SIGN_IN_CANCELLED: "12501",
  IN_PROGRESS: "ASYNC_OP_IN_PROGRESS",
  PLAY_SERVICES_NOT_AVAILABLE: "PLAY_SERVICES_NOT_AVAILABLE",
  SIGN_IN_REQUIRED: "4",
};

beforeEach(() => {
  vi.stubGlobal("__DEV__", false);
  vi.stubEnv("EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID", CLIENTE);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const errorNativo = (code: unknown) =>
  Object.assign(new Error(`fallo ${TOKEN_FALSO} de ${CORREO_FALSO}`), { code });

async function cargarGoogle(modulo: "googleAuth" | "googleReautenticacion", conLibreria = true) {
  const GoogleSignin = {
    configure: vi.fn(),
    hasPlayServices: vi.fn(async () => true),
    signIn: vi.fn(async (): Promise<any> => ({ type: "success", data: { idToken: TOKEN_FALSO } })),
    signOut: vi.fn(async () => null),
  };
  const loginConGoogle = vi.fn(async (_t: string) => undefined);
  const h = await cargarModulo(`api/${modulo}.js`, {
    reales: /\/(googleErrores|googleAuth)$/,
    dobles: () => ({
      "./accesoApi": { loginConGoogle },
      ...(conLibreria
        ? { "@react-native-google-signin/google-signin": { GoogleSignin, statusCodes: STATUS } }
        : {}),
    }),
  });
  return { G: h.exports, GoogleSignin, loginConGoogle };
}

const capturar = (promesa: Promise<unknown>): Promise<any> =>
  promesa.then(
    () => {
      throw new Error("Debía fallar");
    },
    (e) => e,
  );

function comprobarSinDatos(texto: string) {
  for (const privado of [TOKEN_FALSO, "FALSO", CORREO_FALSO, "persona", CLIENTE]) {
    expect(texto).not.toContain(privado);
  }
}

describe("app: describirErrorGoogle", () => {
  const cargar = async () => (await cargarModulo("api/googleErrores.js")).exports;

  it.each([
    ["10", "DEVELOPER_ERROR (10)"],
    [10, "DEVELOPER_ERROR (10)"],
    ["DEVELOPER_ERROR", "DEVELOPER_ERROR (10)"],
    ["7", "NETWORK_ERROR (7)"],
    ["12500", "SIGN_IN_FAILED (12500)"],
    ["8", "INTERNAL_ERROR (8)"],
    ["16", "CANCELED (16)"],
    ["4", "SIGN_IN_REQUIRED (4)"],
    ["5", "INVALID_ACCOUNT (5)"],
    ["13", "ERROR (13)"],
    ["14", "INTERRUPTED (14)"],
    ["15", "TIMEOUT (15)"],
    ["17", "API_NOT_CONNECTED (17)"],
    ["12502", "SIGN_IN_CURRENTLY_IN_PROGRESS (12502)"],
    ["PLAY_SERVICES_NOT_AVAILABLE", "PLAY_SERVICES_NOT_AVAILABLE"],
    ["SIN_ID_TOKEN", "SIN_ID_TOKEN"],
  ])("debe mostrar el código de %j como «%s»", async (code, detalle) => {
    const r = (await cargar()).describirErrorGoogle(errorNativo(code), STATUS);
    expect(r.cancelado).toBe(false);
    expect(r.codigo).toBe(detalle.split(" ")[0]);
    expect(r.mensaje.endsWith(`Código: ${detalle}`)).toBe(true);
    comprobarSinDatos(r.mensaje);
  });

  it("debe sanear y acortar un código desconocido", async () => {
    const G = await cargar();
    const r = G.describirErrorGoogle(errorNativo("RARO <b>1</b>\n"), STATUS);
    expect(r).toMatchObject({ cancelado: false, codigo: "RAROb1b" });
    expect(r.mensaje).toMatch(/Código: RAROb1b$/);
    expect(G.describirErrorGoogle({ code: "x".repeat(200) }).codigo).toHaveLength(40);
  });

  it.each([[undefined], [null], [new Error(TOKEN_FALSO)], [{ code: "" }], [{ code: "@@" }]])(
    "debe usar DESCONOCIDO sin código aprovechable (%s)",
    async (err) => {
      const r = (await cargar()).describirErrorGoogle(err, undefined);
      expect(r.cancelado).toBe(false);
      expect(r.mensaje).toMatch(/Código: DESCONOCIDO$/);
      comprobarSinDatos(r.mensaje);
    },
  );

  it.each(["12501", "SIGN_IN_CANCELLED", "ASYNC_OP_IN_PROGRESS"])(
    "debe tratar %s como cancelación silenciosa",
    async (code) => {
      expect((await cargar()).describirErrorGoogle({ code }, STATUS)).toEqual({
        cancelado: true,
        codigo: "SIGN_IN_CANCELLED",
        mensaje: "",
      });
    },
  );
});

describe.each([
  ["googleAuth", "iniciarSesionConGoogle", false],
  ["googleReautenticacion", "obtenerIdTokenGoogle", null],
] as const)("app: %s", (modulo, funcion, cancelado) => {
  it("debe mostrar DEVELOPER_ERROR (10) sin el mensaje interno de la librería", async () => {
    const { G, GoogleSignin, loginConGoogle } = await cargarGoogle(modulo);
    GoogleSignin.signIn.mockRejectedValue(errorNativo("10"));

    const err = await capturar(G[funcion]());

    expect(err).toMatchObject({
      name: "GoogleNoDisponibleError",
      code: "GOOGLE_NO_DISPONIBLE",
      codigoGoogle: "DEVELOPER_ERROR",
    });
    expect(err.message).toContain("DEVELOPER_ERROR (10)");
    comprobarSinDatos(err.message);
    expect(loginConGoogle).not.toHaveBeenCalled();
  });

  it("debe informar si faltan los Servicios de Google Play", async () => {
    const { G, GoogleSignin } = await cargarGoogle(modulo);
    GoogleSignin.hasPlayServices.mockRejectedValue(errorNativo("PLAY_SERVICES_NOT_AVAILABLE"));
    const err = await capturar(G[funcion]());
    expect(err.message).toContain("PLAY_SERVICES_NOT_AVAILABLE");
    comprobarSinDatos(err.message);
  });

  it("debe callar al cancelar, por respuesta o por error", async () => {
    const { G, GoogleSignin, loginConGoogle } = await cargarGoogle(modulo);
    GoogleSignin.signIn.mockResolvedValueOnce({ type: "cancelled", data: null });
    expect(await G[funcion]()).toBe(cancelado);
    GoogleSignin.signIn.mockRejectedValueOnce(errorNativo("12501"));
    expect(await G[funcion]()).toBe(cancelado);
    expect(loginConGoogle).not.toHaveBeenCalled();
  });

  it("debe responder SIN_ID_TOKEN si Google no entrega el token", async () => {
    const { G, GoogleSignin, loginConGoogle } = await cargarGoogle(modulo);
    GoogleSignin.signIn.mockResolvedValue({ type: "success", data: { idToken: null } });
    const err = await capturar(G[funcion]());
    expect(err.codigoGoogle).toBe("SIN_ID_TOKEN");
    expect(err.message).toMatch(/Código: SIN_ID_TOKEN$/);
    expect(loginConGoogle).not.toHaveBeenCalled();
  });

  it("debe avisar que no está disponible sin librería o sin cliente web", async () => {
    const sinLibreria = await cargarGoogle(modulo, false);
    expect((await capturar(sinLibreria.G[funcion]())).code).toBe("GOOGLE_NO_DISPONIBLE");

    vi.stubEnv("EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID", " ");
    const { G, GoogleSignin } = await cargarGoogle(modulo);
    expect((await capturar(G[funcion]())).code).toBe("GOOGLE_NO_DISPONIBLE");
    expect(GoogleSignin.signIn).not.toHaveBeenCalled();
  });
});

describe("app: resultado del inicio con Google", () => {
  it("debe configurar el cliente web y enviar el token al servidor", async () => {
    const { G, GoogleSignin, loginConGoogle } = await cargarGoogle("googleAuth");
    expect(await G.iniciarSesionConGoogle()).toBe(true);
    expect(GoogleSignin.configure).toHaveBeenCalledWith({ webClientId: CLIENTE });
    expect(loginConGoogle).toHaveBeenCalledWith(TOKEN_FALSO);
  });

  it("debe devolver el token en la reautenticación sin iniciar sesión", async () => {
    const { G, loginConGoogle } = await cargarGoogle("googleReautenticacion");
    expect(await G.obtenerIdTokenGoogle()).toBe(TOKEN_FALSO);
    expect(loginConGoogle).not.toHaveBeenCalled();
  });

  it.each([
    "INVALID_GOOGLE_TOKEN",
    "GOOGLE_EMAIL_NOT_VERIFIED",
    "GOOGLE_NOT_CONFIGURED",
    "GOOGLE_UNAVAILABLE",
    "GOOGLE_ACCOUNT_CONFLICT",
  ])("debe propagar el error %s del servidor y añadir su código al mensaje", async (code) => {
    const { G, loginConGoogle } = await cargarGoogle("googleAuth");
    const original = Object.assign(new Error(`detalle ${TOKEN_FALSO}`), { code, status: 401 });
    loginConGoogle.mockRejectedValue(original);

    const err = await capturar(G.iniciarSesionConGoogle());

    expect(err).toBe(original);
    const mensaje = G.mensajeErrorGoogle(err);
    expect(mensaje.endsWith(`Código: ${code}`)).toBe(true);
    comprobarSinDatos(mensaje);
  });

  it("debe no repetir el código de la librería ni añadirlo sin conexión", async () => {
    const { G, GoogleSignin } = await cargarGoogle("googleAuth");
    GoogleSignin.signIn.mockRejectedValue(errorNativo("10"));
    const err = await capturar(G.iniciarSesionConGoogle());
    expect(G.mensajeErrorGoogle(err)).toBe(err.message);
    expect(G.mensajeErrorGoogle({ code: "NETWORK_ERROR" })).not.toContain("Código");
  });
});

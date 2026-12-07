import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { describe, expect, it, vi } from "vitest";

/*
 * Pantallas de acceso con contraseña fijada al verificar. Mismo patrón que
 * app-recuperar-ya-tengo-codigo.test.ts: esbuild empaqueta la pantalla real y
 * React, React Native, componentes y cliente se sustituyen por dobles.
 * `render(props, estado)` fija los valores iniciales de useState por orden de llamada.
 */

type Nodo = { type: unknown; props: Record<string, any> };

const require = createRequire(import.meta.url);

// Solo se reutiliza el texto empaquetado; el módulo y los dobles son nuevos en cada carga.
const paquetes = new Map<string, Promise<string>>();

function empaquetar(nombre: string) {
  let paquete = paquetes.get(nombre);
  if (!paquete) {
    paquete = build({
      entryPoints: [
        fileURLToPath(new URL(`../../src/screens/acceso/${nombre}.js`, import.meta.url)),
      ],
      bundle: true,
      write: false,
      format: "cjs",
      platform: "node",
      loader: { ".js": "jsx" },
      jsx: "transform",
      plugins: [
        {
          name: "dobles",
          setup(b) {
            b.onResolve({ filter: /.*/ }, (args) =>
              args.kind === "entry-point" ? undefined : { path: args.path, external: true },
            );
          },
        },
      ],
    }).then((r) => r.outputFiles[0].text);
    paquetes.set(nombre, paquete);
  }
  return paquete;
}

async function cargarPantalla(nombre: string) {
  const codigo = await empaquetar(nombre);

  const api = {
    verifyEmail: vi.fn(async () => undefined),
    resendCode: vi.fn(async () => ({ resendAfterSeconds: 60 })),
    registrarUsuario: vi.fn(async () => ({
      verificationRequired: true,
      email: "ana@test.com",
      resendAfterSeconds: 60,
    })),
    iniciarSesion: vi.fn(async () => undefined),
  };
  const fallar = vi.fn();
  let indice = 0;
  let valores: unknown[] = [];
  let setters: ReturnType<typeof vi.fn>[] = [];

  const react = {
    createElement: (type: unknown, props: object, ...children: unknown[]) => ({
      type,
      props: { ...props, children },
    }),
    Fragment: "Fragment",
    useState: (inicial: unknown) => {
      const i = indice++;
      const valor =
        i in valores
          ? valores[i]
          : typeof inicial === "function"
            ? (inicial as () => unknown)()
            : inicial;
      const set = vi.fn();
      setters[i] = set;
      return [valor, set];
    },
    useRef: () => ({ current: null }),
    useEffect: () => undefined,
  };

  const porDefecto = (valor: unknown) => ({ __esModule: true, default: valor });

  const dobles: Record<string, unknown> = {
    react: { ...porDefecto(react), ...react },
    "react-native": {
      View: "View",
      Text: "Text",
      Alert: { alert: vi.fn() },
      StyleSheet: { create: (e: unknown) => e },
    },
    "../../api/accesoApi": api,
    "../../theme": {
      spacing: { md: 12, sm: 8 },
      colors: { textSecondary: "#666" },
      typography: { cuerpo: {} },
    },
    "../../components/useGuardaEnvio": porDefecto(() => (f: unknown) => f),
    "../../components/useValidacion": porDefecto(() => ({
      fallar,
      props: () => ({}),
      limpiarTodo: vi.fn(),
    })),
    "../../components/useAvisoExito": porDefecto(() => ({ aviso: null, mostrar: vi.fn() })),
    "./componentesAcceso": {
      PantallaAcceso: "PantallaAcceso",
      CampoContrasena: "CampoContrasena",
      MensajeError: "MensajeError",
    },
    "./BotonGoogle": porDefecto("BotonGoogle"),
  };

  const modulo = { exports: {} as { default: (props: unknown) => Nodo } };

  new Function("module", "exports", "require", codigo)(
    modulo,
    modulo.exports,
    (id: string) =>
      dobles[id] ??
      (id.startsWith("../../components/") ? porDefecto(id.split("/").pop()) : require(id)),
  );

  const render = (props: unknown, estado: unknown[] = []) => {
    indice = 0;
    valores = estado;
    setters = [];
    return modulo.exports.default(props);
  };

  return { render, api, fallar, setters: () => setters };
}

function buscar(nodo: unknown, testID: string): Nodo | undefined {
  if (Array.isArray(nodo)) {
    return nodo.map((hijo) => buscar(hijo, testID)).find(Boolean);
  }
  if (!nodo || typeof nodo !== "object") return undefined;
  const n = nodo as Nodo;
  return n.props?.testID === testID ? n : buscar(n.props?.children, testID);
}

// Orden de useState en VerificarCorreoScreen: passwordMemoria, nombreMemoria, clave, repetir, codigo...
const CLAVE = 2;
const REPETIR = 3;
const CODIGO = 4;
const navVacia = () => ({ navigate: vi.fn() });

describe("app: verificación de correo con contraseña", () => {
  it("debe enviar email, code, password y nombre de los parámetros sin mostrar los campos", async () => {
    const { render, api } = await cargarPantalla("VerificarCorreoScreen");
    const estado: unknown[] = [];
    estado[CODIGO] = "123456";

    const arbol = render(
      {
        navigation: navVacia(),
        route: { params: { email: "ana@test.com", password: "secreta123", nombre: "Ana" } },
      },
      estado,
    );

    expect(buscar(arbol, "verificar-contrasena")).toBeUndefined();
    expect(buscar(arbol, "verificar-repetir")).toBeUndefined();

    await buscar(arbol, "btn-verificar")?.props.onPress();

    expect(api.verifyEmail).toHaveBeenCalledWith({
      email: "ana@test.com",
      code: "123456",
      password: "secreta123",
      nombre: "Ana",
    });
  });

  it.each([
    ["vacía", "", "", "clave", "La contraseña debe tener al menos 8 caracteres"],
    ["corta", "abc", "abc", "clave", "La contraseña debe tener al menos 8 caracteres"],
    ["distinta", "secreta123", "otra12345", "repetir", "Las contraseñas no coinciden."],
  ])(
    "debe, sin contraseña en memoria y con una %s, marcar el error y no llamar a la API",
    async (_n, clave, repetir, campo, mensaje) => {
      const { render, api, fallar } = await cargarPantalla("VerificarCorreoScreen");
      const estado: unknown[] = [];
      estado[CLAVE] = clave;
      estado[REPETIR] = repetir;
      estado[CODIGO] = "123456";

      const arbol = render(
        { navigation: navVacia(), route: { params: { email: "ana@test.com" } } },
        estado,
      );

      expect(buscar(arbol, "verificar-contrasena")).toBeDefined();
      expect(buscar(arbol, "verificar-repetir")).toBeDefined();

      await buscar(arbol, "btn-verificar")?.props.onPress();

      expect(fallar).toHaveBeenLastCalledWith(campo, mensaje);
      expect(api.verifyEmail).not.toHaveBeenCalled();
    },
  );

  it("debe enviar la contraseña escrita cuando no hay parámetro", async () => {
    const { render, api } = await cargarPantalla("VerificarCorreoScreen");
    const estado: unknown[] = [];
    estado[CLAVE] = "secreta123";
    estado[REPETIR] = "secreta123";
    estado[CODIGO] = "123456";

    const arbol = render(
      { navigation: navVacia(), route: { params: { email: "ana@test.com" } } },
      estado,
    );
    await buscar(arbol, "btn-verificar")?.props.onPress();

    expect(api.verifyEmail).toHaveBeenCalledWith({
      email: "ana@test.com",
      code: "123456",
      password: "secreta123",
      nombre: undefined,
    });
  });

  it("debe ofrecer «Usar otro correo» hacia Registro y ya no «Cambiar correo»", async () => {
    const { render } = await cargarPantalla("VerificarCorreoScreen");
    const navigate = vi.fn();

    const arbol = render({ navigation: { navigate }, route: { params: { email: "ana@test.com" } } });
    const boton = buscar(arbol, "verificar-otro-correo");

    expect(boton?.props.titulo).toBe("Usar otro correo");
    boton?.props.onPress();

    expect(navigate).toHaveBeenCalledWith("Registro");
    expect(buscar(arbol, "link-cambiar-correo")).toBeUndefined();
  });
});

describe("app: registro", () => {
  it("debe navegar a VerificarCorreo con password y nombre en los parámetros", async () => {
    const { render } = await cargarPantalla("RegistroScreen");
    const navigate = vi.fn();

    // Orden: nombre, email, password.
    const arbol = render({ navigation: { navigate } }, ["  Ana ", "ana@test.com", "secreta123"]);
    await buscar(arbol, "registro-crear")?.props.onPress();

    expect(navigate).toHaveBeenCalledWith(
      "VerificarCorreo",
      expect.objectContaining({
        email: "ana@test.com",
        password: "secreta123",
        nombre: "Ana",
        resendAfterSeconds: 60,
      }),
    );
  });
});

describe("app: login", () => {
  it("debe mostrar «Recuperar contraseña» tras INVALID_CREDENTIALS y navegar con el correo", async () => {
    const { render, api, setters } = await cargarPantalla("LoginScreen");
    const navigate = vi.fn();
    const props = { navigation: { navigate } };

    api.iniciarSesion.mockRejectedValueOnce(
      Object.assign(new Error("Correo o contraseña incorrectos"), { code: "INVALID_CREDENTIALS" }),
    );

    // Orden: email, password, procesando, error, credencialesMalas.
    const arbol = render(props, [" ana@test.com ", "secreta123"]);
    expect(buscar(arbol, "login-error-recuperar")).toBeUndefined();

    await buscar(arbol, "login-ingresar")?.props.onPress();
    expect(setters()[4]).toHaveBeenCalledWith(true);

    const conError = render(props, [
      " ana@test.com ",
      "secreta123",
      false,
      "Correo o contraseña incorrectos",
      true,
    ]);
    const enlace = buscar(conError, "login-error-recuperar");

    expect(enlace?.props.titulo).toBe("Recuperar contraseña");
    enlace?.props.onPress();
    expect(navigate).toHaveBeenCalledWith("RecuperarContrasena", { email: "ana@test.com" });
  });

  it("debe ignorar EMAIL_NOT_VERIFIED: sin navegar a la verificación ni mostrar el enlace", async () => {
    const { render, api, setters } = await cargarPantalla("LoginScreen");
    const navigate = vi.fn();

    api.iniciarSesion.mockRejectedValueOnce(
      Object.assign(new Error("x"), { code: "EMAIL_NOT_VERIFIED" }),
    );

    const arbol = render({ navigation: { navigate } }, ["ana@test.com", "secreta123"]);
    await buscar(arbol, "login-ingresar")?.props.onPress();

    expect(navigate).not.toHaveBeenCalled();
    expect(setters()[4]).toHaveBeenLastCalledWith(false);
  });
});

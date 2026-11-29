import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { describe, expect, it, vi } from "vitest";

/*
 * Pantallas de recuperación de la app. No hay renderizador de React Native: se
 * empaqueta la pantalla real con esbuild y se sustituyen React, React Native,
 * componentes y cliente por dobles mínimos.
 */

type Nodo = { type: unknown; props: Record<string, any> };

const require = createRequire(import.meta.url);

async function cargarPantalla(nombre: string) {
  const resultado = await build({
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
          b.onResolve({ filter: /.*/ }, (args) => {
            if (args.kind === "entry-point") return undefined;
            // La única dependencia real es la otra pantalla de recuperación.
            if (args.path === "./RecuperarContrasenaScreen") return undefined;
            return { path: args.path, external: true };
          });
        },
      },
    ],
  });

  const solicitar = vi.fn(async () => ({ resendAfterSeconds: 60 }));
  const fallar = vi.fn();

  const react = {
    createElement: (type: unknown, props: object, ...children: unknown[]) => ({
      type,
      props: { ...props, children },
    }),
    useState: (inicial: unknown) => [
      typeof inicial === "function" ? (inicial as () => unknown)() : inicial,
      vi.fn(),
    ],
    useRef: () => ({ current: null }),
    useEffect: () => undefined,
  };

  const porDefecto = (valor: unknown) => ({ __esModule: true, default: valor });

  const dobles: Record<string, unknown> = {
    react: { ...porDefecto(react), ...react },
    "react-native": { View: "View", StyleSheet: { create: (e: unknown) => e } },
    "../../api/accesoApi": {
      solicitarRecuperacion: solicitar,
      restablecerContrasena: vi.fn(),
    },
    "../../theme": { spacing: { md: 12, sm: 8 } },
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
  };

  const modulo = { exports: {} as { default: (props: unknown) => Nodo } };

  new Function("module", "exports", "require", resultado.outputFiles[0].text)(
    modulo,
    modulo.exports,
    (id: string) =>
      dobles[id] ??
      (id.startsWith("../../components/") ? porDefecto(id.split("/").pop()) : require(id)),
  );

  return { Pantalla: modulo.exports.default, solicitar, fallar };
}

function buscar(nodo: unknown, testID: string): Nodo | undefined {
  if (Array.isArray(nodo)) {
    return nodo.map((hijo) => buscar(hijo, testID)).find(Boolean);
  }
  if (!nodo || typeof nodo !== "object") return undefined;
  const n = nodo as Nodo;
  return n.props?.testID === testID ? n : buscar(n.props?.children, testID);
}

describe("app: enlace «Ya tengo un código»", () => {
  it("debe abrir la pantalla del código con el correo y sin pedir otro envío", async () => {
    const { Pantalla, solicitar } = await cargarPantalla("RecuperarContrasenaScreen");
    const navigate = vi.fn();

    const arbol = Pantalla({
      navigation: { navigate },
      route: { params: { email: "  ana@test.com " } },
    });
    const enlace = buscar(arbol, "recuperar-ya-tengo-codigo");

    expect(enlace?.props.titulo).toBe("Ya tengo un código");
    enlace?.props.onPress();

    expect(navigate).toHaveBeenCalledWith("NuevaContrasena", {
      email: "ana@test.com",
      resendAfterSeconds: 0,
    });
    expect(solicitar).not.toHaveBeenCalled();
  });

  it("debe pedir el correo si está vacío y no navegar", async () => {
    const { Pantalla, solicitar, fallar } = await cargarPantalla("RecuperarContrasenaScreen");
    const navigate = vi.fn();

    const arbol = Pantalla({ navigation: { navigate }, route: { params: {} } });
    buscar(arbol, "recuperar-ya-tengo-codigo")?.props.onPress();

    expect(fallar).toHaveBeenCalledWith("email", "Ingresa tu correo.");
    expect(navigate).not.toHaveBeenCalled();
    expect(solicitar).not.toHaveBeenCalled();
  });

  it.each([
    ["dejar el reenvío disponible con 0 segundos", 0, "Reenviar código", false],
    ["contar la espera que indica la API", 45, "Reenviar código (45 s)", true],
    ["usar 60 segundos si no hay dato", undefined, "Reenviar código (60 s)", true],
  ])("debe, en la pantalla del código, %s", async (_caso, espera, titulo, bloqueado) => {
    const { Pantalla } = await cargarPantalla("NuevaContrasenaScreen");

    const arbol = Pantalla({
      navigation: { navigate: vi.fn() },
      route: { params: { email: "ana@test.com", resendAfterSeconds: espera } },
    });
    const reenviar = buscar(arbol, "nueva-reenviar");

    expect(reenviar?.props.titulo).toBe(titulo);
    expect(reenviar?.props.disabled).toBe(bloqueado);
  });
});

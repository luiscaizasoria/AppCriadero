import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { vi } from "vitest";

/*
 * Arnés mínimo para probar módulos y pantallas de la app (src/) sin renderizador de
 * React Native: esbuild empaqueta el archivo real, y React, React Native, SecureStore,
 * componentes y cliente se sustituyen por dobles. Los `useEffect` se registran y se
 * ejecutan a mano con `correrEfectos`.
 */

export type Nodo = { type: unknown; props: Record<string, any> };

export const porDefecto = (valor: unknown) => ({ __esModule: true, default: valor });

/** Paquete de JavaScript puro instalado en la app (raíz del proyecto), sin sustituir. */
export const requerirDeLaApp = createRequire(new URL("../../../package.json", import.meta.url));

export type Doble =Record<string, unknown>;

export type Reproduccion = {
  arbol: any;
  setters: ReturnType<typeof vi.fn>[];
  efectos: Array<() => unknown>;
};

type Opciones = {
  /** Rutas relativas que se empaquetan de verdad (el resto es externo y se sustituye). */
  reales?: RegExp;
  /** Dobles adicionales; recibe el doble de React. */
  dobles?: (ctx: { react: Doble }) => Doble;
};

export async function cargarModulo(rutaSrc: string, opciones: Opciones = {}) {
  const resultado = await build({
    entryPoints: [fileURLToPath(new URL(`../../../src/${rutaSrc}`, import.meta.url))],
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
            if (opciones.reales?.test(args.path)) return undefined;
            return { path: args.path, external: true };
          });
        },
      },
    ],
  });

  let indice = 0;
  let valores: unknown[] = [];
  let setters: ReturnType<typeof vi.fn>[] = [];
  let efectos: Array<() => unknown> = [];

  const react: Doble = {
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
    useCallback: (f: unknown) => f,
    useEffect: (f: () => unknown) => {
      efectos.push(f);
    },
  };

  const reactNative: Doble = {
    View: "View",
    Text: "Text",
    ScrollView: "ScrollView",
    StyleSheet: { create: (e: unknown) => e },
    BackHandler: { addEventListener: vi.fn(() => ({ remove: vi.fn() })) },
    Alert: { alert: vi.fn() },
  };

  const dobles: Doble = {
    react: { ...porDefecto(react), ...react },
    "react-native": reactNative,
    "../../theme": { colors: {}, spacing: {}, typography: {} },
    ...(opciones.dobles?.({ react }) ?? {}),
  };

  const modulo = { exports: {} as Record<string, any> };

  new Function("module", "exports", "require", resultado.outputFiles[0].text)(
    modulo,
    modulo.exports,
    (id: string) => {
      if (id in dobles) return dobles[id];
      if (id.startsWith("../../components/")) return porDefecto(id.split("/").pop());
      throw new Error(`Falta un doble para «${id}»`);
    },
  );

  function expandir(n: any): any {
    if (Array.isArray(n)) return n.map(expandir);
    if (n && typeof n === "object" && "type" in n) {
      if (typeof n.type === "function") return expandir(n.type(n.props));
      return { type: n.type, props: { ...n.props, children: expandir(n.props?.children) } };
    }
    return n;
  }

  /** Renderiza un componente con los valores iniciales de useState por orden de llamada. */
  function render(
    componente: (props: any) => unknown,
    props: Record<string, unknown> = {},
    estado: unknown[] = [],
  ): Reproduccion {
    indice = 0;
    valores = estado;
    setters = [];
    efectos = [];
    const arbol = expandir(componente(props));
    return { arbol, setters, efectos };
  }

  /** Ejecuta los efectos registrados en un render y deja correr lo asíncrono. */
  async function correrEfectos(r: Reproduccion) {
    const limpiezas = r.efectos.map((e) => e());
    await new Promise((resolver) => setTimeout(resolver, 0));
    return limpiezas;
  }

  return { exports: modulo.exports, render, correrEfectos };
}

export function buscar(nodo: unknown, testID: string): Nodo | undefined {
  if (Array.isArray(nodo)) return nodo.map((h) => buscar(h, testID)).find(Boolean);
  if (!nodo || typeof nodo !== "object") return undefined;
  const n = nodo as Nodo;
  return n.props?.testID === testID ? n : buscar(n.props?.children, testID);
}

export function textos(nodo: unknown): string[] {
  if (Array.isArray(nodo)) return nodo.flatMap(textos);
  if (typeof nodo === "string") return [nodo];
  if (typeof nodo === "number") return [String(nodo)];
  if (!nodo || typeof nodo !== "object") return [];
  const n = nodo as Nodo;
  const propios = [n.props?.titulo, n.props?.subtitulo].filter(
    (t): t is string => typeof t === "string",
  );
  return [...propios, ...textos(n.props?.children)];
}

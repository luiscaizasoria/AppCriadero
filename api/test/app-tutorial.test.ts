import { describe, expect, it, vi } from "vitest";
import { cargarModulo } from "./helpers/app-harness";
import { token } from "./helpers/app-fotos";

/* Tutorial guiado: cuándo se muestra y cómo se recuerda por cuenta. */

async function cargar(leerToken: () => unknown, memoria = new Map<string, string>()) {
  const store = {
    getItemAsync: vi.fn(async (k: string) => memoria.get(k) ?? null),
    setItemAsync: vi.fn(async (k: string, v: string) => void memoria.set(k, v)),
  };
  const h = await cargarModulo("services/tutorial/tutorialAlmacen.js", {
    reales: /(tutorialLogica|introduccionLogica)$/,
    dobles: () => ({
      "expo-secure-store": store,
      "../../api/sesion": { obtenerToken: vi.fn(async () => leerToken()) },
    }),
  });
  return { A: h.exports, store, memoria };
}

const SIN_CUENTA: Array<[string, () => unknown]> = [
  ["sin token", () => null],
  ["con un token mal formado", () => "basura"],
  ["con un sub vacío", () => token("  ")],
  [
    "si leer el token lanza",
    () => {
      throw new Error("sin sesión");
    },
  ],
];

describe("app: decidirTutorial", () => {
  const cargarLogica = async () =>
    (await cargarModulo("services/tutorial/tutorialLogica.js", { reales: /introduccionLogica$/ })).exports;

  it("debe mostrarse solo con cuenta válida, lectura correcta y sin haberlo visto", async () => {
    const L = await cargarLogica();
    expect(L.decidirTutorial("u1", { ok: true, valor: null })).toBe(true);
    expect(L.decidirTutorial("u1", { ok: true, valor: "visto" })).toBe(false);
    expect(L.decidirTutorial("u1", { ok: false, valor: null })).toBe(false);
    expect(L.decidirTutorial("u1", null)).toBe(false);
    for (const sub of [null, undefined, "", "  ", 5]) {
      expect(L.decidirTutorial(sub, { ok: true, valor: null })).toBe(false);
    }
  });

  it("debe usar una clave por cuenta", async () => {
    const L = await cargarLogica();
    expect(L.claveTutorial("u1")).toBe("kikirikis.tutorial.u1");
    expect(L.claveTutorial("u1")).not.toBe(L.claveTutorial("u2"));
  });
});

describe("app: almacén del tutorial", () => {
  it("debe mostrarse hasta marcarlo como visto, por cuenta", async () => {
    const memoria = new Map<string, string>();
    const ana = await cargar(() => token("ana"), memoria);
    expect(await ana.A.debeMostrarTutorial()).toBe(true);
    expect(await ana.A.marcarTutorialVisto()).toBe(true);
    expect(await ana.A.debeMostrarTutorial()).toBe(false);
    expect([...memoria]).toEqual([["kikirikis.tutorial.ana", "visto"]]);

    const beto = await cargar(() => token("beto"), memoria);
    expect(await beto.A.debeMostrarTutorial()).toBe(true);
  });

  it.each(SIN_CUENTA)("debe no mostrarse ni guardar %s", async (_n, leerToken) => {
    const { A, store } = await cargar(leerToken);
    expect(await A.debeMostrarTutorial()).toBe(false);
    expect(await A.marcarTutorialVisto()).toBe(false);
    expect(store.getItemAsync).not.toHaveBeenCalled();
    expect(store.setItemAsync).not.toHaveBeenCalled();
  });

  it("debe devolver false sin lanzar si SecureStore falla", async () => {
    const { A, store } = await cargar(() => token("ana"));
    store.getItemAsync.mockRejectedValue(new Error("falla"));
    store.setItemAsync.mockRejectedValue(new Error("falla"));
    expect(await A.debeMostrarTutorial()).toBe(false);
    expect(await A.marcarTutorialVisto()).toBe(false);
  });
});

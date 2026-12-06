import { describe, expect, it, vi } from "vitest";
import { cargarModulo } from "./helpers/app-harness";

/* Almacén de la introducción: SecureStore en memoria y token de la sesión. */

const b64url = (texto: string) => Buffer.from(texto, "utf8").toString("base64url");
const tokenCon = (payload: object) => `${b64url("{}")}.${b64url(JSON.stringify(payload))}.f`;

async function cargar(token: unknown, memoria = new Map<string, string>()) {
  const store = {
    getItemAsync: vi.fn(async (k: string) => memoria.get(k) ?? null),
    setItemAsync: vi.fn(async (k: string, v: string) => {
      memoria.set(k, v);
    }),
  };
  const modulo = await cargarModulo("services/introduccion/introduccionAlmacen.js", {
    reales: /introduccionLogica$/,
    dobles: () => ({
      "expo-secure-store": store,
      "../../api/sesion": { obtenerToken: vi.fn(async () => token) },
    }),
  });
  return { A: modulo.exports, store, memoria };
}

describe("introducción: almacén", () => {
  it("debe leer y guardar el recorrido por cuenta", async () => {
    const memoria = new Map<string, string>();
    const a = await cargar(tokenCon({ sub: "u1" }), memoria);
    expect(await a.A.leerRecorrido()).toEqual({ ok: true, valor: null });
    expect(await a.A.marcarRecorridoVisto()).toBe(true);
    expect(await a.A.leerRecorrido()).toEqual({ ok: true, valor: "visto" });

    // otra cuenta en el mismo almacén no lo ve
    const b = await cargar(tokenCon({ sub: "u2" }), memoria);
    expect(await b.A.leerRecorrido()).toEqual({ ok: true, valor: null });
  });

  it("debe guardar la tarjeta por cuenta y por criadero", async () => {
    const memoria = new Map<string, string>();
    const a = await cargar(tokenCon({ sub: "u1" }), memoria);
    expect(await a.A.guardarTarjeta("c1", "oculta")).toBe(true);
    expect((await a.A.leerTarjeta("c1")).valor).toBe("oculta");
    expect((await a.A.leerTarjeta("c2")).valor).toBeNull();

    const b = await cargar(tokenCon({ sub: "u2" }), memoria);
    expect((await b.A.leerTarjeta("c1")).valor).toBeNull();
    expect(memoria.size).toBe(1);
  });

  it("debe usar la clave por dispositivo si el token no tiene sub", async () => {
    for (const token of ["basura", null, tokenCon({ nombre: "x" })]) {
      const a = await cargar(token);
      await a.A.marcarRecorridoVisto();
      const clave = a.store.setItemAsync.mock.calls[0][0];
      expect(clave).toContain("dispositivo");
    }
  });

  it("debe usar la clave por dispositivo si obtener el token lanza", async () => {
    const store = { getItemAsync: vi.fn(async () => null), setItemAsync: vi.fn(async () => undefined) };
    const m = await cargarModulo("services/introduccion/introduccionAlmacen.js", {
      reales: /introduccionLogica$/,
      dobles: () => ({
        "expo-secure-store": store,
        "../../api/sesion": {
          obtenerToken: vi.fn(async () => {
            throw new Error("sin token");
          }),
        },
      }),
    });
    expect(await m.exports.marcarRecorridoVisto()).toBe(true);
    expect(store.setItemAsync.mock.calls[0][0]).toContain("dispositivo");
  });

  it("debe devolver {ok:false} sin lanzar si SecureStore falla al leer", async () => {
    const a = await cargar(tokenCon({ sub: "u1" }));
    a.store.getItemAsync.mockRejectedValue(new Error("falla"));
    expect(await a.A.leerRecorrido()).toEqual({ ok: false, valor: null });
    expect(await a.A.leerTarjeta("c1")).toEqual({ ok: false, valor: null });
  });

  it("debe devolver false sin lanzar si SecureStore falla al escribir", async () => {
    const a = await cargar(tokenCon({ sub: "u1" }));
    a.store.setItemAsync.mockRejectedValue(new Error("falla"));
    expect(await a.A.marcarRecorridoVisto()).toBe(false);
    expect(await a.A.guardarTarjeta("c1", "oculta")).toBe(false);
  });
});

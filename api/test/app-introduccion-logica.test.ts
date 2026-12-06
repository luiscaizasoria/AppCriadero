import { beforeAll, describe, expect, it } from "vitest";
import { cargarModulo } from "./helpers/app-harness";

/* Lógica pura de la introducción para usuarios nuevos (src/services/introduccion). */

let L: Record<string, any>;

beforeAll(async () => {
  L = (await cargarModulo("services/introduccion/introduccionLogica.js")).exports;
});

const b64url = (texto: string) => Buffer.from(texto, "utf8").toString("base64url");

function token(payload: object) {
  return `${b64url('{"alg":"HS256","typ":"JWT"}')}.${b64url(JSON.stringify(payload))}.firma`;
}

const dashboard = (jaulas?: number, aves: Record<string, number> = {}) => ({
  jaulas: { total: jaulas },
  aves: { activas: 0, vendidas: 0, fallecidas: 0, ...aves },
});

describe("introducción: calcularPasos", () => {
  it("debe devolver null si no hay datos", () => {
    expect(L.calcularPasos(null)).toBeNull();
    expect(L.calcularPasos(undefined)).toBeNull();
  });

  it("debe dar 1 de 3 sin jaulas ni aves", () => {
    const r = L.calcularPasos(dashboard(0));
    expect(r.listos).toBe(1);
    expect(r.total).toBe(3);
    expect(r.completo).toBe(false);
    expect(r.pasos.map((p: any) => p.hecho)).toEqual([true, false, false]);
  });

  it("debe dar 2 de 3 con jaula y sin aves", () => {
    const r = L.calcularPasos(dashboard(2));
    expect(r.listos).toBe(2);
    expect(r.pasos.map((p: any) => p.hecho)).toEqual([true, true, false]);
  });

  it.each([["vendidas"], ["fallecidas"]])("debe contar las aves %s como ave registrada", (estado) => {
    const r = L.calcularPasos(dashboard(0, { [estado]: 1 }));
    expect(r.pasos.find((p: any) => p.id === "ave").hecho).toBe(true);
    expect(r.listos).toBe(2);
  });

  it("debe dar completo con jaula y aves", () => {
    const r = L.calcularPasos(dashboard(1, { activas: 3 }));
    expect(r.listos).toBe(3);
    expect(r.completo).toBe(true);
  });

  it("debe marcar el ave hecha y la jaula pendiente con jaulas.total 0 y aves activas", () => {
    const r = L.calcularPasos(dashboard(0, { activas: 2 }));
    expect(r.pasos.map((p: any) => p.hecho)).toEqual([true, false, true]);
  });

  it("debe tratar valores ausentes o no numéricos como pendientes sin romper", () => {
    const r = L.calcularPasos({ jaulas: { total: "x" }, aves: null });
    expect(r.listos).toBe(1);
  });
});

describe("introducción: decidirTarjeta", () => {
  const ok = (valor: string | null = null) => ({ ok: true, valor });
  const incompleto = dashboard(0);
  const completo = dashboard(1, { activas: 1 });

  it("debe responder «nada» sin datos", () => {
    expect(L.decidirTarjeta({ data: null, lectura: ok() }).accion).toBe("nada");
  });

  it("debe responder «tarjeta» con pasos incompletos y sin valor guardado", () => {
    const r = L.decidirTarjeta({ data: incompleto, lectura: ok() });
    expect(r.accion).toBe("tarjeta");
    expect(r.pasos.listos).toBe(1);
    expect(r.guardar).toBeNull();
  });

  it.each([["oculta"], ["completada"]])("debe responder «nada» si el valor es %s", (valor) => {
    expect(L.decidirTarjeta({ data: incompleto, lectura: ok(valor) }).accion).toBe("nada");
    expect(L.decidirTarjeta({ data: completo, lectura: ok(valor) }).guardar).toBeNull();
  });

  it("debe responder «nada» si la lectura falló", () => {
    const r = L.decidirTarjeta({ data: incompleto, lectura: { ok: false, valor: null } });
    expect(r.accion).toBe("nada");
    expect(r.guardar).toBeNull();
  });

  it("debe guardar «completada» sin aviso si estaba completo sin haberla visto incompleta", () => {
    const r = L.decidirTarjeta({ data: completo, lectura: ok() });
    expect(r.accion).toBe("nada");
    expect(r.guardar).toBe("completada");
  });

  it("debe responder «listo» y guardar «completada» si se completó tras verla incompleta", () => {
    const r = L.decidirTarjeta({ data: completo, lectura: ok(), vistaIncompleta: true });
    expect(r.accion).toBe("listo");
    expect(r.guardar).toBe("completada");
  });
});

describe("introducción: debeMostrarRecorrido", () => {
  it("debe mostrarlo con lista vacía y sin valor guardado", () => {
    expect(L.debeMostrarRecorrido([], { ok: true, valor: null })).toBe(true);
  });

  it("debe no mostrarlo si la lista tiene criaderos", () => {
    expect(L.debeMostrarRecorrido([{ id: "1" }], { ok: true, valor: null })).toBe(false);
  });

  it("debe no mostrarlo si el valor es «visto»", () => {
    expect(L.debeMostrarRecorrido([], { ok: true, valor: "visto" })).toBe(false);
  });

  it("debe no mostrarlo si la lectura falló o no hay lectura", () => {
    expect(L.debeMostrarRecorrido([], { ok: false, valor: null })).toBe(false);
    expect(L.debeMostrarRecorrido([], undefined)).toBe(false);
  });

  it("debe no mostrarlo si la lista no es un arreglo", () => {
    expect(L.debeMostrarRecorrido(null, { ok: true, valor: null })).toBe(false);
    expect(L.debeMostrarRecorrido("x", { ok: true, valor: null })).toBe(false);
  });
});

describe("introducción: extraerSubDeToken", () => {
  it("debe leer el sub de un token con base64url (guion y guion bajo) y acentos", () => {
    const payload = { sub: "usuario-01", nombre: "Ñandú José ñ", x: "???>>>~~~???" };
    const codificado = b64url(JSON.stringify(payload));
    expect(codificado).toMatch(/[-_]/);
    expect(L.extraerSubDeToken(token(payload))).toBe("usuario-01");
  });

  it("debe leer el sub aunque el payload venga con relleno «=»", () => {
    const parte = Buffer.from(JSON.stringify({ sub: "abc" })).toString("base64");
    expect(L.extraerSubDeToken(`a.${parte}.c`)).toBe("abc");
  });

  it.each([
    ["vacío", ""],
    ["sin tres partes", "a.b"],
    ["payload no base64", "a.@@@@.c"],
    ["payload que no es JSON", `a.${b64url("no json")}.c`],
    ["sin sub", token({ nombre: "x" })],
    ["sub vacío", token({ sub: "  " })],
    ["sub no texto", token({ sub: 5 })],
  ])("debe devolver null con un token %s", (_caso, valor) => {
    expect(L.extraerSubDeToken(valor)).toBeNull();
  });

  it("debe devolver null si el token no es texto", () => {
    expect(L.extraerSubDeToken(null)).toBeNull();
    expect(L.extraerSubDeToken(undefined)).toBeNull();
    expect(L.extraerSubDeToken(123)).toBeNull();
  });
});

describe("introducción: claves de almacenamiento", () => {
  const valida = /^[A-Za-z0-9._-]+$/;

  it("debe producir solo caracteres válidos para SecureStore", () => {
    const sub = "ñ/a b:c@d+e";
    expect(L.claveRecorrido(sub)).toMatch(valida);
    expect(L.claveTarjeta(sub, "id con/espacios")).toMatch(valida);
    expect(L.sanitizarClave("a/b:c")).toBe("a_b_c");
  });

  it("debe usar la clave del dispositivo si no hay sub", () => {
    expect(L.claveRecorrido(null)).toContain(".dispositivo");
    expect(L.claveRecorrido("  ")).toContain(".dispositivo");
    expect(L.claveTarjeta(undefined, "c1")).toContain(".dispositivo.");
  });

  it("debe dar claves distintas a cuentas distintas", () => {
    expect(L.claveRecorrido("u1")).not.toBe(L.claveRecorrido("u2"));
    expect(L.claveTarjeta("u1", "c1")).not.toBe(L.claveTarjeta("u2", "c1"));
  });

  it("debe dar claves distintas al mismo sub en dos criaderos", () => {
    expect(L.claveTarjeta("u1", "c1")).not.toBe(L.claveTarjeta("u1", "c2"));
  });

  it("debe separar la clave del recorrido de la de la tarjeta", () => {
    expect(L.claveRecorrido("u1")).not.toBe(L.claveTarjeta("u1", "c1"));
  });
});

describe("introducción: decodificarBase64Url", () => {
  it("debe decodificar acentos y rechazar entradas inválidas", () => {
    expect(L.decodificarBase64Url(b64url("canción ñ"))).toBe("canción ñ");
    expect(L.decodificarBase64Url("")).toBeNull();
    expect(L.decodificarBase64Url("a")).toBeNull();
    expect(L.decodificarBase64Url(5)).toBeNull();
  });
});

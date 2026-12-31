import { beforeAll, describe, expect, it } from "vitest";
import { cargarModulo } from "./helpers/app-harness";

/* Tutorial guiado: lógica pura de pasos, hueco, globo y navegación. */

let P: Record<string, any>;
beforeAll(async () => {
  P = (await cargarModulo("components/tutorial/tutorialPasos.js", {})).exports;
});

const CAPA = { ancho: 360, alto: 740 };
const INSETS = { top: 24, bottom: 16, left: 0, right: 0 };

/** Aplica las acciones a un estado mínimo para comprobar a dónde llevan. */
const pila = (nombre: string, ...pantallas: string[]) => ({
  key: `r-${nombre}`,
  name: nombre,
  state: {
    key: `s-${nombre}`,
    index: pantallas.length - 1,
    routes: pantallas.map((name) => ({ key: `${nombre}-${name}`, name })),
  },
});
const estado = (index: number, ...routes: unknown[]) => ({ key: "tabs", index, routes });

describe("app: pasos del tutorial", () => {
  it("debe tener textos en todos los pasos y avanzar hasta el final", () => {
    expect(P.PASOS.length).toBe(12);
    for (const paso of P.PASOS) {
      expect(paso.titulo.trim()).not.toBe("");
      expect(paso.texto.trim()).not.toBe("");
    }
    expect(P.textoAvance(2)).toBe("3 de 12");
    expect(P.siguientePaso(0)).toMatchObject({ indice: 1, fin: false });
    expect(P.siguientePaso(11).fin).toBe(true);
  });

  it("debe abrir el detalle solo con el ave de ejemplo", () => {
    expect(P.PARAMS_DETALLE_AVE.ejemploTutorial).toBe(true);
    expect(P.PARAMS_NUEVA_AVE.tutorial).toBe(true);
  });
});

describe("app: hueco y globo del tutorial", () => {
  it("debe devolver null si el objetivo no se ve o no tiene medida", () => {
    const capa = { x: 0, y: 0, ...CAPA };
    expect(P.calcularHueco({ objetivo: null, capa })).toBeNull();
    expect(P.calcularHueco({ objetivo: { x: 0, y: 0, ancho: 0, alto: 0 }, capa })).toBeNull();
    expect(P.calcularHueco({ objetivo: { x: 0, y: 2000, ancho: 50, alto: 50 }, capa })).toBeNull();
  });

  it("debe restar el origen de la capa", () => {
    const hueco = P.calcularHueco({
      objetivo: { x: 100, y: 124, ancho: 50, alto: 50 },
      capa: { x: 0, y: 24, ...CAPA },
      margen: 0,
    });
    expect(hueco).toEqual({ x: 100, y: 100, ancho: 50, alto: 50 });
  });

  it.each([
    ["arriba", { x: 10, y: 40, ancho: 300, alto: 60 }],
    ["en la barra inferior", { x: 290, y: 670, ancho: 70, alto: 54 }],
    ["enorme", { x: 0, y: 30, ancho: 360, alto: 690 }],
    ["ausente", null],
  ])("debe mantener el globo dentro de la pantalla con el objetivo %s", (_n, hueco) => {
    for (const capa of [CAPA, { ancho: 320, alto: 480 }]) {
      const g = P.calcularGlobo({ hueco, capa, insets: INSETS });
      expect(g.left).toBeGreaterThanOrEqual(0);
      expect(g.top).toBeGreaterThanOrEqual(0);
      expect(g.ancho).toBeGreaterThan(0);
      expect(g.alto).toBeGreaterThan(0);
      expect(g.left + g.ancho).toBeLessThanOrEqual(capa.ancho);
      expect(g.top + g.alto).toBeLessThanOrEqual(capa.alto);
    }
  });
});

describe("app: navegación del tutorial", () => {
  it("debe reconocer la raíz de Inicio", () => {
    expect(P.enRaizDeInicio(estado(0, pila("Inicio", "InicioRaiz"), pila("Aves", "ListaAves")))).toBe(true);
    expect(P.enRaizDeInicio(estado(0, pila("Inicio", "InicioRaiz", "Alertas")))).toBe(false);
    expect(P.enRaizDeInicio(estado(1, pila("Inicio", "InicioRaiz"), pila("Aves", "ListaAves")))).toBe(false);
  });

  it("debe retirar las pantallas de ejemplo y volver a Inicio", () => {
    const limpio = P.pilasLimpias(
      estado(1, pila("Inicio", "InicioRaiz"), pila("Aves", "ListaAves", "NuevaAve", "DetalleAve")),
    );
    expect(limpio.index).toBe(0);
    expect(limpio.routes[1].state.routes.map((r: any) => r.name)).toEqual(["ListaAves"]);
    expect(limpio.routes[1].state.index ?? 0).toBe(0);
  });

  it("debe no cambiar un estado ya limpio", () => {
    const e = estado(0, pila("Inicio", "InicioRaiz"), pila("Aves", "ListaAves"));
    expect(P.pilasLimpias(e)).toBe(e);
  });
});

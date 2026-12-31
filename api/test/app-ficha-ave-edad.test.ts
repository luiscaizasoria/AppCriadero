import { beforeAll, describe, expect, it } from "vitest";
import { cargarModulo } from "./helpers/app-harness";
import { enZona, type Zona } from "./helpers/zona-horaria";

/* Fechas y edades de la ficha en PDF de un ave (lógica pura). */

let E: Record<string, any>;

beforeAll(async () => {
  E = (await cargarModulo("services/fichaAve/fichaAveEdad.js")).exports;
});

describe("app: edad por calendario", () => {
  it.each([
    ["el mismo día", "2026-05-10", "2026-05-10", "Recién nacida"],
    ["un día", "2026-05-10", "2026-05-11", "1 día"],
    ["varios días", "2026-05-10", "2026-06-09", "30 días"],
    ["un mes exacto", "2026-05-10", "2026-06-10", "1 mes"],
    ["varios meses", "2026-01-10", "2026-12-09", "10 meses"],
    ["once meses la víspera del año", "2025-05-10", "2026-05-09", "11 meses"],
    ["un año exacto", "2025-05-10", "2026-05-10", "1 año"],
    ["un año y un mes", "2025-05-10", "2026-06-10", "1 año y 1 mes"],
    ["varios años y un mes", "2023-05-10", "2026-06-15", "3 años y 1 mes"],
    ["un año y varios meses", "2025-05-10", "2026-08-10", "1 año y 3 meses"],
    ["años justos", "2020-05-10", "2026-05-10", "6 años"],
    ["cambio de año", "2025-12-31", "2026-01-01", "1 día"],
    ["del 31 de enero al 28 de febrero", "2026-01-31", "2026-02-28", "28 días"],
    ["del 31 de enero al 1 de marzo", "2026-01-31", "2026-03-01", "1 mes"],
    ["febrero bisiesto", "2024-02-28", "2024-03-01", "2 días"],
    ["febrero no bisiesto", "2025-02-28", "2025-03-01", "1 día"],
    ["del 29 de febrero al 28 siguiente", "2024-02-29", "2025-02-28", "11 meses"],
    ["del 29 de febrero al 1 de marzo", "2024-02-29", "2025-03-01", "1 año"],
    ["del 29 de febrero al bisiesto siguiente", "2024-02-29", "2028-02-29", "4 años"],
  ])("debe calcular %s", (_caso, desde, hasta, esperado) => {
    expect(E.calcularEdad(desde, hasta)).toBe(esperado);
  });

  it.each([
    ["nacimiento futuro", "2026-05-11", "2026-05-10"],
    ["un día inexistente", "2026-02-30", "2026-05-10"],
    ["29 de febrero de un año no bisiesto", "2025-02-29", "2026-05-10"],
    ["un mes inexistente", "2026-13-01", "2027-05-10"],
    ["mes y día cero", "2026-00-00", "2027-05-10"],
    ["un texto cualquiera", "ayer", "2026-05-10"],
    ["otro formato", "10/05/2025", "2026-05-10"],
    ["sin nacimiento", null, "2026-05-10"],
    ["nacimiento vacío", "", "2026-05-10"],
    ["sin fecha final", "2026-05-10", undefined],
    ["fecha final inválida", "2026-05-10", "2026-06-31"],
  ])("debe devolver null con %s", (_caso, desde, hasta) => {
    expect(E.calcularEdad(desde, hasta)).toBeNull();
  });

  it.each<Zona>(["America/Guayaquil", "UTC", "Pacific/Kiritimati"])(
    "debe no desfasar fechas ni edades en la zona %s",
    (zona) => enZona(zona, () => {
      expect(E.formatearFecha("2026-12-15")).toBe("15 dic 2026");
      expect(E.formatearFecha("2026-12-15T00:00:00.000Z")).toBe("15 dic 2026");
      expect(E.formatearFecha("2026-12-15T23:59:59.999Z")).toBe("15 dic 2026");
      expect(E.calcularEdad("2026-12-14T23:59:00.000Z", "2026-12-15T00:01:00.000Z")).toBe("1 día");
      expect(E.calcularEdad("2026-12-15", "2026-12-15T23:00:00.000Z")).toBe("Recién nacida");
      expect(E.fechaLocal(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31");
      expect(E.fechaLocal(new Date(2026, 0, 1, 0, 0))).toBe("2026-01-01");
    }),
  );

  it.each<[Zona, string, string]>([
    ["America/Guayaquil", "2026-12-31", "11 meses"],
    ["UTC", "2027-01-01", "1 año"],
    ["Pacific/Kiritimati", "2027-01-01", "1 año"],
  ])("debe pasar un instante al día del teléfono en %s", (zona, dia, edad) => {
    enZona(zona, () => {
      for (const instante of [
        "2027-01-01T01:00:00.000Z",
        "2027-01-01 01:00:00",
        "2027-01-01T01:00Z",
        "2027-01-01T02:00:00+01:00",
        "2026-12-31T20:00:00-0500",
      ]) {
        expect(E.diaLocal(instante), instante).toBe(dia);
        const ave = { origen: "NACIDA_CRIADERO", fecha_nacimiento: "2026-01-01" };
        expect(E.edadDelAve(ave, instante), instante).toBe(edad);
      }
    });
  });

  it.each<Zona>(["America/Guayaquil", "UTC", "Pacific/Kiritimati"])(
    "debe conservar en %s el día elegido, también como medianoche UTC",
    (zona) => enZona(zona, () => {
      for (const dia of [
        "2027-01-01",
        "2027-01-01T00:00:00.000Z",
        "2027-01-01 00:00:00",
        "2027-01-01T00:00:00+00:00",
      ]) {
        expect(E.diaElegido(dia), dia).toBe("2027-01-01");
        const ave = { origen: "NACIDA_CRIADERO", fecha_nacimiento: dia };
        expect(E.edadDelAve(ave, "2027-01-02"), dia).toBe("1 día");
      }
      expect(E.diaLocal("2027-01-01")).toBe("2027-01-01");
    }),
  );

  it.each([null, undefined, "", "ayer", "2027-02-30T10:00:00Z", "2027-01-01T25:00:00Z", "2027-01-01"])(
    "debe no tratar %j como un instante",
    (fecha) => {
      expect(E.instanteDeFecha(fecha)).toBeNull();
      expect(E.diaLocal(fecha)).toBe(fecha);
    },
  );
});

describe("app: formato de fecha de la ficha", () => {
  it.each([
    ["2026-01-05", "5 ene 2026"],
    ["2026-08-01 10:00:00", "1 ago 2026"],
    ["2026-09-30T10:00:00.000Z", "30 sep 2026"],
    ["2026-02-31", "2026-02-31"],
    [" sin fecha ", "sin fecha"],
    ["", null],
    [null, null],
  ])("debe mostrar %j como %j", (fecha, esperado) => {
    expect(E.formatearFecha(fecha)).toBe(esperado);
  });
});

describe("app: edad del ave", () => {
  const comprada = (extra: object = {}) => ({
    origen: "COMPRADA",
    fecha_nacimiento: null,
    edad_meses_compra: 4,
    fecha_ingreso: "2026-05-10",
    ...extra,
  });

  it("debe usar el nacimiento de una nacida en el criadero sin marcarla como aproximada", () => {
    const ave = { origen: "NACIDA_CRIADERO", fecha_nacimiento: "2026-01-10" };
    expect(E.edadDelAve(ave, "2026-05-10")).toBe("4 meses");
  });

  it("debe marcar «(aprox.)» la de una comprada con el nacimiento estimado que guarda NuevaAveScreen", () => {
    // La pantalla guarda como fecha_nacimiento el ingreso menos los meses de compra.
    const ave = comprada({ fecha_ingreso: "2026-05-10", fecha_nacimiento: "2026-01-10" });
    expect(E.edadDelAve(ave, "2026-06-10")).toBe("5 meses (aprox.)");
  });

  it("debe estimar la de una comprada con el ingreso y los meses que tenía, con «(aprox.)»", () => {
    expect(E.edadDelAve(comprada(), "2026-05-10")).toBe("4 meses (aprox.)");
    expect(E.edadDelAve(comprada(), "2027-06-10")).toBe("1 año y 5 meses (aprox.)");
    expect(E.edadDelAve(comprada({ edad_meses_compra: "4" }), "2026-05-10")).toBe("4 meses (aprox.)");
    expect(E.edadDelAve(comprada({ edad_meses_compra: 0 }), "2026-05-12")).toBe("2 días (aprox.)");
  });

  it("debe estimar bien si los meses cruzan de año o el día no existe en el mes de llegada", () => {
    expect(E.edadDelAve(comprada({ edad_meses_compra: 17 }), "2026-05-10")).toBe(
      "1 año y 5 meses (aprox.)",
    );
    // 31 de marzo menos un mes: 28 de febrero.
    const marzo = comprada({ edad_meses_compra: 1, fecha_ingreso: "2026-03-31" });
    expect(E.edadDelAve(marzo, "2026-03-31")).toBe("1 mes (aprox.)");
    expect(E.edadDelAve(marzo, "2026-03-01")).toBe("1 día (aprox.)");
  });

  it.each([
    ["no hay ave", null],
    ["no hay ningún dato", {}],
    ["una nacida en el criadero no tiene nacimiento", { ...comprada(), origen: "NACIDA_CRIADERO" }],
    ["faltan los meses", comprada({ edad_meses_compra: null })],
    ["los meses están vacíos", comprada({ edad_meses_compra: " " })],
    ["los meses son negativos", comprada({ edad_meses_compra: -1 })],
    ["los meses no son enteros", comprada({ edad_meses_compra: 1.5 })],
    ["los meses no son un número", comprada({ edad_meses_compra: "x" })],
    ["falta el ingreso", comprada({ fecha_ingreso: null })],
    ["el nacimiento es futuro", { fecha_nacimiento: "2030-01-01" }],
  ])("debe devolver null si %s", (_caso, ave) => {
    expect(E.edadDelAve(ave, "2026-05-10")).toBeNull();
  });
});

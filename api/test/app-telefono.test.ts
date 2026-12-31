import { beforeAll, describe, expect, it } from "vitest";
import { cargarModulo, requerirDeLaApp } from "./helpers/app-harness";

/* Teléfono E.164, lista de países y cuerpo del formulario «Nuevo criadero» (lógica pura). */

const libreria = requerirDeLaApp("libphonenumber-js/min");
const reales = /(telefonoLogica|paisesNombres)$/;
const dobles = () => ({ "libphonenumber-js/min": libreria });

let T: Record<string, any>;
let F: Record<string, any>;

beforeAll(async () => {
  T = (await cargarModulo("services/telefono/telefonoLogica.js", { reales, dobles })).exports;
  F = (await cargarModulo("services/telefono/criaderoFormulario.js", { reales, dobles })).exports;
});

const valido = (e164: string) => ({ vacio: false, valido: true, e164 });

describe("app: normalizarTelefono", () => {
  it.each(["0987654321", "987654321", "098 765 4321", "+593 98 765 4321", " 098-765-4321 "])(
    "debe convertir «%s» a E.164 de Ecuador",
    (texto) => {
      expect(T.normalizarTelefono(texto)).toEqual(valido("+593987654321"));
      expect(T.normalizarTelefono(texto, "EC")).toEqual(valido("+593987654321"));
    },
  );

  it.each([
    ["US", "(213) 373-4253", "+12133734253"],
    ["CO", "321 123 4567", "+573211234567"],
    ["ES", "612 34 56 78", "+34612345678"],
    ["PE", "912 345 678", "+51912345678"],
  ])("debe convertir un número de %s", (iso, texto, e164) => {
    expect(T.normalizarTelefono(texto, iso)).toEqual(valido(e164));
  });

  it("debe respetar el código escrito con «+» aunque el selector tenga otro país", () => {
    expect(T.normalizarTelefono("+57 321 123 4567", "EC")).toEqual(valido("+573211234567"));
  });

  it.each(["", "   ", null, undefined])("debe tratar %j como vacío sin error", (texto) => {
    expect(T.normalizarTelefono(texto)).toEqual({ vacio: true, valido: true, e164: null });
  });

  it.each(["123", "abc", "llámame al 0987654321", "0987654321 ext. 5", "09876543210000", "+", "+999 123"])(
    "debe rechazar «%s»",
    (texto) => {
      expect(T.normalizarTelefono(texto)).toEqual({ vacio: false, valido: false, e164: null });
    },
  );
});

describe("app: lista de países", () => {
  it("debe dar a todos los países nombre en español, bandera y código", () => {
    const lista = T.listarPaises() as any[];
    expect(lista.map((p) => p.iso).sort()).toEqual([...libreria.getCountries()].sort());

    // Los que falten salen por su ISO en el mensaje de la prueba.
    expect(lista.filter((p) => !p.nombre || p.nombre === p.iso).map((p) => p.iso)).toEqual([]);
    expect(lista.filter((p) => !/^\p{RI}\p{RI}$/u.test(p.bandera)).map((p) => p.iso)).toEqual([]);
    expect(
      lista.filter((p) => p.codigo !== libreria.getCountryCallingCode(p.iso)).map((p) => p.iso),
    ).toEqual([]);
    expect(lista.every((p) => /^\d{1,3}$/.test(p.codigo))).toBe(true);
  });

  it("debe no repetir nombres y ordenar sin tildes", () => {
    const nombres = (T.listarPaises() as any[]).map((p) => p.nombre);
    expect(new Set(nombres).size).toBe(nombres.length);
    const orden = nombres.map(T.sinTildes);
    expect(orden).toEqual([...orden].sort());
  });

  it("debe usar Ecuador +593 por defecto y ante un ISO desconocido", () => {
    expect(T.PAIS_POR_DEFECTO).toBe("EC");
    const ecuador = { iso: "EC", nombre: "Ecuador", codigo: "593", bandera: "\u{1F1EA}\u{1F1E8}" };
    expect(T.obtenerPais(T.PAIS_POR_DEFECTO)).toEqual(ecuador);
    expect(T.obtenerPais("??")).toEqual(ecuador);
    expect(T.obtenerPais(undefined)).toEqual(ecuador);
  });

  it("debe buscar sin tildes, por código y por ISO", () => {
    const isos = (texto: string) => T.buscarPaises(texto).map((p: any) => p.iso);
    expect(isos("peru")).toEqual(["PE"]);
    expect(isos("PERÚ")).toEqual(["PE"]);
    expect(isos("espana")).toEqual(["ES"]);
    expect(isos("mexico")).toEqual(["MX"]);
    expect(isos("+593")).toEqual(["EC"]);
    expect(isos("593")).toEqual(["EC"]);
    expect(isos("ec")).toContain("EC");
    expect(isos("no existe")).toEqual([]);
    expect(isos("  ")).toHaveLength(libreria.getCountries().length);
  });
});

describe("app: prepararCriadero", () => {
  it("debe enviar solo nombre y país cuando lo opcional está vacío", () => {
    expect(
      F.prepararCriadero(
        { nombre: " El Gallo ", pais: "Ecuador", provincia: "", ciudad: "  ", telefono: " " },
        "EC",
      ),
    ).toEqual({ errores: [], datos: { nombre: "El Gallo", pais: "Ecuador" } });
  });

  it("debe enviar los opcionales con valor y el teléfono en E.164", () => {
    expect(
      F.prepararCriadero(
        { nombre: "G", pais: "Ecuador", provincia: " Loja ", ciudad: "Loja", telefono: "098 765 4321" },
        "EC",
      ).datos,
    ).toEqual({
      nombre: "G",
      pais: "Ecuador",
      provincia: "Loja",
      ciudad: "Loja",
      telefono: "+593987654321",
    });
  });

  it("debe no enviar nunca correoContacto aunque venga en el formulario", () => {
    const { datos } = F.prepararCriadero(
      { nombre: "G", pais: "Ecuador", correoContacto: "a@ejemplo.test" },
      "EC",
    );
    expect(Object.keys(datos).sort()).toEqual(["nombre", "pais"]);
  });

  it("debe devolver error y datos null con un teléfono no válido", () => {
    expect(F.prepararCriadero({ nombre: "G", pais: "Ecuador", telefono: "123" }, "EC")).toEqual({
      errores: [{ campo: "telefono", mensaje: T.MENSAJE_TELEFONO_NO_VALIDO }],
      datos: null,
    });
  });

  it.each([
    [{ nombre: " ", pais: "Ecuador" }, ["nombre"]],
    [{ nombre: "G", pais: "" }, ["pais"]],
    [{}, ["nombre", "pais"]],
    [null, ["nombre", "pais"]],
  ])("debe exigir nombre y país (%j)", (formulario, campos) => {
    const r = F.prepararCriadero(formulario, "EC");
    expect(r.errores.map((e: any) => e.campo)).toEqual(campos);
    expect(r.datos).toBeNull();
  });
});

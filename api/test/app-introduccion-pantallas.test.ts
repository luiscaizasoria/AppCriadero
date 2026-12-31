import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { buscar, cargarModulo, porDefecto, requerirDeLaApp, textos } from "./helpers/app-harness";

/*
 * Pantallas de la introducción para usuarios nuevos. Mismo patrón que
 * app-verificar-correo.test.ts (esbuild + dobles), con el arnés de helpers/app-harness.ts.
 */

const dash = (jaulas: number, aves: Record<string, number> = {}) => ({
  jaulas: { total: jaulas },
  aves: { activas: 0, vendidas: 0, fallecidas: 0, ...aves },
});
const INCOMPLETO = dash(0);
const COMPLETO = dash(1, { activas: 2 });

// ---------------------------------------------------------------- Recorrido

async function cargarRecorrido() {
  const almacen = { marcarRecorridoVisto: vi.fn(async () => true) };
  const h = await cargarModulo("screens/acceso/RecorridoScreens.js", {
    reales: /RecorridoPaso$/,
    dobles: () => ({
      "../../services/introduccion/introduccionAlmacen": almacen,
      "./componentesAcceso": { PantallaAcceso: "PantallaAcceso" },
    }),
  });
  const navigation = {
    navigate: vi.fn(),
    popToTop: vi.fn(),
    goBack: vi.fn(),
    addListener: vi.fn(() => vi.fn()),
  };
  return { h, almacen, navigation };
}

describe("app: recorrido de bienvenida", () => {
  it("debe mostrar la pantalla 1 con su texto, «1 de 3», «Siguiente» y «Saltar»", async () => {
    const { h, navigation } = await cargarRecorrido();
    const { arbol } = h.render(h.exports.Recorrido1Screen, { navigation });
    const t = textos(arbol);

    expect(t).toContain("Te damos la bienvenida");
    expect(t).toContain(
      "MiCriadero te ayuda a llevar el control de tus aves, tus jaulas y tus ventas en un solo lugar.",
    );
    expect(t).toContain("1 de 3");
    expect(buscar(arbol, "pantalla-recorrido-1")).toBeDefined();

    const sig = buscar(arbol, "recorrido-siguiente");
    expect(sig?.props.titulo).toBe("Siguiente");
    expect(sig?.props.accessibilityLabel).toBe("Siguiente, pantalla 2 de 3");
    const saltar = buscar(arbol, "recorrido-saltar");
    expect(saltar?.props.titulo).toBe("Saltar");
    expect(saltar?.props.accessibilityLabel).toBe("Saltar la introducción");
    expect(buscar(arbol, "recorrido-atras")).toBeUndefined();
  });

  it("debe avanzar con «Siguiente» de la pantalla 1 a la 2 y de la 2 a la 3", async () => {
    const { h, navigation } = await cargarRecorrido();
    buscar(h.render(h.exports.Recorrido1Screen, { navigation }).arbol, "recorrido-siguiente")?.props.onPress();
    expect(navigation.navigate).toHaveBeenLastCalledWith("Recorrido2");

    const r2 = h.render(h.exports.Recorrido2Screen, { navigation });
    expect(textos(r2.arbol)).toContain("Así se organiza");
    expect(textos(r2.arbol)).toContain("2 de 3");
    expect(buscar(r2.arbol, "recorrido-saltar")?.props.titulo).toBe("Saltar");
    expect(buscar(r2.arbol, "recorrido-siguiente")?.props.accessibilityLabel).toBe(
      "Siguiente, pantalla 3 de 3",
    );
    buscar(r2.arbol, "recorrido-siguiente")?.props.onPress();
    expect(navigation.navigate).toHaveBeenLastCalledWith("Recorrido3");
  });

  it.each([["Recorrido1Screen"], ["Recorrido2Screen"]])(
    "debe guardar «visto» y volver al formulario al tocar «Saltar» en %s",
    async (pantalla) => {
      const { h, almacen, navigation } = await cargarRecorrido();
      const { arbol } = h.render(h.exports[pantalla], { navigation });
      await buscar(arbol, "recorrido-saltar")?.props.onPress();

      expect(almacen.marcarRecorridoVisto).toHaveBeenCalledTimes(1);
      expect(navigation.popToTop).toHaveBeenCalledTimes(1);
    },
  );

  it("debe mostrar en la pantalla 3 «Crear mi criadero» y «Atrás», sin «Saltar»", async () => {
    const { h, navigation } = await cargarRecorrido();
    const { arbol } = h.render(h.exports.Recorrido3Screen, { navigation });

    expect(textos(arbol)).toContain("Todo queda en tu cuenta");
    expect(textos(arbol)).toContain("3 de 3");
    expect(buscar(arbol, "recorrido-siguiente")?.props.titulo).toBe("Crear mi criadero");
    expect(buscar(arbol, "recorrido-saltar")).toBeUndefined();
    const atras = buscar(arbol, "recorrido-atras");
    expect(atras?.props.titulo).toBe("Atrás");
    expect(atras?.props.accessibilityLabel).toBe("Atrás, volver a la pantalla 2 de 3");

    atras?.props.onPress();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it("debe guardar «visto» y llevar al formulario con «Crear mi criadero»", async () => {
    const { h, almacen, navigation } = await cargarRecorrido();
    const { arbol } = h.render(h.exports.Recorrido3Screen, { navigation });
    await buscar(arbol, "recorrido-siguiente")?.props.onPress();

    expect(almacen.marcarRecorridoVisto).toHaveBeenCalledTimes(1);
    expect(navigation.popToTop).toHaveBeenCalledTimes(1);
  });

  it("debe guardar «visto» con el botón atrás de Android solo en la pantalla 1", async () => {
    const { h, almacen, navigation } = await cargarRecorrido();
    const r1 = h.render(h.exports.Recorrido1Screen, { navigation });
    await h.correrEfectos(r1);
    expect(navigation.addListener).toHaveBeenCalledWith("beforeRemove", expect.any(Function));

    const escuchar = (navigation.addListener.mock.calls as any)[0][1];
    escuchar({ data: { action: { type: "NAVIGATE" } } });
    expect(almacen.marcarRecorridoVisto).not.toHaveBeenCalled();
    escuchar({ data: { action: { type: "GO_BACK" } } });
    expect(almacen.marcarRecorridoVisto).toHaveBeenCalledTimes(1);

    navigation.addListener.mockClear();
    await h.correrEfectos(h.render(h.exports.Recorrido2Screen, { navigation }));
    expect(navigation.addListener).not.toHaveBeenCalled();
  });

  it.each([["GO_BACK"], ["POP"], ["POP_TO_TOP"]])(
    "debe llamar una sola vez a marcarRecorridoVisto al salir de la pantalla 1 con atrás (%s) y luego «Saltar»",
    async (accion) => {
      const { h, almacen, navigation } = await cargarRecorrido();
      const r1 = h.render(h.exports.Recorrido1Screen, { navigation });
      await h.correrEfectos(r1);
      const escuchar = (navigation.addListener.mock.calls as any)[0][1];

      escuchar({ data: { action: { type: accion } } });
      await buscar(r1.arbol, "recorrido-saltar")?.props.onPress();
      escuchar({ data: { action: { type: "POP_TO_TOP" } } });

      expect(almacen.marcarRecorridoVisto).toHaveBeenCalledTimes(1);
    },
  );

  it("debe llamar una sola vez a marcarRecorridoVisto con «Saltar» y el atrás que dispara su popToTop", async () => {
    const { h, almacen, navigation } = await cargarRecorrido();
    const r1 = h.render(h.exports.Recorrido1Screen, { navigation });
    await h.correrEfectos(r1);
    const escuchar = (navigation.addListener.mock.calls as any)[0][1];
    // popToTop dispara beforeRemove con POP_TO_TOP durante la propia salida.
    navigation.popToTop.mockImplementation(() => escuchar({ data: { action: { type: "POP_TO_TOP" } } }));

    await buscar(r1.arbol, "recorrido-saltar")?.props.onPress();

    expect(navigation.popToTop).toHaveBeenCalledTimes(1);
    expect(almacen.marcarRecorridoVisto).toHaveBeenCalledTimes(1);
  });

  it("debe, en modo reabierto, terminar con «Terminar» en la pantalla 3", async () => {
    const h = await cargarModulo("screens/acceso/RecorridoPaso.js", {
      dobles: () => ({ "./componentesAcceso": { PantallaAcceso: "PantallaAcceso" } }),
    });
    const onSiguiente = vi.fn();
    const onAtras = vi.fn();
    const { arbol } = h.render(h.exports.default, {
      indice: 2,
      reabierto: true,
      onSiguiente,
      onSaltar: vi.fn(),
      onAtras,
    });

    expect(buscar(arbol, "pantalla-recorrido-3")?.type).toBe("ScrollView");
    const primario = buscar(arbol, "recorrido-siguiente");
    expect(primario?.props.titulo).toBe("Terminar");
    expect(primario?.props.accessibilityLabel).toBe("Terminar");
    expect(textos(arbol)).not.toContain("Crear mi criadero");
    primario?.props.onPress();
    expect(onSiguiente).toHaveBeenCalledTimes(1);
  });
});

// ------------------------------------------------------ SeleccionCriadero

async function cargarSeleccion(opciones: { lista?: unknown[]; lectura?: unknown; lecturaLanza?: boolean }) {
  const acceso = {
    listarCriaderos: vi.fn(async () => opciones.lista ?? []),
    crearCriadero: vi.fn(async (_datos: unknown) => "cri-nuevo"),
    seleccionarCriadero: vi.fn(async (_id: string) => undefined),
  };
  const validacion = { fallar: vi.fn(), limpiar: vi.fn(), props: () => ({}) };
  const almacen = {
    leerRecorrido: vi.fn(async () => {
      if (opciones.lecturaLanza) throw new Error("falla");
      return opciones.lectura ?? { ok: true, valor: null };
    }),
  };
  const h = await cargarModulo("screens/acceso/SeleccionCriaderoScreen.js", {
    reales: /(introduccionLogica|telefonoLogica|criaderoFormulario|paisesNombres)$/,
    dobles: () => ({
      "libphonenumber-js/min": requerirDeLaApp("libphonenumber-js/min"),
      "./CampoTelefono": porDefecto("CampoTelefono"),
      "../../api/accesoApi": acceso,
      "../../api/sesion": { cerrarSesion: vi.fn() },
      "../../services/introduccion/introduccionAlmacen": almacen,
      "../../components/useGuardaEnvio": porDefecto(() => (f: unknown) => f),
      "../../components/useValidacion": porDefecto(() => validacion),
      "./componentesAcceso": {
        PantallaAcceso: "PantallaAcceso",
        MensajeError: "MensajeError",
      },
    }),
  });
  const navigation = { navigate: vi.fn() };
  const r = h.render(h.exports.default, { navigation });
  await h.correrEfectos(r);

  /** Formulario abierto; el estado va por orden de useState (1: formulario, 7: país del teléfono). */
  const formulario = (valores: Record<string, string> = {}, iso = "EC") => {
    const estado: unknown[] = [];
    estado[0] = [];
    estado[1] = { nombre: "", pais: "Ecuador", provincia: "", ciudad: "", telefono: "", ...valores };
    estado[2] = true;
    estado[7] = iso;
    return h.render(h.exports.default, { navigation }, estado);
  };
  return { h, r, navigation, acceso, almacen, validacion, formulario };
}

describe("app: SeleccionCriadero con recorrido", () => {
  it("debe abrir Recorrido1 antes de mostrar el formulario con lista vacía y recorrido no visto", async () => {
    const { r, navigation, h } = await cargarSeleccion({ lista: [] });

    expect(navigation.navigate).toHaveBeenCalledWith("Recorrido1");
    // La pantalla de carga sigue hasta que se abre el recorrido; el formulario se fija después.
    const [, , ...resto] = r.setters;
    expect(resto.length).toBeGreaterThan(0);
    const ordenNavegar = navigation.navigate.mock.invocationCallOrder[0];
    const ordenLista = r.setters[0].mock.invocationCallOrder[1];
    expect(ordenNavegar).toBeLessThan(ordenLista);

    const cargando = h.render(h.exports.default, { navigation }, []);
    expect(buscar(cargando.arbol, "seleccion-cargando")).toBeDefined();
    expect(buscar(cargando.arbol, "pantalla-seleccion-criadero")).toBeUndefined();
  });

  it("debe mostrar el formulario sin recorrido con lista vacía y recorrido visto", async () => {
    const { r, navigation, h } = await cargarSeleccion({
      lista: [],
      lectura: { ok: true, valor: "visto" },
    });

    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(r.setters[0]).toHaveBeenLastCalledWith([]);
    expect(r.setters[2]).toHaveBeenLastCalledWith(true);

    const estado: unknown[] = [];
    estado[0] = [];
    estado[2] = true;
    const { arbol } = h.render(h.exports.default, { navigation }, estado);
    expect(buscar(arbol, "pantalla-seleccion-criadero")).toBeDefined();
    expect(textos(arbol)).toContain("Crea tu primer criadero para empezar.");
  });

  it("debe no abrir el recorrido si ya hay criaderos", async () => {
    const lista = [{ id: "c1", nombre: "Mi criadero" }];
    const { r, navigation, almacen } = await cargarSeleccion({ lista });

    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(almacen.leerRecorrido).not.toHaveBeenCalled();
    expect(r.setters[2]).toHaveBeenLastCalledWith(false);
  });

  it("debe omitir el recorrido si la lectura falla", async () => {
    const { r, navigation } = await cargarSeleccion({ lectura: { ok: false, valor: null } });
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(r.setters[2]).toHaveBeenLastCalledWith(true);
  });

  it("debe omitir el recorrido sin romper si la lectura lanza", async () => {
    const { r, navigation } = await cargarSeleccion({ lecturaLanza: true });
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(r.setters[0]).toHaveBeenLastCalledWith([]);
    expect(r.setters[2]).toHaveBeenLastCalledWith(true);
  });
});

describe("app: formulario «Nuevo criadero»", () => {
  it("debe mostrar provincia, ciudad y teléfono como opcionales y no pedir correo de contacto", async () => {
    const { formulario } = await cargarSeleccion({});
    const { arbol } = formulario();
    const etiqueta = (campo: string) => buscar(arbol, `criadero-campo-${campo}`)?.props.etiqueta;

    expect(etiqueta("nombre")).toBe("Nombre del criadero");
    expect(etiqueta("pais")).toBe("País");
    expect(etiqueta("provincia")).toMatch(/\(opcional\)$/);
    expect(etiqueta("ciudad")).toMatch(/\(opcional\)$/);
    expect(etiqueta("telefono")).toMatch(/\(opcional\)$/);
    expect(buscar(arbol, "criadero-campo-correoContacto")).toBeUndefined();
  });

  it("debe crear el criadero solo con nombre y país", async () => {
    const { formulario, acceso, validacion } = await cargarSeleccion({});
    const { arbol } = formulario({ nombre: " El Gallo " });
    await buscar(arbol, "seleccion-crear-criadero")?.props.onPress();

    expect(validacion.fallar).not.toHaveBeenCalled();
    expect(acceso.crearCriadero.mock.calls).toEqual([[{ nombre: "El Gallo", pais: "Ecuador" }]]);
    expect(acceso.seleccionarCriadero).toHaveBeenCalledWith("cri-nuevo");
  });

  it("debe enviar el teléfono en E.164 con el país elegido en el selector", async () => {
    const { formulario, acceso } = await cargarSeleccion({});
    const { arbol } = formulario({ nombre: "El Gallo", telefono: "321 123 4567" }, "CO");
    expect(buscar(arbol, "criadero-campo-telefono")?.props.iso).toBe("CO");
    await buscar(arbol, "seleccion-crear-criadero")?.props.onPress();

    expect(acceso.crearCriadero).toHaveBeenCalledWith({
      nombre: "El Gallo",
      pais: "Ecuador",
      telefono: "+573211234567",
    });
  });

  it("debe marcar el teléfono no válido y no llamar a la API", async () => {
    const { formulario, acceso, validacion } = await cargarSeleccion({});
    const { arbol } = formulario({ nombre: "El Gallo", telefono: "123" });
    await buscar(arbol, "seleccion-crear-criadero")?.props.onPress();

    expect(validacion.fallar).toHaveBeenCalledWith(["telefono"], [expect.stringContaining("teléfono")]);
    expect(acceso.crearCriadero).not.toHaveBeenCalled();
  });
});

// -------------------------------------------------------------- Tarjeta

async function montarTarjeta(opciones: { id?: string | null; lanza?: boolean } = {}) {
  const sesion = { obtenerCriaderoId: vi.fn(async () => (opciones.id === undefined ? "c1" : opciones.id)) };
  const almacen = {
    leerTarjeta: vi.fn(async () => ({ ok: true, valor: null as string | null })),
    guardarTarjeta: vi.fn(async () => true),
  };
  if (opciones.lanza) {
    almacen.leerTarjeta.mockRejectedValue(new Error("falla"));
  }
  // Cada llamada a cargarModulo crea un módulo nuevo (el conjunto de «vistas incompletas» es propio).
  const h = await cargarModulo("screens/acceso/TarjetaPrimerosPasos.js", {
    reales: /introduccionLogica$|ListaPrimerosPasos$/,
    dobles: () => ({
      "../../api/sesion": sesion,
      "../../services/introduccion/introduccionAlmacen": almacen,
    }),
  });
  const navigation = { navigate: vi.fn() };

  /** Monta la tarjeta con `data`, ejecuta el efecto y devuelve el árbol resultante. */
  async function vista(data: unknown, valorGuardado: string | null = null, idCriadero = "c1") {
    if (!opciones.lanza) {
      almacen.leerTarjeta.mockResolvedValue({ ok: true, valor: valorGuardado });
    }
    const r1 = h.render(h.exports.default, { data, navigation });
    await h.correrEfectos(r1);
    const llamada = r1.setters[0].mock.calls.at(-1)?.[0];
    const estado = llamada ?? { accion: "nada", pasos: null };
    const r2 = h.render(h.exports.default, { data, navigation }, [estado, idCriadero]);
    return { r1, r2, estado };
  }

  return { h, almacen, navigation, sesion, vista };
}

describe("app: tarjeta «Primeros pasos»", () => {
  it("debe no mostrarse con data nula", async () => {
    const t = await montarTarjeta();
    const { r2 } = await t.vista(null);
    expect(r2.arbol).toBeNull();
    expect(t.almacen.guardarTarjeta).not.toHaveBeenCalled();
  });

  it.each([["oculta"], ["completada"]])("debe no mostrarse si está %s", async (valor) => {
    const t = await montarTarjeta();
    const { r2 } = await t.vista(INCOMPLETO, valor);
    expect(r2.arbol).toBeNull();
    expect(t.almacen.guardarTarjeta).not.toHaveBeenCalled();
  });

  it("debe no mostrarse ni lanzar si la lectura falla o no hay criadero", async () => {
    const falla = await montarTarjeta({ lanza: true });
    const a = await falla.vista(INCOMPLETO);
    expect(a.r2.arbol).toBeNull();

    const sin = await montarTarjeta({ id: null });
    const b = await sin.vista(INCOMPLETO);
    expect(b.r2.arbol).toBeNull();
    expect(sin.almacen.leerTarjeta).not.toHaveBeenCalled();
  });

  it("debe mostrar los 3 pasos con «Listo» y «Pendiente» en texto y el avance", async () => {
    const t = await montarTarjeta();
    const { r2 } = await t.vista(INCOMPLETO);
    const txt = textos(r2.arbol);

    expect(buscar(r2.arbol, "primeros-pasos-tarjeta")).toBeDefined();
    expect(txt).toContain("Primeros pasos");
    expect(txt).toContain("1 de 3 listos");
    expect(txt).toContain("Crear tu criadero");
    expect(txt).toContain("Crear tu primera jaula");
    expect(txt).toContain("Registrar tu primera ave");
    expect(txt.filter((x) => x === "Listo")).toHaveLength(1);
    expect(txt.filter((x) => x === "Pendiente")).toHaveLength(2);
    expect(buscar(r2.arbol, "primeros-pasos-ocultar")?.props.accessibilityLabel).toBe(
      "Ocultar primeros pasos. Puedes verlos de nuevo en Más.",
    );
  });

  it("debe mostrar «2 de 3 listos» y solo el botón del ave con jaula y sin aves", async () => {
    const t = await montarTarjeta();
    const { r2 } = await t.vista(dash(1));
    expect(textos(r2.arbol)).toContain("2 de 3 listos");
    expect(buscar(r2.arbol, "primeros-pasos-crear-jaula")).toBeUndefined();
    expect(buscar(r2.arbol, "primeros-pasos-registrar-ave")).toBeDefined();
  });

  it("debe llevar a NuevaJaula y NuevaAve con «Crear jaula» y «Registrar ave»", async () => {
    const t = await montarTarjeta();
    const { r2 } = await t.vista(INCOMPLETO);
    const jaula = buscar(r2.arbol, "primeros-pasos-crear-jaula");
    const ave = buscar(r2.arbol, "primeros-pasos-registrar-ave");

    expect(jaula?.props.titulo).toBe("Crear jaula");
    expect(ave?.props.titulo).toBe("Registrar ave");
    jaula?.props.onPress();
    expect(t.navigation.navigate).toHaveBeenLastCalledWith("NuevaJaula");
    ave?.props.onPress();
    expect(t.navigation.navigate).toHaveBeenLastCalledWith("NuevaAve");
  });

  it("debe guardar «oculta» y quitar la tarjeta al tocar «Ocultar»", async () => {
    const t = await montarTarjeta();
    const { r2 } = await t.vista(INCOMPLETO);
    await buscar(r2.arbol, "primeros-pasos-ocultar")?.props.onPress();

    expect(t.almacen.guardarTarjeta).toHaveBeenCalledWith("c1", "oculta");
    expect(r2.setters[0]).toHaveBeenCalledWith({ accion: "nada", pasos: null });
  });

  it("debe guardar «completada» y mostrar «¡Listo!» al completar tras verla incompleta", async () => {
    const t = await montarTarjeta();
    await t.vista(INCOMPLETO);
    expect(t.almacen.guardarTarjeta).not.toHaveBeenCalled();

    const { r2 } = await t.vista(COMPLETO);
    expect(t.almacen.guardarTarjeta).toHaveBeenCalledWith("c1", "completada");
    expect(textos(r2.arbol)).toContain("¡Listo! Ya tienes criadero, jaula y ave.");
    expect(buscar(r2.arbol, "primeros-pasos-cerrar")?.props.titulo).toBe("Cerrar");

    buscar(r2.arbol, "primeros-pasos-cerrar")?.props.onPress();
    expect(r2.setters[0]).toHaveBeenCalledWith({ accion: "nada", pasos: null });
  });

  it("debe guardar «completada» sin mostrar «¡Listo!» si nunca se vio incompleta", async () => {
    const t = await montarTarjeta();
    const { r2 } = await t.vista(COMPLETO);

    expect(t.almacen.guardarTarjeta).toHaveBeenCalledWith("c1", "completada");
    expect(r2.arbol).toBeNull();
  });
});

// ------------------------------------- Tarjeta: carrera, guardado y aviso

const tick = () => new Promise((resolver) => setTimeout(resolver, 0));

function diferida<T>() {
  let resolver!: (v: T) => void;
  let rechazar!: (e: unknown) => void;
  const promesa = new Promise<T>((r, j) => {
    resolver = r;
    rechazar = j;
  });
  return { promesa, resolver, rechazar };
}

/** Monta y ejecuta el efecto sin esperar; devuelve el render y sus limpiezas. */
function lanzar(t: Awaited<ReturnType<typeof montarTarjeta>>, data: unknown) {
  const r = t.h.render(t.h.exports.default, { data, navigation: t.navigation });
  const limpiezas = r.efectos.map((e) => e());
  return { r, limpiar: () => limpiezas.forEach((l) => typeof l === "function" && l()) };
}

describe("app: tarjeta «Primeros pasos», concurrencia y guardado", () => {
  it("debe cancelar la ejecución obsoleta sin guardar y mostrar «¡Listo!» en la siguiente", async () => {
    const t = await montarTarjeta();
    await t.vista(INCOMPLETO);

    const lectura = diferida<{ ok: boolean; valor: string | null }>();
    t.almacen.leerTarjeta.mockImplementationOnce(() => lectura.promesa as any);
    const a = lanzar(t, COMPLETO);
    await tick();
    expect(t.almacen.leerTarjeta).toHaveBeenCalledTimes(2);

    // `data` cambia: React limpia la ejecución A antes de lanzar la B.
    a.limpiar();
    lectura.resolver({ ok: true, valor: null });
    await tick();
    expect(t.almacen.guardarTarjeta).not.toHaveBeenCalled();
    a.r.setters.forEach((s) => expect(s).not.toHaveBeenCalled());

    t.almacen.leerTarjeta.mockResolvedValue({ ok: true, valor: null });
    const b = lanzar(t, dash(1, { activas: 3 }));
    await tick();
    expect(t.almacen.guardarTarjeta).toHaveBeenCalledTimes(1);
    expect(t.almacen.guardarTarjeta).toHaveBeenCalledWith("c1", "completada");
    const estado = b.r.setters[0].mock.calls.at(-1)?.[0];
    expect(estado.accion).toBe("listo");
    const vista = t.h.render(t.h.exports.default, { data: COMPLETO, navigation: t.navigation }, [estado, "c1", true]);
    expect(textos(vista.arbol)).toContain("¡Listo! Ya tienes criadero, jaula y ave.");
  });

  it("debe mantener el aviso «¡Listo!» tras un nuevo data completo hasta pulsar «Cerrar»", async () => {
    const t = await montarTarjeta();
    await t.vista(INCOMPLETO);
    const listo = await t.vista(COMPLETO);
    expect(textos(listo.r2.arbol)).toContain("¡Listo! Ya tienes criadero, jaula y ave.");

    // Nuevo refresco: el almacén ya dice «completada» (decisión «nada»), pero el aviso sigue.
    const refresco = await t.vista(dash(1, { activas: 5 }), "completada");
    expect(refresco.estado.accion).toBe("nada");
    expect(refresco.r1.setters[2]).not.toHaveBeenCalledWith(false);

    const conAviso = t.h.render(
      t.h.exports.default,
      { data: COMPLETO, navigation: t.navigation },
      [refresco.estado, "c1", true],
    );
    expect(textos(conAviso.arbol)).toContain("¡Listo! Ya tienes criadero, jaula y ave.");
    buscar(conAviso.arbol, "primeros-pasos-cerrar")?.props.onPress();
    expect(conAviso.setters[2]).toHaveBeenCalledWith(false);

    const cerrado = t.h.render(t.h.exports.default, { data: COMPLETO, navigation: t.navigation }, [
      { accion: "nada", pasos: null },
      "c1",
      false,
    ]);
    expect(cerrado.arbol).toBeNull();
  });

  it("debe guardar «completada» una sola vez por criadero tras varios refrescos completos", async () => {
    const t = await montarTarjeta();
    await t.vista(INCOMPLETO);
    await t.vista(COMPLETO);
    await t.vista(dash(2, { activas: 1 }));
    await t.vista(dash(3, { activas: 9 }));
    expect(t.almacen.guardarTarjeta).toHaveBeenCalledTimes(1);
    expect(t.almacen.guardarTarjeta).toHaveBeenCalledWith("c1", "completada");

    // Otro criadero tiene su propio guardado.
    t.sesion.obtenerCriaderoId.mockResolvedValue("c2");
    await t.vista(COMPLETO);
    await t.vista(COMPLETO);
    expect(t.almacen.guardarTarjeta).toHaveBeenCalledTimes(2);
    expect(t.almacen.guardarTarjeta).toHaveBeenLastCalledWith("c2", "completada");
  });

  it("debe reintentar el guardado en la siguiente ejecución si falla", async () => {
    const t = await montarTarjeta();
    t.almacen.guardarTarjeta.mockRejectedValueOnce(new Error("disco lleno"));
    await t.vista(COMPLETO);
    expect(t.almacen.guardarTarjeta).toHaveBeenCalledTimes(1);

    await t.vista(COMPLETO);
    expect(t.almacen.guardarTarjeta).toHaveBeenCalledTimes(2);

    await t.vista(COMPLETO);
    expect(t.almacen.guardarTarjeta).toHaveBeenCalledTimes(2);
  });

  it("debe marcar «completada» sin aviso una cuenta que ya lo tenía todo, aun con varios refrescos", async () => {
    const t = await montarTarjeta();
    const a = await t.vista(COMPLETO);
    const b = await t.vista(COMPLETO);

    expect(t.almacen.guardarTarjeta).toHaveBeenCalledTimes(1);
    expect(a.estado.accion).toBe("nada");
    expect(b.estado.accion).toBe("nada");
    expect(a.r1.setters[2]).not.toHaveBeenCalledWith(true);
    expect(a.r2.arbol).toBeNull();
    expect(b.r2.arbol).toBeNull();
  });
});

// ------------------------------------------------------ PrimerosPasos

async function montarPrimerosPasos(data: unknown) {
  const repo = { obtenerDashboard: vi.fn(async () => data) };
  const atras = { remove: vi.fn() };
  const back = { addEventListener: vi.fn(() => atras) };
  const h = await cargarModulo("screens/acceso/PrimerosPasosScreen.js", {
    reales: /introduccionLogica$|ListaPrimerosPasos$|RecorridoPaso$/,
    dobles: ({ react }) => ({
      "react-native": {
        View: "View",
        Text: "Text",
        ScrollView: "ScrollView",
        StyleSheet: { create: (e: unknown) => e },
        BackHandler: back,
      },
      "@react-navigation/native": { useFocusEffect: react.useEffect },
      "../../repositories/DashboardRepository": repo,
      "./componentesAcceso": { PantallaAcceso: "PantallaAcceso" },
    }),
  });
  const navigation = { navigate: vi.fn() };

  async function cargada() {
    const r1 = h.render(h.exports.default, { navigation });
    await h.correrEfectos(r1);
    const pasos = r1.setters[0].mock.calls.at(-1)?.[0];
    return { r1, pasos };
  }

  const conEstado = (pasos: unknown, recorrido: number | null = null) =>
    h.render(h.exports.default, { navigation }, [pasos, false, null, recorrido]);

  return { h, repo, back, atras, navigation, cargada, conEstado };
}

describe("app: pantalla «Primeros pasos» de Más", () => {
  it("debe mostrar el estado actual cargado del dashboard", async () => {
    const t = await montarPrimerosPasos(dash(1));
    const { r1, pasos } = await t.cargada();
    expect(t.repo.obtenerDashboard).toHaveBeenCalledTimes(1);
    expect(r1.setters[1]).toHaveBeenCalledWith(true);
    expect(r1.setters[1]).toHaveBeenLastCalledWith(false);

    const { arbol } = t.conEstado(pasos);
    const txt = textos(arbol);
    expect(buscar(arbol, "pantalla-primeros-pasos")).toBeDefined();
    expect(txt).toContain("2 de 3 listos");
    expect(txt).not.toContain("Ya completaste todos los pasos.");
    expect(buscar(arbol, "primeros-pasos-ver-recorrido")?.props.titulo).toBe("Ver el recorrido");
  });

  it("debe mostrar «Ya completaste todos los pasos.» solo con los tres hechos", async () => {
    const t = await montarPrimerosPasos(COMPLETO);
    const { pasos } = await t.cargada();
    expect(textos(t.conEstado(pasos).arbol)).toContain("Ya completaste todos los pasos.");
  });

  it("debe llevar a NuevaJaula y NuevaAve desde la lista", async () => {
    const t = await montarPrimerosPasos(INCOMPLETO);
    const { pasos } = await t.cargada();
    const { arbol } = t.conEstado(pasos);
    buscar(arbol, "primeros-pasos-crear-jaula")?.props.onPress();
    expect(t.navigation.navigate).toHaveBeenLastCalledWith("NuevaJaula");
    buscar(arbol, "primeros-pasos-registrar-ave")?.props.onPress();
    expect(t.navigation.navigate).toHaveBeenLastCalledWith("NuevaAve");
  });

  it("debe abrir el recorrido en modo reabierto con «Ver el recorrido»", async () => {
    const t = await montarPrimerosPasos(INCOMPLETO);
    const { pasos } = await t.cargada();
    const lista = t.conEstado(pasos);
    buscar(lista.arbol, "primeros-pasos-ver-recorrido")?.props.onPress();
    expect(lista.setters[3]).toHaveBeenCalledWith(0);

    const paso1 = t.conEstado(pasos, 0).arbol;
    expect(buscar(paso1, "pantalla-recorrido-1")?.type).toBe("ScrollView");
    expect(textos(paso1)).toContain("Te damos la bienvenida");
    expect(buscar(paso1, "pantalla-primeros-pasos")).toBeUndefined();
  });

  it("debe avanzar por el recorrido y terminar con «Terminar» volviendo a la lista", async () => {
    const t = await montarPrimerosPasos(INCOMPLETO);
    const { pasos } = await t.cargada();

    const p1 = t.conEstado(pasos, 0);
    buscar(p1.arbol, "recorrido-siguiente")?.props.onPress();
    expect(p1.setters[3]).toHaveBeenLastCalledWith(1);

    const p3 = t.conEstado(pasos, 2);
    const terminar = buscar(p3.arbol, "recorrido-siguiente");
    expect(terminar?.props.titulo).toBe("Terminar");
    terminar?.props.onPress();
    expect(p3.setters[3]).toHaveBeenLastCalledWith(null);
    expect(t.navigation.navigate).not.toHaveBeenCalled();

    buscar(p3.arbol, "recorrido-atras")?.props.onPress();
    expect(p3.setters[3]).toHaveBeenLastCalledWith(1);
  });

  it("debe retroceder por el recorrido con el botón atrás de Android y salir al llegar al inicio", async () => {
    const t = await montarPrimerosPasos(INCOMPLETO);
    const { pasos } = await t.cargada();

    const r = t.conEstado(pasos, 1);
    await t.h.correrEfectos(r);
    expect(t.back.addEventListener).toHaveBeenCalledWith("hardwareBackPress", expect.any(Function));
    const alAtras = (t.back.addEventListener.mock.calls as any)[0][1];
    expect(alAtras()).toBe(true);
    const actualizar = r.setters[3].mock.calls.at(-1)?.[0];
    expect(actualizar(2)).toBe(1);
    expect(actualizar(0)).toBeNull();
  });

  it("debe no mostrar el indicador de carga al volver con los pasos ya cargados", async () => {
    const t = await montarPrimerosPasos(dash(1));
    const { pasos } = await t.cargada();
    const tiene = (n: any, tipo: string): boolean =>
      Array.isArray(n)
        ? n.some((x) => tiene(x, tipo))
        : !!n && typeof n === "object" && (n.type === tipo || tiene(n.props?.children, tipo));

    // Al enfocar de nuevo, cargar() pone cargando=true con los pasos ya en estado.
    const vuelta = t.h.render(t.h.exports.default, { navigation: t.navigation }, [pasos, true, null, null]);
    expect(tiene(vuelta.arbol, "EstadoCarga")).toBe(false);
    expect(buscar(vuelta.arbol, "pantalla-primeros-pasos")).toBeDefined();

    // Control: sin pasos cargados sí aparece el indicador.
    const primera = t.h.render(t.h.exports.default, { navigation: t.navigation }, [null, true, null, null]);
    expect(tiene(primera.arbol, "EstadoCarga")).toBe(true);
  });

  it.each([["resuelve"], ["falla"]])("debe no actualizar el estado si se desmonta antes de que la carga %s", async (modo) => {
    const t = await montarPrimerosPasos(dash(1));
    const carga = diferida<unknown>();
    t.repo.obtenerDashboard.mockImplementation(() => carga.promesa as any);

    const r = t.h.render(t.h.exports.default, { navigation: t.navigation });
    const limpiezas = r.efectos.map((e) => e());
    await tick();
    expect(r.setters[1]).toHaveBeenCalledWith(true);

    // Desmontaje antes de que responda la red.
    limpiezas.forEach((l) => typeof l === "function" && l());
    if (modo === "resuelve") {
      carga.resolver(dash(1));
    } else {
      carga.rechazar(new Error("Sin conexión"));
    }
    await tick();

    expect(r.setters[0]).not.toHaveBeenCalled();
    expect(r.setters[1]).not.toHaveBeenCalledWith(false);
    expect(r.setters[2]).not.toHaveBeenCalledWith(expect.objectContaining({ message: expect.anything() }));
  });

  it("debe mostrar el error con «Reintentar» si falla la carga", async () => {
    const t = await montarPrimerosPasos(null);
    t.repo.obtenerDashboard.mockRejectedValue(new Error("Sin conexión"));
    const r1 = t.h.render(t.h.exports.default, { navigation: t.navigation });
    await t.h.correrEfectos(r1);
    expect(r1.setters[2]).toHaveBeenLastCalledWith(expect.objectContaining({ message: "Sin conexión" }));
  });
});

// ------------------------------------------- Regresión V1 (USAR_API falso)

describe("app: modo SQLite (V1) no cambia", () => {
  /*
   * InicioScreen y MasMenuScreen son demasiado grandes para el patrón de dobles; se
   * comprueba por lectura de código que el bloque solo existe con USAR_API.
   */
  const fuente = (ruta: string) =>
    readFileSync(fileURLToPath(new URL(`../../src/${ruta}`, import.meta.url)), "utf8");

  it("debe cargar la tarjeta en Inicio solo con USAR_API", () => {
    const src = fuente("screens/InicioScreen.js");
    expect(src).toMatch(/TarjetaPrimerosPasos\s*=\s*USAR_API\s*\?\s*require\(['"]\.\/acceso\/TarjetaPrimerosPasos['"]\)\.default\s*:\s*null/);
    expect(src).toMatch(/USAR_API\s*&&\s*<TarjetaPrimerosPasos/);
    expect(src.match(/<TarjetaPrimerosPasos/g)).toHaveLength(1);
    expect(src).not.toMatch(/import[^;]*TarjetaPrimerosPasos/);
  });

  it("debe mostrar la fila «Primeros pasos» en Más solo con USAR_API", () => {
    const src = fuente("screens/MasMenuScreen.js");
    expect(src).toMatch(/USAR_API\s*&&\s*<MasFila[^>]*titulo="Primeros pasos"/);
    expect(src.match(/titulo="Primeros pasos"/g)).toHaveLength(1);
  });

  it("debe registrar la pantalla PrimerosPasos en la pila de Más solo con USAR_API", () => {
    const src = fuente("navigation/MasStackNavigator.js");
    expect(src).toMatch(/USAR_API\s*&&[\s\S]{0,120}name="PrimerosPasos"/);
    expect(src).not.toMatch(/import[^;]*PrimerosPasosScreen/);
  });
});

import { beforeAll, describe, expect, it } from "vitest";
import { cargarModulo } from "./helpers/app-harness";
import { enZona, instanteLocal, type Zona } from "./helpers/zona-horaria";

/* Contenido y HTML de la ficha en PDF de un ave (lógica pura). */

let D: Record<string, any>;
let H: Record<string, any>;

beforeAll(async () => {
  const reales = /(theme\/colors|\/fichaAve\w+)$/;
  D = (await cargarModulo("services/fichaAve/fichaAveDatos.js", { reales })).exports;
  H = (await cargarModulo("services/fichaAve/fichaAveHtml.js", { reales })).exports;
});

const JPEG = "data:image/jpeg;base64,/9j/AAAA";
const JPEG_PADRE = "data:image/jpeg;base64,/9j/PADRE";
const JPEG_MADRE = "data:image/jpeg;base64,/9j/MADRE";
const HOY = "2026-12-31";

const AVE = {
  id: "ave-1",
  codigo: "A-01",
  nombre: "Relámpago",
  raza: "Kikirikí",
  sexo: "MACHO",
  origen: "COMPRADA",
  fecha_nacimiento: "2025-03-04",
  edad_meses_compra: 1,
  fecha_ingreso: "2025-05-06",
  criadero_origen: "Las Palmas",
  peso_gramos: 850,
  altura_cm: 30.5,
  largo_cm: 25,
  caracteristicas: "Cresta rosa",
  foto_uri: "k/actual.jpg",
};

/** Con nacimiento conocido: su edad no es aproximada. */
const NACIDA = { ...AVE, origen: "NACIDA_CRIADERO" };

const CRIADERO = { nombre: "El Gallo", ciudad: "Loja", correoCuenta: "cuenta@ejemplo.test" };

const evoluciones = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `e${String(i).padStart(3, "0")}`,
    fecha: instanteLocal(2026, 1, 1 + i),
    observacion: i === 0 ? "Registro inicial" : null,
    foto_uri: `k/${i}.jpg`,
  }));

const construir = (datos: Record<string, unknown> = {}) =>
  D.construirFicha({ ave: AVE, criadero: CRIADERO, hoy: HOY, ...datos });

function html(datos: Record<string, unknown> = {}, extra: Record<string, unknown> = {}): string {
  const ficha = construir(datos);
  return H.construirHtmlFicha({
    ficha,
    imagenDestacada: JPEG,
    fotos: ficha.fotos.map((f: any) => ({ ...f, imagen: JPEG })),
    generadoEn: new Date(2026, 11, 31),
    ...extra,
  });
}

const cuenta = (texto: string, trozo: string) => texto.split(trozo).length - 1;
/** Sin la hoja de estilos: las fuentes en base64 pueden contener cualquier palabra. */
const sinEstilos = (documento: string) => documento.replace(/<style>[\s\S]*?<\/style>/, "");
const hojas = (documento: string) => documento.split('<section class="pagina">').slice(1);
const fichas = (lista: any[]) => Object.fromEntries(lista.map((d) => [d.etiqueta, d.valor]));
/** Trozos del árbol: padre, madre y ave. */
const personas = (documento: string) => documento.split('<div class="persona').slice(1);
const codigosHermanos = (documento: string) =>
  [...(documento.match(/<div class="codigos">(.*?)<\/div>/)?.[1] ?? "").matchAll(/<span>(.*?)<\/span>/g)].map(
    (m) => m[1],
  );

describe("app: datos de la ficha del ave", () => {
  it("debe incluir los datos del ave con su formato", () => {
    const ficha = construir();
    expect(ficha).toMatchObject({ codigo: "A-01", raza: "Kikirikí", caracteristicas: "Cresta rosa" });
    expect(fichas(ficha.datos)).toEqual({
      Nombre: "Relámpago",
      Sexo: "Macho",
      "Nacimiento estimado": "4 mar 2025",
      Origen: "Comprada",
      "Edad al ingresar": "1 mes",
      "Fecha de ingreso": "6 may 2025",
      "Criadero de origen": "Las Palmas",
      Peso: "850 g",
      Altura: "30.5 cm",
      Largo: "25 cm",
    });
  });

  it("debe omitir los campos vacíos y los de compra en un ave nacida en el criadero", () => {
    const ficha = construir({
      ave: { ...AVE, origen: "NACIDA_CRIADERO", nombre: null, raza: " ", peso_gramos: "", largo_cm: null },
    });
    expect(ficha.raza).toBeNull();
    expect(ficha.datos.map((d: any) => d.etiqueta)).toEqual([
      "Sexo",
      "Fecha de nacimiento",
      "Origen",
      "Altura",
    ]);
  });

  it("debe incluir el correo de la cuenta y la ciudad solo si existe", () => {
    expect(construir({ criadero: { ...CRIADERO, ciudad: null } }).criadero).toEqual({
      nombre: "El Gallo",
      ciudad: null,
      correo: "cuenta@ejemplo.test",
    });
    expect(html()).toContain("cuenta@ejemplo.test");
    expect(html()).toContain("Loja");
    expect(sinEstilos(html({ criadero: { ...CRIADERO, ciudad: null } }))).not.toContain("Loja");
  });

  it("debe no incluir jaula, sanidad, alimentación, salud, huevos, ventas, causa de muerte ni importes aunque vengan en los objetos", () => {
    const ajenos = Object.fromEntries(
      [
        "jaula_id",
        "jaula_codigo",
        "jaula_nombre",
        "sanidad",
        "alimentacion",
        "bebida",
        "estado_salud",
        "diagnostico",
        "medicamento",
        "huevos",
        "comprador",
        "celular",
        "causa",
        "detalle",
        "ciudad_destino",
        "cooperativa_envio",
        "valor_venta",
        "valor_envio",
        "precio_compra",
        "valor_compra",
        "metodo_envio",
        "observacion",
      ].map((campo) => [campo, `PRIVADO-${campo}`]),
    );
    const ave = { ...AVE, ...ajenos, estado: "FALLECIDA", padre_id: "p", madre_id: "m" };
    const datos = {
      ave,
      padre: { ...ave, id: "p" },
      madre: { ...ave, id: "m" },
      criadero: { ...CRIADERO, ...ajenos },
      aves: [
        { ...ave, id: "h1", codigo: "H-1" },
        { ...ave, id: "h2", codigo: "H-2", padre_id: "ave-1" },
      ],
      evoluciones: evoluciones(4).map((e) => ({ ...e, ...ajenos })),
      muertes: { ave: "2026-06-01", padre: "2026-06-01", madre: "2026-06-01" },
    };

    expect(JSON.stringify(construir(datos))).not.toContain("PRIVADO");
    const documento = html(datos);
    expect(documento).toContain("H-1");
    expect(documento).not.toContain("PRIVADO");
    expect(sinEstilos(documento)).not.toMatch(
      /jaula|sanidad|alimentaci|bebida|salud|huevo|venta|precio|importe|comprador|celular|causa|\$/i,
    );
  });
});

describe("app: edad y estado en la ficha", () => {
  it("debe mostrar la edad actual y el estado de un ave activa o vendida", () => {
    for (const [estado, texto] of [
      ["ACTIVA", "Activa"],
      ["VENDIDA", "Vendida"],
    ]) {
      const ficha = construir({ ave: { ...NACIDA, estado } });
      expect(ficha.estado).toEqual({ codigo: estado, texto });
      expect(ficha.edad).toEqual({ etiqueta: "Edad actual", valor: "1 año y 9 meses" });
      expect(html({ ave: { ...NACIDA, estado } })).toContain("Edad actual: 1 año y 9 meses");
    }
  });

  it("debe mostrar la edad al fallecer con la fecha de la baja", () => {
    const datos = { ave: { ...NACIDA, estado: "FALLECIDA" }, muertes: { ave: instanteLocal(2026, 4, 4) } };
    expect(construir(datos).edad).toEqual({ etiqueta: "Edad al fallecer", valor: "1 año y 1 mes" });
    expect(html(datos)).toContain("Edad al fallecer: 1 año y 1 mes");
    expect(html(datos)).not.toContain("Edad actual");
  });

  it("debe omitir la edad de un ave fallecida sin fecha de baja", () => {
    const datos = { ave: { ...AVE, estado: "FALLECIDA" } };
    expect(construir(datos).edad).toBeNull();
    expect(html(datos)).not.toMatch(/Edad actual|Edad al fallecer/);
    expect(html(datos)).toContain("Fallecida");
  });

  it("debe marcar como aproximada la edad de una comprada sin nacimiento", () => {
    const ave = { ...AVE, fecha_nacimiento: null };
    expect(construir({ ave }).edad.valor).toBe("1 año y 8 meses (aprox.)");
  });

  it("debe marcar «(aprox.)» todas las edades de una comprada con fecha de nacimiento", () => {
    const padre = { codigo: "P-1", origen: "COMPRADA", fecha_nacimiento: "2024-12-31" };
    const viva = {
      padre,
      madre: { ...padre, codigo: "M-1", estado: "FALLECIDA" },
      muertes: { madre: "2025-12-31" },
      evoluciones: [{ id: "1", fecha: instanteLocal(2026, 3, 4), foto_uri: "k/1.jpg" }],
    };
    const ficha = construir(viva);
    expect(ficha.edad).toEqual({ etiqueta: "Edad actual", valor: "1 año y 9 meses (aprox.)" });
    expect(ficha.padre.edad).toEqual({ etiqueta: "Edad actual", valor: "2 años (aprox.)" });
    expect(ficha.madre.edad).toEqual({ etiqueta: "Edad al fallecer", valor: "1 año (aprox.)" });
    expect(ficha.fotos[0].edad).toBe("1 año (aprox.)");

    const muerta = construir({ ave: { ...AVE, estado: "FALLECIDA" }, muertes: { ave: "2026-04-04" } });
    expect(muerta.edad).toEqual({ etiqueta: "Edad al fallecer", valor: "1 año y 1 mes (aprox.)" });

    const documento = html(viva);
    expect(documento).toContain("Nacimiento estimado");
    expect(documento).not.toContain("Fecha de nacimiento");
    // Ninguna edad en años sale sin la marca.
    const edades = [...sinEstilos(documento).matchAll(/\d+ años?( y \d+ mes(es)?)?( \(aprox\.\))?/g)];
    expect(edades.length).toBeGreaterThanOrEqual(5);
    expect(edades.every((m) => m[0].endsWith("(aprox.)"))).toBe(true);
  });

  it("debe no marcar como aproximada ni estimada una nacida en el criadero", () => {
    const documento = html({ ave: NACIDA, evoluciones: evoluciones(2) });
    expect(documento).toContain("Fecha de nacimiento");
    expect(documento).not.toMatch(/aprox\.|Nacimiento estimado/);
  });
});

describe("app: fechas de la ficha en la zona del teléfono", () => {
  const INSTANTE = "2027-01-01T01:00:00.000Z";

  it.each<[Zona, string, string]>([
    ["America/Guayaquil", "31 dic 2026", "11 meses"],
    ["UTC", "1 ene 2027", "1 año"],
  ])("debe usar en %s el día local de la foto, el registro y la baja", (zona, dia, edad) => {
    enZona(zona, () => {
      const datos = {
        ave: {
          ...NACIDA,
          estado: "FALLECIDA",
          fecha_nacimiento: "2026-01-01",
          fecha_creacion: "2027-01-01 01:00:00",
        },
        evoluciones: [{ id: "1", fecha: INSTANTE, foto_uri: "k/1.jpg" }],
        muertes: { ave: INSTANTE },
      };
      const ficha = construir(datos);
      expect(ficha.fotos[0]).toMatchObject({ fecha: dia, edad });
      expect(ficha.edad).toEqual({ etiqueta: "Edad al fallecer", valor: edad });
      expect(fichas(ficha.adicional)["Fecha de registro"]).toBe(dia);
      expect(html(datos)).toContain(
        `<div class="fecha corta">${dia}</div><div class="edad corta">${edad}</div>`,
      );
    });
  });

  it.each<Zona>(["America/Guayaquil", "UTC", "Pacific/Kiritimati"])(
    "debe no mover en %s el nacimiento ni el ingreso",
    (zona) => enZona(zona, () => {
      for (const hora of ["", "T00:00:00.000Z"]) {
        const ave = { ...AVE, fecha_nacimiento: `2026-01-01${hora}`, fecha_ingreso: `2026-02-01${hora}` };
        expect(fichas(construir({ ave }).datos)).toMatchObject({
          "Nacimiento estimado": "1 ene 2026",
          "Fecha de ingreso": "1 feb 2026",
        });
      }
    }),
  );
});

describe("app: padres en la ficha", () => {
  const conPadres = {
    ave: { ...AVE, padre_codigo: "P-1", madre_codigo: "M-1" },
    padre: { codigo: "P-1", raza: "Sebright", sexo: "MACHO", fecha_nacimiento: "2024-12-31", foto_uri: "k/p.jpg" },
    madre: { codigo: "M-1", raza: null, sexo: "HEMBRA" },
  };

  it("debe usar «Desconocido» y el icono para el padre y la madre sin registrar", () => {
    const desconocido = { codigo: "Desconocido", conocido: false, raza: null, sexo: null, edad: null, clave: null };
    expect(construir().padre).toEqual({ rotulo: "Padre", ...desconocido });
    expect(construir().madre).toEqual({ rotulo: "Madre", ...desconocido });

    const documento = html();
    expect(cuenta(documento, "Desconocido")).toBe(2);
    for (const pariente of personas(documento).slice(0, 2)) {
      expect(pariente).toMatch(/^ desconocida"/);
      expect(pariente).toContain("<svg");
      expect(pariente).not.toContain("<img");
    }
  });

  it("debe dar el código, la raza, la edad y la clave de la foto de los padres conocidos", () => {
    const ficha = construir(conPadres);
    expect(ficha.padre).toEqual({
      rotulo: "Padre",
      codigo: "P-1",
      conocido: true,
      raza: "Sebright",
      sexo: "Macho",
      edad: { etiqueta: "Edad actual", valor: "2 años" },
      clave: "k/p.jpg",
    });
    expect(ficha.madre).toMatchObject({ codigo: "M-1", conocido: true, raza: null, edad: null, clave: null });
  });

  it("debe incrustar la foto de cada padre en su sitio y poner el icono al que no tiene", () => {
    const ambos = personas(html(conPadres, { imagenesArbol: { ave: JPEG, padre: JPEG_PADRE, madre: JPEG_MADRE } }));
    expect(ambos).toHaveLength(3);
    expect(ambos[0]).toContain(`<img src="${JPEG_PADRE}"`);
    expect(ambos[1]).toContain(`<img src="${JPEG_MADRE}"`);
    expect(ambos[2]).toContain(`<img src="${JPEG}"`);

    const uno = personas(html(conPadres, { imagenesArbol: { padre: JPEG_PADRE } }));
    expect(uno[0]).toContain("<img");
    expect(uno[1]).toContain("M-1");
    expect(uno[1]).toContain("<svg");
    expect(uno[1]).not.toContain("<img");
    expect(uno[1]).not.toMatch(/^ desconocida"/);
  });

  it("debe conservar el código del padre si su lectura falló", () => {
    const ficha = construir({ ave: conPadres.ave, padre: null, madre: null });
    expect(ficha.padre).toMatchObject({ codigo: "P-1", conocido: true, raza: null, clave: null });
    expect(ficha.madre).toMatchObject({ codigo: "M-1", conocido: true });
  });

  it("debe usar la edad al fallecer del padre dado de baja y omitirla sin fecha", () => {
    const padre = { ...conPadres.padre, estado: "FALLECIDA" };
    expect(construir({ ...conPadres, padre, muertes: { padre: "2025-12-31" } }).padre.edad).toEqual({
      etiqueta: "Edad al fallecer",
      valor: "1 año",
    });
    expect(construir({ ...conPadres, padre }).padre).toMatchObject({ codigo: "P-1", edad: null });
  });
});

describe("app: información adicional de la ficha", () => {
  const ave = {
    ...NACIDA,
    estado: "ACTIVA",
    padre_id: "p",
    madre_id: "m",
    fecha_creacion: instanteLocal(2025, 5, 7),
  };
  const familia = [
    { id: "ave-1", codigo: "A-01", padre_id: "p", madre_id: "m" },
    { id: "h1", codigo: "H-1", padre_id: "p", madre_id: "m" },
    { id: "h2", codigo: "H-2", padre_id: "p", madre_id: "m" },
    { id: "mp", codigo: "MEDIO-P", padre_id: "p", madre_id: "otra" },
    { id: "mm", codigo: "MEDIO-M", padre_id: "otro", madre_id: "m" },
    { id: "ms", codigo: "MEDIO-S", padre_id: "p", madre_id: null },
    { id: "c1", codigo: "C-1", padre_id: "ave-1", madre_id: "x" },
    { id: "c2", codigo: "C-2", padre_id: null, madre_id: "ave-1" },
  ];

  it("debe incluir edad, estado, registro e hijos, y contar hermanos solo de padre y madre", () => {
    // Repetidas, como si un ave cambiara de estado entre dos lecturas.
    const aves = [...familia, familia[1], familia[6]];
    const ficha = construir({ ave, aves });
    expect(fichas(ficha.adicional)).toEqual({
      "Edad actual": "1 año y 9 meses",
      Estado: "Activa",
      "Fecha de registro": "7 may 2025",
      "Hijos registrados": "2",
    });
    expect(ficha.hermanos).toEqual({ total: 2, codigos: ["H-1", "H-2"] });

    const documento = html({ ave, aves });
    expect(documento).toContain("Hermanos del mismo padre y madre: 2");
    expect(codigosHermanos(documento)).toEqual(["H-1", "H-2"]);
    expect(documento).not.toContain("MEDIO-");
    expect(sinEstilos(documento)).not.toMatch(/y \d+ más/);
    expect(documento).toContain("Hijos registrados");
    expect(documento).toContain("7 may 2025");
  });

  it("debe no contar hermanos si falta el padre o la madre", () => {
    for (const falta of [{ padre_id: null }, { madre_id: null }, { padre_id: null, madre_id: null }]) {
      const aves = familia.map((a) => ({ ...a, ...falta }));
      expect(construir({ ave: { ...ave, ...falta }, aves }).hermanos).toBeNull();
    }
  });

  it("debe indicar «y N más» cuando no caben todos los códigos de los hermanos", () => {
    const aves = Array.from({ length: 80 }, (_, i) => ({
      id: `x${i}`,
      codigo: `HERMANO-${i}`,
      padre_id: "p",
      madre_id: "m",
    }));
    const documento = html({ ave, aves });
    const visibles = codigosHermanos(documento);
    expect(documento).toContain("Hermanos del mismo padre y madre: 80");
    expect(visibles.length).toBeGreaterThan(0);
    expect(visibles.length).toBeLessThan(80);
    expect(visibles).toEqual(aves.slice(0, visibles.length).map((a) => a.codigo));
    expect(documento).toContain(`y ${80 - visibles.length} más`);
  });

  it("debe omitir los datos ausentes y seguir sin la lista de aves", () => {
    const minima = { id: "ave-1", codigo: "A-01" };
    const ficha = construir({ ave: minima, aves: null });
    expect(ficha).toMatchObject({ adicional: [], datos: [], hermanos: null, edad: null, estado: null });
    const documento = html({ ave: minima, aves: null });
    expect(documento).toContain("Árbol genealógico");
    expect(sinEstilos(documento)).not.toMatch(
      /Información adicional|Hermanos|Hijos|Estado|registro|ingres|Características|null|undefined|NaN/,
    );
  });

  it("debe mostrar las características cortas junto al árbol y las largas en una hoja propia", () => {
    const cortas = hojas(html({ ave }));
    expect(cortas).toHaveLength(2);
    expect(cortas[1]).toContain("Cresta rosa");

    const texto = Array.from({ length: 150 }, (_, i) => `palabra${i}`).join(" ");
    const largas = hojas(html({ ave: { ...ave, caracteristicas: texto } }));
    expect(largas).toHaveLength(3);
    expect(largas[1]).toContain("Árbol genealógico");
    expect(largas[1]).not.toContain("palabra0");
    expect(largas[2]).toContain(texto);
  });

  it("debe cortar con «…» unas características que no caben en una hoja", () => {
    const texto = Array.from({ length: 5000 }, (_, i) => `palabra${i}`).join(" ");
    const largas = hojas(html({ ave: { ...ave, caracteristicas: texto } }));
    expect(largas).toHaveLength(3);
    expect(largas[2]).toMatch(/palabra\d+…<\/div>/);
    expect(largas[2]).not.toContain("palabra4999");

    const { texto: cortado, lineas } = H.ajustarALineas("x".repeat(9000), 5);
    expect(lineas).toBe(5);
    expect(cortado.length).toBeLessThan(1000);
    expect(cortado.endsWith("…")).toBe(true);
  });
});

describe("app: historial de fotos de la ficha", () => {
  it("debe ir de la inicial a la más nueva, sin fotos repetidas ni evoluciones sin foto", () => {
    // La inicial con el formato de SQLite (sin zona: es UTC).
    const sqlite = instanteLocal(2026, 1, 1).slice(0, 19).replace("T", " ");
    expect(
      D.construirHistorialFotos(
        [
          { id: "4", fecha: instanteLocal(2026, 4, 1), foto_uri: "k/c.jpg" },
          { id: "3", fecha: instanteLocal(2026, 3, 1), foto_uri: "k/a.jpg" },
          { id: "2", fecha: instanteLocal(2026, 2, 1), foto_uri: null },
          { id: "1", fecha: sqlite, observacion: "Registro inicial", foto_uri: "k/a.jpg" },
        ],
        { foto_uri: "k/c.jpg" },
      ),
    ).toEqual([
      { clave: "k/a.jpg", fecha: "1 ene 2026", edad: null, etiqueta: "Foto inicial" },
      { clave: "k/c.jpg", fecha: "1 abr 2026", edad: null, etiqueta: "Más reciente" },
    ]);
  });

  it("debe mostrar en cada foto su fecha y la edad que tenía el ave ese día", () => {
    const datos = {
      ave: { ...NACIDA, fecha_nacimiento: "2026-01-15" },
      evoluciones: [
        { id: "3", fecha: instanteLocal(2026, 12, 15), foto_uri: "k/3.jpg" },
        { id: "1", fecha: instanteLocal(2026, 1, 15), foto_uri: "k/1.jpg" },
        { id: "2", fecha: instanteLocal(2026, 1, 20), foto_uri: "k/2.jpg" },
        { id: "4", fecha: instanteLocal(2027, 2, 15), foto_uri: "k/4.jpg" },
      ],
    };
    const esperado = [
      ["15 ene 2026", "Recién nacida"],
      ["20 ene 2026", "5 días"],
      ["15 dic 2026", "11 meses"],
      ["15 feb 2027", "1 año y 1 mes"],
    ];
    expect(construir(datos).fotos.map((f: any) => [f.fecha, f.edad])).toEqual(esperado);

    const visibles = [
      ...html(datos).matchAll(/<div class="fecha corta">(.*?)<\/div><div class="edad corta">(.*?)<\/div>/g),
    ].map((m) => [m[1], m[2]]);
    expect(visibles).toEqual(esperado);
  });

  it("debe etiquetar solo la del registro inicial y la foto actual del ave", () => {
    const etiquetas = (n: number) =>
      construir({ ave: { ...AVE, foto_uri: `k/${n - 1}.jpg` }, evoluciones: evoluciones(n) }).fotos.map(
        (f: any) => f.etiqueta,
      );
    expect(etiquetas(1)).toEqual(["Foto inicial"]);
    expect(etiquetas(2)).toEqual(["Foto inicial", "Más reciente"]);
    expect(etiquetas(4)).toEqual(["Foto inicial", null, null, "Más reciente"]);

    const una = html({ evoluciones: evoluciones(1) });
    expect(cuenta(una, "Foto inicial")).toBe(1);
    expect(una).not.toContain("Más reciente");
    expect(hojas(una)).toHaveLength(3);

    const veinte = etiquetas(20);
    expect(veinte[0]).toBe("Foto inicial");
    expect(veinte[11]).toBe("Más reciente");
    expect(veinte.slice(1, 11).every((e: unknown) => e === null)).toBe(true);
  });

  it("debe no etiquetar ninguna como «Más reciente» si la foto actual se cambió al editar", () => {
    // AVE.foto_uri no está en el historial.
    const documento = html({ evoluciones: evoluciones(3) });
    expect(documento).not.toContain("Más reciente");
    expect(cuenta(documento, "Foto inicial")).toBe(1);
  });

  it("debe no etiquetar como «Foto inicial» la primera si no es la del registro", () => {
    const [registro, ...resto] = evoluciones(3);
    // El ave se registró sin foto.
    const documento = html({
      ave: { ...AVE, foto_uri: "k/2.jpg" },
      evoluciones: [{ ...registro, foto_uri: null }, ...resto],
    });
    expect(cuenta(documento, '<div class="hito')).toBe(2);
    expect(documento).not.toContain("Foto inicial");
    expect(cuenta(documento, "Más reciente")).toBe(1);
  });

  it("debe desempatar por id cuando comparten fecha", () => {
    const fecha = "2026-01-01T00:00:00.000Z";
    const historial = D.construirHistorialFotos([
      { id: "b", fecha, foto_uri: "k/2.jpg" },
      { id: "a", fecha, foto_uri: "k/1.jpg" },
    ]);
    expect(historial.map((f: any) => f.clave)).toEqual(["k/1.jpg", "k/2.jpg"]);
  });

  it("debe destacar la foto actual o, si no hay, la más nueva del historial", () => {
    expect(construir({ evoluciones: evoluciones(2) }).claveDestacada).toBe("k/actual.jpg");
    const ave = { ...AVE, foto_uri: null };
    expect(construir({ ave, evoluciones: evoluciones(2) }).claveDestacada).toBe("k/1.jpg");
    expect(construir({ ave }).claveDestacada).toBeNull();
  });

  it.each([13, 20, 23, 100])("debe limitar %i fotos a 12 con la primera y la última, en orden", (n) => {
    const { fotos, totalFotos } = construir({ evoluciones: evoluciones(n) });
    const indices = fotos.map((f: any) => Number(f.clave.match(/\d+/)[0]));

    expect(totalFotos).toBe(n);
    expect(indices).toHaveLength(12);
    expect(new Set(indices).size).toBe(12);
    expect(indices[0]).toBe(0);
    expect(indices[11]).toBe(n - 1);
    expect(indices).toEqual([...indices].sort((a, b) => a - b));
  });

  it("debe avisar «Se muestran 12 de N fotos» solo cuando se limita", () => {
    const limitado = html({ evoluciones: evoluciones(20) });
    expect(cuenta(limitado, "Se muestran 12 de 20 fotos")).toBe(1);
    // 12 del historial y la destacada.
    expect(cuenta(limitado, "<img")).toBe(13);
    expect(html({ evoluciones: evoluciones(12) })).not.toContain("Se muestran");
  });

  it.each([
    [1, [1]],
    [3, [3]],
    [4, [3, 1]],
    [12, [3, 3, 3, 3]],
    [20, [3, 3, 3, 3]],
  ])("debe repartir %i fotos de tres en tres por página", (n, esperado) => {
    const historial = hojas(html({ evoluciones: evoluciones(n) })).slice(2);
    expect(historial.map((hoja) => cuenta(hoja, '<div class="hito'))).toEqual(esperado);
    expect(historial.every((hoja) => hoja.includes("Historial de fotos"))).toBe(true);
  });
});

describe("app: páginas y pie de la ficha", () => {
  // La portada y los padres salen siempre: el mínimo son dos páginas.
  it.each([
    [0, 2],
    [1, 3],
    [4, 4],
    [20, 6],
  ])("debe numerar las páginas de una ficha con %i fotos", (n, total) => {
    const paginas = hojas(html({ evoluciones: evoluciones(n) }));
    expect(paginas).toHaveLength(total);
    paginas.forEach((pagina, i) => {
      expect([...pagina.matchAll(/Página \d+ de \d+/g)].map((m) => m[0])).toEqual([
        `Página ${i + 1} de ${total}`,
      ]);
    });
  });

  it("debe contar la hoja propia de las características en la numeración", () => {
    const ave = { ...AVE, caracteristicas: "línea\n".repeat(20) };
    const paginas = hojas(html({ ave, evoluciones: evoluciones(4) }));
    expect(paginas).toHaveLength(5);
    expect(paginas[4]).toContain("Página 5 de 5");
  });

  it("debe llevar en todas las páginas el criadero, la ciudad, el correo y la fecha", () => {
    const pie = (hoja: string) => hoja.slice(hoja.indexOf('<div class="pie">'));
    for (const hoja of hojas(html({ evoluciones: evoluciones(4) }))) {
      expect(pie(hoja)).toContain("<b>El Gallo</b> · Loja");
      expect(pie(hoja)).toContain("cuenta@ejemplo.test");
      expect(pie(hoja)).toContain("Generada el 31 dic 2026");
    }
    for (const hoja of hojas(html({ criadero: { nombre: "El Gallo" } }))) {
      expect(pie(hoja)).toContain("<b>El Gallo</b></div>");
      expect(pie(hoja)).not.toMatch(/·|null|undefined/);
    }
  });
});

describe("app: HTML de la ficha", () => {
  it("debe contener el encabezado, los datos, los padres, el historial y el pie", () => {
    const documento = html({ evoluciones: evoluciones(2) });
    for (const texto of [
      "Certificado de pedigrí",
      "El Gallo",
      "A-01",
      "Relámpago",
      "Cresta rosa",
      "850 g",
      "Padre",
      "Madre",
      "Historial de fotos",
      "1 ene 2026",
      "2 ene 2026",
    ]) {
      expect(documento).toContain(texto);
    }
  });

  it("debe usar tamaño A4", () => {
    expect(html()).toMatch(/@page\s*\{\s*size:\s*A4/);
  });

  it("debe omitir el historial y mostrar «Sin fotografía» sin fotos", () => {
    const documento = html({ ave: { ...AVE, foto_uri: null } }, { imagenDestacada: null });
    expect(documento).toContain("Sin fotografía");
    expect(documento).not.toContain("Foto no disponible");
    expect(documento).not.toContain("Historial de fotos");
    expect(documento).not.toContain("<img");
  });

  it("debe decir «Foto no disponible» en la portada y el árbol si la foto existe y no se pudo cargar", () => {
    const documento = html(
      { padre: { codigo: "P-1", foto_uri: "k/p.jpg" }, madre: { codigo: "M-1" } },
      { imagenDestacada: null },
    );
    expect(documento).not.toContain("Sin fotografía");
    expect(hojas(documento)[0]).toContain("Foto no disponible");
    const [padre, madre, ave] = personas(documento);
    expect(padre).toContain("Foto no disponible");
    expect(madre).not.toContain("Foto no disponible");
    expect(ave).toContain("Foto no disponible");
  });

  it("debe avisar una sola vez de los datos incompletos, solo si los hay", () => {
    const aviso = "Algunos datos no se pudieron cargar";
    const documento = html({ datosIncompletos: true, evoluciones: evoluciones(4) });
    expect(cuenta(documento, aviso)).toBe(1);
    expect(hojas(documento)[0]).toContain(aviso);
    expect(html({ evoluciones: evoluciones(4) })).not.toContain(aviso);
  });

  it("debe mostrar el texto sin esperar a las fuentes y partir palabras sin overflow-wrap: anywhere", () => {
    const estilos = html().match(/<style>([\s\S]*?)<\/style>/)![1];
    const fuentes = estilos.match(/@font-face\s*\{[^}]*\}/g)!;
    expect(fuentes).toHaveLength(4);
    expect(fuentes.every((f) => /font-display:\s*swap/.test(f))).toBe(true);
    const reglas = estilos.match(/[^{}]*\{[^{}]*overflow-wrap:\s*anywhere[^{}]*\}/g)!;
    expect(reglas.length).toBeGreaterThan(0);
    expect(reglas.every((r) => /word-break:\s*break-word/.test(r))).toBe(true);
  });

  it("debe avisar de las fotos omitidas, también cuando no queda ninguna", () => {
    expect(html({ evoluciones: evoluciones(3) }, { fotosOmitidas: 1 })).toContain(
      "No fue posible incluir 1 foto.",
    );
    expect(html({ evoluciones: evoluciones(3) }, { fotosOmitidas: 2 })).toContain(
      "No fue posible incluir 2 fotos.",
    );
    const ninguna = html({ evoluciones: evoluciones(3) }, { fotos: [], fotosOmitidas: 3 });
    expect(hojas(ninguna)[0]).toContain("No fue posible incluir 3 fotos.");
  });

  it("debe escapar los datos maliciosos en todos los campos", () => {
    const malo = `<script>alert("x")</script>'&<img src=x onerror=1>`;
    const escapado = "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&#39;&amp;&lt;img src=x onerror=1&gt;";
    const base = { id: "ave-1", codigo: "A-01" };
    const conPadres = { ...base, padre_id: "p", madre_id: "m" };
    const hermano = { id: "h", codigo: malo, padre_id: "p", madre_id: "m" };

    // Un campo cada vez: así se sabe que ese campo llega al documento y sale escapado.
    const casos: Array<[string, Record<string, unknown>]> = [
      ...["nombre", "raza", "sexo", "origen", "estado", "caracteristicas", "fecha_nacimiento", "fecha_creacion"].map(
        (campo): [string, Record<string, unknown>] => [campo, { ave: { ...base, [campo]: malo } }],
      ),
      ...["criadero_origen", "fecha_ingreso", "edad_meses_compra"].map(
        (campo): [string, Record<string, unknown>] => [
          campo,
          { ave: { ...base, origen: "COMPRADA", [campo]: malo } },
        ],
      ),
      ...["nombre", "ciudad", "correoCuenta"].map((campo): [string, Record<string, unknown>] => [
        `criadero.${campo}`,
        { ave: base, criadero: { [campo]: malo } },
      ]),
      ["codigo", { ave: { ...base, codigo: malo } }],
      ["padre.raza", { ave: base, padre: { codigo: "P", raza: malo } }],
      ["madre.raza", { ave: base, madre: { codigo: "M", raza: malo } }],
      ["padre.sexo", { ave: base, padre: { codigo: "P", sexo: malo } }],
      ["evolucion.fecha", { ave: base, evoluciones: [{ id: "1", fecha: malo, foto_uri: "k/1.jpg" }] }],
    ];
    for (const [campo, datos] of casos) {
      const documento = html(datos);
      expect(documento, campo).toContain(escapado);
      expect(documento, campo).not.toMatch(/<script|<img src=x|alert\("x"\)/);
    }

    // Los códigos de padres y hermanos se recortan: basta el principio escapado.
    for (const datos of [
      { ave: { ...base, padre_codigo: malo } },
      { ave: { ...base, madre_codigo: malo } },
      { ave: base, padre: { codigo: malo } },
      { ave: conPadres, aves: [hermano] },
    ]) {
      const documento = html(datos);
      expect(documento).toContain("&lt;script&gt;alert(&quot;x");
      expect(documento).not.toMatch(/<script|<img src=x|alert\("x/);
    }

    expect(H.escaparHtml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
    expect(H.escaparHtml(null)).toBe("");
  });

  it("debe no contener enlaces ni rutas de archivo, y solo imágenes JPEG incrustadas", () => {
    const documento = html(
      {
        ave: { ...AVE, padre_codigo: "P-1" },
        padre: { codigo: "P-1", foto_uri: "k/padre.jpg" },
        evoluciones: evoluciones(5),
      },
      { imagenesArbol: { ave: JPEG, padre: JPEG_PADRE } },
    );
    expect(documento).not.toMatch(/https?:\/\/|file:\/\/|content:\/\/|@import|<link|<script|<iframe|href=/i);
    // Tampoco las claves de R2.
    expect(sinEstilos(documento)).not.toMatch(/k\/(\d|actual|padre)/);
    const fuentes = [...documento.matchAll(/src="([^"]*)"/g)].map((m) => m[1]);
    expect(fuentes).toHaveLength(8);
    expect(fuentes.every((f) => f.startsWith("data:image/jpeg;base64,"))).toBe(true);
  });

  it("debe usar url() solo para las fuentes WOFF2 incrustadas", () => {
    const urls = [...html().matchAll(/url\(([^)]*)\)/gi)].map((m) => m[1]);
    expect(urls).toHaveLength(4);
    for (const url of urls) {
      expect(url).toMatch(/^data:font\/woff2;base64,[A-Za-z0-9+/]+=*$/);
    }
    expect(sinEstilos(html())).not.toMatch(/url\(/i);
  });

  it.each([
    "https://r2.test/a.jpg",
    "file:///doc/a.jpg",
    "data:image/png;base64,AAAA",
    "data:image/svg+xml;base64,AAAA",
    "data:image/jpeg;base64,",
    'data:image/jpeg;base64,AA" onerror="x',
    null,
  ])("debe rechazar la imagen %j en la portada, el árbol y el historial", (imagen) => {
    expect(H.esImagenPermitida(imagen)).toBe(false);
    const documento = html(
      {},
      {
        imagenDestacada: imagen,
        imagenesArbol: { ave: imagen, padre: imagen, madre: imagen },
        fotos: [{ fecha: "1 ene 2026", imagen }],
      },
    );
    expect(documento).not.toContain("<img");
    expect(documento).not.toContain("onerror");
    expect(documento).not.toMatch(/https?:\/\/|file:\/\//);
  });
});

describe("app: nombre del archivo de la ficha", () => {
  it.each([
    ["A-01/ñ", "Ficha_A-01_n.pdf"],
    ["../../etc/passwd", "Ficha__etc_passwd.pdf"],
    ['a:b*c?"<>|', "Ficha_a_b_c_.pdf"],
    ["", "Ficha_ave.pdf"],
    [null, "Ficha_ave.pdf"],
  ])("debe sanear %j", (codigo, esperado) => {
    expect(D.nombreArchivoFicha(codigo)).toBe(esperado);
  });

  it("debe acortar un código muy largo", () => {
    expect(D.nombreArchivoFicha("x".repeat(300))).toBe(`Ficha_${"x".repeat(60)}.pdf`);
  });
});

import { beforeAll, describe, expect, it } from "vitest";
import { cargarModulo } from "./helpers/app-harness";

/* Contenido y HTML de la ficha en PDF de un ave (lógica pura). */

let D: Record<string, any>;
let H: Record<string, any>;

beforeAll(async () => {
  D = (await cargarModulo("services/fichaAve/fichaAveDatos.js")).exports;
  H = (
    await cargarModulo("services/fichaAve/fichaAveHtml.js", {
      reales: /(theme\/colors|fichaAveDatos)$/,
    })
  ).exports;
});

const JPEG = "data:image/jpeg;base64,/9j/AAAA";

const AVE = {
  id: "ave-1",
  codigo: "A-01",
  nombre: "Relámpago",
  raza: "Kikirikí",
  sexo: "MACHO",
  origen: "COMPRADA",
  fecha_nacimiento: "2025-03-04",
  edad_meses_compra: 1,
  fecha_ingreso: "2025-05-06T10:00:00.000Z",
  criadero_origen: "Las Palmas",
  peso_gramos: 850,
  altura_cm: 30.5,
  largo_cm: 25,
  caracteristicas: "Cresta rosa",
  foto_uri: "k/actual.jpg",
};

const CRIADERO = { nombre: "El Gallo", ciudad: "Loja", correoCuenta: "cuenta@ejemplo.test" };

const evoluciones = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `e${String(i).padStart(3, "0")}`,
    fecha: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(),
    foto_uri: `k/${i}.jpg`,
  }));

function html(datos: Record<string, unknown> = {}, extra: Record<string, unknown> = {}): string {
  const ficha = D.construirFicha({ ave: AVE, criadero: CRIADERO, ...datos });
  return H.construirHtmlFicha({
    ficha,
    imagenDestacada: JPEG,
    fotos: ficha.fotos.map((f: any) => ({ fecha: f.fecha, imagen: JPEG })),
    generadoEn: new Date(2026, 11, 31),
    ...extra,
  });
}

const cuenta = (texto: string, trozo: string) => texto.split(trozo).length - 1;

describe("app: datos de la ficha del ave", () => {
  it("debe incluir los datos del ave con su formato", () => {
    const { datos } = D.construirFicha({ ave: AVE, criadero: CRIADERO });
    expect(Object.fromEntries(datos.map((d: any) => [d.etiqueta, d.valor]))).toEqual({
      Código: "A-01",
      Nombre: "Relámpago",
      Raza: "Kikirikí",
      Sexo: "Macho",
      "Fecha de nacimiento": "04/03/2025",
      Origen: "Comprada",
      "Edad al ingresar": "1 mes",
      "Fecha de ingreso": "06/05/2025",
      "Criadero de origen": "Las Palmas",
      Peso: "850 g",
      Altura: "30.5 cm",
      Largo: "25 cm",
      Características: "Cresta rosa",
    });
  });

  it("debe omitir los campos vacíos y los de compra en un ave nacida en el criadero", () => {
    const { datos } = D.construirFicha({
      ave: { ...AVE, origen: "NACIDA_CRIADERO", nombre: null, raza: " ", peso_gramos: "", largo_cm: null },
    });
    expect(datos.map((d: any) => d.etiqueta)).toEqual([
      "Código",
      "Sexo",
      "Fecha de nacimiento",
      "Origen",
      "Altura",
      "Características",
    ]);
  });

  it("debe usar «Desconocido» para el padre y la madre sin registrar", () => {
    const ficha = D.construirFicha({ ave: AVE });
    expect(ficha.padre).toEqual({ rotulo: "Padre", codigo: "Desconocido", raza: null });
    expect(ficha.madre).toEqual({ rotulo: "Madre", codigo: "Desconocido", raza: null });
    expect(cuenta(html(), "Desconocido")).toBe(2);
  });

  it("debe mostrar el código y la raza de los padres conocidos", () => {
    const ficha = D.construirFicha({
      ave: { ...AVE, padre_codigo: "P-1" },
      padre: { codigo: "P-1", raza: "Sebright" },
      madre: { codigo: "M-1", raza: null },
    });
    expect(ficha.padre).toEqual({ rotulo: "Padre", codigo: "P-1", raza: "Sebright" });
    expect(ficha.madre).toEqual({ rotulo: "Madre", codigo: "M-1", raza: null });
  });

  it("debe incluir el correo de la cuenta y la ciudad solo si existe", () => {
    expect(html()).toContain("cuenta@ejemplo.test");
    expect(html()).toContain("<div>Loja</div>");

    const ficha = D.construirFicha({ ave: AVE, criadero: { ...CRIADERO, ciudad: null } });
    expect(ficha.criadero).toEqual({ nombre: "El Gallo", ciudad: null, correo: "cuenta@ejemplo.test" });
    expect(html({ criadero: { ...CRIADERO, ciudad: null } })).not.toContain("Loja");
  });

  it("debe no incluir jaula, sanidad, alimentación, salud, huevos, ventas ni importes aunque vengan en el ave", () => {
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
        "valor_venta",
        "valor_envio",
        "precio_compra",
        "valor_compra",
        "observacion",
      ].map((campo) => [campo, `PRIVADO-${campo}`]),
    );
    const ave = { ...AVE, ...ajenos };

    expect(JSON.stringify(D.construirFicha({ ave, criadero: CRIADERO }))).not.toContain("PRIVADO");
    const documento = html({ ave, padre: ave, madre: ave });
    expect(documento).not.toContain("PRIVADO");
    expect(documento).not.toMatch(/jaula|sanidad|alimentaci|salud|huevo|venta|precio|importe|\$/i);
  });
});

describe("app: historial de fotos de la ficha", () => {
  it("debe ir de la inicial a la más nueva, sin fotos repetidas ni evoluciones sin foto", () => {
    expect(
      D.construirHistorialFotos([
        { id: "4", fecha: "2026-04-01T00:00:00.000Z", foto_uri: "k/c.jpg" },
        { id: "3", fecha: "2026-03-01T00:00:00.000Z", foto_uri: "k/a.jpg" },
        { id: "2", fecha: "2026-02-01T00:00:00.000Z", foto_uri: null },
        { id: "1", fecha: "2026-01-01 08:00:00", observacion: "Registro inicial", foto_uri: "k/a.jpg" },
      ]),
    ).toEqual([
      { clave: "k/a.jpg", fecha: "01/01/2026" },
      { clave: "k/c.jpg", fecha: "01/04/2026" },
    ]);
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
    expect(D.construirFicha({ ave: AVE, evoluciones: evoluciones(2) }).claveDestacada).toBe("k/actual.jpg");
    const sinFoto = { ...AVE, foto_uri: null };
    expect(D.construirFicha({ ave: sinFoto, evoluciones: evoluciones(2) }).claveDestacada).toBe("k/1.jpg");
    expect(D.construirFicha({ ave: sinFoto }).claveDestacada).toBeNull();
  });

  it.each([13, 20, 23, 100])("debe limitar %i fotos a 12 con la primera y la última, en orden", (n) => {
    const { fotos, totalFotos } = D.construirFicha({ ave: AVE, evoluciones: evoluciones(n) });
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
    expect(limitado).toContain("Se muestran 12 de 20 fotos");
    // 12 del historial y la destacada.
    expect(cuenta(limitado, "<img")).toBe(13);
    expect(html({ evoluciones: evoluciones(12) })).not.toContain("Se muestran");
  });
});

describe("app: HTML de la ficha", () => {
  it("debe contener el encabezado, los datos, los padres, el historial y el pie", () => {
    const documento = html({ evoluciones: evoluciones(2) });
    for (const texto of [
      "El Gallo",
      "A-01",
      "Relámpago",
      "Cresta rosa",
      "850 g",
      "Padre",
      "Madre",
      "Historial de fotos",
      "01/01/2026",
      "02/01/2026",
      "Ficha generada el 31/12/2026",
    ]) {
      expect(documento).toContain(texto);
    }
  });

  it("debe usar tamaño A4", () => {
    expect(html()).toMatch(/@page\s*\{\s*size:\s*A4/);
  });

  it("debe omitir el historial y mostrar «Sin fotografía» sin fotos", () => {
    const documento = html({}, { imagenDestacada: null });
    expect(documento).toContain("Sin fotografía");
    expect(documento).not.toContain("Historial de fotos");
    expect(documento).not.toContain("<img");
  });

  it("debe avisar de las fotos omitidas", () => {
    expect(html({ evoluciones: evoluciones(3) }, { fotosOmitidas: 1 })).toContain(
      "No fue posible incluir 1 foto.",
    );
    expect(html({ evoluciones: evoluciones(3) }, { fotosOmitidas: 2 })).toContain(
      "No fue posible incluir 2 fotos.",
    );
  });

  it("debe escapar los datos maliciosos en todos los campos", () => {
    const malo = `<script>alert("x")</script>'&<img src=x onerror=1>`;
    const persona = { codigo: malo, raza: malo };
    const ave = { ...AVE };
    for (const campo of ["codigo", "nombre", "raza", "sexo", "origen", "caracteristicas", "fecha_nacimiento"]) {
      (ave as any)[campo] = malo;
    }
    const comprada = { ...AVE, criadero_origen: malo, fecha_ingreso: malo, edad_meses_compra: malo };
    const criadero = { nombre: malo, ciudad: malo, correoCuenta: malo };
    const conFecha = [{ id: "1", fecha: malo, foto_uri: "k/1.jpg" }];

    for (const documento of [
      html({ ave, criadero, padre: persona, madre: persona, evoluciones: conFecha }),
      html({ ave: comprada }),
    ]) {
      expect(documento).not.toContain("<script");
      expect(documento).not.toContain("<img src=x");
      expect(documento).not.toContain('alert("x")');
      expect(documento).toContain(
        "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&#39;&amp;&lt;img src=x onerror=1&gt;",
      );
    }
    expect(H.escaparHtml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
    expect(H.escaparHtml(null)).toBe("");
  });

  it("debe no contener enlaces ni rutas de archivo, y solo imágenes JPEG incrustadas", () => {
    const documento = html({ evoluciones: evoluciones(5) });
    expect(documento).not.toMatch(/https?:\/\/|file:\/\/|content:\/\/|url\(|@import|<link|<script|<iframe/i);
    // Tampoco las claves de R2.
    expect(documento).not.toContain("k/");
    const fuentes = [...documento.matchAll(/src="([^"]*)"/g)].map((m) => m[1]);
    expect(fuentes).toHaveLength(6);
    expect(fuentes.every((f) => f.startsWith("data:image/jpeg;base64,"))).toBe(true);
  });

  it.each([
    "https://r2.test/a.jpg",
    "file:///doc/a.jpg",
    "data:image/png;base64,AAAA",
    "data:image/svg+xml;base64,AAAA",
    "data:image/jpeg;base64,",
    'data:image/jpeg;base64,AA" onerror="x',
    null,
  ])("debe rechazar la imagen %j", (imagen) => {
    expect(H.esImagenPermitida(imagen)).toBe(false);
    const documento = html(
      {},
      { imagenDestacada: imagen, fotos: [{ fecha: "01/01/2026", imagen }] },
    );
    expect(documento).not.toContain("<img");
    expect(documento).not.toContain("onerror");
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

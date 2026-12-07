import { describe, it, expect, beforeEach } from "vitest";
import { createHash, createHmac } from "node:crypto";
import { FotoService } from "../src/fotos/fotos.service";
import { leerFotosConfig } from "../src/fotos/fotos.factory";
import { esJpeg } from "../src/fotos/fotos.jpeg";
import type { FotosConfig, SubirFotoInput } from "../src/fotos/fotos.types";
import { FakeFotoRepository, FakeLimitesFotos } from "./helpers/fake-fotos.repository";
import { configFotos, FakeBucket, fotoId, jpeg } from "./helpers/fotos";


const CRIADERO = "criadero-1";

const OTRO = "criadero-2";

const AHORA = Date.parse("2026-12-06T12:34:56.789Z");

const MES = "2026-12";


let repository: FakeFotoRepository;

let limites: FakeLimitesFotos;

let bucket: FakeBucket;


function servicio(config: Partial<FotosConfig> = {}) {
  return new FotoService(repository, limites, bucket, configFotos(config), () => AHORA);
}


const clave = (n: number, criadero = CRIADERO) => `criaderos/${criadero}/fotos/${fotoId(n)}.jpg`;


function entrada(n: number, extra: Partial<SubirFotoInput> = {}): SubirFotoInput {
  return {
    userId: "user-1",
    criaderoId: CRIADERO,
    fotoId: fotoId(n),
    aveId: "ave-1",
    evolucionIds: [],
    fotoAnterior: "",
    contentType: "image/jpeg",
    bytes: jpeg(),
    ...extra
  };
}


async function codigo(promesa: Promise<{ success: boolean }>) {
  const r = await promesa as { success: boolean; error?: string; message?: string };
  expect(r.success).toBe(false);
  expect(r.message).toBeTruthy();
  return r.error;
}


beforeEach(() => {
  repository = new FakeFotoRepository();
  limites = new FakeLimitesFotos();
  bucket = new FakeBucket();
  repository.aves.push(
    { id: "ave-1", criaderoId: CRIADERO, foto: null },
    { id: "ave-2", criaderoId: CRIADERO, foto: null },
    { id: "ave-ajena", criaderoId: OTRO, foto: null }
  );
  repository.evoluciones.push({ id: "evo-1", aveId: "ave-1", criaderoId: CRIADERO, foto: null });
});


describe("Validación de JPEG", () => {

  it("debe aceptar un JPEG bien formado", () => {
    expect(esJpeg(jpeg())).toBe(true);
  });


  it("debe rechazar contenidos que no son un JPEG aunque la cabecera sea buena", () => {

    const sinEoi = jpeg();
    sinEoi[sinEoi.length - 1] = 0x00;

    const longitudMala = jpeg();
    longitudMala[4] = 0xff;

    const basura = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 0xff, 0xd9]);
    const texto = new TextEncoder().encode("ÿØesto no es una foto");
    const soloMarcas = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

    for (const bytes of [sinEoi, longitudMala, basura, texto, soloMarcas, jpeg(200, 0, 4), jpeg(200, 4, 0)]) {
      expect(esJpeg(bytes)).toBe(false);
    }

  });

});


describe("FotoService.subir", () => {

  it("debe guardar el objeto, contar y vincular el ave y la evolución", async () => {

    const r = await servicio().subir(entrada(1, { evolucionIds: ["evo-1"] }));

    expect(r).toEqual({ success: true, data: { fotoKey: clave(1), vinculada: true } });
    expect(bucket.objetos.has(clave(1))).toBe(true);
    expect(repository.aves[0].foto).toBe(clave(1));
    expect(repository.evoluciones[0].foto).toBe(clave(1));
    expect(repository.uso.get(CRIADERO)).toBe(200);
    expect(repository.uso.get("global")).toBe(200);
    expect(repository.meses.get(MES)).toBe(1);

  });


  it("debe rechazar id, tipo, vacío, más de 1 MB y contenido que no es JPEG sin guardar nada", async () => {

    const casos: Array<Partial<SubirFotoInput>> = [
      { fotoId: "no-es-uuid" },
      { fotoId: "0190a000-0000-4000-8000-000000000001" },
      { contentType: "image/png" },
      { bytes: new Uint8Array(0) },
      { bytes: jpeg(1_048_577) },
      { bytes: new TextEncoder().encode("hola") },
      { aveId: "" },
      { evolucionIds: ["evo-de-otra-ave"] }
    ];

    for (const caso of casos) {
      expect(await codigo(servicio().subir(entrada(1, caso)))).toBe("VALIDATION_ERROR");
    }

    expect(bucket.puts).toEqual([]);
    expect(repository.fotos).toEqual([]);

  });


  it("debe aceptar exactamente 1 MB", async () => {
    expect((await servicio().subir(entrada(1, { bytes: jpeg(1_048_576) }))).success).toBe(true);
  });


  it("debe dar AVE_NO_ENCONTRADA para un ave de otro criadero", async () => {
    expect(await codigo(servicio().subir(entrada(1, { aveId: "ave-ajena" })))).toBe("AVE_NO_ENCONTRADA");
    expect(bucket.puts).toEqual([]);
  });


  it("debe responder éxito sin volver a subir ni contar al repetir una foto confirmada", async () => {

    await servicio().subir(entrada(1));
    const r = await servicio().subir(entrada(1));

    expect(r).toEqual({ success: true, data: { fotoKey: clave(1), vinculada: true } });
    expect(bucket.puts).toHaveLength(1);
    expect(repository.uso.get(CRIADERO)).toBe(200);
    expect(repository.meses.get(MES)).toBe(1);
    expect(limites.ventanas.get("fotos_subida:user-1")?.count).toBe(1);

  });


  const golpes = () => limites.ventanas.get("fotos_subida:user-1")?.count;


  it("debe vincular la evolución nueva al repetir una foto confirmada sin duplicar objeto ni contadores", async () => {

    await servicio().subir(entrada(1));
    const r = await servicio().subir(entrada(1, { evolucionIds: ["evo-1"] }));

    expect(r).toEqual({ success: true, data: { fotoKey: clave(1), vinculada: true } });
    expect(repository.evoluciones[0].foto).toBe(clave(1));
    expect(bucket.puts).toHaveLength(1);
    expect(repository.fotos).toHaveLength(1);
    expect(repository.uso.get(CRIADERO)).toBe(200);
    expect(repository.uso.get("global")).toBe(200);
    expect(repository.meses.get(MES)).toBe(1);
    expect(golpes()).toBe(1);

  });


  it("debe borrar la anterior cuando la repetición vincula la última evolución que la usaba", async () => {

    await servicio().subir(entrada(1));
    repository.evoluciones[0].foto = clave(1);
    await servicio().subir(entrada(2, { fotoAnterior: clave(1) }));

    const r = await servicio().subir(entrada(2, { fotoAnterior: clave(1), evolucionIds: ["evo-1"] }));

    expect(r.success && r.data.vinculada).toBe(true);
    expect(repository.evoluciones[0].foto).toBe(clave(2));
    expect(bucket.deletes).toEqual([clave(1)]);
    expect(repository.uso.get(CRIADERO)).toBe(200);
    expect(repository.meses.get(MES)).toBe(2);

  });


  it("debe vincular al repetir una foto confirmada aunque el tope por hora esté agotado, sin contar", async () => {

    const s = servicio({ subidasPorHora: 1 });
    await s.subir(entrada(1));

    const r = await s.subir(entrada(1, { evolucionIds: ["evo-1"] }));

    expect(r.success).toBe(true);
    expect(repository.evoluciones[0].foto).toBe(clave(1));
    expect(golpes()).toBe(1);

  });


  it("debe vincular la evolución si otra petición confirmó la foto antes de reservar", async () => {

    repository.reservar = async () => {
      repository.fotos.push({ id: fotoId(1), criaderoId: CRIADERO, clave: clave(1), sizeBytes: 200, subidaAt: "x" });
      repository.aves[0].foto = clave(1);
      return false;
    };

    const r = await servicio().subir(entrada(1, { evolucionIds: ["evo-1"] }));

    expect(r.success && r.data.vinculada).toBe(true);
    expect(repository.evoluciones[0].foto).toBe(clave(1));
    expect(bucket.puts).toEqual([]);

  });


  it("no debe cambiar al repetir una evolución que ya tiene otra foto", async () => {

    await servicio().subir(entrada(1));
    repository.evoluciones[0].foto = clave(9);

    const r = await servicio().subir(entrada(1, { evolucionIds: ["evo-1"] }));

    expect(r.success && r.data.vinculada).toBe(true);
    expect(repository.evoluciones[0].foto).toBe(clave(9));
    expect(bucket.deletes).toEqual([]);

  });


  it("no debe vincular al repetir una foto confirmada que ya nadie usa", async () => {

    // Fila huerfana: su objeto pudo borrarse y quedar la fila.
    repository.fotos.push({ id: fotoId(1), criaderoId: CRIADERO, clave: clave(1), sizeBytes: 200, subidaAt: "x" });

    const r = await servicio().subir(entrada(1, { evolucionIds: ["evo-1"] }));

    expect(r).toEqual({ success: true, data: { fotoKey: clave(1), vinculada: false } });
    expect(repository.aves[0].foto).toBeNull();
    expect(repository.evoluciones[0].foto).toBeNull();
    expect(bucket.puts).toEqual([]);
    expect(golpes()).toBeUndefined();

  });


  it("debe validar ave y evoluciones del criadero al repetir una foto confirmada", async () => {

    repository.evoluciones.push({ id: "evo-ajena", aveId: "ave-ajena", criaderoId: OTRO, foto: null });
    await servicio().subir(entrada(1));

    expect(await codigo(servicio().subir(entrada(1, { aveId: "ave-ajena" })))).toBe("AVE_NO_ENCONTRADA");
    expect(await codigo(servicio().subir(entrada(1, { evolucionIds: ["evo-ajena"] })))).toBe("VALIDATION_ERROR");
    expect(await codigo(servicio().subir(entrada(1, { criaderoId: OTRO, aveId: "ave-ajena" }))))
      .toBe("VALIDATION_ERROR");
    expect(repository.aves[2].foto).toBeNull();
    expect(repository.evoluciones[1].foto).toBeNull();

  });


  it("debe repetir el put sobre una reserva sin confirmar sin sumar de nuevo", async () => {

    const bytes = jpeg(200);
    repository.fotos.push({ id: fotoId(1), criaderoId: CRIADERO, clave: clave(1), sizeBytes: bytes.length, subidaAt: null });
    repository.uso.set(CRIADERO, bytes.length).set("global", bytes.length);

    const r = await servicio().subir(entrada(1, { bytes }));

    expect(r.success).toBe(true);
    expect(bucket.puts).toEqual([clave(1)]);
    expect(repository.uso.get(CRIADERO)).toBe(bytes.length);
    expect(repository.meses.get(MES)).toBeUndefined();

  });


  it("debe rechazar el reintento de una reserva con otro tamano sin tocar el bucket", async () => {

    repository.fotos.push({ id: fotoId(1), criaderoId: CRIADERO, clave: clave(1), sizeBytes: 200, subidaAt: null });
    repository.uso.set(CRIADERO, 200).set("global", 200);

    const r = await servicio().subir(entrada(1, { bytes: jpeg(300) }));

    expect(r).toMatchObject({ success: false, error: "VALIDATION_ERROR" });
    expect(bucket.puts).toHaveLength(0);
    expect(repository.uso.get(CRIADERO)).toBe(200);

  });


  it("debe rechazar el id de una foto de otro criadero sin revelar nada", async () => {

    repository.fotos.push({ id: fotoId(1), criaderoId: OTRO, clave: clave(1, OTRO), sizeBytes: 10, subidaAt: "x" });

    const r = await servicio().subir(entrada(1));

    expect(r).toEqual({ success: false, error: "VALIDATION_ERROR", message: "El identificador de la foto no es válido" });
    expect(bucket.puts).toEqual([]);

  });


  it("debe responder vinculada false sin guardar si otra foto más nueva ya ganó", async () => {

    repository.aves[0].foto = clave(9);

    const r = await servicio().subir(entrada(1));

    expect(r).toEqual({ success: true, data: { fotoKey: clave(1), vinculada: false } });
    expect(bucket.puts).toEqual([]);
    expect(repository.fotos).toEqual([]);

  });


  it("debe tratar una ruta local antigua como sin foto y reemplazarla sin borrarla", async () => {

    repository.aves[0].foto = "file:///data/antigua.jpg";

    const r = await servicio().subir(entrada(1));

    expect(r.success && r.data.vinculada).toBe(true);
    expect(repository.aves[0].foto).toBe(clave(1));
    expect(bucket.deletes).toEqual([]);

  });


  it("debe borrar la foto anterior que nadie usa y descontar sus bytes pero no el mes", async () => {

    await servicio().subir(entrada(1, { bytes: jpeg(500) }));
    await servicio().subir(entrada(2, { fotoAnterior: clave(1) }));

    expect(bucket.deletes).toEqual([clave(1)]);
    expect(repository.fotos.map(f => f.id)).toEqual([fotoId(2)]);
    expect(repository.uso.get(CRIADERO)).toBe(200);
    expect(repository.uso.get("global")).toBe(200);
    expect(repository.meses.get(MES)).toBe(2);

  });


  it("debe conservar la foto anterior si la usa el historial de evolución (decisión A)", async () => {

    await servicio().subir(entrada(1, { evolucionIds: ["evo-1"] }));
    await servicio().subir(entrada(2, { fotoAnterior: clave(1) }));

    expect(repository.aves[0].foto).toBe(clave(2));
    expect(repository.evoluciones[0].foto).toBe(clave(1));
    expect(bucket.deletes).toEqual([]);
    expect(repository.uso.get(CRIADERO)).toBe(400);

  });


  it("debe responder éxito y dejar la huérfana contada si el borrado falla", async () => {

    await servicio().subir(entrada(1));
    bucket.fallaDelete = true;

    const r = await servicio().subir(entrada(2, { fotoAnterior: clave(1) }));

    expect(r.success && r.data.vinculada).toBe(true);
    expect(repository.fotos).toHaveLength(2);
    expect(repository.uso.get(CRIADERO)).toBe(400);

  });


  it("debe liberar la reserva si el put falla", async () => {

    bucket.fallaPut = true;

    expect(await codigo(servicio().subir(entrada(1)))).toBe("INTERNAL_ERROR");
    expect(repository.fotos).toEqual([]);
    expect(repository.uso.get(CRIADERO)).toBe(0);
    expect(repository.uso.get("global")).toBe(0);
    expect(repository.aves[0].foto).toBeNull();

  });


  it("debe borrar el objeto y liberar si la carrera no vinculó nada", async () => {

    const put = bucket.put.bind(bucket);
    bucket.put = async (key, value) => {
      await put(key, value);
      repository.aves[0].foto = clave(9);
    };

    const r = await servicio().subir(entrada(1));

    expect(r).toEqual({ success: true, data: { fotoKey: clave(1), vinculada: false } });
    expect(bucket.objetos.size).toBe(0);
    expect(repository.fotos).toEqual([]);
    expect(repository.uso.get(CRIADERO)).toBe(0);

  });


  it("no debe borrar el objeto si otra petición con la misma clave ya la vinculó", async () => {

    const put = bucket.put.bind(bucket);
    bucket.put = async (key, value) => {
      await put(key, value);
      repository.aves[0].foto = clave(1);
    };

    const r = await servicio().subir(entrada(1));

    expect(r.success && r.data.vinculada).toBe(true);
    expect(bucket.deletes).toEqual([]);

  });


  it("debe dar FOTO_LIMITE_HORA con Retry-After al superar el límite por usuario", async () => {

    const s = servicio({ subidasPorHora: 1 });

    await s.subir(entrada(1));
    const r = await s.subir(entrada(2, { aveId: "ave-2" }));

    expect(r).toMatchObject({ success: false, error: "FOTO_LIMITE_HORA", retryAfterSeconds: 3600 });
    expect(bucket.puts).toHaveLength(1);

  });


  it.each([
    ["FOTO_CUOTA_CRIADERO", { cuotaCriaderoBytes: 199 }],
    ["FOTO_ALMACEN_LLENO", { almacenGlobalBytes: 248, frenoPorcentaje: 80 }],
    ["FOTO_LIMITE_MENSUAL", { subidasPorMes: 0 }]
  ])("debe rechazar con %s sin sumar ni subir", async (error, config) => {

    expect(await codigo(servicio(config).subir(entrada(1)))).toBe(error);
    expect(bucket.puts).toEqual([]);
    expect(repository.fotos).toEqual([]);
    expect(repository.uso.get("global") ?? 0).toBe(0);

  });


  it("debe dar CONFIGURATION_ERROR sin el binding del bucket", async () => {

    const s = new FotoService(repository, limites, undefined, configFotos(), () => AHORA);

    expect(await codigo(s.subir(entrada(1)))).toBe("CONFIGURATION_ERROR");

  });


  it("debe subir sin los secretos de firma", async () => {

    const s = servicio({ accountId: undefined, accessKeyId: undefined, secretAccessKey: undefined, bucketName: undefined });

    expect((await s.subir(entrada(1))).success).toBe(true);

  });

});


describe("Tope de subidas por hora según la antigüedad del criadero", () => {

  const CREADO = "2026-12-06 08:00:00";
  const CREADO_MS = Date.parse("2026-12-06T08:00:00Z");
  const HORA = 3_600_000;
  const mensaje = (tope: number) =>
    `Solo se permiten ${tope} fotos por hora. Espera un poco para subir la siguiente tanda.`;

  let reloj: number;
  let anterior: string;
  let n: number;
  let s: FotoService;

  beforeEach(() => {
    reloj = CREADO_MS + HORA;
    anterior = "";
    n = 0;
    repository.creados.set(CRIADERO, CREADO);
    s = new FotoService(repository, limites, bucket, configFotos(), () => reloj);
  });


  /** Reemplaza la foto del ave: cada llamada es un intento que cuenta. */
  async function subirOtra() {
    const i = ++n;
    const r = await s.subir(entrada(i, { fotoAnterior: anterior }));
    if (r.success) anterior = clave(i);
    return r;
  }


  async function subirVarias(cuantas: number) {
    for (let i = 0; i < cuantas; i++) {
      expect((await subirOtra()).success).toBe(true);
    }
  }


  const contados = () => limites.ventanas.get("fotos_subida:user-1")?.count;


  it("debe permitir 120 en un criadero nuevo y rechazar la 121", async () => {

    await subirVarias(120);

    expect(await subirOtra()).toEqual({
      success: false, error: "FOTO_LIMITE_HORA", message: mensaje(120), retryAfterSeconds: 3600
    });
    expect(bucket.puts).toHaveLength(120);

  });


  it("debe permitir 60 en un criadero de más de 24 h y rechazar la 61", async () => {

    reloj = CREADO_MS + 25 * HORA;
    await subirVarias(60);

    expect(await subirOtra()).toMatchObject({ error: "FOTO_LIMITE_HORA", message: mensaje(60) });
    expect(bucket.puts).toHaveLength(60);

  });


  it("debe bajar a 60 justo al cumplir las 24 h sin reiniciar el contador del usuario", async () => {

    reloj = CREADO_MS + 24 * HORA - 1_000;
    await subirVarias(61);

    reloj = CREADO_MS + 24 * HORA;

    expect(await subirOtra()).toMatchObject({
      error: "FOTO_LIMITE_HORA", message: mensaje(60), retryAfterSeconds: 3599
    });
    expect(contados()).toBe(62);

  });


  it("debe seguir contando los intentos rechazados", async () => {

    reloj = CREADO_MS + 25 * HORA;
    await subirVarias(60);
    await subirOtra();
    await subirOtra();

    expect(contados()).toBe(62);

  });


  it.each([
    ["ausente", null],
    ["ilegible", "ayer"],
    ["imposible", "2026-99-99 99:99:99"],
    ["con otro formato", "2026-12-06T08:00:00Z"]
  ])("debe usar 60 si la fecha del criadero está %s", async (_caso, fecha) => {

    if (fecha === null) repository.creados.delete(CRIADERO);
    else repository.creados.set(CRIADERO, fecha);

    await subirVarias(60);

    expect(await subirOtra()).toMatchObject({ error: "FOTO_LIMITE_HORA", message: mensaje(60) });

  });


  it("debe usar 60 si falla la lectura de la fecha", async () => {

    repository.obtenerFechaCreacionCriadero = async () => { throw new Error("D1"); };

    await subirVarias(60);

    expect(await subirOtra()).toMatchObject({ error: "FOTO_LIMITE_HORA", message: mensaje(60) });

  });

});


/** Calculo independiente de SigV4 con node:crypto. */
function firmaEsperada(url: URL, secreto: string): string {

  const sha = (t: string) => createHash("sha256").update(t).digest("hex");
  const mac = (k: string | Buffer, t: string) => createHmac("sha256", k).update(t).digest();

  const amzDate = url.searchParams.get("X-Amz-Date")!;
  const fecha = amzDate.slice(0, 8);
  const query = url.search.slice(1).split("&").filter(p => !p.startsWith("X-Amz-Signature=")).sort().join("&");
  const canonica = ["GET", url.pathname, query, `host:${url.host}`, "", "host", "UNSIGNED-PAYLOAD"].join("\n");
  const aFirmar = ["AWS4-HMAC-SHA256", amzDate, `${fecha}/auto/s3/aws4_request`, sha(canonica)].join("\n");
  const derivada = mac(mac(mac(mac(`AWS4${secreto}`, fecha), "auto"), "s3"), "aws4_request");

  return mac(derivada, aFirmar).toString("hex");

}


describe("FotoService.enlaces", () => {

  beforeEach(async () => {
    await servicio().subir(entrada(1));
    await servicio().subir(entrada(2, { aveId: "ave-2" }));
  });


  it("debe firmar los enlaces de lectura igual que un cálculo independiente", async () => {

    const r = await servicio().enlaces(CRIADERO, { claves: [clave(1), clave(2)] });

    if (!r.success) throw new Error(r.error);

    expect(r.data.enlaces.map(e => e.clave)).toEqual([clave(1), clave(2)]);
    expect(r.data.enlaces[0].caducaEn).toBe("2026-12-06T12:44:56.000Z");

    for (const enlace of r.data.enlaces) {
      const url = new URL(enlace.url);

      expect(url.host).toBe("cuentafalsa.r2.cloudflarestorage.com");
      expect(url.pathname).toBe(`/bucket-falso/${enlace.clave}`);
      expect(url.searchParams.get("X-Amz-Algorithm")).toBe("AWS4-HMAC-SHA256");
      expect(url.searchParams.get("X-Amz-Credential")).toBe("AKIAFALSA/20261206/auto/s3/aws4_request");
      expect(url.searchParams.get("X-Amz-Date")).toBe("20261206T123456Z");
      expect(url.searchParams.get("X-Amz-Expires")).toBe("600");
      expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("host");
      expect(url.searchParams.get("X-Amz-Signature")).toBe(firmaEsperada(url, "secreto-falso-de-prueba"));
      expect(enlace.url).not.toContain("secreto-falso-de-prueba");
    }

  });


  it("debe omitir claves ajenas, inexistentes o sin confirmar", async () => {

    repository.fotos.push(
      { id: fotoId(3), criaderoId: OTRO, clave: clave(3, OTRO), sizeBytes: 1, subidaAt: "x" },
      { id: fotoId(4), criaderoId: CRIADERO, clave: clave(4), sizeBytes: 1, subidaAt: null }
    );

    const r = await servicio().enlaces(CRIADERO, {
      claves: [clave(3, OTRO), clave(4), clave(5), "file:///a.jpg", clave(1)]
    });

    expect(r.success && r.data.enlaces.map(e => e.clave)).toEqual([clave(1)]);

  });


  it("debe rechazar más claves que la tanda y cuerpos inválidos", async () => {

    const muchas = Array.from({ length: 21 }, (_, i) => clave(i));

    for (const body of [{ claves: muchas }, { claves: "x" }, { claves: [1] }, {}, null]) {
      expect(await codigo(servicio().enlaces(CRIADERO, body))).toBe("VALIDATION_ERROR");
    }

  });


  it.each(["accountId", "accessKeyId", "secretAccessKey", "bucketName"])(
    "debe dar CONFIGURATION_ERROR si falta %s",
    async (campo) => {
      expect(await codigo(servicio({ [campo]: undefined }).enlaces(CRIADERO, { claves: [] })))
        .toBe("CONFIGURATION_ERROR");
    }
  );

});


describe("Configuración de fotos", () => {

  it("debe usar los valores por defecto si faltan o no son números", () => {

    expect(leerFotosConfig({ FOTOS_MAX_BYTES: "abc", FOTOS_SUBIDAS_POR_HORA: "", FOTOS_ENLACE_SEGUNDOS: "0" }))
      .toMatchObject({
        maxBytes: 1_048_576,
        cuotaCriaderoBytes: 104_857_600,
        subidasPorHora: 60,
        subidasPorHoraCriaderoNuevo: 120,
        almacenGlobalBytes: 10_000_000_000,
        frenoPorcentaje: 80,
        subidasPorMes: 900_000,
        enlacesPorTanda: 20,
        enlaceSegundos: 600
      });

    expect(leerFotosConfig({ FOTOS_MAX_BYTES: "2048" }).maxBytes).toBe(2048);
    expect(leerFotosConfig({ FOTOS_SUBIDAS_POR_HORA_CRIADERO_NUEVO: "7" }).subidasPorHoraCriaderoNuevo).toBe(7);

  });

});

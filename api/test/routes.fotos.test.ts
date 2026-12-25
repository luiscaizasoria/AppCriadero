import { describe, it, expect, beforeEach } from "vitest";
import { SignJWT } from "jose";
import { createApp } from "../src/app";
import { createFotosRouter } from "../src/fotos/fotos.routes";
import { FotoService } from "../src/fotos/fotos.service";
import type { FotosConfig } from "../src/fotos/fotos.types";
import { FakeFotoRepository, FakeLimitesFotos } from "./helpers/fake-fotos.repository";
import { configFotos, FakeBucket, fotoId, jpeg } from "./helpers/fotos";


const jwtSecret = "secret-test-key-0123456789-abcdefghij";

const CRIADERO = "criadero-1";

const BASE = `/api/v1/criaderos/${CRIADERO}/fotos`;

const CLAVE = `criaderos/${CRIADERO}/fotos/${fotoId(1)}.jpg`;


let repository: FakeFotoRepository;

let bucket: FakeBucket;

let app: ReturnType<typeof createApp>;


async function token(userId: string) {
  return await new SignJWT({ email: "test@test.com" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(jwtSecret));
}


function montar(config: Partial<FotosConfig> = {}) {

  const service = new FotoService(repository, new FakeLimitesFotos(), bucket, configFotos(config));

  app = createApp({
    fotosRouter: createFotosRouter(() => ({
      service,
      userOwnsCriadero: async (userId, criaderoId) => userId === "propietario" && criaderoId === CRIADERO
    }))
  });

}


async function llamar(
  metodo: string,
  ruta: string,
  { usuario = "propietario" as string | null, cuerpo = undefined as BodyInit | undefined, cabeceras = {} as Record<string, string> } = {}
) {

  const headers: Record<string, string> = { ...cabeceras };

  if (usuario) {
    headers.Authorization = `Bearer ${await token(usuario)}`;
  }

  return app.request(ruta, { method: metodo, headers, body: cuerpo }, { JWT_SECRET: jwtSecret });

}


const subir = (opciones: { query?: string; cuerpo?: BodyInit; usuario?: string | null; cabeceras?: Record<string, string> } = {}) =>
  llamar("PUT", `${BASE}/${fotoId(1)}?${opciones.query ?? "aveId=ave-1&fotoAnterior="}`, {
    usuario: opciones.usuario,
    cuerpo: opciones.cuerpo ?? jpeg(),
    cabeceras: { "Content-Type": "image/jpeg", ...opciones.cabeceras }
  });


beforeEach(() => {
  repository = new FakeFotoRepository();
  bucket = new FakeBucket();
  repository.aves.push({ id: "ave-1", criaderoId: CRIADERO, foto: null });
  repository.evoluciones.push(
    { id: "evo-1", aveId: "ave-1", criaderoId: CRIADERO, foto: null },
    { id: "evo-2", aveId: "ave-1", criaderoId: CRIADERO, foto: null }
  );
  montar();
});


describe("HTTP Fotos", () => {

  it("debe rechazar sin token y con token inválido", async () => {

    expect((await subir({ usuario: null })).status).toBe(401);
    expect((await subir({ usuario: null, cabeceras: { Authorization: "Bearer x" } })).status).toBe(401);
    expect((await llamar("POST", `${BASE}/enlaces`, { usuario: null })).status).toBe(401);

  });


  it("debe dar 403 a quien no es dueño del criadero", async () => {

    const r = await subir({ usuario: "otro" });
    const enlaces = await llamar("POST", `${BASE}/enlaces`, { usuario: "otro", cuerpo: "{}" });

    expect(r.status).toBe(403);
    expect(((await r.json()) as any).error).toBe("FORBIDDEN");
    expect(enlaces.status).toBe(403);
    expect(bucket.puts).toEqual([]);

  });


  it("debe subir y vincular con varias evoluciones", async () => {

    const r = await subir({ query: "aveId=ave-1&evolucionId=evo-1&evolucionId=evo-2&fotoAnterior=" });

    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ success: true, data: { fotoKey: CLAVE, vinculada: true } });
    expect(repository.evoluciones.map(e => e.foto)).toEqual([CLAVE, CLAVE]);
    expect(bucket.objetos.get(CLAVE)).toEqual(jpeg());

  });


  it("debe leer de una vez cuando el tamaño declarado es válido y conservar los mismos bytes", async () => {

    const foto = jpeg(300_000);
    const r = await subir({ cuerpo: foto, cabeceras: { "Content-Length": String(foto.byteLength) } });

    expect(r.status).toBe(200);

    // Buffer.equals: toEqual recorre byte a byte y con 300 000 supera el tiempo límite.
    const guardada = bucket.objetos.get(CLAVE);
    expect(guardada).toBeInstanceOf(Uint8Array);
    expect(Buffer.from(guardada!).equals(Buffer.from(foto))).toBe(true);

  });


  it("debe rechazar con 400 lo que no es JPEG y lo que supera 1 MB, aunque la cabecera mienta", async () => {

    const noJpeg = await subir({ cuerpo: new Uint8Array([1, 2, 3]) });
    const png = await subir({ cabeceras: { "Content-Type": "image/png" } });
    const grande = await subir({ cuerpo: jpeg(1_048_577) });
    const cabeceraGrande = await subir({ cabeceras: { "Content-Length": "5000000" } });
    const cabeceraFalsa = await subir({ cuerpo: jpeg(1_048_577), cabeceras: { "Content-Length": "10" } });

    for (const r of [noJpeg, png, grande, cabeceraGrande, cabeceraFalsa]) {
      expect(r.status).toBe(400);
      expect(((await r.json()) as any).error).toBe("VALIDATION_ERROR");
    }

    expect(bucket.puts).toEqual([]);

  });


  it("debe dar 404 para un ave inexistente", async () => {

    const r = await subir({ query: "aveId=no-existe&fotoAnterior=" });

    expect(r.status).toBe(404);
    expect(((await r.json()) as any).error).toBe("AVE_NO_ENCONTRADA");

  });


  it.each([
    [429, "FOTO_LIMITE_HORA", { subidasPorHora: 0 }],
    [409, "FOTO_CUOTA_CRIADERO", { cuotaCriaderoBytes: 1 }],
    [503, "FOTO_ALMACEN_LLENO", { almacenGlobalBytes: 100 }],
    [503, "FOTO_LIMITE_MENSUAL", { subidasPorMes: 0 }]
  ])("debe responder %i %s", async (status, error, config) => {

    montar(config);

    const r = await subir();

    expect(r.status).toBe(status);
    expect(((await r.json()) as any).error).toBe(error);
    expect(r.headers.has("Retry-After")).toBe(status === 429);

  });


  it("debe devolver enlaces solo de las claves propias confirmadas", async () => {

    await subir();

    const r = await llamar("POST", `${BASE}/enlaces`, {
      cuerpo: JSON.stringify({ claves: [CLAVE, `criaderos/criadero-2/fotos/${fotoId(2)}.jpg`] }),
      cabeceras: { "Content-Type": "application/json" }
    });

    expect(r.status).toBe(200);

    const cuerpo = (await r.json()) as any;

    expect(cuerpo.data.enlaces.map((e: any) => e.clave)).toEqual([CLAVE]);
    expect(Object.keys(cuerpo.data.enlaces[0]).sort()).toEqual(["caducaEn", "clave", "url"]);

  });


  it("debe rechazar un cuerpo JSON inválido y responder 500 CONFIGURATION_ERROR sin secretos", async () => {

    expect((await llamar("POST", `${BASE}/enlaces`, { cuerpo: "{" })).status).toBe(400);

    montar({ secretAccessKey: undefined });

    const r = await llamar("POST", `${BASE}/enlaces`, { cuerpo: JSON.stringify({ claves: [] }) });

    expect(r.status).toBe(500);
    expect(((await r.json()) as any).error).toBe("CONFIGURATION_ERROR");

  });

});

import { describe, it, expect, beforeAll, vi, afterEach } from "vitest";
import { AccountService, MAX_LLAMADAS_R2 } from "../src/auth/account.service";
import { hashPassword } from "../src/auth/auth.repository";
import { sha256Hex } from "../src/shared/crypto";
import { FakeRateLimitRepository } from "./helpers/fake-verification.repository";
import { FakeAccountRepository, FakeBucketCuenta } from "./helpers/fake-account.repository";
import { AHORA_MS, CLIENT_ID, crearGoogleFake, type GoogleFake } from "./helpers/google-tokens";


const USER = "user-1";
const OTRO = "user-2";
const EMAIL = "ana@test.com";
const PASSWORD = "Password123!";

let hash: string;
let google: GoogleFake;

beforeAll(async () => {
  hash = await hashPassword(PASSWORD);
  google = await crearGoogleFake();
});

afterEach(() => vi.restoreAllMocks());


function crear(opciones: { sinBucket?: boolean; clientIds?: string[] } = {}) {

  const accounts = new FakeAccountRepository();
  const limits = new FakeRateLimitRepository();
  const bucket = new FakeBucketCuenta();
  let ahora = AHORA_MS;

  const service = new AccountService({
    accounts,
    limits,
    bucket: opciones.sinBucket ? undefined : bucket,
    google: { clientIds: opciones.clientIds ?? [CLIENT_ID], jwks: google.jwks, now: () => ahora },
    now: () => ahora
  });

  return { service, accounts, limits, bucket, avanzar: (ms: number) => { ahora += ms; } };

}

const conPassword = (googleSub: string | null = null) =>
  ({ id: USER, email: EMAIL, password_hash: hash, google_sub: googleSub });

const soloGoogle = () =>
  ({ id: USER, email: EMAIL, password_hash: null, google_sub: "google-sub-1" });


describe("Eliminar cuenta (service)", () => {


  it("debe borrar con la contraseña correcta y devolver los criaderos y las fotos eliminadas", async () => {

    const t = crear();
    t.accounts.agregar(conPassword(), ["c1", "c2"], 2);
    t.bucket.objetos.add("criaderos/c1/fotos/a.jpg");
    t.bucket.objetos.add("criaderos/c2/fotos/b.jpg");
    t.bucket.objetos.add("criaderos/c3/fotos/ajeno.jpg");

    const r = await t.service.eliminar(USER, { password: PASSWORD });

    expect(r).toEqual({
      success: true,
      data: { eliminada: true, criaderoIds: ["c1", "c2"], fotosEliminadas: 2 }
    });
    expect([...t.bucket.objetos]).toEqual(["criaderos/c3/fotos/ajeno.jpg"]);
    expect(t.accounts.borrados).toEqual([[USER, await sha256Hex(`email:${EMAIL}`)]]);

  });


  it("debe rechazar una contraseña incorrecta sin tocar R2 ni D1", async () => {

    const t = crear();
    t.accounts.agregar(conPassword(), ["c1"], 1);
    t.bucket.objetos.add("criaderos/c1/fotos/a.jpg");

    const r = await t.service.eliminar(USER, { password: "otra-clave-123" });

    expect(r).toMatchObject({ success: false, error: "INVALID_CREDENTIALS" });
    expect(t.bucket.llamadas).toEqual([]);
    expect(t.accounts.borrados).toEqual([]);
    expect(t.bucket.objetos.size).toBe(1);

  });


  it("debe pedir confirmar con Google si la cuenta no tiene contraseña", async () => {

    const t = crear();
    t.accounts.agregar(soloGoogle(), ["c1"]);

    const r = await t.service.eliminar(USER, { password: PASSWORD });

    expect(r).toEqual({
      success: false,
      error: "INVALID_CREDENTIALS",
      message: "Esta cuenta no tiene contraseña. Confirma con Google."
    });
    expect(t.accounts.borrados).toEqual([]);

  });


  it("debe borrar una cuenta solo de Google con un ID token cuyo sub coincide", async () => {

    const t = crear();
    t.accounts.agregar(soloGoogle(), ["c1"]);

    const r = await t.service.eliminar(USER, { idToken: await google.firmar({ sub: "google-sub-1" }) });

    expect(r).toMatchObject({ success: true, data: { eliminada: true, criaderoIds: ["c1"] } });
    expect(t.accounts.usuarios.has(USER)).toBe(false);

  });


  it("debe rechazar un ID token con un sub distinto del vinculado", async () => {

    const t = crear();
    t.accounts.agregar(soloGoogle(), ["c1"]);

    const r = await t.service.eliminar(USER, { idToken: await google.firmar({ sub: "google-sub-ajeno" }) });

    expect(r).toMatchObject({ success: false, error: "INVALID_GOOGLE_TOKEN" });
    expect(t.accounts.borrados).toEqual([]);

  });


  it("debe rechazar un ID token si la cuenta no está vinculada a Google", async () => {

    const t = crear();
    t.accounts.agregar(conPassword(null), ["c1"]);

    const r = await t.service.eliminar(USER, { idToken: await google.firmar() });

    expect(r).toMatchObject({ success: false, error: "INVALID_GOOGLE_TOKEN" });

  });


  it("debe responder GOOGLE_NOT_CONFIGURED con un idToken y sin clientes de Google", async () => {

    const t = crear({ clientIds: [] });
    t.accounts.agregar(soloGoogle());

    const r = await t.service.eliminar(USER, { idToken: "a.b.c" });

    expect(r).toMatchObject({ success: false, error: "GOOGLE_NOT_CONFIGURED" });

  });


  it("debe aceptar cualquiera de las dos credenciales en una cuenta con contraseña y Google", async () => {

    const conPass = crear();
    conPass.accounts.agregar(conPassword("google-sub-1"));
    expect(await conPass.service.eliminar(USER, { password: PASSWORD })).toMatchObject({ success: true });

    const conGoogle = crear();
    conGoogle.accounts.agregar(conPassword("google-sub-1"));
    expect(
      await conGoogle.service.eliminar(USER, { idToken: await google.firmar({ sub: "google-sub-1" }) })
    ).toMatchObject({ success: true });

  });


  it("debe exigir exactamente una credencial de texto no vacío", async () => {

    const t = crear();
    t.accounts.agregar(conPassword());

    const casos: unknown[] = [
      {},
      { password: PASSWORD, idToken: "a.b.c" },
      { password: "" },
      { password: 123 },
      { idToken: "   " },
      { idToken: null }
    ];

    for (const caso of casos) {
      expect(await t.service.eliminar(USER, caso as never)).toMatchObject({
        success: false,
        error: "VALIDATION_ERROR"
      });
    }

    expect(t.limits.rows.size).toBe(0);
    expect(t.accounts.borrados).toEqual([]);

  });


  it("debe limitar a 5 intentos en 10 minutos antes de calcular el hash", async () => {

    const t = crear();
    t.accounts.agregar(conPassword(), ["c1"]);
    const verificar = vi.spyOn(t.accounts, "findUser");

    for (let i = 0; i < 5; i++) {
      expect(await t.service.eliminar(USER, { password: "incorrecta-123" }))
        .toMatchObject({ error: "INVALID_CREDENTIALS" });
    }

    verificar.mockClear();
    const sexto = await t.service.eliminar(USER, { password: PASSWORD });

    expect(sexto).toMatchObject({ success: false, error: "RATE_LIMITED", retryAfterSeconds: 600 });
    expect(verificar).not.toHaveBeenCalled();
    expect(t.accounts.borrados).toEqual([]);

    t.avanzar(600_000);

    expect(await t.service.eliminar(USER, { password: PASSWORD })).toMatchObject({ success: true });

  });


  it("debe contar el límite por usuario", async () => {

    const t = crear();
    t.accounts.agregar(conPassword());
    t.accounts.agregar({ ...conPassword(), id: OTRO, email: "otro@test.com" });

    for (let i = 0; i < 6; i++) {
      await t.service.eliminar(USER, { password: "incorrecta-123" });
    }

    expect(await t.service.eliminar(OTRO, { password: PASSWORD })).toMatchObject({ success: true });

  });


  it("debe dejar D1 intacto si falla list de R2 y permitir reintentar", async () => {

    const t = crear();
    t.accounts.agregar(conPassword(), ["c1"], 1);
    t.bucket.objetos.add("criaderos/c1/fotos/a.jpg");
    t.bucket.fallaList = true;
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const r = await t.service.eliminar(USER, { password: PASSWORD });

    expect(r).toMatchObject({ success: false, error: "INTERNAL_ERROR" });
    expect(t.accounts.borrados).toEqual([]);
    expect(t.accounts.usuarios.has(USER)).toBe(true);

    t.bucket.fallaList = false;

    expect(await t.service.eliminar(USER, { password: PASSWORD })).toMatchObject({ success: true });
    expect(t.bucket.objetos.size).toBe(0);

  });


  it("debe dejar D1 intacto si falla delete de R2", async () => {

    const t = crear();
    t.accounts.agregar(conPassword(), ["c1"], 1);
    t.bucket.objetos.add("criaderos/c1/fotos/a.jpg");
    t.bucket.fallaDelete = true;
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const r = await t.service.eliminar(USER, { password: PASSWORD });

    expect(r).toMatchObject({ success: false, error: "INTERNAL_ERROR" });
    expect(t.accounts.borrados).toEqual([]);

  });


  it("debe responder INTERNAL_ERROR si falla el batch y completar en el reintento", async () => {

    const t = crear();
    t.accounts.agregar(conPassword(), ["c1"], 1);
    t.bucket.objetos.add("criaderos/c1/fotos/a.jpg");
    t.accounts.fallaBatch = true;
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(await t.service.eliminar(USER, { password: PASSWORD }))
      .toMatchObject({ success: false, error: "INTERNAL_ERROR" });
    expect(t.accounts.usuarios.has(USER)).toBe(true);
    expect(t.bucket.objetos.size).toBe(0);

    t.accounts.fallaBatch = false;

    expect(await t.service.eliminar(USER, { password: PASSWORD }))
      .toMatchObject({ success: true, data: { fotosEliminadas: 0 } });
    expect(t.accounts.usuarios.has(USER)).toBe(false);

  });


  it("debe seguir el cursor de R2 y borrar por páginas", async () => {

    const t = crear();
    t.accounts.agregar(conPassword(), ["c1"], 5);
    t.bucket.tamanoPagina = 2;
    for (let i = 0; i < 5; i++) {
      t.bucket.objetos.add(`criaderos/c1/fotos/f${i}.jpg`);
    }

    const r = await t.service.eliminar(USER, { password: PASSWORD });

    expect(r).toMatchObject({ success: true, data: { fotosEliminadas: 5 } });
    expect(t.bucket.objetos.size).toBe(0);
    expect(t.bucket.llamadas.filter(l => l.startsWith("delete"))).toEqual(["delete:2", "delete:2", "delete:1"]);
    expect(t.bucket.llamadas[0]).toBe("list:criaderos/c1/:");

  });


  it("debe usar el prefijo con barra final para no tocar criaderos de prefijo parecido", async () => {

    const t = crear();
    t.accounts.agregar(conPassword(), ["c1"]);
    t.bucket.objetos.add("criaderos/c1/fotos/a.jpg");
    t.bucket.objetos.add("criaderos/c10/fotos/b.jpg");

    await t.service.eliminar(USER, { password: PASSWORD });

    expect([...t.bucket.objetos]).toEqual(["criaderos/c10/fotos/b.jpg"]);

  });


  it("debe fallar sin tocar D1 si se agota el presupuesto de llamadas a R2", async () => {

    const t = crear();
    t.accounts.agregar(conPassword(), ["c1"], 100);
    t.bucket.tamanoPagina = 1;
    for (let i = 0; i < 40; i++) {
      t.bucket.objetos.add(`criaderos/c1/fotos/f${String(i).padStart(2, "0")}.jpg`);
    }
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const r = await t.service.eliminar(USER, { password: PASSWORD });

    expect(r).toMatchObject({ success: false, error: "INTERNAL_ERROR" });
    expect(t.bucket.llamadas.length).toBe(MAX_LLAMADAS_R2);
    expect(t.accounts.borrados).toEqual([]);

    // El reintento continua donde quedo.
    const segundo = await t.service.eliminar(USER, { password: PASSWORD });
    expect(segundo).toMatchObject({ success: false, error: "INTERNAL_ERROR" });
    expect(t.bucket.objetos.size).toBe(10);

  });


  it("debe responder CONFIGURATION_ERROR sin binding de R2 si la cuenta tiene filas en fotos", async () => {

    const t = crear({ sinBucket: true });
    t.accounts.agregar(conPassword(), ["c1"], 3);

    const r = await t.service.eliminar(USER, { password: PASSWORD });

    expect(r).toMatchObject({ success: false, error: "CONFIGURATION_ERROR" });
    expect(t.accounts.borrados).toEqual([]);

  });


  it("debe borrar sin binding de R2 si la cuenta no tiene fotos", async () => {

    const t = crear({ sinBucket: true });
    t.accounts.agregar(conPassword(), ["c1"], 0);

    expect(await t.service.eliminar(USER, { password: PASSWORD })).toMatchObject({
      success: true,
      data: { fotosEliminadas: 0 }
    });

  });


  it("debe responder 401 UNAUTHORIZED si la cuenta ya no existe (idempotencia)", async () => {

    const t = crear();
    t.accounts.agregar(conPassword(), ["c1"]);

    expect(await t.service.eliminar(USER, { password: PASSWORD })).toMatchObject({ success: true });

    expect(await t.service.eliminar(USER, { password: PASSWORD })).toMatchObject({
      success: false,
      error: "UNAUTHORIZED"
    });
    expect(t.accounts.borrados.length).toBe(1);

  });


  it("debe borrar una cuenta sin criaderos", async () => {

    const t = crear();
    t.accounts.agregar(conPassword(), []);

    expect(await t.service.eliminar(USER, { password: PASSWORD })).toEqual({
      success: true,
      data: { eliminada: true, criaderoIds: [], fotosEliminadas: 0 }
    });
    expect(t.bucket.llamadas).toEqual([]);

  });

});

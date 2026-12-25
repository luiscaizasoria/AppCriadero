import { describe, it, expect, beforeAll, vi, afterEach } from "vitest";
import { Hono } from "hono";
import { SignJWT } from "jose";
import { createApp } from "../src/app";
import { createAuthRouter } from "../src/auth/auth.routes";
import { jwtMiddleware } from "../src/auth/auth.middleware";
import { AccountService } from "../src/auth/account.service";
import { hashPassword } from "../src/auth/auth.repository";
import { FakeRateLimitRepository } from "./helpers/fake-verification.repository";
import { FakeAccountRepository, FakeBucketCuenta } from "./helpers/fake-account.repository";
import { AHORA_MS, CLIENT_ID, crearGoogleFake, type GoogleFake } from "./helpers/google-tokens";


const JWT_SECRET = "secret-test-key-0123456789-abcdefghij";
const RUTA = "/api/v1/auth/account/delete";
const PASSWORD = "Password123!";

let hash: string;
let google: GoogleFake;

beforeAll(async () => {
  hash = await hashPassword(PASSWORD);
  google = await crearGoogleFake();
});

afterEach(() => vi.restoreAllMocks());


const token = (userId: string, secret = JWT_SECRET) =>
  new SignJWT({ email: "ana@test.com" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(secret));


/** DB falsa que solo responde a la lectura de existencia del middleware. */
function dbConUsuarios(existentes: string[]) {
  const consultas: string[] = [];
  return {
    consultas,
    prepare: (sql: string) => ({
      bind: (id: string) => ({
        first: async () => {
          consultas.push(sql);
          return existentes.includes(id) ? { existe: 1 } : null;
        }
      })
    })
  };
}


function crear(opciones: { existentes?: string[]; clientIds?: string[] } = {}) {

  const accounts = new FakeAccountRepository();
  const bucket = new FakeBucketCuenta();
  const db = dbConUsuarios(opciones.existentes ?? ["user-1"]);
  const limits = new FakeRateLimitRepository();

  const service = new AccountService({
    accounts,
    limits,
    bucket,
    google: { clientIds: opciones.clientIds ?? [CLIENT_ID], jwks: google.jwks, now: () => AHORA_MS },
    now: () => AHORA_MS
  });

  const construidos: number[] = [];
  const app = createApp({
    authRouter: createAuthRouter({ account: () => { construidos.push(1); return service; } })
  });

  async function post(cuerpo: unknown, userId: string | null = "user-1", cabeceras: Record<string, string> = {}) {
    const headers: Record<string, string> = { "Content-Type": "application/json", ...cabeceras };
    if (userId) {
      headers.Authorization = `Bearer ${await token(userId)}`;
    }
    const response = await app.request(
      RUTA,
      {
        method: "POST",
        headers,
        body: cuerpo === undefined ? undefined : typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo)
      },
      { JWT_SECRET, DB: db as never }
    );
    return { response, cuerpo: await response.json() as Record<string, any> };
  }

  return { post, accounts, bucket, db, construidos, limits };

}


describe("HTTP POST /auth/account/delete", () => {


  it("debe responder 401 UNAUTHORIZED sin token y no llegar al servicio", async () => {

    const t = crear();

    const { response, cuerpo } = await t.post({ password: PASSWORD }, null);

    expect(response.status).toBe(401);
    expect(cuerpo.error).toBe("UNAUTHORIZED");
    expect(t.construidos).toEqual([]);

  });


  it("debe responder 401 INVALID_TOKEN con un token firmado con otro secreto", async () => {

    const t = crear();

    const response = await createApp({ authRouter: createAuthRouter({ account: () => { throw new Error("no"); } }) })
      .request(
        RUTA,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${await token("user-1", "otro-secreto")}` },
          body: JSON.stringify({ password: PASSWORD })
        },
        { JWT_SECRET, DB: t.db as never }
      );

    expect(response.status).toBe(401);
    expect((await response.json() as any).error).toBe("INVALID_TOKEN");

  });


  it("debe responder 401 ACCOUNT_DELETED si el usuario del token ya no existe", async () => {

    const t = crear({ existentes: [] });
    t.accounts.agregar({ id: "user-1", email: "ana@test.com", password_hash: hash, google_sub: null });

    const { response, cuerpo } = await t.post({ password: PASSWORD });

    expect(response.status).toBe(401);
    expect(cuerpo.error).toBe("ACCOUNT_DELETED");
    expect(cuerpo.message).toBe("La cuenta ya no existe.");
    expect(t.construidos).toEqual([]);
    expect(t.accounts.borrados).toEqual([]);

  });


  it("debe borrar la cuenta del JWT e ignorar un userId del cuerpo", async () => {

    const t = crear({ existentes: ["user-1", "user-2"] });
    t.accounts.agregar({ id: "user-1", email: "ana@test.com", password_hash: hash, google_sub: null }, ["c1"], 1);
    t.accounts.agregar({ id: "user-2", email: "otro@test.com", password_hash: hash, google_sub: null }, ["c2"], 0);
    t.bucket.objetos.add("criaderos/c1/fotos/a.jpg");
    t.bucket.objetos.add("criaderos/c2/fotos/b.jpg");

    const { response, cuerpo } = await t.post({ password: PASSWORD, userId: "user-2" });

    expect(response.status).toBe(200);
    expect(cuerpo).toEqual({
      success: true,
      data: { eliminada: true, criaderoIds: ["c1"], fotosEliminadas: 1 }
    });
    expect(t.accounts.usuarios.has("user-1")).toBe(false);
    expect(t.accounts.usuarios.has("user-2")).toBe(true);
    expect([...t.bucket.objetos]).toEqual(["criaderos/c2/fotos/b.jpg"]);

  });


  it("debe responder 400 VALIDATION_ERROR con cuerpo no JSON, vacío, sin credencial o con las dos", async () => {

    const t = crear();
    t.accounts.agregar({ id: "user-1", email: "ana@test.com", password_hash: hash, google_sub: null });

    for (const cuerpo of ["no-json", undefined, {}, [], { password: PASSWORD, idToken: "a.b.c" }, { password: 5 }]) {
      const r = await t.post(cuerpo);
      expect(r.response.status, JSON.stringify(cuerpo)).toBe(400);
      expect(r.cuerpo.error).toBe("VALIDATION_ERROR");
    }

    expect(t.accounts.borrados).toEqual([]);

  });


  it("debe responder 403 INVALID_CREDENTIALS con contraseña incorrecta (no 401)", async () => {

    const t = crear();
    t.accounts.agregar({ id: "user-1", email: "ana@test.com", password_hash: hash, google_sub: null });

    const { response, cuerpo } = await t.post({ password: "incorrecta-123" });

    expect(response.status).toBe(403);
    expect(cuerpo.error).toBe("INVALID_CREDENTIALS");

  });


  it("debe responder 403 INVALID_GOOGLE_TOKEN con un ID token ajeno a la cuenta", async () => {

    const t = crear();
    t.accounts.agregar({ id: "user-1", email: "ana@test.com", password_hash: null, google_sub: "google-sub-1" });

    const { response, cuerpo } = await t.post({ idToken: await google.firmar({ sub: "otro-sub" }) });

    expect(response.status).toBe(403);
    expect(cuerpo.error).toBe("INVALID_GOOGLE_TOKEN");

  });


  it("debe borrar con un ID token de Google válido", async () => {

    const t = crear();
    t.accounts.agregar({ id: "user-1", email: "ana@test.com", password_hash: null, google_sub: "google-sub-1" }, ["c1"]);

    const { response, cuerpo } = await t.post({ idToken: await google.firmar({ sub: "google-sub-1" }) });

    expect(response.status).toBe(200);
    expect(cuerpo.data.criaderoIds).toEqual(["c1"]);

  });


  it("debe responder 503 GOOGLE_NOT_CONFIGURED sin clientes de Google", async () => {

    const t = crear({ clientIds: [] });
    t.accounts.agregar({ id: "user-1", email: "ana@test.com", password_hash: null, google_sub: "google-sub-1" });

    const { response, cuerpo } = await t.post({ idToken: "a.b.c" });

    expect(response.status).toBe(503);
    expect(cuerpo.error).toBe("GOOGLE_NOT_CONFIGURED");

  });


  it("debe responder 429 con Retry-After al agotar los intentos", async () => {

    const t = crear();
    t.accounts.agregar({ id: "user-1", email: "ana@test.com", password_hash: hash, google_sub: null });

    for (let i = 0; i < 5; i++) {
      await t.post({ password: "incorrecta-123" });
    }
    const { response, cuerpo } = await t.post({ password: PASSWORD });

    expect(response.status).toBe(429);
    expect(cuerpo.error).toBe("RATE_LIMITED");
    expect(response.headers.get("Retry-After")).toBe("600");

  });


  it("debe responder 401 UNAUTHORIZED si la cuenta desaparece entre el middleware y el servicio", async () => {

    const t = crear();

    const { response, cuerpo } = await t.post({ password: PASSWORD });

    expect(response.status).toBe(401);
    expect(cuerpo.error).toBe("UNAUTHORIZED");

  });


  it("debe responder 500 INTERNAL_ERROR si falla R2 y no tocar D1", async () => {

    const t = crear();
    t.accounts.agregar({ id: "user-1", email: "ana@test.com", password_hash: hash, google_sub: null }, ["c1"], 1);
    t.bucket.fallaList = true;
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const { response, cuerpo } = await t.post({ password: PASSWORD });

    expect(response.status).toBe(500);
    expect(cuerpo.error).toBe("INTERNAL_ERROR");
    expect(t.accounts.borrados).toEqual([]);

  });

});


describe("jwtMiddleware con usuario eliminado", () => {

  function appProtegida() {
    const app = new Hono<{ Bindings: { DB: never; JWT_SECRET: string } }>();
    app.use("*", jwtMiddleware as never);
    app.get("/protegida", (c) => c.json({ success: true }));
    return app;
  }

  const pedir = async (db: unknown, userId = "user-1") =>
    appProtegida().request(
      "/protegida",
      { headers: { Authorization: `Bearer ${await token(userId)}` } },
      { JWT_SECRET, DB: db } as never
    );


  it("debe responder 401 ACCOUNT_DELETED si el usuario ya no existe en D1", async () => {

    const respuesta = await pedir(dbConUsuarios([]));

    expect(respuesta.status).toBe(401);
    const cuerpo = await respuesta.json() as any;
    expect(cuerpo.error).toBe("ACCOUNT_DELETED");
    expect(cuerpo.message).toBe("La cuenta ya no existe.");

  });


  it("debe responder INVALID_TOKEN y no ACCOUNT_DELETED con un token de firma ajena aunque el usuario no exista", async () => {

    const respuesta = await appProtegida().request(
      "/protegida",
      { headers: { Authorization: `Bearer ${await token("user-1", "otro-secreto")}` } },
      { JWT_SECRET, DB: dbConUsuarios([]) } as never
    );

    expect(respuesta.status).toBe(401);
    expect((await respuesta.json() as any).error).toBe("INVALID_TOKEN");

  });


  it("debe dejar pasar al usuario que existe con una sola lectura SELECT 1", async () => {

    const db = dbConUsuarios(["user-1"]);

    const respuesta = await pedir(db);

    expect(respuesta.status).toBe(200);
    expect(db.consultas).toEqual(["SELECT 1 AS existe FROM users WHERE id = ?"]);

  });


  it("debe responder 500 y no 401 si falla la lectura de D1", async () => {

    const db = {
      prepare: () => ({ bind: () => ({ first: async () => { throw new Error("D1 caído"); } }) })
    };

    const respuesta = await pedir(db);

    expect(respuesta.status).toBe(500);
    expect((await respuesta.json() as any).error).toBe("INTERNAL_ERROR");

  });

});

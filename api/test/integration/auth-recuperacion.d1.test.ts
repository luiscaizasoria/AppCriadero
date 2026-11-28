import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createApp } from "../../src/app";
import { createAuthRouter } from "../../src/auth/auth.routes";
import { D1PasswordResetRepository } from "../../src/auth/password-reset.repository";
import { D1AuthRepository } from "../../src/auth/auth.repository";
import { D1VerificationRepository } from "../../src/auth/verification.repository";
import { LocalD1Adapter } from "../helpers/local-d1.adapter";
import { crearGoogleFake, CLIENT_ID, type GoogleFake } from "../helpers/google-tokens";


// Flujos completos por HTTP sobre D1 local (migracion 0014 incluida).

type Cuerpo = {
  success: boolean;
  error?: string;
  data: any;
};

const SECRETO = "bypass-de-prueba";
const EMAIL = "ana@kikirikis.test";
const ANTERIOR = "Password123!";
const NUEVA = "NuevaClave456!";
const CABECERA = { "X-Verification-Test-Code": SECRETO };

let db: LocalD1Adapter;
let google: GoogleFake;
let app: ReturnType<typeof createApp>;


function bindings(verificacion: boolean){

  return {
    DB: db as never,
    JWT_SECRET: "integration-secret-key",
    EMAIL_VERIFICATION_REQUIRED: verificacion ? "true" : "false",
    // Proveedor HTTP con valores de prueba; fetch esta sustituido.
    RESEND_API_KEY: "clave-de-prueba",
    EMAIL_FROM: "no-responder@example.test",
    VERIFICATION_BYPASS_SECRET: SECRETO,
    GOOGLE_CLIENT_IDS: CLIENT_ID
  };

}


async function pedir(
  ruta: string,
  opciones: {
    body?: unknown;
    token?: string;
    verificacion?: boolean;
    headers?: Record<string, string>;
  } = {}
){

  const res = await app.request(
    `/api/v1${ruta}`,
    {
      method: opciones.body === undefined ? "GET" : "POST",
      headers: {
        "Content-Type": "application/json",
        ...(opciones.token ? { Authorization: `Bearer ${opciones.token}` } : {}),
        ...opciones.headers
      },
      body: opciones.body === undefined ? undefined : JSON.stringify(opciones.body)
    },
    bindings(opciones.verificacion ?? true)
  );

  return { status: res.status, cuerpo: await res.json() as Cuerpo };

}


function registrar(verificacion: boolean, email = EMAIL){

  return pedir("/auth/register", {
    body: { email, nombre: "Ana", password: ANTERIOR },
    verificacion,
    headers: verificacion ? CABECERA : undefined
  });

}


async function entrarConGoogle(email = EMAIL){

  const idToken = await google.firmar({
    email,
    exp: Math.floor(Date.now() / 1000) + 3600
  });

  return pedir("/auth/google", { body: { idToken } });

}


async function pedirCodigo(email = EMAIL, verificacion = true){

  const res = await pedir("/auth/password/forgot", {
    body: { email },
    headers: CABECERA,
    verificacion
  });
  expect(res.status).toBe(200);

  return res.cuerpo.data.codigoPrueba as string;

}


function cambiar(code: string, password = NUEVA, email = EMAIL){

  return pedir("/auth/password/reset", { body: { email, code, password } });

}


function entrar(password: string, email = EMAIL){

  return pedir("/auth/login", { body: { email, password } });

}


async function filas(sql: string, ...params: unknown[]){

  const { results } = await db.prepare(sql).bind(...params).all() as {
    results: Record<string, unknown>[];
  };

  return results;

}


/** Salta la espera de 60 s entre solicitudes. */
async function olvidarCooldown(){

  await db.prepare("DELETE FROM rate_limits WHERE bucket = ?").bind("reset_cooldown").run();

}


const otro = (code: string) => (code === "000000" ? "111111" : "000000");


describe("Recuperacion de contraseña D1 Local Integration", () => {


  beforeEach(async () => {

    db = new LocalD1Adapter();
    google = await crearGoogleFake();
    app = createApp({
      authRouter: createAuthRouter({ googleJwks: google.jwks })
    });

  });


  afterEach(() => {

    vi.unstubAllGlobals();
    vi.restoreAllMocks();

  });


  it("debe aplicar la migracion 0014 con un codigo por cuenta", async () => {

    const columnas = await filas("SELECT name FROM pragma_table_info('password_reset_codes')");

    expect(columnas.map(c => c.name)).toEqual([
      "id", "user_id", "code_hash", "salt", "expires_at",
      "attempts", "sent_at", "created_at", "updated_at"
    ]);

  });


  it("debe pedir, cambiar, entrar con la nueva y rechazar la anterior", async () => {

    expect((await registrar(false)).status).toBe(201);
    const code = await pedirCodigo();

    const cambio = await cambiar(code);

    expect(cambio.status).toBe(200);
    expect((await pedir("/criaderos", { token: cambio.cuerpo.data.accessToken })).status).toBe(200);
    expect((await entrar(NUEVA)).status).toBe(200);
    expect((await entrar(ANTERIOR)).cuerpo.error).toBe("INVALID_CREDENTIALS");
    expect(await filas("SELECT * FROM password_reset_codes")).toHaveLength(0);

  });


  it("debe enviar el correo real del proveedor y guardar solo el hash", async () => {

    await registrar(false, "real@example.test");
    const cuerpos: string[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      cuerpos.push(init.body);
      return { ok: true, status: 200 };
    });

    const res = await pedir("/auth/password/forgot", {
      body: { email: "real@example.test" },
      headers: CABECERA,
      verificacion: false
    });

    expect(res.cuerpo.data).toEqual({ expiresIn: 600, resendAfterSeconds: 60 });
    const code = /es: (\d{6})\./.exec(JSON.parse(cuerpos[0]).text)![1];
    const [fila] = await filas("SELECT * FROM password_reset_codes");
    expect(JSON.stringify(fila)).not.toContain(`"${code}"`);
    expect(await filas("SELECT * FROM rate_limits WHERE bucket IN ('reset_global', 'send_global')"))
      .toHaveLength(2);
    expect((await cambiar(code, NUEVA, "real@example.test")).status).toBe(200);

  });


  it("debe no usar un codigo dos veces", async () => {

    await registrar(false);
    const code = await pedirCodigo();

    expect((await cambiar(code)).status).toBe(200);
    const repetido = await cambiar(code, "OtraClave789!");

    expect(repetido.cuerpo.error).toBe("INVALID_VERIFICATION_CODE");
    expect((await entrar(NUEVA)).status).toBe(200);

  });


  it("debe aceptar un solo cambio con el mismo codigo en paralelo", async () => {

    await registrar(false);
    const code = await pedirCodigo();

    const claves = [NUEVA, "OtraClave789!"];
    const respuestas = await Promise.all(claves.map(clave => cambiar(code, clave)));

    expect(respuestas.map(r => r.status).sort()).toEqual([200, 400]);
    const ganadora = claves[respuestas.findIndex(r => r.status === 200)];
    expect((await entrar(ganadora)).status).toBe(200);

  });


  it("debe no cambiar nada si el hash del codigo ya no es el vigente", async () => {

    await registrar(true);
    await pedirCodigo();
    const [usuario] = await filas("SELECT * FROM users");
    const repositorio = new D1PasswordResetRepository(db as never);

    const cambiado = await repositorio.completeReset({
      userId: usuario.id as string,
      email: EMAIL,
      codeHash: "hash-antiguo",
      passwordHash: "nuevo"
    });

    expect(cambiado).toBe(false);
    expect(await filas("SELECT * FROM users")).toEqual([usuario]);
    expect(await filas("SELECT * FROM password_reset_codes")).toHaveLength(1);
    expect(await filas("SELECT * FROM email_verification_codes")).toHaveLength(1);

  });


  it("debe sumar intentos hasta 5 y despues rechazar el codigo correcto", async () => {

    await registrar(false);
    const code = await pedirCodigo();

    for(let i = 0; i < 5; i++){
      expect((await cambiar(otro(code))).cuerpo.error).toBe("INVALID_VERIFICATION_CODE");
    }

    expect((await cambiar(code)).cuerpo.error).toBe("INVALID_VERIFICATION_CODE");
    expect((await filas("SELECT attempts FROM password_reset_codes"))[0].attempts).toBe(5);

  });


  it("debe invalidar el codigo anterior al pedir otro y reiniciar intentos", async () => {

    await registrar(false);
    const primero = await pedirCodigo();
    await cambiar(otro(primero));
    await olvidarCooldown();
    let segundo = await pedirCodigo();

    // Dos codigos aleatorios pueden coincidir (1 entre un millon).
    while(segundo === primero){
      await olvidarCooldown();
      segundo = await pedirCodigo();
    }

    expect((await filas("SELECT attempts FROM password_reset_codes"))[0].attempts).toBe(0);
    expect((await cambiar(primero)).cuerpo.error).toBe("INVALID_VERIFICATION_CODE");
    expect((await cambiar(segundo)).status).toBe(200);

  });


  it("debe crear la contraseña de una cuenta solo Google y entrar de ambas formas con el mismo criadero y jaulas", async () => {

    const alta = await entrarConGoogle();
    expect(alta.status).toBe(201);
    const token = alta.cuerpo.data.accessToken;

    const criadero = await pedir("/criaderos", {
      token,
      body: {
        nombre: "Criadero de Ana",
        pais: "Ecuador",
        provincia: "Pichincha",
        ciudad: "Quito",
        telefono: "0999999999",
        correoContacto: EMAIL
      }
    });
    expect(criadero.status).toBe(201);
    const rutaJaulas = `/criaderos/${criadero.cuerpo.data.id}/jaulas`;
    await pedir(rutaJaulas, { token, body: { codigo: "J-01", nombre: "Jaula 1" } });
    const antes = (await pedir(rutaJaulas, { token })).cuerpo.data;
    expect(antes.jaulas).toHaveLength(1);

    expect((await cambiar(await pedirCodigo())).status).toBe(200);

    const conClave = await entrar(NUEVA);
    const conGoogle = await entrarConGoogle();
    expect(conClave.status).toBe(200);
    expect(conGoogle.status).toBe(200);

    for(const sesion of [conClave, conGoogle]){
      expect(sesion.cuerpo.data.user.id).toBe(alta.cuerpo.data.user.id);
      const jaulas = await pedir(rutaJaulas, { token: sesion.cuerpo.data.accessToken });
      expect(jaulas.cuerpo.data).toEqual(antes);
    }

    const [usuario] = await filas("SELECT * FROM users");
    expect(usuario.google_sub).toBe("google-sub-1");
    expect(usuario.email_verified_via).toBe("CODE");

  });


  it("debe conservar la contraseña al vincular Google tras cambiarla en una cuenta con marcador NULL", async () => {

    await registrar(false);
    expect((await filas("SELECT email_verified_via FROM users"))[0].email_verified_via).toBeNull();

    expect((await cambiar(await pedirCodigo())).status).toBe(200);
    expect((await entrarConGoogle()).status).toBe(200);

    expect((await entrar(NUEVA)).status).toBe(200);

  });


  it("debe verificar una cuenta sin verificar con la recuperacion", async () => {

    await registrar(true);
    expect((await entrar(ANTERIOR)).cuerpo.error).toBe("EMAIL_NOT_VERIFIED");

    expect((await cambiar(await pedirCodigo())).status).toBe(200);

    expect((await entrar(NUEVA)).status).toBe(200);
    const [usuario] = await filas("SELECT * FROM users");
    expect(usuario.email_verified_at).not.toBeNull();
    expect(usuario.email_verified_via).toBe("CODE");
    expect(await filas("SELECT * FROM email_verification_codes")).toHaveLength(0);

  });


  it("debe no mezclar los codigos de verificacion y de recuperacion", async () => {

    const registro = await registrar(true);
    const verificacion = registro.cuerpo.data.codigoPrueba as string;
    let recuperacion = await pedirCodigo();

    while(recuperacion === verificacion){
      await olvidarCooldown();
      recuperacion = await pedirCodigo();
    }

    expect((await cambiar(verificacion)).cuerpo.error).toBe("INVALID_VERIFICATION_CODE");
    const mezclado = await pedir("/auth/verification/verify", {
      body: { email: EMAIL, code: recuperacion }
    });
    expect(mezclado.cuerpo.error).toBe("INVALID_VERIFICATION_CODE");
    expect(await filas("SELECT * FROM email_verification_codes")).toHaveLength(1);
    expect(await filas("SELECT * FROM password_reset_codes")).toHaveLength(1);

  });


  it("debe responder sin codigo y sin guardar nada para cuentas inactivas, dadas de baja o inexistentes", async () => {

    await registrar(false);
    await registrar(false, "baja@kikirikis.test");
    await db.prepare("UPDATE users SET active = 0 WHERE email = ?").bind(EMAIL).run();
    await db.prepare("UPDATE users SET deleted_at = CURRENT_TIMESTAMP WHERE email = ?")
      .bind("baja@kikirikis.test").run();

    for(const email of [EMAIL, "baja@kikirikis.test", "nadie@kikirikis.test"]){
      expect(await pedirCodigo(email)).toBeUndefined();
    }

    expect(await filas("SELECT * FROM password_reset_codes")).toHaveLength(0);

  });


  const VICTIMA = "victima@kikirikis.test";


  function cambiarCorreo(){

    return pedir("/auth/verification/change-email", {
      body: { email: EMAIL, nuevoEmail: VICTIMA, password: ANTERIOR },
      headers: CABECERA
    });

  }


  it("debe impedir verificar un correo ajeno con un codigo de recuperacion tras cambiar el correo", async () => {

    await registrar(true);
    const code = await pedirCodigo();

    expect((await cambiarCorreo()).status).toBe(200);
    expect(await filas("SELECT * FROM password_reset_codes")).toHaveLength(0);

    const ataque = await cambiar(code, NUEVA, VICTIMA);

    expect(ataque.status).toBe(400);
    expect(ataque.cuerpo.error).toBe("INVALID_VERIFICATION_CODE");
    expect(ataque.cuerpo.data).toBeUndefined();
    const [usuario] = await filas("SELECT * FROM users");
    expect(usuario.email).toBe(VICTIMA);
    expect(usuario.email_verified_at).toBeNull();
    expect(usuario.email_verified_via).toBeNull();

  });


  it("debe rechazar el codigo de otro correo aunque la fila siga guardada", async () => {

    await registrar(true);
    const code = await pedirCodigo();
    await db.prepare("UPDATE users SET email = ?").bind(VICTIMA).run();

    expect((await cambiar(code, NUEVA, VICTIMA)).cuerpo.error).toBe("INVALID_VERIFICATION_CODE");
    expect((await filas("SELECT email_verified_at FROM users"))[0].email_verified_at).toBeNull();

  });


  it("debe no cambiar ni borrar nada si el correo cambia entre el intento y el guardado", async () => {

    await registrar(true);
    const code = await pedirCodigo();
    const original = D1PasswordResetRepository.prototype.completeReset;
    let antes: Record<string, unknown>[] = [];

    // El cambio de correo ocurre durante el PBKDF2; la fila del codigo se repone
    // para comprobar la condicion por correo sin la ayuda del borrado.
    vi.spyOn(D1PasswordResetRepository.prototype, "completeReset")
      .mockImplementation(async function(this: D1PasswordResetRepository, data){
        await db.prepare("UPDATE users SET email = ?").bind(VICTIMA).run();
        antes = await filas("SELECT * FROM users");
        return original.call(this, data);
      });

    const res = await cambiar(code);

    expect(res.cuerpo.error).toBe("INVALID_VERIFICATION_CODE");
    expect(await filas("SELECT * FROM users")).toEqual(antes);
    expect(await filas("SELECT * FROM password_reset_codes")).toHaveLength(1);
    expect(await filas("SELECT * FROM email_verification_codes")).toHaveLength(1);

  });


  it("debe rechazar el guardado si change-email se completa entre el intento y el guardado", async () => {

    await registrar(true);
    const code = await pedirCodigo();
    const original = D1PasswordResetRepository.prototype.completeReset;

    vi.spyOn(D1PasswordResetRepository.prototype, "completeReset")
      .mockImplementation(async function(this: D1PasswordResetRepository, data){
        expect((await cambiarCorreo()).status).toBe(200);
        return original.call(this, data);
      });

    const res = await cambiar(code);

    expect(res.cuerpo.error).toBe("INVALID_VERIFICATION_CODE");
    const [usuario] = await filas("SELECT * FROM users");
    expect(usuario.email).toBe(VICTIMA);
    expect(usuario.email_verified_at).toBeNull();
    expect(await filas("SELECT * FROM email_verification_codes")).toHaveLength(1);

  });


  it("debe borrar ambos codigos al cambiar el correo y conservarlos si la cuenta ya esta verificada", async () => {

    await registrar(true);
    await pedirCodigo();
    const [usuario] = await filas("SELECT id FROM users");
    const repositorio = new D1AuthRepository(db as never);

    await repositorio.changeUnverifiedEmail(usuario.id as string, VICTIMA);

    expect(await filas("SELECT * FROM password_reset_codes")).toHaveLength(0);
    expect(await filas("SELECT * FROM email_verification_codes")).toHaveLength(0);

    await pedirCodigo(VICTIMA);
    await db.prepare("UPDATE users SET email_verified_at = CURRENT_TIMESTAMP").bind().run();
    await repositorio.changeUnverifiedEmail(usuario.id as string, EMAIL);

    expect((await filas("SELECT email FROM users"))[0].email).toBe(VICTIMA);
    expect(await filas("SELECT * FROM password_reset_codes")).toHaveLength(1);

  });


  it("debe no verificar ni vincular una cuenta con un correo que ya no es el suyo", async () => {

    await registrar(true);
    const [usuario] = await filas("SELECT id FROM users");
    await db.prepare("UPDATE users SET email = ?").bind(VICTIMA).run();
    const antes = await filas("SELECT * FROM users");

    expect(await new D1VerificationRepository(db as never)
      .completeVerification(usuario.id as string, EMAIL)).toBe(false);
    expect(await new D1AuthRepository(db as never)
      .linkGoogle(usuario.id as string, EMAIL, "google-sub-1")).toBe(false);

    expect(await filas("SELECT * FROM users")).toEqual(antes);
    expect(await filas("SELECT * FROM email_verification_codes")).toHaveLength(1);

  });


  it("debe borrar el codigo en cascada al borrar el usuario", async () => {

    await registrar(true);
    await pedirCodigo();

    await db.prepare("DELETE FROM users WHERE email = ?").bind(EMAIL).run();

    expect(await filas("SELECT * FROM password_reset_codes")).toHaveLength(0);

  });


});

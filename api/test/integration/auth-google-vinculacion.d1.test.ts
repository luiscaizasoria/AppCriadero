import { describe, it, expect, beforeEach } from "vitest";
import { createApp } from "../../src/app";
import { createAuthRouter } from "../../src/auth/auth.routes";
import { LocalD1Adapter } from "../helpers/local-d1.adapter";
import { crearGoogleFake, CLIENT_ID, type GoogleFake } from "../helpers/google-tokens";


// Flujos completos por HTTP: formulario y Google sobre la misma cuenta.

type Cuerpo = {
  success: boolean;
  error?: string;
  data: any;
};

let db: LocalD1Adapter;
let google: GoogleFake;
let app: ReturnType<typeof createApp>;


function bindings(verificacion: boolean){

  return {
    DB: db as never,
    JWT_SECRET: "integration-secret-key-0123456789-ab",
    EMAIL_VERIFICATION_REQUIRED: verificacion ? "true" : "false",
    EMAIL_PROVIDER: "simulado",
    // Solo para pedir el codigo de prueba sin enviar correo.
    VERIFICATION_BYPASS_SECRET: "bypass-de-prueba",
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


// El reloj de la ruta es el real: token con exp lejano.
async function entrarConGoogle(email = "ana@gmail.com"){

  const idToken = await google.firmar({
    email,
    exp: Math.floor(Date.now() / 1000) + 3600
  });

  return pedir("/auth/google", { body: { idToken } });

}


function registrar(email: string, verificacion: boolean, headers?: Record<string, string>){

  return pedir("/auth/register", {
    body: { email, nombre: "Ana", password: "Password123!" },
    verificacion,
    headers
  });

}


async function filasUsuarios(){

  const { results } = await db
    .prepare("SELECT * FROM users")
    .bind()
    .all() as { results: Record<string, unknown>[] };

  return results;

}


async function crearCriaderoConJaulas(token: string){

  const criadero = await pedir("/criaderos", {
    token,
    body: {
      nombre: "Criadero de Ana",
      pais: "Ecuador",
      provincia: "Pichincha",
      ciudad: "Quito",
      telefono: "0999999999",
      correoContacto: "ana@gmail.com"
    }
  });
  expect(criadero.status).toBe(201);

  for(const codigo of ["J-01", "J-02"]){
    const jaula = await pedir(`/criaderos/${criadero.cuerpo.data.id}/jaulas`, {
      token,
      body: { codigo, nombre: `Jaula ${codigo}` }
    });
    expect(jaula.status).toBe(201);
  }

  return criadero.cuerpo.data.id as string;

}


async function criaderosYJaulas(token: string){

  const criaderos = await pedir("/criaderos", { token });
  expect(criaderos.status).toBe(200);

  const id = (await db
    .prepare("SELECT id FROM criaderos")
    .bind()
    .first() as { id: string }).id;

  const jaulas = await pedir(`/criaderos/${id}/jaulas`, { token });
  expect(jaulas.status).toBe(200);

  return { criaderos: criaderos.cuerpo.data, jaulas: jaulas.cuerpo.data.jaulas };

}


describe("Google y formulario sobre la misma cuenta D1 Local Integration", () => {


  beforeEach(async () => {

    db = new LocalD1Adapter();
    google = await crearGoogleFake();
    app = createApp({
      authRouter: createAuthRouter({ googleJwks: google.jwks })
    });

  });


  // La bandera apagada se aplica solo al registro: con ella apagada Google responde 403.
  it.each([
    ["encendida", true],
    ["apagada", false]
  ])("debe responder 409 al registrar un correo creado con Google, con la verificacion %s", async (_nombre, bandera) => {

    expect((await entrarConGoogle()).status).toBe(201);
    const antes = await filasUsuarios();

    const registro = await registrar("ana@gmail.com", bandera);

    expect(registro.status).toBe(409);
    expect(registro.cuerpo.error).toBe("EMAIL_ALREADY_REGISTERED");

    const despues = await filasUsuarios();
    expect(despues).toHaveLength(1);
    expect(despues[0].password_hash).toBeNull();
    expect(despues).toEqual(antes);

  });


  it("debe usar el mismo usuario con Google y login aunque cambien las mayusculas del correo", async () => {

    const registro = await registrar("ana@gmail.com", true, {
      "X-Verification-Test-Code": "bypass-de-prueba"
    });
    expect(registro.status).toBe(201);

    const verificado = await pedir("/auth/verification/verify", {
      body: {
        email: "ana@gmail.com",
        code: registro.cuerpo.data.codigoPrueba,
        password: "Password123!"
      }
    });
    expect(verificado.status).toBe(200);
    const id = verificado.cuerpo.data.user.id;

    const conGoogle = await entrarConGoogle("Ana@Gmail.com");
    expect(conGoogle.status).toBe(200);
    expect(conGoogle.cuerpo.data.user.id).toBe(id);

    const login = await pedir("/auth/login", {
      body: { email: "ANA@GMAIL.COM", password: "Password123!" }
    });
    expect(login.status).toBe(200);
    expect(login.cuerpo.data.user.id).toBe(id);
    expect(await filasUsuarios()).toHaveLength(1);

  });


  it("debe dejar verificada y sin contrasena una cuenta registrada sin verificar que entra con Google, y borrar su codigo", async () => {

    const registro = await registrar("ana@gmail.com", true, {
      "X-Verification-Test-Code": "bypass-de-prueba"
    });
    expect(registro.status).toBe(201);
    expect((await filasUsuarios())[0].password_hash).toBeNull();

    const conGoogle = await entrarConGoogle();
    expect(conGoogle.status).toBe(200);

    const usuarios = await filasUsuarios();
    expect(usuarios).toHaveLength(1);
    expect(usuarios[0].email_verified_at).not.toBeNull();
    expect(usuarios[0].email_verified_via).toBe("GOOGLE");
    expect(usuarios[0].password_hash).toBeNull();

    // El codigo pendiente ya no sirve y la contrasena del formulario tampoco.
    const verificar = await pedir("/auth/verification/verify", {
      body: {
        email: "ana@gmail.com",
        code: registro.cuerpo.data.codigoPrueba,
        password: "Password123!"
      }
    });
    expect(verificar.cuerpo.error).toBe("INVALID_VERIFICATION_CODE");
    const login = await pedir("/auth/login", {
      body: { email: "ana@gmail.com", password: "Password123!" }
    });
    expect(login.cuerpo.error).toBe("INVALID_CREDENTIALS");

  });


  it.each([
    ["verificado por codigo", true],
    ["sin verificar por codigo", false]
  ])("debe conservar el criadero y sus jaulas al vincular Google a un formulario %s", async (_nombre, verificado) => {

    // Sin verificar por codigo = registro con la bandera apagada (marcador NULL),
    // el unico caso en que esa cuenta obtiene token y puede crear datos.
    const registro = await registrar(
      "ana@gmail.com",
      verificado,
      verificado ? { "X-Verification-Test-Code": "bypass-de-prueba" } : undefined
    );
    expect(registro.status).toBe(201);

    const sesion = verificado
      ? await pedir("/auth/verification/verify", {
          body: {
            email: "ana@gmail.com",
            code: registro.cuerpo.data.codigoPrueba,
            password: "Password123!"
          }
        })
      : registro;
    const token = sesion.cuerpo.data.accessToken;

    await crearCriaderoConJaulas(token);
    const antes = await criaderosYJaulas(token);
    expect(antes.jaulas).toHaveLength(2);

    const conGoogle = await entrarConGoogle();
    expect(conGoogle.status).toBe(200);
    expect(conGoogle.cuerpo.data.user.id).toBe(sesion.cuerpo.data.user.id);

    expect(await criaderosYJaulas(conGoogle.cuerpo.data.accessToken)).toEqual(antes);

    const usuarios = await filasUsuarios();
    expect(usuarios).toHaveLength(1);
    expect(usuarios[0].google_sub).toBe("google-sub-1");
    expect(usuarios[0].password_hash === null).toBe(!verificado);

  });


});

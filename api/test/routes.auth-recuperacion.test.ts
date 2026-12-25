import { describe, it, expect, vi, afterEach } from "vitest";
import { createApp } from "../src/app";
import authRouter, { createAuthRouter } from "../src/auth/auth.routes";
import { crearRecuperacion } from "./helpers/password-reset.setup";


const SECRETO = "bypass-de-prueba";

const env = {
  JWT_SECRET: "secret-test-key-0123456789-abcdefghij",
  VERIFICATION_BYPASS_SECRET: SECRETO
};

type Cuerpo = {
  success: boolean;
  error?: string;
  message?: string;
  data?: Record<string, unknown>;
};


function crear(){

  const t = crearRecuperacion();
  const app = createApp({
    authRouter: createAuthRouter({ passwordReset: () => t.service })
  });

  async function post(
    ruta: "forgot" | "reset",
    body: unknown,
    opciones: {
      env?: unknown;
      headers?: Record<string, string>;
      ctx?: unknown;
    } = {}
  ){

    const response = await app.request(
      `/api/v1/auth/password/${ruta}`,
      {
        method: "POST",
        body: typeof body === "string" || body === undefined ? body : JSON.stringify(body),
        headers: { "Content-Type": "application/json", ...opciones.headers }
      },
      (opciones.env ?? env) as never,
      opciones.ctx as never
    );

    return { response, cuerpo: await response.json() as Cuerpo };

  }

  return { ...t, post };

}


afterEach(() => vi.restoreAllMocks());


describe("HTTP Auth recuperacion de contraseña", () => {


  it("debe responder 200 sin token y con el mismo cuerpo exista o no el correo", async () => {

    const t = crear();
    t.agregarUsuario();

    const existente = await t.post("forgot", { email: "ana@test.com" });
    const inexistente = await t.post("forgot", { email: "nadie@test.com" });

    expect(existente.response.status).toBe(200);
    expect(inexistente.response.status).toBe(200);
    expect(existente.cuerpo).toEqual({
      success: true,
      data: { expiresIn: 600, resendAfterSeconds: 60 }
    });
    expect(inexistente.cuerpo).toEqual(existente.cuerpo);
    // Sin ExecutionContext la tarea se espera.
    expect(t.mailer.buzonRecuperacion).toHaveLength(1);

  });


  it("debe entregar el envio a waitUntil y responder sin esperarlo", async () => {

    const t = crear();
    t.agregarUsuario();
    let liberar: () => void = () => undefined;
    vi.spyOn(t.mailer, "enviarCodigoRecuperacion").mockImplementation(
      () => new Promise<void>((resolve) => { liberar = resolve; })
    );
    const tareas: Promise<unknown>[] = [];
    const ctx = {
      waitUntil: (tarea: Promise<unknown>) => { tareas.push(tarea); },
      passThroughOnException: () => undefined
    };

    const { response } = await t.post("forgot", { email: "ana@test.com" }, { ctx });

    expect(response.status).toBe(200);
    expect(tareas).toHaveLength(1);

    await vi.waitFor(() => expect(t.mailer.enviarCodigoRecuperacion).toHaveBeenCalled());
    liberar();
    await Promise.all(tareas);

  });


  it("debe responder 429 con Retry-After al reenviar antes de 60 segundos", async () => {

    const t = crear();

    await t.post("forgot", { email: "ana@test.com" });
    const { response, cuerpo } = await t.post("forgot", { email: "ana@test.com" });

    expect(response.status).toBe(429);
    expect(cuerpo.error).toBe("RATE_LIMITED");
    expect(response.headers.get("Retry-After")).toBe("60");

  });


  it("debe cambiar la contraseña con 200 y la forma del login", async () => {

    const t = crear();
    t.agregarUsuario();
    await t.post("forgot", { email: "ana@test.com" });

    const { response, cuerpo } = await t.post("reset", {
      email: "ana@test.com", code: "123456", password: "NuevaClave123"
    });

    expect(response.status).toBe(200);
    expect(Object.keys(cuerpo.data!)).toEqual(["user", "accessToken", "expiresIn"]);
    expect(JSON.stringify(cuerpo)).not.toContain("NuevaClave123");

  });


  it("debe responder 400 INVALID_VERIFICATION_CODE con un codigo erroneo", async () => {

    const t = crear();

    const { response, cuerpo } = await t.post("reset", {
      email: "ana@test.com", code: "000000", password: "NuevaClave123"
    });

    expect(response.status).toBe(400);
    expect(cuerpo.error).toBe("INVALID_VERIFICATION_CODE");

  });


  it.each(["forgot", "reset"] as const)("debe responder 400 en %s con cuerpo ausente, no JSON o null", async (ruta) => {

    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const t = crear();

    for(const body of [undefined, "{\"password\": \"secreta-123\"", "null"]){
      const { response, cuerpo } = await t.post(ruta, body);
      expect(response.status).toBe(400);
      expect(cuerpo.error).toBe("VALIDATION_ERROR");
    }

    expect(log).not.toHaveBeenCalled();

  });


  it.each(["forgot", "reset"] as const)("debe responder 500 CONFIGURATION_ERROR en %s sin JWT_SECRET", async (ruta) => {

    const t = crear();

    const { response, cuerpo } = await t.post(ruta, {}, { env: {} });

    expect(response.status).toBe(500);
    expect(cuerpo.error).toBe("CONFIGURATION_ERROR");

  });


  it("debe responder 500 CONFIGURATION_ERROR con el router real si el correo no esta configurado", async () => {

    const app = createApp({ authRouter });

    const response = await app.request(
      "/api/v1/auth/password/forgot",
      {
        method: "POST",
        body: JSON.stringify({ email: "ana@test.com" }),
        headers: { "Content-Type": "application/json" }
      },
      { JWT_SECRET: "secret-test-key-0123456789-abcdefghij", EMAIL_PROVIDER: "simulado", DB: {} } as never
    );

    expect(response.status).toBe(500);
    expect((await response.json() as Cuerpo).error).toBe("CONFIGURATION_ERROR");

  });


  it("debe devolver codigoPrueba solo a un correo de pruebas con la cabecera correcta", async () => {

    const t = crear();
    t.agregarUsuario({ email: "ana@kikirikis.test" });
    t.agregarUsuario({ email: "real@test.com" });
    const headers = { "X-Verification-Test-Code": SECRETO };

    const prueba = await t.post("forgot", { email: "ana@kikirikis.test" }, { headers });
    const real = await t.post("forgot", { email: "real@test.com" }, { headers });

    expect(prueba.cuerpo.data?.codigoPrueba).toBe("123456");
    expect(real.cuerpo.data).toEqual({ expiresIn: 600, resendAfterSeconds: 60 });
    expect(t.mailer.buzonRecuperacion.map(x => x.to)).toEqual(["real@test.com"]);

  });


  it("debe reconocer la cabecera de codigo aunque tambien llegue la de omision", async () => {

    const t = crear();
    t.agregarUsuario({ email: "ana@kikirikis.test" });

    const { cuerpo } = await t.post("forgot", { email: "ana@kikirikis.test" }, {
      headers: {
        "X-Verification-Bypass": SECRETO,
        "X-Verification-Test-Code": SECRETO
      }
    });

    expect(cuerpo.data?.codigoPrueba).toBe("123456");

  });


  it.each<[string, unknown, Record<string, string>]>([
    ["sin secreto configurado", { JWT_SECRET: "secret-test-key-0123456789-abcdefghij" }, { "X-Verification-Test-Code": SECRETO }],
    ["con el secreto vacio", { JWT_SECRET: "secret-test-key-0123456789-abcdefghij", VERIFICATION_BYPASS_SECRET: "" }, { "X-Verification-Test-Code": "" }],
    ["con un secreto erroneo", env, { "X-Verification-Test-Code": "otro" }],
    ["con la cabecera de omision", env, { "X-Verification-Bypass": SECRETO }]
  ])("debe ignorar las cabeceras de omision %s", async (_nombre, environment, headers) => {

    const t = crear();
    t.agregarUsuario({ email: "ana@kikirikis.test" });

    const { cuerpo } = await t.post(
      "forgot",
      { email: "ana@kikirikis.test" },
      { env: environment, headers }
    );

    expect(cuerpo.data).toEqual({ expiresIn: 600, resendAfterSeconds: 60 });
    expect(t.mailer.buzonRecuperacion).toHaveLength(1);

  });


  it("debe no saltarse el codigo en reset con la cabecera de omision", async () => {

    const t = crear();
    t.agregarUsuario({ email: "ana@kikirikis.test" });

    const { response } = await t.post(
      "reset",
      { email: "ana@kikirikis.test", code: "000000", password: "NuevaClave123" },
      { headers: { "X-Verification-Bypass": SECRETO } }
    );

    expect(response.status).toBe(400);

  });


});

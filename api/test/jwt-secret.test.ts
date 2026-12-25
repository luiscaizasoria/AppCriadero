import { describe, it, expect } from "vitest";
import { Hono } from "hono";
import { SignJWT } from "jose";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "../src/app";
import authRouter from "../src/auth/auth.routes";
import { jwtMiddleware } from "../src/auth/auth.middleware";
import {
  JWT_SECRET_ERROR_MESSAGE,
  JWT_SECRET_MIN_LENGTH,
  isJwtSecretValid
} from "../src/auth/jwt-secret";


const secretoDe = (longitud: number) => "k".repeat(longitud);


describe("Validacion de JWT_SECRET", () => {


  it("debe exigir un minimo de 32 caracteres", () => {

    expect(JWT_SECRET_MIN_LENGTH).toBe(32);

  });


  it.each([
    [undefined, false],
    [null, false],
    ["", false],
    [secretoDe(31), false],
    [secretoDe(32), true],
    [secretoDe(64), true],
    [123456, false]
  ])("debe evaluar %s como valido=%s", (valor, esperado) => {

    expect(isJwtSecretValid(valor)).toBe(esperado);

  });


  it("debe usar un mensaje que no revela el valor ni su longitud exacta", () => {

    expect(JWT_SECRET_ERROR_MESSAGE).toBe(
      "JWT_SECRET no configurado o demasiado corto (mínimo 32 caracteres)"
    );

  });


});


describe("HTTP con JWT_SECRET corto", () => {


  function appProtegida(){
    const app = new Hono<{ Bindings: { JWT_SECRET: string } }>();
    app.use("*", jwtMiddleware as never);
    app.get("/protected", (c) => c.json({ success: true }));
    return app;
  }


  async function tokenCon(secreto: string){
    return new SignJWT({ email: "a@b.com" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("user-1")
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(secreto));
  }


  it.each([
    ["ausente", undefined],
    ["vacio", ""],
    ["de 31 caracteres", secretoDe(31)]
  ])("debe responder 500 CONFIGURATION_ERROR en el middleware con un secreto %s", async (_n, secreto) => {

    const token = await tokenCon(secretoDe(40));
    const response = await appProtegida().request(
      "/protected",
      { headers: { Authorization: `Bearer ${token}` } },
      { JWT_SECRET: secreto } as never
    );

    expect(response.status).toBe(500);

    const texto = await response.text();
    const body = JSON.parse(texto) as { error: string; message: string };
    expect(body.error).toBe("CONFIGURATION_ERROR");
    expect(body.message).toBe(JWT_SECRET_ERROR_MESSAGE);
    if(typeof secreto === "string" && secreto.length > 0){
      expect(texto).not.toContain(secreto);
    }

  });


  it.each([32, 64])("debe aceptar en el middleware un secreto de %s caracteres", async (longitud) => {

    const secreto = secretoDe(longitud);
    const token = await tokenCon(secreto);
    const response = await appProtegida().request(
      "/protected",
      { headers: { Authorization: `Bearer ${token}` } },
      { JWT_SECRET: secreto } as never
    );

    expect(response.status).toBe(200);

  });


  it.each([
    "register",
    "login",
    "verification/verify",
    "verification/resend",
    "google",
    "password/forgot",
    "password/reset"
  ])("debe responder 500 CONFIGURATION_ERROR en auth/%s con un secreto de 31 caracteres", async (ruta) => {

    const app = createApp({ authRouter });
    const response = await app.request(
      `/api/v1/auth/${ruta}`,
      {
        method: "POST",
        body: JSON.stringify({ email: "a@b.com", password: "Password123!" }),
        headers: { "Content-Type": "application/json" }
      },
      { JWT_SECRET: secretoDe(31) } as never
    );

    expect(response.status).toBe(500);
    expect(((await response.json()) as { error: string }).error).toBe("CONFIGURATION_ERROR");

  });


  it("debe pasar la validacion de secreto en auth/login con 32 caracteres", async () => {

    const app = createApp({ authRouter });
    const response = await app.request(
      "/api/v1/auth/login",
      {
        method: "POST",
        body: JSON.stringify({}),
        headers: { "Content-Type": "application/json" }
      },
      { JWT_SECRET: secretoDe(32) } as never
    );

    // Con 32 caracteres ya no es CONFIGURATION_ERROR (falla despues, por el cuerpo o la base).
    const body = (await response.json()) as { error?: string };
    expect(body.error).not.toBe("CONFIGURATION_ERROR");

  });


});


describe("Omision de verificacion (bypass) sin VERIFICATION_BYPASS_SECRET", () => {


  const raiz = fileURLToPath(new URL("../src", import.meta.url));

  function archivosTs(dir: string): string[] {
    return readdirSync(dir).flatMap((nombre) => {
      const ruta = join(dir, nombre);
      return statSync(ruta).isDirectory() ? archivosTs(ruta) : ruta.endsWith(".ts") ? [ruta] : [];
    });
  }


  it("debe fallar cerrado: resolveBypass devuelve undefined si la variable no esta definida", () => {

    const codigo = readFileSync(join(raiz, "auth", "auth.routes.ts"), "utf8");
    const inicio = codigo.indexOf("function resolveBypass");
    const funcion = codigo.slice(inicio, codigo.indexOf("\n}\n", inicio));

    expect(inicio).toBeGreaterThan(-1);
    expect(funcion).toMatch(/if \(!secret\) \{\s*return undefined;\s*\}/);
    // Las dos cabeceras se comparan siempre contra el secreto.
    expect(funcion).toContain("secretsMatch(secret, c.req.header(BYPASS_HEADER))");
    expect(funcion).toContain("secretsMatch(secret, c.req.header(TEST_CODE_HEADER))");

  });


  it("debe leer VERIFICATION_BYPASS_SECRET solo en auth.routes.ts y sin valor por defecto", () => {

    const usos: string[] = [];
    for(const archivo of archivosTs(raiz)){
      const lineas = readFileSync(archivo, "utf8").split("\n");
      lineas.forEach((linea) => {
        if(linea.includes("env.VERIFICATION_BYPASS_SECRET")){
          usos.push(`${archivo.slice(raiz.length + 1).replace(/\\/g, "/")}: ${linea.trim()}`);
          // Nunca `?? "valor"` ni `|| "valor"`.
          expect(linea).not.toMatch(/(\?\?|\|\|)\s*["'`]/);
        }
      });
    }

    expect(usos.every((uso) => uso.startsWith("auth/auth.routes.ts:"))).toBe(true);
    expect(usos).toHaveLength(2);

  });


});

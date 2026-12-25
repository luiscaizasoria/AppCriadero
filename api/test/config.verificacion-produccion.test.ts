import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Sin la bandera EMAIL_VERIFICATION_REQUIRED encendida, el registro guarda la
 * contraseña sin que nadie haya leido el buzon (toma de cuenta). Por eso un
 * entorno de produccion NUNCA puede salir con la bandera apagada o ausente.
 *
 * AMPLIAR al crear el entorno de produccion: hoy `env.production` no existe
 * en api/wrangler.jsonc y la prueba solo vigila que, el dia que exista, lleve
 * `vars.EMAIL_VERIFICATION_REQUIRED === "true"`. Si el entorno se llama distinto
 * (p. ej. "prod"), anadirlo a ENTORNOS_PRODUCCION.
 */
const ENTORNOS_PRODUCCION = ["production"];

type Wrangler = {
  env?: Record<string, { vars?: Record<string, unknown> } | undefined>;
};

/** Quita comentarios // y bloque respetando las cadenas, y comas finales (JSONC). */
function quitarComentarios(texto: string): string {
  let salida = "";
  let enCadena = false;
  for(let i = 0; i < texto.length; i++){
    const c = texto[i];
    const siguiente = texto[i + 1];
    if(enCadena){
      salida += c;
      if(c === "\\"){
        salida += siguiente ?? "";
        i++;
      } else if(c === "\""){
        enCadena = false;
      }
    } else if(c === "\""){
      enCadena = true;
      salida += c;
    } else if(c === "/" && siguiente === "/"){
      while(i < texto.length && texto[i] !== "\n"){
        i++;
      }
      salida += "\n";
    } else if(c === "/" && siguiente === "*"){
      i += 2;
      while(i < texto.length && !(texto[i] === "*" && texto[i + 1] === "/")){
        i++;
      }
      i++;
    } else {
      salida += c;
    }
  }
  return salida.replace(/,(\s*[}\]])/g, "$1");
}

/** Devuelve los entornos de produccion que no tienen la bandera en "true". */
function entornosSinVerificacion(config: Wrangler): string[] {
  return ENTORNOS_PRODUCCION.filter((nombre) => {
    const entorno = config.env?.[nombre];
    return entorno !== undefined && entorno.vars?.EMAIL_VERIFICATION_REQUIRED !== "true";
  });
}

/** Nombres que nunca pueden estar en `vars` de produccion (solo pruebas o secretos). */
const VARIABLES_PROHIBIDAS = [
  "VERIFICATION_BYPASS_SECRET",
  "RESEND_API_KEY",
  "JWT_SECRET",
  "SMTP_PASSWORD",
  "R2_SECRET_ACCESS_KEY",
  "R2_ACCESS_KEY_ID"
];

function leerWrangler(): Wrangler {
  const ruta = fileURLToPath(new URL("../wrangler.jsonc", import.meta.url));
  return JSON.parse(quitarComentarios(readFileSync(ruta, "utf8"))) as Wrangler;
}

/** Devuelve `entorno.VARIABLE` por cada variable prohibida declarada en production. */
function variablesProhibidas(config: Wrangler): string[] {
  const resultado: string[] = [];
  for(const nombre of ENTORNOS_PRODUCCION){
    const vars = config.env?.[nombre]?.vars ?? {};
    for(const prohibida of VARIABLES_PROHIBIDAS){
      if(prohibida in vars){
        resultado.push(`${nombre}.${prohibida}`);
      }
    }
    if(vars.EMAIL_PROVIDER === "simulado"){
      resultado.push(`${nombre}.EMAIL_PROVIDER=simulado`);
    }
  }
  return resultado;
}

describe("Configuracion de la verificacion de correo en produccion", () => {


  it("debe tener EMAIL_VERIFICATION_REQUIRED en true si existe el entorno production", () => {

    const ruta = fileURLToPath(new URL("../wrangler.jsonc", import.meta.url));
    const config = JSON.parse(quitarComentarios(readFileSync(ruta, "utf8"))) as Wrangler;

    expect(entornosSinVerificacion(config)).toEqual([]);

  });


  it("debe fallar la comprobacion con un entorno production sin la bandera", () => {

    expect(entornosSinVerificacion({ env: { production: { vars: {} } } }))
      .toEqual(["production"]);
    expect(entornosSinVerificacion({ env: { production: {} } })).toEqual(["production"]);
    expect(entornosSinVerificacion({
      env: { production: { vars: { EMAIL_VERIFICATION_REQUIRED: "false" } } }
    })).toEqual(["production"]);

  });


  it("debe aceptar un entorno production con la bandera en true y ignorar otros entornos", () => {

    expect(entornosSinVerificacion({
      env: {
        production: { vars: { EMAIL_VERIFICATION_REQUIRED: "true" } },
        test: { vars: {} }
      }
    })).toEqual([]);
    expect(entornosSinVerificacion({})).toEqual([]);

  });


  it("debe no declarar en production variables solo de pruebas ni secretos en vars", () => {

    const config = leerWrangler();

    expect(variablesProhibidas(config)).toEqual([]);

  });


  it("debe fallar la comprobacion si production declara VERIFICATION_BYPASS_SECRET u otra variable solo de pruebas", () => {

    expect(variablesProhibidas({
      env: { production: { vars: { VERIFICATION_BYPASS_SECRET: "x" } } }
    })).toEqual(["production.VERIFICATION_BYPASS_SECRET"]);
    // Aunque este vacia: la sola presencia del nombre ya es el riesgo.
    expect(variablesProhibidas({
      env: { production: { vars: { VERIFICATION_BYPASS_SECRET: "" } } }
    })).toEqual(["production.VERIFICATION_BYPASS_SECRET"]);
    expect(variablesProhibidas({
      env: { production: { vars: { RESEND_API_KEY: "x", JWT_SECRET: "y", SMTP_PASSWORD: "z" } } }
    })).toEqual([
      "production.RESEND_API_KEY",
      "production.JWT_SECRET",
      "production.SMTP_PASSWORD"
    ]);
    expect(variablesProhibidas({
      env: { production: { vars: { EMAIL_PROVIDER: "simulado" } } }
    })).toEqual(["production.EMAIL_PROVIDER=simulado"]);

  });


  it("debe aceptar un production con variables normales y permitir el bypass solo en test", () => {

    expect(variablesProhibidas({
      env: {
        production: { vars: { EMAIL_VERIFICATION_REQUIRED: "true", EMAIL_PROVIDER: "gmail-smtp" } },
        test: { vars: { VERIFICATION_BYPASS_SECRET: "solo-pruebas" } }
      }
    })).toEqual([]);

  });


  it("debe tolerar comentarios y comas finales al leer el JSONC", () => {

    const texto = `{
      // comentario con "comillas" y una url https://ejemplo.com
      "env": { /* bloque */ "production": { "vars": { "EMAIL_VERIFICATION_REQUIRED": "true", }, }, },
    }`;

    expect(entornosSinVerificacion(JSON.parse(quitarComentarios(texto)) as Wrangler)).toEqual([]);

  });


});

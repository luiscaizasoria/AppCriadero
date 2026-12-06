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


  it("debe tolerar comentarios y comas finales al leer el JSONC", () => {

    const texto = `{
      // comentario con "comillas" y una url https://ejemplo.com
      "env": { /* bloque */ "production": { "vars": { "EMAIL_VERIFICATION_REQUIRED": "true", }, }, },
    }`;

    expect(entornosSinVerificacion(JSON.parse(quitarComentarios(texto)) as Wrangler)).toEqual([]);

  });


});

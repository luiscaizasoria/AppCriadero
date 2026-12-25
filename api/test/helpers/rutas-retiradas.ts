import { SignJWT } from "jose";
import { createApp } from "../../src/app";


export const JWT_SECRET_PRUEBA = "secret-test-key-0123456789-abcdefghij";


export const crearToken = (userId = "user-123") =>
  new SignJWT({ email: "test@test.com" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(JWT_SECRET_PRUEBA));


/**
 * DB que falla si se consulta: una ruta inexistente no debe llegar a la base.
 * Solo admite la lectura de existencia del usuario que hace el middleware JWT.
 */
export const DB_PROHIBIDA = {
  prepare(sql: string) {
    if (!/^SELECT 1 AS existe FROM users WHERE id = \?$/.test(sql)) {
      throw new Error("No se debe consultar la base de datos");
    }
    return { bind: () => ({ first: async () => ({ existe: 1 }) }) };
  }
};


/** Estado, tipo y cuerpo de la respuesta de la aplicación real. */
export async function pedir(
  metodo: string,
  ruta: string,
  authorization?: string,
  db: unknown = DB_PROHIBIDA
){

  const respuesta = await createApp().request(
    ruta,
    {
      method: metodo,
      headers: {
        "Content-Type": "application/json",
        ...(authorization ? { Authorization: authorization } : {})
      },
      ...(metodo === "GET" ? {} : { body: JSON.stringify({}) })
    },
    { DB: db as D1Database, JWT_SECRET: JWT_SECRET_PRUEBA }
  );

  return {
    status: respuesta.status,
    contentType: respuesta.headers.get("Content-Type"),
    body: await respuesta.text()
  };

}


/** Compara una ruta retirada con otra que nunca existió: sin token, con token inválido y con token válido. */
export async function compararConInexistente(
  metodo: string,
  retirada: string
){

  const base = "/api/v1/criaderos/criadero-1";
  const casos = [undefined, "Bearer no-es-un-token", `Bearer ${await crearToken()}`];
  const resultados = [];

  for(const authorization of casos){
    resultados.push({
      retirada: await pedir(metodo, `${base}/${retirada}`, authorization),
      inexistente: await pedir(metodo, `${base}/ruta-que-nunca-existio`, authorization)
    });
  }

  return resultados;

}

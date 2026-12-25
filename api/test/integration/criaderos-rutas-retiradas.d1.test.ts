import { describe, it, expect, beforeAll } from "vitest";
import { createApp } from "../../src/app";
import { LocalD1Adapter } from "../helpers/local-d1.adapter";


const db = new LocalD1Adapter();

const app = createApp();

const env = {
  DB: db as unknown as D1Database,
  JWT_SECRET: "integration-secret-key-0123456789-ab"
};


const datos = {
  nombre: "Criadero Retiradas",
  pais: "Ecuador",
  provincia: "Pichincha",
  ciudad: "Quito",
  telefono: "0999999999",
  correoContacto: "retiradas@criadero.com"
};


const RETIRADAS = [
  ["GET", "onboarding"],
  ["POST", "onboarding/complete"],
  ["PUT", "configuracion"]
] as const;


async function pedir(
  metodo: string,
  ruta: string,
  token?: string,
  body?: unknown
){

  const respuesta = await app.request(
    ruta,
    {
      method: metodo,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    },
    env
  );

  return { status: respuesta.status, body: await respuesta.text() };

}


/** Registra e inicia sesión por la API real. */
async function iniciarSesion(email: string){

  const credenciales = { email, password: "Password123!" };

  const registro = await pedir(
    "POST", "/api/v1/auth/register", undefined,
    { ...credenciales, nombre: "Usuario" }
  );

  expect(registro.status).toBe(201);

  const login = await pedir("POST", "/api/v1/auth/login", undefined, credenciales);

  expect(login.status).toBe(200);

  const { accessToken } = JSON.parse(login.body).data;

  expect(accessToken).toEqual(expect.any(String));

  return accessToken as string;

}


const filas = async(criaderoId: string) => ({
  criadero: await db
    .prepare("SELECT onboarding_completado, version FROM criaderos WHERE id = ?")
    .bind(criaderoId)
    .first(),
  configuracion: await db
    .prepare("SELECT * FROM criadero_configuracion WHERE criadero_id = ?")
    .bind(criaderoId)
    .first()
});


describe("Criaderos: rutas retiradas con la aplicación real",()=>{


  let propietario: string;
  let ajeno: string;
  let criaderoId: string;
  let creacion: { status: number; body: string };


  beforeAll(async()=>{

    propietario = await iniciarSesion("propietario.retiradas@test.com");
    ajeno = await iniciarSesion("ajeno.retiradas@test.com");

    creacion = await pedir("POST", "/api/v1/criaderos", propietario, datos);
    criaderoId = JSON.parse(creacion.body).data.id;

  });



  it("debe seguir creando el criadero con su configuración vacía y sus catálogos", async()=>{

    expect(creacion.status).toBe(201);

    expect(JSON.parse(creacion.body).data).toMatchObject({
      nombre: datos.nombre,
      onboardingCompletado: false,
      catalogoItemsGenerados: 42
    });

    const { criadero, configuracion } = await filas(criaderoId);

    expect(criadero).toEqual({ onboarding_completado: 0, version: 1 });

    expect(configuracion).toMatchObject({
      criadero_id: criaderoId,
      especie_principal_item_id: null,
      raza_principal_item_id: null,
      tipo_criadero_item_id: null,
      finalidad_item_id: null
    });

  });



  it("debe responder las tres rutas igual que una ruta inexistente y sin cambiar datos", async()=>{

    const antes = await filas(criaderoId);

    for(const [metodo, ruta] of RETIRADAS){
      for(const id of [criaderoId, "criadero-que-no-existe"]){
        for(const token of [undefined, "no-es-un-token", propietario, ajeno]){

          const base = `/api/v1/criaderos/${id}`;
          const body = metodo === "GET" ? undefined : {};

          const retirada = await pedir(metodo, `${base}/${ruta}`, token, body);
          const inexistente = await pedir(metodo, `${base}/ruta-que-nunca-existio`, token, body);

          expect(retirada).toEqual(inexistente);
          expect(retirada.status).toBe(token === propietario || token === ajeno ? 404 : 401);

        }
      }
    }

    expect(await filas(criaderoId)).toEqual(antes);

  });



  it("debe seguir listando solo los criaderos propios con onboardingCompletado de la columna", async()=>{

    const listar = async(token: string) => {
      const respuesta = await pedir("GET", "/api/v1/criaderos", token);
      expect(respuesta.status).toBe(200);
      return JSON.parse(respuesta.body).data.criaderos;
    };

    expect(await listar(propietario)).toEqual([
      { id: criaderoId, nombre: datos.nombre, onboardingCompletado: false }
    ]);

    expect(await listar(ajeno)).toEqual([]);

    await db
      .prepare("UPDATE criaderos SET onboarding_completado = 1 WHERE id = ?")
      .bind(criaderoId)
      .run();

    expect(await listar(propietario)).toEqual([
      { id: criaderoId, nombre: datos.nombre, onboardingCompletado: true }
    ]);

    expect((await pedir("GET", "/api/v1/criaderos")).status).toBe(401);

  });


});

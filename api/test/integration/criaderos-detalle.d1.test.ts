import { describe, it, expect, beforeAll } from "vitest";
import { createApp } from "../../src/app";
import { LocalD1Adapter } from "../helpers/local-d1.adapter";


// Aplicación real sobre SQLite en memoria con las migraciones aplicadas.
const db = new LocalD1Adapter();

const app = createApp();

const env = {
  DB: db as unknown as D1Database,
  JWT_SECRET: "integration-secret-key-0123456789-ab"
};

const EMAIL_A = "detalle-a@test.com";
const EMAIL_B = "detalle-b@test.com";

/** Cuerpo que envía la app 1.0.3 publicada, con teléfono en formato libre. */
const CUERPO_103 = {
  nombre: "Criadero 1.0.3",
  pais: "Ecuador",
  provincia: "Pichincha",
  ciudad: "Quito",
  telefono: "099 999-9999",
  correoContacto: "contacto@criadero.com"
};

const PROHIBIDO = {
  success: false,
  error: "FORBIDDEN",
  message: "No tiene permisos sobre este criadero"
};


async function pedir(metodo: string, ruta: string, token?: string, body?: unknown){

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

  return { status: respuesta.status, body: (await respuesta.json()) as any };

}


async function iniciarSesion(email: string): Promise<string>{

  const credenciales = { email, password: "Password123!" };

  await pedir("POST", "/api/v1/auth/register", undefined, { ...credenciales, nombre: "Usuario" });

  const login = await pedir("POST", "/api/v1/auth/login", undefined, credenciales);

  expect(login.status).toBe(200);

  return login.body.data.accessToken;

}


describe("Criaderos: campos opcionales y detalle (SQLite en memoria)",()=>{


  let tokenA: string;
  let tokenB: string;


  beforeAll(async()=>{
    tokenA = await iniciarSesion(EMAIL_A);
    tokenB = await iniciarSesion(EMAIL_B);
  });


  async function crear(token: string, cuerpo: unknown): Promise<string>{

    const r = await pedir("POST", "/api/v1/criaderos", token, cuerpo);

    expect(r.status).toBe(201);
    expect(r.body.data.catalogoItemsGenerados).toBe(42);

    return r.body.data.id;

  }


  const guardado = (id: string) => db
    .prepare("SELECT nombre, pais, provincia, ciudad, telefono, correo_contacto AS correoContacto FROM criaderos WHERE id = ?")
    .bind(id)
    .first();


  it.each([
    ["ausentes", {}],
    ["null", { provincia: null, ciudad: null, telefono: null, correoContacto: null }],
    ["vacíos", { provincia: "", ciudad: "", telefono: "", correoContacto: "" }],
    ["solo espacios", { provincia: " ", ciudad: "  ", telefono: "   ", correoContacto: " " }]
  ])("debe guardar NULL con los opcionales %s", async(_caso, opcionales)=>{

    const id = await crear(tokenA, { nombre: "Mínimo", pais: "Ecuador", ...opcionales });

    expect(await guardado(id)).toEqual({
      nombre: "Mínimo", pais: "Ecuador",
      provincia: null, ciudad: null, telefono: null, correoContacto: null
    });

  });


  it("debe guardar igual el cuerpo completo de la app 1.0.3", async()=>{

    expect(await guardado(await crear(tokenA, CUERPO_103))).toEqual(CUERPO_103);

  });


  it("debe guardar tal cual un teléfono E.164", async()=>{

    const id = await crear(tokenA, { nombre: "Tel", pais: "Ecuador", telefono: "+593987654321" });

    expect((await guardado(id) as any).telefono).toBe("+593987654321");

  });


  it("debe rechazar con 400 y sin guardar si falta el nombre o el país", async()=>{

    const contar = async() => (await db.prepare("SELECT COUNT(*) AS total FROM criaderos").bind().first() as any).total;
    const antes = await contar();

    for(const campo of ["nombre", "pais"]){

      const r = await pedir("POST", "/api/v1/criaderos", tokenA, { ...CUERPO_103, [campo]: "" });

      expect(r.status).toBe(400);
      expect(r.body).toEqual({
        success: false,
        error: "VALIDATION_ERROR",
        message: "Todos los campos requeridos deben estar presentes"
      });

    }

    expect(await contar()).toBe(antes);

  });


  it("debe devolver el criadero propio con el correo de la cuenta y no el de contacto", async()=>{

    const id = await crear(tokenA, CUERPO_103);
    const r = await pedir("GET", `/api/v1/criaderos/${id}`, tokenA);

    expect(r.status).toBe(200);
    expect(r.body).toEqual({
      success: true,
      data: {
        criadero: {
          id, nombre: CUERPO_103.nombre, pais: "Ecuador", provincia: "Pichincha",
          ciudad: "Quito", telefono: "099 999-9999", correoCuenta: EMAIL_A
        }
      }
    });

  });


  it("debe devolver null en lo no registrado", async()=>{

    const id = await crear(tokenA, { nombre: "Mínimo", pais: "Ecuador" });

    expect((await pedir("GET", `/api/v1/criaderos/${id}`, tokenA)).body.data.criadero).toEqual({
      id, nombre: "Mínimo", pais: "Ecuador", provincia: null,
      ciudad: null, telefono: null, correoCuenta: EMAIL_A
    });

  });


  it("debe responder 403 idéntico para ajeno, inexistente y eliminado sin filtrar el correo", async()=>{

    const ajeno = await crear(tokenB, CUERPO_103);
    const eliminado = await crear(tokenA, CUERPO_103);

    await db
      .prepare("UPDATE criaderos SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?")
      .bind(eliminado)
      .run();

    for(const id of [ajeno, "no-existe", eliminado]){

      const r = await pedir("GET", `/api/v1/criaderos/${id}`, tokenA);

      expect(r).toEqual({ status: 403, body: PROHIBIDO });
      expect(JSON.stringify(r.body)).not.toContain(EMAIL_B);

    }

    expect((await pedir("GET", `/api/v1/criaderos/${ajeno}`, tokenB)).body.data.criadero.correoCuenta)
      .toBe(EMAIL_B);

  });


  it("debe responder 401 sin token", async()=>{

    const id = await crear(tokenA, CUERPO_103);

    expect((await pedir("GET", `/api/v1/criaderos/${id}`)).status).toBe(401);

  });


  it("debe seguir atendiendo las rutas hijas del criadero", async()=>{

    const id = await crear(tokenA, CUERPO_103);

    for(const hija of ["jaulas", "catalogos", "aves", "huevos/siguiente-codigo"]){

      const r = await pedir("GET", `/api/v1/criaderos/${id}/${hija}`, tokenA);

      expect(r.status).toBe(200);
      expect(r.body.data).not.toHaveProperty("criadero");

    }

  });


});

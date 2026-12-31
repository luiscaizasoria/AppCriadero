import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { SignJWT } from "jose";
import app from "../../src/app";
import { AuthService } from "../../src/auth/auth.service";
import { D1AuthRepository } from "../../src/auth/auth.repository";
import { D1RateLimitRepository } from "../../src/auth/rate-limit.repository";
import { CriaderoService } from "../../src/criaderos/criaderos.service";
import { D1CriaderoRepository } from "../../src/criaderos/criaderos.repository";
import { D1AveRepository } from "../../src/aves/aves.repository";
import { AveService } from "../../src/aves/aves.service";
import { D1FotoRepository } from "../../src/fotos/fotos.repository";
import { FotoService } from "../../src/fotos/fotos.service";
import type { FotosConfig, SubirFotoInput } from "../../src/fotos/fotos.types";
import { LocalD1Adapter } from "../helpers/local-d1.adapter";
import { configFotos, FakeBucket, fotoId, jpeg } from "../helpers/fotos";


// Base SQLite en memoria con las migraciones aplicadas; R2 falso en memoria.
const db = new LocalD1Adapter();

const jwtSecret = "integration-secret-key-0123456789-ab";

const AHORA = Date.parse("2026-12-06T12:00:00.000Z");

const aves = new AveService(new D1AveRepository(db as any));

const bucket = new FakeBucket();

let userA: string;
let criaderoA: string;
let criaderoB: string;
let n = 0;


function servicio(config: Partial<FotosConfig> = {}, reloj: () => number = () => AHORA) {
  return new FotoService(
    new D1FotoRepository(db as any),
    new D1RateLimitRepository(db as any),
    bucket,
    configFotos(config),
    reloj
  );
}


/** created_at que puso D1 (CURRENT_TIMESTAMP, UTC) en el criadero A. */
async function creadoMs() {
  const [fila] = await filas("SELECT created_at FROM criaderos WHERE id = ?", criaderoA);
  expect(fila.created_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  return Date.parse(`${fila.created_at.replace(" ", "T")}Z`);
}


/** Cada llamada reemplaza la foto del ave con un id nuevo. */
function subidorEnCadena(aveId: string, reloj: number | (() => number)) {
  const s = servicio({}, typeof reloj === "number" ? () => reloj : reloj);
  let i = 0;
  let anterior = "";

  return async () => {
    const id = ++i;
    const r = await s.subir(entrada(id, aveId, { fotoAnterior: anterior }));
    if (r.success) anterior = clave(id);
    return r;
  };
}


async function crearCriadero(email: string) {

  const auth = new AuthService(new D1AuthRepository(db as any), jwtSecret);
  const usuario = await auth.register({ email, nombre: "Fotos", password: "Password123!" });
  if (!usuario.success) throw new Error("usuario");

  const criaderos = new CriaderoService(new D1CriaderoRepository(db as any));
  const criadero = await criaderos.createCriadero(usuario.data.user.id, {
    nombre: "Criadero Fotos", pais: "Ecuador", provincia: "Pichincha", ciudad: "Quito",
    telefono: "0999999999", correoContacto: email
  });
  if (!criadero.success) throw new Error("criadero");

  return { userId: usuario.data.user.id, criaderoId: criadero.data.id };

}


async function crearAve(criaderoId: string) {
  const r = await aves.crear(criaderoId, { codigo: `F-${++n}`, origen: "COMPRADA" });
  if (!r.success) throw new Error(r.error);
  return { aveId: r.data.ave.id, evolucionId: r.data.evolucionId };
}


const clave = (i: number, criaderoId = criaderoA) => `criaderos/${criaderoId}/fotos/${fotoId(i)}.jpg`;


function entrada(i: number, aveId: string, extra: Partial<SubirFotoInput> = {}): SubirFotoInput {
  return {
    userId: userA, criaderoId: criaderoA, fotoId: fotoId(i), aveId, evolucionIds: [],
    fotoAnterior: "", contentType: "image/jpeg", bytes: jpeg(), ...extra
  };
}


async function filas(sql: string, ...params: unknown[]) {
  return (await db.prepare(sql).bind(...params).all()).results as any[];
}


async function contadores() {
  return {
    uso: Object.fromEntries((await filas("SELECT ambito, bytes FROM fotos_uso")).map(f => [f.ambito, f.bytes])),
    meses: Object.fromEntries((await filas("SELECT mes, subidas FROM fotos_subidas_mensuales")).map(f => [f.mes, f.subidas])),
    fotos: (await filas("SELECT id FROM fotos")).length
  };
}


const foto = async (tabla: "aves" | "ave_evolucion", id: string) =>
  (await filas(`SELECT foto_r2_key AS foto FROM ${tabla} WHERE id = ?`, id))[0].foto;


describe("Fotos D1 local (SQLite en memoria)", () => {

  beforeAll(async () => {
    const a = await crearCriadero("fotos-a@test.com");
    const b = await crearCriadero("fotos-b@test.com");
    userA = a.userId;
    criaderoA = a.criaderoId;
    criaderoB = b.criaderoId;
  });


  beforeEach(async () => {
    for (const tabla of ["fotos", "fotos_uso", "fotos_subidas_mensuales", "rate_limits"]) {
      await db.exec(`DELETE FROM ${tabla}`);
    }
    await db.exec("UPDATE aves SET foto_r2_key = NULL; UPDATE ave_evolucion SET foto_r2_key = NULL");
    bucket.objetos.clear();
    bucket.puts = [];
    bucket.deletes = [];
    bucket.fallaPut = false;
    bucket.fallaDelete = false;
  });


  it("debe vincular al ave y a la evolución con contadores exactos", async () => {

    const a = await crearAve(criaderoA);
    const b = await crearAve(criaderoB);

    await servicio().subir(entrada(1, a.aveId, { evolucionIds: [a.evolucionId], bytes: jpeg(300) }));
    await servicio().subir(entrada(2, b.aveId, { criaderoId: criaderoB }));
    await servicio().subir(entrada(1, a.aveId, { bytes: jpeg(300) }));

    expect(await foto("aves", a.aveId)).toBe(clave(1));
    expect(await foto("ave_evolucion", a.evolucionId)).toBe(clave(1));
    expect(await contadores()).toEqual({
      uso: { [criaderoA]: 300, [criaderoB]: 200, global: 500 },
      meses: { "2026-12": 2 },
      fotos: 2
    });
    expect((await filas("SELECT subida_at FROM fotos")).every(f => f.subida_at)).toBe(true);

  });


  const golpes = async () =>
    (await filas("SELECT count FROM rate_limits WHERE bucket = 'fotos_subida'"))[0].count;


  it("debe vincular la evolución nueva al repetir una foto confirmada sin duplicar objeto ni contadores", async () => {

    const a = await crearAve(criaderoA);
    await servicio().subir(entrada(1, a.aveId));
    const antes = await contadores();

    const r = await servicio({ subidasPorHora: 1, subidasPorHoraCriaderoNuevo: 1 })
      .subir(entrada(1, a.aveId, { evolucionIds: [a.evolucionId] }));

    expect(r).toEqual({ success: true, data: { fotoKey: clave(1), vinculada: true } });
    expect(await foto("ave_evolucion", a.evolucionId)).toBe(clave(1));
    expect(bucket.puts).toHaveLength(1);
    expect(await contadores()).toEqual(antes);
    expect(await golpes()).toBe(1);

  });


  it("debe borrar la anterior cuando la repetición vincula la última evolución que la usaba", async () => {

    const a = await crearAve(criaderoA);
    await servicio().subir(entrada(1, a.aveId));
    const evolucion = await aves.registrarEvolucion(criaderoA, a.aveId, {});
    if (!evolucion.success) throw new Error(evolucion.error);
    const { evolucionId } = evolucion.data;

    await servicio().subir(entrada(2, a.aveId, { fotoAnterior: clave(1) }));
    expect(await foto("ave_evolucion", evolucionId)).toBe(clave(1));

    const r = await servicio().subir(entrada(2, a.aveId, { fotoAnterior: clave(1), evolucionIds: [evolucionId] }));

    expect(r.success && r.data.vinculada).toBe(true);
    expect(await foto("ave_evolucion", evolucionId)).toBe(clave(2));
    expect(await foto("ave_evolucion", a.evolucionId)).toBeNull();
    expect(bucket.deletes).toEqual([clave(1)]);
    expect(await contadores()).toEqual({
      uso: { [criaderoA]: 200, global: 200 }, meses: { "2026-12": 2 }, fotos: 1
    });
    expect(await golpes()).toBe(2);

  });


  it("debe aislar entre criaderos al repetir una foto confirmada", async () => {

    const a = await crearAve(criaderoA);
    const b = await crearAve(criaderoB);
    await servicio().subir(entrada(1, a.aveId));

    expect(await servicio().subir(entrada(1, b.aveId))).toMatchObject({ error: "AVE_NO_ENCONTRADA" });
    expect(await servicio().subir(entrada(1, a.aveId, { evolucionIds: [b.evolucionId] })))
      .toMatchObject({ error: "VALIDATION_ERROR" });
    expect(await servicio().subir(entrada(1, b.aveId, { criaderoId: criaderoB, evolucionIds: [b.evolucionId] })))
      .toMatchObject({ error: "VALIDATION_ERROR" });
    expect(await foto("aves", b.aveId)).toBeNull();
    expect(await foto("ave_evolucion", b.evolucionId)).toBeNull();

  });


  it.each([
    ["FOTO_CUOTA_CRIADERO", { cuotaCriaderoBytes: 399 }],
    ["FOTO_ALMACEN_LLENO", { almacenGlobalBytes: 498, frenoPorcentaje: 80 }],
    ["FOTO_LIMITE_MENSUAL", { subidasPorMes: 1 }],
    ["FOTO_LIMITE_HORA", { subidasPorHora: 1, subidasPorHoraCriaderoNuevo: 1 }]
  ])("debe rechazar con %s sin mover ningún contador", async (error, config) => {

    const a = await crearAve(criaderoA);
    const a2 = await crearAve(criaderoA);
    const s = servicio(config);

    expect((await s.subir(entrada(1, a.aveId))).success).toBe(true);

    const antes = await contadores();
    const r = await s.subir(entrada(2, a2.aveId));

    expect(r).toMatchObject({ success: false, error });
    expect(await contadores()).toEqual(antes);
    expect(bucket.puts).toHaveLength(1);

  });


  it.each([
    ["nuevo (menos de 24 h)", 1, 120],
    ["antiguo (más de 24 h)", 25, 60]
  ])("debe aplicar el tope por hora de un criadero %s según su created_at", async (_caso, horas, tope) => {

    const a = await crearAve(criaderoA);
    const subir = subidorEnCadena(a.aveId, (await creadoMs()) + horas * 3_600_000);

    for (let i = 0; i < tope; i++) {
      expect((await subir()).success).toBe(true);
    }

    expect(await subir()).toMatchObject({
      success: false,
      error: "FOTO_LIMITE_HORA",
      message: `Solo se permiten ${tope} fotos por hora. Espera un poco para subir la siguiente tanda.`,
      retryAfterSeconds: 3600
    });
    expect(bucket.puts).toHaveLength(tope);

  });


  it("debe bajar el tope al cumplir las 24 h contando lo ya subido", async () => {

    const a = await crearAve(criaderoA);
    const limite = (await creadoMs()) + 24 * 3_600_000;
    let reloj = limite - 1_000;
    const subir = subidorEnCadena(a.aveId, () => reloj);

    for (let i = 0; i < 61; i++) {
      expect((await subir()).success).toBe(true);
    }

    reloj = limite;

    expect(await subir()).toMatchObject({
      error: "FOTO_LIMITE_HORA",
      message: "Solo se permiten 60 fotos por hora. Espera un poco para subir la siguiente tanda."
    });
    expect((await filas("SELECT count FROM rate_limits WHERE bucket = 'fotos_subida'"))[0].count).toBe(62);

  });


  it("debe admitir la subida que llena exactamente la cuota", async () => {

    const a = await crearAve(criaderoA);

    expect((await servicio({ cuotaCriaderoBytes: 200 }).subir(entrada(1, a.aveId))).success).toBe(true);

  });


  it("debe liberar fila y bytes si el put falla", async () => {

    const a = await crearAve(criaderoA);
    bucket.fallaPut = true;

    expect((await servicio().subir(entrada(1, a.aveId))).success).toBe(false);
    expect(await contadores()).toEqual({
      uso: { [criaderoA]: 0, global: 0 }, meses: { "2026-12": 1 }, fotos: 0
    });

  });


  it("debe borrar la anterior sin uso, conservar la del historial y no descontar el mes", async () => {

    const a = await crearAve(criaderoA);

    await servicio().subir(entrada(1, a.aveId, { evolucionIds: [a.evolucionId] }));
    await servicio().subir(entrada(2, a.aveId, { fotoAnterior: clave(1) }));

    expect(bucket.deletes).toEqual([]);
    expect(await foto("ave_evolucion", a.evolucionId)).toBe(clave(1));

    await servicio().subir(entrada(3, a.aveId, { fotoAnterior: clave(2) }));

    expect(bucket.deletes).toEqual([clave(2)]);
    expect(await contadores()).toEqual({
      uso: { [criaderoA]: 400, global: 400 }, meses: { "2026-12": 3 }, fotos: 2
    });

  });


  it("debe conservar la foto de un ave dada de baja y vincular una subida pendiente", async () => {

    const a = await crearAve(criaderoA);
    await db.exec(`UPDATE aves SET estado = 'FALLECIDA' WHERE id = '${a.aveId}'`);

    const r = await servicio().subir(entrada(1, a.aveId));

    expect(r.success && r.data.vinculada).toBe(true);

  });


  it("debe dejar huérfana contada si el borrado falla", async () => {

    const a = await crearAve(criaderoA);
    await servicio().subir(entrada(1, a.aveId));
    bucket.fallaDelete = true;

    const r = await servicio().subir(entrada(2, a.aveId, { fotoAnterior: clave(1) }));

    expect(r.success).toBe(true);
    expect((await contadores()).uso.global).toBe(400);
    expect((await contadores()).fotos).toBe(2);

  });


  it("debe tratar una ruta local antigua como vacía al vincular", async () => {

    const a = await crearAve(criaderoA);
    await db.exec(`UPDATE aves SET foto_r2_key = 'file:///antigua.jpg' WHERE id = '${a.aveId}'`);

    const r = await servicio().subir(entrada(1, a.aveId));

    expect(r.success && r.data.vinculada).toBe(true);
    expect(await foto("aves", a.aveId)).toBe(clave(1));

  });


  it("debe borrar el objeto y liberar si pierde la carrera al vincular", async () => {

    const a = await crearAve(criaderoA);
    const put = bucket.put.bind(bucket);
    bucket.put = async (key, value) => {
      await put(key, value);
      await db.exec(`UPDATE aves SET foto_r2_key = '${clave(9)}' WHERE id = '${a.aveId}'`);
    };

    try {
      const r = await servicio().subir(entrada(1, a.aveId));
      expect(r.success && r.data.vinculada).toBe(false);
    } finally {
      bucket.put = put;
    }

    expect(bucket.objetos.size).toBe(0);
    expect((await contadores()).uso.global).toBe(0);
    expect((await contadores()).fotos).toBe(0);

  });


  it("debe aislar entre criaderos: ave y evolución ajenas, id ajeno y enlaces", async () => {

    const a = await crearAve(criaderoA);
    const b = await crearAve(criaderoB);

    await servicio().subir(entrada(1, b.aveId, { criaderoId: criaderoB }));

    expect(await servicio().subir(entrada(2, b.aveId))).toMatchObject({ error: "AVE_NO_ENCONTRADA" });
    expect(await servicio().subir(entrada(2, a.aveId, { evolucionIds: [b.evolucionId] })))
      .toMatchObject({ error: "VALIDATION_ERROR" });
    expect(await servicio().subir(entrada(1, a.aveId))).toMatchObject({ error: "VALIDATION_ERROR" });

    const enlaces = await servicio().enlaces(criaderoA, { claves: [clave(1, criaderoB), clave(1)] });

    expect(enlaces).toEqual({ success: true, data: { enlaces: [] } });

  });


  it("debe copiar en la evolución la clave actual del ave y no tocarla al editar", async () => {

    const a = await crearAve(criaderoA);
    await servicio().subir(entrada(1, a.aveId));

    const edicion = await aves.actualizar(criaderoA, a.aveId, {
      codigo: `F-EDIT-${n}`, origen: "COMPRADA", fotoUri: "file:///x.jpg"
    });
    const evolucion = await aves.registrarEvolucion(criaderoA, a.aveId, { fotoUri: "file:///y.jpg", fotoNueva: true });

    if (!edicion.success || !evolucion.success) throw new Error("escritura");

    expect(edicion.data.fotoActual).toBe(clave(1));
    expect(evolucion.data.fotoActual).toBe(clave(1));
    expect(await foto("aves", a.aveId)).toBe(clave(1));
    expect(await foto("ave_evolucion", evolucion.data.evolucionId)).toBe(clave(1));

  });


  it("debe atender la subida y los enlaces por HTTP con el router real", async () => {

    const a = await crearAve(criaderoA);
    const token = await new SignJWT({ email: "fotos-a@test.com" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(userA)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(jwtSecret));

    const env = {
      DB: db, JWT_SECRET: jwtSecret, FOTOS: bucket, R2_BUCKET_NAME: "bucket-falso",
      R2_ACCOUNT_ID: "cuentafalsa", R2_ACCESS_KEY_ID: "AKIAFALSA", R2_SECRET_ACCESS_KEY: "secreto-falso"
    };
    const base = `/api/v1/criaderos/${criaderoA}/fotos`;

    const subida = await app.request(`${base}/${fotoId(1)}?aveId=${a.aveId}&fotoAnterior=`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "image/jpeg" },
      body: jpeg()
    }, env);

    expect(subida.status).toBe(200);

    const enlaces = await app.request(`${base}/enlaces`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ claves: [clave(1)] })
    }, env);

    expect(((await enlaces.json()) as any).data.enlaces).toHaveLength(1);

    const ajeno = await app.request(`/api/v1/criaderos/${criaderoB}/fotos/enlaces`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ claves: [] })
    }, env);

    expect(ajeno.status).toBe(403);

  });


  it("debe mostrar por HTTP la foto de alta en el registro inicial y conservarla tras una evolución con otra foto", async () => {

    const token = await new SignJWT({ email: "fotos-a@test.com" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(userA)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(jwtSecret));

    const env = {
      DB: db, JWT_SECRET: jwtSecret, FOTOS: bucket, R2_BUCKET_NAME: "bucket-falso",
      R2_ACCOUNT_ID: "cuentafalsa", R2_ACCESS_KEY_ID: "AKIAFALSA", R2_SECRET_ACCESS_KEY: "secreto-falso"
    };
    const base = `/api/v1/criaderos/${criaderoA}`;

    const pedir = async (method: string, ruta: string, contentType: string, body?: BodyInit) => {
      const r = await app.request(`${base}${ruta}`, {
        method, headers: { Authorization: `Bearer ${token}`, "Content-Type": contentType }, body
      }, env);
      expect(r.ok).toBe(true);
      return ((await r.json()) as any).data;
    };

    const subir = (i: number, aveId: string, evolucionId: string, anterior: string) => pedir(
      "PUT",
      `/fotos/${fotoId(i)}?${new URLSearchParams({ aveId, evolucionId, fotoAnterior: anterior })}`,
      "image/jpeg",
      jpeg() as unknown as BodyInit
    );

    const alta = await pedir("POST", "/aves", "application/json",
      JSON.stringify({ codigo: `F-${++n}`, origen: "COMPRADA" }));
    const aveId = alta.ave.id as string;
    const evolucion = async () =>
      (await pedir("GET", `/aves/${aveId}/evolucion`, "application/json")).evolucion as any[];

    await subir(1, aveId, alta.evolucionId, "");

    expect(await evolucion()).toMatchObject([
      { id: alta.evolucionId, observacion: "Registro inicial", fotoUri: clave(1) }
    ]);

    const nueva = await pedir("POST", `/aves/${aveId}/evolucion`, "application/json",
      JSON.stringify({ pesoGramos: 1500, fotoNueva: true }));

    await subir(2, aveId, nueva.evolucionId, clave(1));

    const fotos = Object.fromEntries((await evolucion()).map(e => [e.id, e.fotoUri]));

    expect(fotos).toEqual({ [alta.evolucionId]: clave(1), [nueva.evolucionId]: clave(2) });
    expect(await foto("aves", aveId)).toBe(clave(2));
    expect(bucket.deletes).toEqual([]);
    expect([...bucket.objetos.keys()].sort()).toEqual([clave(1), clave(2)]);

  });

});

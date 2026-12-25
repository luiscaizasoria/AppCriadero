import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { SignJWT } from "jose";
import app from "../../src/app";
import { AuthService } from "../../src/auth/auth.service";
import { D1AuthRepository } from "../../src/auth/auth.repository";
import { createAccountService } from "../../src/auth/auth.factory";
import { CriaderoService } from "../../src/criaderos/criaderos.service";
import { D1CriaderoRepository } from "../../src/criaderos/criaderos.repository";
import { sha256Hex } from "../../src/shared/crypto";
import { LocalD1Adapter } from "../helpers/local-d1.adapter";
import { FakeBucketCuenta } from "../helpers/fake-account.repository";


// Base SQLite en memoria con las migraciones aplicadas y foreign_keys ON; R2 falso.
const db = new LocalD1Adapter();

const jwtSecret = "integration-secret-key-0123456789-ab";

const PASSWORD = "Password123!";

const TABLAS_CRIADERO = [
  "ave_historial", "jaula_historial", "ave_evolucion", "huevos", "tratamientos_ave",
  "diagnosticos_ave", "movimientos_financieros_historial", "movimientos_financieros",
  "bajas_ave", "aves", "alimentacion_jaula", "bebida_jaula", "sanidad_jaula", "jaulas",
  "catalogo_items", "criadero_configuracion", "fotos"
] as const;

const BYTES_POR_CRIADERO = 1500;

type Cuenta = {
  userId: string;
  email: string;
  googleSub: string;
  criaderoIds: string[];
  emailKey: string;
  ipKey: string;
};

const bucket = new FakeBucketCuenta();

const sql = (texto: string, ...p: unknown[]) => db.prepare(texto).bind(...p);
const filas = async (texto: string, ...p: unknown[]) => (await sql(texto, ...p).all()).results as any[];
const cuenta = async (texto: string, ...p: unknown[]) => Number((await filas(texto, ...p))[0].n);

let seq = 0;


function servicio() {
  return createAccountService(db as any, { bucket, googleClientIds: "web-1" });
}


async function sembrarCriadero(c: string, t: string) {

  const ins = (texto: string, ...p: unknown[]) => sql(texto, ...p).run();

  await ins(`INSERT INTO jaulas (id, criadero_id, codigo) VALUES (?, ?, ?)`, `j-${t}`, c, `J-${t}`);
  await ins(`INSERT INTO aves (id, criadero_id, codigo, origen) VALUES (?, ?, ?, 'COMPRADA')`, `ap-${t}`, c, `P-${t}`);
  await ins(`INSERT INTO aves (id, criadero_id, codigo, origen) VALUES (?, ?, ?, 'COMPRADA')`, `am-${t}`, c, `M-${t}`);
  await ins(
    `INSERT INTO aves (id, criadero_id, codigo, origen, padre_id, madre_id, jaula_actual_id)
     VALUES (?, ?, ?, 'NACIDA_CRIADERO', ?, ?, ?)`,
    `ah-${t}`, c, `H-${t}`, `ap-${t}`, `am-${t}`, `j-${t}`
  );
  await ins(`INSERT INTO ave_evolucion (id, criadero_id, ave_id, fecha, foto_r2_key) VALUES (?, ?, ?, '2026-12-01', ?)`,
    `ev-${t}`, c, `ah-${t}`, `criaderos/${c}/fotos/${t}-1.jpg`);
  await ins(`INSERT INTO ave_historial (id, criadero_id, ave_id, jaula_id, tipo_evento, fecha) VALUES (?, ?, ?, ?, 'INGRESO', '2026-12-01')`,
    `avh-${t}`, c, `ah-${t}`, `j-${t}`);
  await ins(`INSERT INTO jaula_historial (id, criadero_id, jaula_id, ave_id, tipo_evento, fecha) VALUES (?, ?, ?, ?, 'INGRESO', '2026-12-01')`,
    `jh-${t}`, c, `j-${t}`, `ah-${t}`);
  await ins(`INSERT INTO diagnosticos_ave (id, criadero_id, ave_id, fecha, enfermedad) VALUES (?, ?, ?, '2026-12-01', 'Coriza')`,
    `dg-${t}`, c, `ah-${t}`);
  await ins(`INSERT INTO tratamientos_ave (id, criadero_id, diagnostico_id, ave_id, fecha, medicamento) VALUES (?, ?, ?, ?, '2026-12-01', 'Med')`,
    `tr-${t}`, c, `dg-${t}`, `ah-${t}`);
  await ins(`INSERT INTO huevos (id, criadero_id, codigo, ave_id, jaula_id, fecha) VALUES (?, ?, ?, ?, ?, '2026-12-01')`,
    `hu-${t}`, c, `HU-${t}`, `am-${t}`, `j-${t}`);
  for (const tabla of ["alimentacion_jaula", "bebida_jaula"]) {
    await ins(`INSERT INTO ${tabla} (id, criadero_id, jaula_id, fecha, tipo) VALUES (?, ?, ?, '2026-12-01', 'Maiz')`,
      `${tabla}-${t}`, c, `j-${t}`);
  }
  await ins(`INSERT INTO sanidad_jaula (id, criadero_id, jaula_id, fecha, tipo) VALUES (?, ?, ?, '2026-12-01', 'Limpieza')`,
    `san-${t}`, c, `j-${t}`);
  await ins(`INSERT INTO bajas_ave (id, criadero_id, ave_id, tipo, fecha, comprador, valor_venta, valor_envio) VALUES (?, ?, ?, 'VENTA', '2026-12-02', 'Comprador', 50, 5)`,
    `ba-${t}`, c, `ah-${t}`);
  for (const [n, categoria, valor] of [[1, "VENTA_AVE", 50], [2, "ENVIO_AVE", 5]] as const) {
    await ins(`INSERT INTO movimientos_financieros (id, criadero_id, tipo, categoria, fecha, valor, ave_id, origen_tipo, origen_id)
               VALUES (?, ?, 'INGRESO', ?, '2026-12-02', ?, ?, 'VENTA_AVE', ?)`,
      `mv${n}-${t}`, c, categoria, valor, `ah-${t}`, `ba-${t}`);
  }
  await ins(`INSERT INTO movimientos_financieros_historial (id, criadero_id, movimiento_id, fecha, accion) VALUES (?, ?, ?, '2026-12-03', 'EDITADO')`,
    `mh-${t}`, c, `mv1-${t}`);

  // Una foto confirmada y una reserva sin confirmar; el contador del criadero las suma.
  await ins(`INSERT INTO fotos (id, criadero_id, r2_object_key, content_type, size_bytes, subida_at) VALUES (?, ?, ?, 'image/jpeg', 1000, CURRENT_TIMESTAMP)`,
    `fo1-${t}`, c, `criaderos/${c}/fotos/${t}-1.jpg`);
  await ins(`INSERT INTO fotos (id, criadero_id, r2_object_key, content_type, size_bytes) VALUES (?, ?, ?, 'image/jpeg', 500)`,
    `fo2-${t}`, c, `criaderos/${c}/fotos/${t}-2.jpg`);
  await ins(`INSERT INTO fotos_uso (ambito, bytes) VALUES (?, ?)`, c, BYTES_POR_CRIADERO);
  bucket.objetos.add(`criaderos/${c}/fotos/${t}-1.jpg`);

}


/** Usuario con contraseña y Google vinculado, 2 criaderos y datos en todas las tablas. */
async function sembrarCuenta(etiqueta: string): Promise<Cuenta> {

  const n = ++seq;
  const email = `${etiqueta}${n}@cuenta.d1.test`;

  const registro = await new AuthService(new D1AuthRepository(db as any), jwtSecret)
    .register({ email, nombre: etiqueta, password: PASSWORD });
  if (!registro.success || !("user" in registro.data)) throw new Error("usuario");
  const userId = registro.data.user.id;
  const googleSub = `gsub-${etiqueta}${n}`;
  await sql(`UPDATE users SET google_sub = ? WHERE id = ?`, googleSub, userId).run();

  const criaderos = new CriaderoService(new D1CriaderoRepository(db as any));
  const criaderoIds: string[] = [];
  for (const nombre of ["Uno", "Dos"]) {
    const r = await criaderos.createCriadero(userId, {
      nombre: `${etiqueta} ${nombre}`, pais: "Ecuador", provincia: "Pichincha", ciudad: "Quito",
      telefono: "0999999999", correoContacto: email
    });
    if (!r.success) throw new Error("criadero");
    criaderoIds.push(r.data.id);
  }

  for (const [i, c] of criaderoIds.entries()) {
    await sembrarCriadero(c, `${etiqueta}${n}-${i}`);
  }

  const emailKey = await sha256Hex(`email:${email}`);
  const ahora = 1_800_000_000_000;
  const ipKey = `ip-${etiqueta}${n}`;
  await sql(`INSERT INTO rate_limits (bucket, key, window_start, count) VALUES ('send_email', ?, ?, 1)`, emailKey, ahora).run();
  await sql(`INSERT INTO rate_limits (bucket, key, window_start, count) VALUES ('reset_verify_email', ?, ?, 1)`, emailKey, ahora).run();
  await sql(`INSERT INTO rate_limits (bucket, key, window_start, count) VALUES ('fotos_subida', ?, ?, 3)`, userId, ahora).run();
  // Clave por IP: no se puede ligar al usuario y se conserva.
  await sql(`INSERT INTO rate_limits (bucket, key, window_start, count) VALUES ('register_ip', ?, ?, 1)`, ipKey, ahora).run();
  await sql(`INSERT INTO email_verification_codes (id, user_id, code_hash, salt, expires_at, sent_at) VALUES (?, ?, 'h', 's', 1, 1)`,
    `evc-${userId}`, userId).run();
  await sql(`INSERT INTO password_reset_codes (id, user_id, code_hash, salt, expires_at, sent_at) VALUES (?, ?, 'h', 's', 1, 1)`,
    `prc-${userId}`, userId).run();

  return { userId, email, googleSub, criaderoIds, emailKey, ipKey };

}


async function totales(c: Cuenta) {

  const resultado: Record<string, number> = {};
  const ids = JSON.stringify(c.criaderoIds);

  for (const tabla of TABLAS_CRIADERO) {
    resultado[tabla] = await cuenta(
      `SELECT COUNT(*) AS n FROM ${tabla} WHERE criadero_id IN (SELECT value FROM json_each(?))`, ids
    );
  }

  resultado.fotos_uso = await cuenta(
    `SELECT COUNT(*) AS n FROM fotos_uso WHERE ambito IN (SELECT value FROM json_each(?))`, ids
  );
  resultado.criaderos = await cuenta(`SELECT COUNT(*) AS n FROM criaderos WHERE user_id = ?`, c.userId);
  resultado.users = await cuenta(`SELECT COUNT(*) AS n FROM users WHERE id = ?`, c.userId);
  resultado.email_verification_codes = await cuenta(`SELECT COUNT(*) AS n FROM email_verification_codes WHERE user_id = ?`, c.userId);
  resultado.password_reset_codes = await cuenta(`SELECT COUNT(*) AS n FROM password_reset_codes WHERE user_id = ?`, c.userId);
  resultado.rate_limits_ligados = await cuenta(
    `SELECT COUNT(*) AS n FROM rate_limits WHERE key IN (?, ?)`, c.emailKey, c.userId
  );

  return resultado;

}


const bytesGlobal = async () => (await filas(`SELECT bytes FROM fotos_uso WHERE ambito = 'global'`))[0]?.bytes;

const fotosMensuales = async () => filas(`SELECT mes, subidas FROM fotos_subidas_mensuales ORDER BY mes`);

const catalogos = async () => cuenta(`SELECT COUNT(*) AS n FROM catalogos`);


function token(userId: string, secret = jwtSecret, expira: string | number = "1h") {
  return new SignJWT({ email: "t@t.com" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(expira)
    .sign(new TextEncoder().encode(secret));
}


describe("Eliminar cuenta D1 local (SQLite en memoria, foreign_keys ON)", () => {

  let A: Cuenta;
  let B: Cuenta;
  let antesB: Record<string, number>;
  let catalogosAntes: number;

  beforeEach(async () => {
    bucket.objetos.clear();
    bucket.llamadas = [];
    await sql(`DELETE FROM fotos_subidas_mensuales`).run();
    await sql(`INSERT INTO fotos_subidas_mensuales (mes, subidas) VALUES ('2026-12', 7)`).run();
    A = await sembrarCuenta("a");
    B = await sembrarCuenta("b");
    antesB = await totales(B);
    catalogosAntes = await catalogos();
    await sql(`DELETE FROM fotos_uso WHERE ambito = 'global'`).run();
    // Cuatro criaderos sembrados en esta prueba, con los de pruebas anteriores ya borrados o no.
    const suma = await cuenta(`SELECT COALESCE(SUM(bytes), 0) AS n FROM fotos_uso`);
    await sql(`INSERT INTO fotos_uso (ambito, bytes) VALUES ('global', ?)`, suma).run();
  });


  it("debe sembrar datos en todas las tablas de las dos cuentas", async () => {

    const a = await totales(A);

    for (const tabla of TABLAS_CRIADERO) {
      expect(a[tabla], tabla).toBeGreaterThan(0);
    }
    expect(a).toMatchObject({
      criaderos: 2, users: 1, fotos_uso: 2, email_verification_codes: 1,
      password_reset_codes: 1, rate_limits_ligados: 3
    });
    expect(antesB.catalogo_items).toBeGreaterThanOrEqual(84);

  });


  it("debe borrar todo lo de A y dejar B intacta", async () => {

    const globalAntes = await bytesGlobal();

    const r = await servicio().eliminar(A.userId, { password: PASSWORD });

    expect(r).toEqual({
      success: true,
      data: { eliminada: true, criaderoIds: [...A.criaderoIds].sort(), fotosEliminadas: 2 }
    });

    const a = await totales(A);
    for (const [clave, valor] of Object.entries(a)) {
      expect(valor, clave).toBe(0);
    }
    // B queda igual en todas las tablas, incluidas las claves de rate_limits por IP de A.
    expect(await totales(B)).toEqual(antesB);
    expect(await cuenta(`SELECT COUNT(*) AS n FROM rate_limits WHERE key = ?`, A.ipKey)).toBe(1);
    expect(await cuenta(`SELECT COUNT(*) AS n FROM rate_limits WHERE key IN (?, ?)`, B.emailKey, B.userId)).toBe(3);

    expect(await bytesGlobal()).toBe(globalAntes - 2 * BYTES_POR_CRIADERO);
    expect(await fotosMensuales()).toEqual([{ mes: "2026-12", subidas: 7 }]);
    expect(await catalogos()).toBe(catalogosAntes);

  });


  it("debe dejar fotos_uso global igual a la suma de los criaderos que quedan", async () => {

    await servicio().eliminar(A.userId, { password: PASSWORD });

    const restante = await cuenta(`SELECT COALESCE(SUM(bytes), 0) AS n FROM fotos_uso WHERE ambito <> 'global'`);
    const sumaFotos = await cuenta(
      `SELECT COALESCE(SUM(size_bytes), 0) AS n FROM fotos WHERE criadero_id IN (SELECT id FROM criaderos)`
    );

    expect(restante).toBeGreaterThanOrEqual(2 * BYTES_POR_CRIADERO);
    expect(restante).toBe(sumaFotos);
    expect(await bytesGlobal()).toBe(restante);

  });


  it("debe vaciar R2 solo de los criaderos de A", async () => {

    await servicio().eliminar(A.userId, { password: PASSWORD });

    for (const c of A.criaderoIds) {
      expect([...bucket.objetos].filter(k => k.startsWith(`criaderos/${c}/`))).toEqual([]);
    }
    for (const c of B.criaderoIds) {
      expect([...bucket.objetos].filter(k => k.startsWith(`criaderos/${c}/`)).length).toBe(1);
    }

  });


  it("debe dejar D1 intacto si el batch falla a mitad y completar en el reintento", async () => {

    const antesA = await totales(A);
    const globalAntes = await bytesGlobal();
    await db.exec(`CREATE TRIGGER forzar_fallo BEFORE DELETE ON users BEGIN SELECT RAISE(ABORT, 'forzado'); END;`);

    try {
      const r = await servicio().eliminar(A.userId, { password: PASSWORD });
      expect(r).toMatchObject({ success: false, error: "INTERNAL_ERROR" });
    } finally {
      await db.exec(`DROP TRIGGER forzar_fallo;`);
    }

    // Solo cambia el contador del intento (delete_account), que se guarda fuera del batch.
    expect(await totales(A)).toEqual({ ...antesA, rate_limits_ligados: antesA.rate_limits_ligados + 1 });
    expect(await totales(B)).toEqual(antesB);
    expect(await bytesGlobal()).toBe(globalAntes);

    const reintento = await servicio().eliminar(A.userId, { password: PASSWORD });

    expect(reintento).toMatchObject({ success: true });
    expect((await totales(A)).users).toBe(0);

  });


  it("debe ser idempotente: el segundo borrado responde UNAUTHORIZED y no toca a B", async () => {

    await servicio().eliminar(A.userId, { password: PASSWORD });
    const globalTras = await bytesGlobal();

    const segundo = await servicio().eliminar(A.userId, { password: PASSWORD });

    expect(segundo).toMatchObject({ success: false, error: "UNAUTHORIZED" });
    expect(await bytesGlobal()).toBe(globalTras);
    expect(await totales(B)).toEqual(antesB);

  });


  it("debe rechazar la contraseña incorrecta sin borrar nada", async () => {

    const antesA = await totales(A);

    const r = await servicio().eliminar(A.userId, { password: "incorrecta-123" });

    expect(r).toMatchObject({ success: false, error: "INVALID_CREDENTIALS" });
    expect(await totales(A)).toEqual({ ...antesA, rate_limits_ligados: antesA.rate_limits_ligados + 1 });
    expect(bucket.llamadas).toEqual([]);

  });


  it("debe permitir registrar otra vez el mismo correo y el mismo google_sub", async () => {

    await servicio().eliminar(A.userId, { password: PASSWORD });

    const auth = new AuthService(new D1AuthRepository(db as any), jwtSecret);
    const registro = await auth.register({ email: A.email, nombre: "Nueva", password: PASSWORD });
    expect(registro.success).toBe(true);

    await new D1AuthRepository(db as any).createGoogleUser({
      id: "google-nuevo", email: "otro-correo@cuenta.d1.test", nombre: "G", googleSub: A.googleSub
    });
    expect(await cuenta(`SELECT COUNT(*) AS n FROM users WHERE google_sub = ?`, A.googleSub)).toBe(1);

  });


  it("debe rechazar con 401 ACCOUNT_DELETED el token de la cuenta borrada en todas las rutas protegidas", async () => {

    const t = await token(A.userId);
    const cabeceras = { Authorization: `Bearer ${t}` };
    const env = { DB: db as never, JWT_SECRET: jwtSecret, FOTOS: bucket };
    const criadero = A.criaderoIds[0];

    const antes = await app.request("/api/v1/criaderos", { headers: cabeceras }, env);
    expect(antes.status).toBe(200);

    const borrado = await app.request(
      "/api/v1/auth/account/delete",
      { method: "POST", headers: { ...cabeceras, "Content-Type": "application/json" }, body: JSON.stringify({ password: PASSWORD }) },
      env
    );
    expect(borrado.status).toBe(200);
    expect(await borrado.json()).toMatchObject({ success: true, data: { eliminada: true, fotosEliminadas: 2 } });

    const rutas: Array<[string, string]> = [
      ["GET", "/api/v1/criaderos"],
      ["GET", `/api/v1/criaderos/${criadero}/jaulas`],
      ["GET", `/api/v1/criaderos/${criadero}/aves`],
      ["GET", `/api/v1/criaderos/${criadero}/catalogos`],
      ["GET", `/api/v1/criaderos/${criadero}/finanzas/movimientos`],
      ["GET", `/api/v1/criaderos/${criadero}/dashboard`],
      ["GET", `/api/v1/criaderos/${criadero}/alertas`],
      ["POST", `/api/v1/criaderos/${criadero}/fotos/enlaces`],
      ["POST", "/api/v1/auth/account/delete"]
    ];

    for (const [metodo, ruta] of rutas) {
      const r = await app.request(ruta, { method: metodo, headers: cabeceras, ...(metodo === "POST" ? { body: "{}" } : {}) }, env);
      expect(r.status, `${metodo} ${ruta}`).toBe(401);
      expect((await r.json() as any).error, `${metodo} ${ruta}`).toBe("ACCOUNT_DELETED");
    }

    // Token de firma ajena: sigue siendo INVALID_TOKEN, nunca ACCOUNT_DELETED.
    const ajeno = await app.request("/api/v1/criaderos", { headers: { Authorization: `Bearer ${await token(A.userId, "otro-secreto")}` } }, env);
    expect(ajeno.status).toBe(401);
    expect((await ajeno.json() as any).error).toBe("INVALID_TOKEN");

    const vencido = await app.request("/api/v1/criaderos", { headers: { Authorization: `Bearer ${await token(A.userId, jwtSecret, Math.floor(Date.now() / 1000) - 60)}` } }, env);
    expect(vencido.status).toBe(401);
    expect((await vencido.json() as any).error).toBe("INVALID_TOKEN");

    // El token de B sigue valiendo.
    const deB = await app.request("/api/v1/criaderos", { headers: { Authorization: `Bearer ${await token(B.userId)}` } }, env);
    expect(deB.status).toBe(200);

  });

});

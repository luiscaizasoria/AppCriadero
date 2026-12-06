import { describe, it, expect, vi, afterEach } from "vitest";
import { jwtVerify } from "jose";
import { crearRecuperacion, JWT_SECRET_PRUEBA } from "./helpers/password-reset.setup";
import { PASSWORD_RESET_LIMITS } from "../src/auth/password-reset.service";
import type { UserInfo } from "../src/auth/auth.repository";


const UNIFORME = {
  success: true,
  data: { expiresIn: 600, resendAfterSeconds: 60 }
};

const NUEVA = "NuevaClave123";


function cambio(code = "123456", email = "ana@test.com", password = NUEVA){

  return { email, code, password };

}


afterEach(() => vi.restoreAllMocks());


describe("PasswordResetService solicitar codigo", () => {


  it.each<[string, Partial<UserInfo> | null, number]>([
    ["verificada con contraseña", {}, 1],
    ["solo Google", { password_hash: null, google_sub: "g-1", email_verified_via: "GOOGLE" }, 1],
    ["sin verificar", { email_verified_at: null, email_verified_via: null }, 1],
    ["inactiva", { active: 0 }, 0],
    ["dada de baja", { deleted_at: "2026-01-02 00:00:00" }, 0],
    ["inexistente", null, 0]
  ])("debe responder igual para una cuenta %s", async (_nombre, usuario, envios) => {

    const t = crearRecuperacion();

    if(usuario){
      t.agregarUsuario(usuario);
    }

    expect(await t.pedir()).toEqual(UNIFORME);
    expect(t.mailer.buzonRecuperacion).toHaveLength(envios);
    expect(t.codes.codes.size).toBe(envios);
    expect(t.mailer.buzon).toHaveLength(0);

  });


  it("debe guardar solo el hash del codigo y enviarlo con 10 minutos de vigencia", async () => {

    const t = crearRecuperacion();
    const user = t.agregarUsuario();

    await t.pedir();

    expect(t.mailer.buzonRecuperacion[0]).toEqual({
      to: "ana@test.com",
      nombre: "Ana",
      codigo: "123456",
      expiraEnMinutos: 10
    });
    const fila = t.codes.codes.get(user.id)!;
    expect(fila.codeHash).not.toContain("123456");
    expect(fila.expiresAt).toBe(t.reloj.ahora + 600_000);

  });


  it("debe responder antes de buscar al usuario y enviar el correo", async () => {

    const t = crearRecuperacion();
    t.agregarUsuario();
    let liberar: () => void = () => undefined;
    const buscar = t.users.findUserByEmail.bind(t.users);
    vi.spyOn(t.users, "findUserByEmail").mockImplementation(async (email) => {
      await new Promise<void>((resolve) => { liberar = resolve; });
      return buscar(email);
    });
    const tareas: Promise<void>[] = [];

    const result = await t.service.requestCode(
      { email: "ana@test.com" },
      {},
      (tarea) => { tareas.push(tarea); }
    );

    expect(result).toEqual(UNIFORME);
    expect(tareas).toHaveLength(1);
    expect(t.mailer.buzonRecuperacion).toHaveLength(0);

    liberar();
    await Promise.all(tareas);
    expect(t.mailer.buzonRecuperacion).toHaveLength(1);

  });


  it("debe normalizar el correo con mayusculas y espacios", async () => {

    const t = crearRecuperacion();
    t.agregarUsuario();

    await t.pedir("  ANA@Test.com ");

    expect(t.mailer.buzonRecuperacion[0].to).toBe("ana@test.com");

  });


  it.each([
    ["", "Email es requerido"],
    ["no-es-correo", "Formato de email inválido"]
  ])("debe rechazar el correo '%s'", async (email, mensaje) => {

    const t = crearRecuperacion();

    expect(await t.pedir(email)).toEqual({
      success: false,
      error: "VALIDATION_ERROR",
      message: mensaje
    });
    expect(t.limits.rows.size).toBe(0);

  });


  it("debe responder CONFIGURATION_ERROR sin mirar al usuario si no hay correo", async () => {

    const t = crearRecuperacion({ mailConfigured: false });
    t.agregarUsuario();
    const buscar = vi.spyOn(t.users, "findUserByEmail");

    const existente = await t.pedir();
    const inexistente = await t.pedir("nadie@test.com");

    expect(existente).toMatchObject({ success: false, error: "CONFIGURATION_ERROR" });
    expect(inexistente).toEqual(existente);
    expect(buscar).not.toHaveBeenCalled();

  });


  it("debe invalidar el codigo anterior al pedir otro", async () => {

    const t = crearRecuperacion();
    t.agregarUsuario();

    await t.pedir();
    t.reloj.ahora += 60_000;
    await t.pedir();

    expect(await t.service.resetPassword(cambio("123456")))
      .toMatchObject({ error: "INVALID_VERIFICATION_CODE" });
    expect(await t.service.resetPassword(cambio("234567")))
      .toMatchObject({ success: true });

  });


  it("debe no cambiar la respuesta si falla el correo y no registrar el codigo", async () => {

    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const t = crearRecuperacion();
    t.agregarUsuario();
    t.mailer.fallar = true;

    expect(await t.pedir()).toEqual(UNIFORME);
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain("123456");

  });


  it("debe no cambiar la respuesta si falla la base en segundo plano", async () => {

    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const t = crearRecuperacion();
    t.agregarUsuario();
    vi.spyOn(t.codes, "upsertCode").mockRejectedValue(new Error("D1 caida"));

    expect(await t.pedir()).toEqual(UNIFORME);

  });


});


describe("PasswordResetService limites", () => {


  it("debe tener exactamente los limites de la spec", () => {

    expect(PASSWORD_RESET_LIMITS).toEqual({
      reset_cooldown: { windowMs: 60_000, max: 1 },
      send_email: { windowMs: 3_600_000, max: 5 },
      reset_email_day: { windowMs: 86_400_000, max: 10 },
      send_ip: { windowMs: 3_600_000, max: 15 },
      reset_global: { windowMs: 86_400_000, max: 30 },
      send_global: { windowMs: 86_400_000, max: 80 },
      reset_verify_email: { windowMs: 600_000, max: 10 },
      reset_verify_ip: { windowMs: 3_600_000, max: 40 }
    });

  });


  it.each([
    ["existente", true],
    ["inexistente", false]
  ])("debe exigir 60 segundos entre envios con una cuenta %s", async (_nombre, existe) => {

    const t = crearRecuperacion();

    if(existe){
      t.agregarUsuario();
    }

    await t.pedir();
    t.reloj.ahora += 20_000;

    expect(await t.pedir()).toMatchObject({
      error: "RATE_LIMITED",
      retryAfterSeconds: 40
    });

    t.reloj.ahora += 40_000;
    expect(await t.pedir()).toEqual(UNIFORME);

  });


  it("debe limitar a 5 solicitudes por hora y correo", async () => {

    const t = crearRecuperacion();

    for(let i = 0; i < 5; i++){
      expect(await t.pedir()).toEqual(UNIFORME);
      t.reloj.ahora += 60_000;
    }

    expect(await t.pedir()).toMatchObject({ error: "RATE_LIMITED" });

  });


  it("debe compartir send_email con la verificacion de cuenta", async () => {

    const t = crearRecuperacion();
    const key = await t.keys.emailKey("ana@test.com");

    for(let i = 0; i < 5; i++){
      await t.limits.hit("send_email", key, t.reloj.ahora, 3_600_000);
    }

    expect(await t.pedir()).toMatchObject({ error: "RATE_LIMITED" });

  });


  it("debe limitar a 10 solicitudes en 24 horas por correo", async () => {

    const t = crearRecuperacion();

    for(let i = 0; i < 10; i++){
      expect(await t.pedir()).toEqual(UNIFORME);
      // Fuera de la ventana de una hora, dentro de la de un dia.
      t.reloj.ahora += 3_600_000;
    }

    expect(await t.pedir()).toMatchObject({ error: "RATE_LIMITED" });

    t.reloj.ahora += 86_400_000;
    expect(await t.pedir()).toEqual(UNIFORME);

  });


  it("debe limitar a 15 solicitudes por hora e IP", async () => {

    const t = crearRecuperacion();

    for(let i = 0; i < 15; i++){
      expect(await t.pedir(`n${i}@test.com`)).toEqual(UNIFORME);
    }

    expect(await t.pedir("otro@test.com")).toMatchObject({ error: "RATE_LIMITED" });
    expect(await t.pedir("otro2@test.com", "10.0.0.2")).toEqual(UNIFORME);

  });


  it.each([
    ["reset_global", 30],
    ["send_global", 80]
  ])("debe dejar de enviar con %s agotado sin cambiar la respuesta", async (bucket, max) => {

    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const t = crearRecuperacion();
    const user = t.agregarUsuario();
    t.limits.rows.set(`${bucket}|global`, { windowStart: t.reloj.ahora, count: max - 1 });

    expect(await t.pedir()).toEqual(UNIFORME);
    const anterior = t.codes.codes.get(user.id)!.codeHash;

    t.reloj.ahora += 60_000;
    expect(await t.pedir()).toEqual(UNIFORME);

    expect(t.mailer.buzonRecuperacion).toHaveLength(1);
    expect(t.codes.codes.get(user.id)!.codeHash).toBe(anterior);
    expect(log).toHaveBeenCalled();

  });


  it("debe no gastar el cupo global compartido con reset_global agotado ni con cuentas inexistentes", async () => {

    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const t = crearRecuperacion();

    await t.pedir("nadie@test.com");
    expect(t.limits.rows.has("reset_global|global")).toBe(false);
    expect(t.limits.rows.has("send_global|global")).toBe(false);

    t.agregarUsuario();
    t.limits.rows.set("reset_global|global", { windowStart: t.reloj.ahora, count: 30 });
    await t.pedir();
    expect(t.limits.rows.has("send_global|global")).toBe(false);

  });


  it("debe limitar a 10 intentos en 10 minutos por correo al cambiar", async () => {

    const t = crearRecuperacion();

    for(let i = 0; i < 10; i++){
      expect(await t.service.resetPassword(cambio(), { ip: `ip-${i}` }))
        .toMatchObject({ error: "INVALID_VERIFICATION_CODE" });
    }

    expect(await t.service.resetPassword(cambio(), { ip: "otra" }))
      .toMatchObject({ error: "RATE_LIMITED", retryAfterSeconds: 600 });

  });


  it("debe limitar a 40 intentos por hora e IP al cambiar", async () => {

    const t = crearRecuperacion();

    for(let i = 0; i < 40; i++){
      await t.service.resetPassword(cambio("123456", `n${i}@test.com`), { ip: "1.1.1.1" });
    }

    expect(await t.service.resetPassword(cambio("123456", "x@test.com"), { ip: "1.1.1.1" }))
      .toMatchObject({ error: "RATE_LIMITED" });

  });


  it("debe no purgar ventanas de limites en ninguno de los dos endpoints", async () => {

    const t = crearRecuperacion();
    t.agregarUsuario();
    const purga = vi.spyOn(t.limits, "purgeExpired");

    await t.pedir();
    await t.service.resetPassword(cambio());

    expect(purga).not.toHaveBeenCalled();

  });


});


describe("PasswordResetService cambiar contraseña", () => {


  it("debe cambiar la contraseña, devolver sesion como el login y no enviar mas correo", async () => {

    const t = crearRecuperacion();
    const user = t.agregarUsuario();
    await t.pedir();

    const result = await t.service.resetPassword(cambio("123456", " ANA@test.com "));

    expect(result).toMatchObject({
      success: true,
      data: {
        user: { id: user.id, email: "ana@test.com", nombre: "Ana" },
        expiresIn: 3600
      }
    });
    if(result.success){
      const { payload, protectedHeader } = await jwtVerify(
        result.data.accessToken,
        new TextEncoder().encode(JWT_SECRET_PRUEBA)
      );
      expect(protectedHeader.alg).toBe("HS256");
      expect(payload.sub).toBe(user.id);
      expect(payload.email).toBe("ana@test.com");
      expect(payload.exp! - payload.iat!).toBe(3600);
    }
    expect(user.password_hash).toBe(`hash:${NUEVA}`);
    expect(t.hashes).toEqual([NUEVA]);
    expect(t.codes.codes.size).toBe(0);
    expect(t.mailer.buzonRecuperacion).toHaveLength(1);

  });


  it("debe crear la contraseña de una cuenta solo Google y conservar google_sub", async () => {

    const t = crearRecuperacion();
    const user = t.agregarUsuario({
      password_hash: null,
      google_sub: "g-1",
      email_verified_via: "GOOGLE"
    });
    await t.pedir();

    expect(await t.service.resetPassword(cambio())).toMatchObject({ success: true });
    expect(user.password_hash).toBe(`hash:${NUEVA}`);
    expect(user.google_sub).toBe("g-1");
    expect(user.email_verified_via).toBe("CODE");

  });


  it("debe dejar verificada una cuenta sin verificar y borrar su codigo de verificacion", async () => {

    const t = crearRecuperacion();
    const user = t.agregarUsuario({ email_verified_at: null, email_verified_via: null });
    await t.verificationCodes.upsertCode({
      id: "v-1", userId: user.id, codeHash: "h", salt: "s",
      expiresAt: t.reloj.ahora + 600_000, sentAt: t.reloj.ahora
    });
    await t.pedir();

    await t.service.resetPassword(cambio());

    expect(user.email_verified_at).not.toBeNull();
    expect(user.email_verified_via).toBe("CODE");
    expect(t.verificationCodes.codes.size).toBe(0);

  });


  it("debe dejar verificada con la contrasena nueva una cuenta sin verificar que no tiene hash", async () => {

    const t = crearRecuperacion();
    const user = t.agregarUsuario({
      email_verified_at: null,
      email_verified_via: null,
      password_hash: null
    });
    await t.pedir();

    expect(await t.service.resetPassword(cambio())).toMatchObject({ success: true });

    expect(user.password_hash).toBe(`hash:${NUEVA}`);
    expect(user.email_verified_at).not.toBeNull();
    expect(user.email_verified_via).toBe("CODE");

  });


  it("debe pasar el marcador NULL a CODE conservando la fecha de verificacion", async () => {

    const t = crearRecuperacion();
    const user = t.agregarUsuario({
      email_verified_at: "2025-05-05 05:05:05",
      email_verified_via: null
    });
    await t.pedir();

    await t.service.resetPassword(cambio());

    expect(user.email_verified_via).toBe("CODE");
    expect(user.email_verified_at).toBe("2025-05-05 05:05:05");

  });


  it("debe dar el mismo error con codigo vencido, erroneo, agotado, reutilizado, correo inexistente o cuenta no apta", async () => {

    const t = crearRecuperacion();
    const user = t.agregarUsuario();
    const errores: unknown[] = [];

    // Erroneo
    await t.pedir();
    errores.push(await t.service.resetPassword(cambio("000000")));

    // Vencido
    t.reloj.ahora += 600_000;
    errores.push(await t.service.resetPassword(cambio("123456")));

    // Agotado: 5 fallos y despues el correcto
    await t.pedir();
    for(let i = 0; i < 5; i++){
      errores.push(await t.service.resetPassword(cambio("000000")));
    }
    t.reloj.ahora += 600_000;
    await t.pedir();
    for(let i = 0; i < 5; i++){
      await t.service.resetPassword(cambio("000000"));
    }
    errores.push(await t.service.resetPassword(cambio("345678")));
    expect(t.hashes).toHaveLength(0);

    // Reutilizado
    t.reloj.ahora += 600_000;
    await t.pedir();
    expect(await t.service.resetPassword(cambio("456789"))).toMatchObject({ success: true });
    errores.push(await t.service.resetPassword(cambio("456789")));

    // Inexistente e inactiva
    errores.push(await t.service.resetPassword(cambio("123456", "nadie@test.com")));
    user.active = 0;
    errores.push(await t.service.resetPassword(cambio()));

    for(const error of errores){
      expect(error).toEqual({
        success: false,
        error: "INVALID_VERIFICATION_CODE",
        message: "Código incorrecto o vencido. Revisa el código o solicita uno nuevo."
      });
    }

  });


  it("debe rechazar una cuenta desactivada despues de pedir el codigo sin ejecutar PBKDF2", async () => {

    const t = crearRecuperacion();
    const user = t.agregarUsuario();
    await t.pedir();
    user.deleted_at = "2026-01-02 00:00:00";

    expect(await t.service.resetPassword(cambio()))
      .toMatchObject({ error: "INVALID_VERIFICATION_CODE" });
    expect(t.hashes).toHaveLength(0);
    expect(user.password_hash).toBe("hash-anterior");

  });


  it("debe no ejecutar PBKDF2 con un codigo erroneo", async () => {

    const t = crearRecuperacion();
    t.agregarUsuario();
    await t.pedir();

    await t.service.resetPassword(cambio("000000"));

    expect(t.hashes).toHaveLength(0);

  });


  it("debe responder INVALID_VERIFICATION_CODE si el codigo cambia antes de guardar", async () => {

    const t = crearRecuperacion();
    const user = t.agregarUsuario();
    await t.pedir();
    vi.spyOn(t.codes, "completeReset").mockResolvedValue(false);

    expect(await t.service.resetPassword(cambio()))
      .toMatchObject({ error: "INVALID_VERIFICATION_CODE" });
    expect(user.password_hash).toBe("hash-anterior");

  });


  it("debe no usar el codigo en otro correo aunque la cuenta sea la misma", async () => {

    const t = crearRecuperacion();
    const user = t.agregarUsuario({ email_verified_at: null });
    await t.pedir();
    user.email = "victima@test.com";

    expect(await t.service.resetPassword(cambio("123456", "victima@test.com")))
      .toMatchObject({ error: "INVALID_VERIFICATION_CODE" });
    expect(t.hashes).toHaveLength(0);
    expect(user.password_hash).toBe("hash-anterior");

  });


  it("debe no cambiar nada si el correo cambia entre el intento y el guardado", async () => {

    const t = crearRecuperacion();
    const user = t.agregarUsuario({ email_verified_at: null });
    await t.pedir();
    const original = t.codes.completeReset.bind(t.codes);
    vi.spyOn(t.codes, "completeReset").mockImplementation(async (data) => {
      user.email = "victima@test.com";
      return original(data);
    });

    expect(await t.service.resetPassword(cambio()))
      .toMatchObject({ error: "INVALID_VERIFICATION_CODE" });
    expect(user.password_hash).toBe("hash-anterior");
    expect(user.email_verified_at).toBeNull();
    expect(t.codes.codes.size).toBe(1);

  });


  it.each<[string, Partial<UserInfo> | null]>([
    ["inexistente", null],
    ["inactiva", { active: 0 }],
    ["dada de baja", { deleted_at: "2026-01-02 00:00:00" }]
  ])("debe registrar un intento con un id ficticio para una cuenta %s", async (_nombre, usuario) => {

    const t = crearRecuperacion();
    const user = usuario ? t.agregarUsuario(usuario) : null;
    const intento = vi.spyOn(t.codes, "registerAttempt");

    expect(await t.service.resetPassword(cambio()))
      .toMatchObject({ error: "INVALID_VERIFICATION_CODE" });
    expect(intento).toHaveBeenCalledTimes(1);
    expect(intento.mock.calls[0][0]).not.toBe(user?.id);

  });


  it("debe no usar un codigo de verificacion de cuenta para cambiar la contraseña", async () => {

    const t = crearRecuperacion();
    t.agregarUsuario({ email_verified_at: null });
    await t.pedir();
    const fila = t.codes.codes.get("user-1")!;
    await t.verificationCodes.upsertCode({
      id: "v-1", userId: "user-1", codeHash: fila.codeHash, salt: fila.salt,
      expiresAt: fila.expiresAt, sentAt: t.reloj.ahora
    });
    t.codes.codes.clear();

    expect(await t.service.resetPassword(cambio()))
      .toMatchObject({ error: "INVALID_VERIFICATION_CODE" });

  });


  it.each([
    [{ email: "", code: "123456", password: NUEVA }, "Todos los campos son requeridos"],
    [{ email: "ana@test.com", code: "", password: NUEVA }, "Todos los campos son requeridos"],
    [{ email: "ana@test.com", code: "123456", password: "" }, "Todos los campos son requeridos"],
    [{ email: "ana@test.com", code: 123456, password: NUEVA }, "Todos los campos son requeridos"],
    [{ email: "ana@test.com", code: "12", password: NUEVA }, "El código debe tener 6 dígitos"],
    [{ email: "ana@test.com", code: "123456", password: "corta" }, "La contraseña debe tener al menos 8 caracteres"]
  ])("debe rechazar la peticion %j antes de consumir limites", async (request, mensaje) => {

    const t = crearRecuperacion();

    expect(await t.service.resetPassword(request as never)).toEqual({
      success: false,
      error: "VALIDATION_ERROR",
      message: mensaje
    });
    expect(t.limits.rows.size).toBe(0);

  });


  it("debe responder INTERNAL_ERROR sin registrar la contraseña ni el codigo", async () => {

    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const t = crearRecuperacion();
    t.agregarUsuario();
    await t.pedir();
    vi.spyOn(t.codes, "completeReset").mockRejectedValue(new Error("D1 caida"));

    expect(await t.service.resetPassword(cambio()))
      .toMatchObject({ error: "INTERNAL_ERROR" });
    const salida = JSON.stringify(log.mock.calls);
    expect(salida).not.toContain(NUEVA);
    expect(salida).not.toContain("123456");

  });


});


describe("PasswordResetService codigo de prueba", () => {


  function pedirPrueba(t: ReturnType<typeof crearRecuperacion>, email: string){

    return t.service.requestCode(
      { email },
      { bypass: "test-code" },
      (tarea) => { t.tareas.push(tarea); }
    );

  }


  it("debe devolver el codigo en linea a un correo de pruebas sin enviar ni gastar topes globales", async () => {

    const t = crearRecuperacion();
    t.agregarUsuario({ email: "ana@kikirikis.test" });

    const result = await pedirPrueba(t, "Ana@Kikirikis.test");

    expect(result).toEqual({
      success: true,
      data: { expiresIn: 600, resendAfterSeconds: 60, codigoPrueba: "123456" }
    });
    expect(t.tareas).toHaveLength(0);
    expect(t.mailer.buzonRecuperacion).toHaveLength(0);
    expect(t.limits.rows.has("reset_global|global")).toBe(false);
    expect(t.limits.rows.has("send_global|global")).toBe(false);

  });


  it.each([
    "ana@test.com",
    "ana@kikirikis.test.com",
    "ana@otrokikirikis.test",
    "ana@sub.kikirikis.test"
  ])("debe ignorar el bypass para %s", async (email) => {

    const t = crearRecuperacion();
    t.agregarUsuario({ email });

    const result = await pedirPrueba(t, email);
    await Promise.all(t.tareas);

    expect(result).toEqual(UNIFORME);
    expect(t.mailer.buzonRecuperacion).toHaveLength(1);
    expect(t.limits.rows.has("send_global|global")).toBe(true);

  });


  it("debe no devolver codigo para una cuenta de pruebas inexistente", async () => {

    const t = crearRecuperacion();

    expect(await pedirPrueba(t, "nadie@kikirikis.test")).toEqual(UNIFORME);
    expect(t.codes.codes.size).toBe(0);

  });


});

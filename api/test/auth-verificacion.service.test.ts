import { describe, it, expect, vi, afterEach } from "vitest";
import { AuthService } from "../src/auth/auth.service";
import { FakeAuthRepository } from "./helpers/fake-auth.repository";
import {
  FakeVerificationRepository,
  FakeRateLimitRepository
} from "./helpers/fake-verification.repository";
import { EnvioCorreoSimulado } from "../src/auth/correo/envio-correo-simulado";


const jwtSecret = "secret-test-key";

const registro = {
  email: "ana@test.com",
  nombre: "Ana",
  password: "Password123!"
};

/** Cuerpo de verificacion valido para el registro de prueba. */
function verificacion(extra: Record<string, string> = {}){
  return {
    email: registro.email,
    code: "123456",
    password: registro.password,
    ...extra
  };
}


function crear(enabled = true){

  const users = new FakeAuthRepository();
  const codes = new FakeVerificationRepository(users);
  const limits = new FakeRateLimitRepository();
  const mailer = new EnvioCorreoSimulado();
  const reloj = { ahora: 1_700_000_000_000 };

  const service = new AuthService(users, jwtSecret, {
    enabled,
    codes,
    limits,
    mailer,
    now: () => reloj.ahora,
    generateCode: () => "123456"
  });

  return { service, users, codes, limits, mailer, reloj };

}

/** Cuenta los calculos de PBKDF2 (hash y comprobacion de contrasena). */
function espiarPbkdf2(){
  return vi.spyOn(crypto.subtle, "deriveBits");
}


afterEach(() => {
  vi.restoreAllMocks();
});


describe("AuthService verificacion de cuenta", () => {


  it("debe registrar sin token y enviar el codigo con la bandera encendida", async () => {

    const { service, users, codes, mailer } = crear();

    const result = await service.register(registro);

    expect(result.success).toBe(true);

    if(result.success){
      expect(result.data).toMatchObject({
        verificationRequired: true,
        email: "ana@test.com",
        expiresIn: 600,
        resendAfterSeconds: 60
      });
      expect("accessToken" in result.data).toBe(false);
    }

    expect(users.users[0].email_verified_at).toBeNull();
    expect(codes.codes.size).toBe(1);
    expect(mailer.buzon).toHaveLength(1);
    expect(mailer.ultimo()?.codigo).toBe("123456");

    // El codigo nunca se guarda en claro.
    const fila = [...codes.codes.values()][0];
    expect(fila.codeHash).not.toContain("123456");

  });


  it("debe registrar con token y cuenta verificada con la bandera apagada", async () => {

    const { service, users, mailer } = crear(false);

    const result = await service.register(registro);

    expect(result.success).toBe(true);

    if(result.success){
      expect("accessToken" in result.data).toBe(true);
    }

    expect(users.users[0].email_verified_at).not.toBeNull();
    expect(users.users[0].password_hash).not.toBeNull();
    expect(mailer.buzon).toHaveLength(0);

  });


  it("debe registrar sin calcular PBKDF2 ni guardar hash con la bandera encendida", async () => {

    const { service, users } = crear();
    const pbkdf2 = espiarPbkdf2();

    const result = await service.register(registro);

    expect(result.success).toBe(true);
    expect(pbkdf2).not.toHaveBeenCalled();
    expect(users.users[0].password_hash).toBeNull();

  });


  it("debe limpiar un hash antiguo en un registro repetido sin calcular PBKDF2", async () => {

    const { service, users, reloj } = crear();

    await service.register(registro);
    users.users[0].password_hash = "pbkdf2_sha256$100000$antiguo$antiguo";
    reloj.ahora += 61_000;

    const pbkdf2 = espiarPbkdf2();
    const r = await service.register({ ...registro, nombre: "Ana Nueva" });

    expect(r.success).toBe(true);
    expect(pbkdf2).not.toHaveBeenCalled();
    expect(users.users).toHaveLength(1);
    expect(users.users[0].nombre).toBe("Ana Nueva");
    expect(users.users[0].password_hash).toBeNull();

  });


  it("debe calcular el hash al registrar con el modo verified (cuenta verificada)", async () => {

    const { service, users } = crear();

    const r = await service.register(registro, { bypass: "verified" });

    expect(r.success).toBe(true);
    expect(users.users[0].password_hash).not.toBeNull();

  });


  it("debe responder INVALID_CREDENTIALS sin calcular PBKDF2 al entrar sin verificar", async () => {

    const { service } = crear();

    await service.register(registro);

    const pbkdf2 = espiarPbkdf2();

    const mal = await service.login({ email: registro.email, password: "Incorrecta123" });
    const bien = await service.login({ email: registro.email, password: registro.password });

    expect(pbkdf2).not.toHaveBeenCalled();
    expect(mal).toMatchObject({
      success: false,
      error: "INVALID_CREDENTIALS",
      message: "Correo o contraseña incorrectos"
    });
    expect(bien).toEqual(mal);

  });


  it("debe verificar con el codigo y la contrasena, emitir token y permitir el login", async () => {

    const { service, users, codes } = crear();

    await service.register(registro);

    const result = await service.verifyEmail(verificacion());

    expect(result.success).toBe(true);
    if(result.success){
      expect(result.data.accessToken).toBeDefined();
    }

    expect(users.users[0].email_verified_at).not.toBeNull();
    expect(users.users[0].email_verified_via).toBe("CODE");
    expect(codes.codes.size).toBe(0);

    const login = await service.login({ email: registro.email, password: registro.password });
    expect(login.success).toBe(true);

  });


  it("debe guardar el nombre enviado al verificar y conservar el guardado si viene vacio", async () => {

    const { service, users } = crear();

    await service.register(registro);
    const conNombre = await service.verifyEmail(verificacion({ nombre: "  Ana Real  " }));

    expect(conNombre.success).toBe(true);
    if(conNombre.success){
      expect(conNombre.data.user.nombre).toBe("Ana Real");
    }
    expect(users.users[0].nombre).toBe("Ana Real");

    const otro = crear();
    await otro.service.register(registro);
    const vacio = await otro.service.verifyEmail(verificacion({ nombre: "   " }));

    expect(vacio.success).toBe(true);
    expect(otro.users.users[0].nombre).toBe("Ana");

  });


  it("debe dejar la contrasena del dueno del buzon cuando un tercero se registro antes con su correo", async () => {

    const { service, users, reloj } = crear();

    // El tercero se registra con el correo de otra persona.
    await service.register({ ...registro, nombre: "Tercero", password: "Tercero12345" });
    reloj.ahora += 61_000;

    // El dueno pide un codigo nuevo (reenvio) y verifica con su contrasena.
    const reenvio = await service.resendCode({ email: registro.email });
    expect(reenvio.success).toBe(true);

    const result = await service.verifyEmail(
      verificacion({ password: "ClaveDelDueno1", nombre: "Ana Real" })
    );

    expect(result.success).toBe(true);
    expect(users.users).toHaveLength(1);
    expect(users.users[0].nombre).toBe("Ana Real");

    const tercero = await service.login({ email: registro.email, password: "Tercero12345" });
    expect(tercero).toMatchObject({ success: false, error: "INVALID_CREDENTIALS" });

    const dueno = await service.login({ email: registro.email, password: "ClaveDelDueno1" });
    expect(dueno.success).toBe(true);

  });


  it("debe dejar la contrasena del dueno cuando el dueno tambien se registra despues del tercero", async () => {

    const { service, users, reloj } = crear();

    await service.register({ ...registro, nombre: "Tercero", password: "Tercero12345" });
    reloj.ahora += 61_000;
    await service.register({ ...registro, nombre: "Ana", password: "ClaveDelDueno1" });

    expect(users.users[0].password_hash).toBeNull();

    const result = await service.verifyEmail(verificacion({ password: "ClaveDelDueno1" }));
    expect(result.success).toBe(true);

    expect(await service.login({ email: registro.email, password: "Tercero12345" }))
      .toMatchObject({ success: false, error: "INVALID_CREDENTIALS" });
    expect((await service.login({ email: registro.email, password: "ClaveDelDueno1" })).success)
      .toBe(true);

  });


  it("debe calcular el hash una sola vez con el codigo correcto y ninguna con uno erroneo", async () => {

    const { service } = crear();

    await service.register(registro);

    const pbkdf2 = espiarPbkdf2();

    const mal = await service.verifyEmail(verificacion({ code: "000000" }));
    expect(mal).toMatchObject({ success: false, error: "INVALID_VERIFICATION_CODE" });
    expect(pbkdf2).not.toHaveBeenCalled();

    const bien = await service.verifyEmail(verificacion());
    expect(bien.success).toBe(true);
    expect(pbkdf2).toHaveBeenCalledTimes(1);

  });


  it("debe rechazar con 400 sin gastar intento ni limite si falta la contrasena, es corta o el codigo esta mal formado", async () => {

    const { service, codes, limits } = crear();

    await service.register(registro);

    const limitesAntes = JSON.stringify([...limits.rows.entries()]);
    const pbkdf2 = espiarPbkdf2();

    const sinPassword = await service.verifyEmail({ email: registro.email, code: "123456" } as never);
    expect(sinPassword).toMatchObject({
      success: false,
      error: "VALIDATION_ERROR",
      message: "Correo, código y contraseña son requeridos"
    });

    const corta = await service.verifyEmail(verificacion({ password: "corta12" }));
    expect(corta).toMatchObject({
      success: false,
      error: "VALIDATION_ERROR",
      message: "La contraseña debe tener al menos 8 caracteres"
    });

    const codigoMalo = await service.verifyEmail(verificacion({ code: "12ab" }));
    expect(codigoMalo).toMatchObject({ success: false, error: "VALIDATION_ERROR" });

    expect([...codes.codes.values()][0].attempts).toBe(0);
    expect(JSON.stringify([...limits.rows.entries()])).toBe(limitesAntes);
    expect(pbkdf2).not.toHaveBeenCalled();

  });


  it("debe invalidar el codigo al quinto intento fallido", async () => {

    const { service, users } = crear();

    await service.register(registro);

    const errores: string[] = [];

    for(let i = 0; i < 5; i++){
      const r = await service.verifyEmail(verificacion({ code: "000000" }));
      if(!r.success){
        errores.push(r.error);
      }
    }

    expect(errores).toEqual([
      "INVALID_VERIFICATION_CODE",
      "INVALID_VERIFICATION_CODE",
      "INVALID_VERIFICATION_CODE",
      "INVALID_VERIFICATION_CODE",
      "VERIFICATION_ATTEMPTS_EXCEEDED"
    ]);

    const correcto = await service.verifyEmail(verificacion());

    expect(correcto.success).toBe(false);
    expect(users.users[0].email_verified_at).toBeNull();

  });


  it("debe rechazar un codigo vencido", async () => {

    const { service, reloj } = crear();

    await service.register(registro);

    reloj.ahora += 10 * 60 * 1000 + 1;

    const result = await service.verifyEmail(verificacion());

    expect(result.success).toBe(false);
    if(!result.success){
      expect(result.error).toBe("INVALID_VERIFICATION_CODE");
    }

  });


  it("debe rechazar un codigo con formato distinto de 6 digitos", async () => {

    const { service } = crear();

    const result = await service.verifyEmail(verificacion({ code: "12ab" }));

    expect(result.success).toBe(false);
    if(!result.success){
      expect(result.error).toBe("VALIDATION_ERROR");
    }

  });


  it("debe dejar ganar a una sola de dos verificaciones en paralelo", async () => {

    const { service, users } = crear();

    await service.register(registro);

    const [a, b] = await Promise.all([
      service.verifyEmail(verificacion({ password: "ClaveUno12345" })),
      service.verifyEmail(verificacion({ password: "ClaveDos12345" }))
    ]);

    expect([a.success, b.success].filter(Boolean)).toHaveLength(1);

    const ganadora = a.success ? "ClaveUno12345" : "ClaveDos12345";
    const perdedora = a.success ? "ClaveDos12345" : "ClaveUno12345";

    expect((await service.login({ email: registro.email, password: ganadora })).success)
      .toBe(true);
    expect((await service.login({ email: registro.email, password: perdedora })).success)
      .toBe(false);
    expect(users.users[0].email_verified_at).not.toBeNull();

  });


  it("debe reemplazar el codigo al reenviar y reiniciar los intentos", async () => {

    const { service, reloj, mailer, codes } = crear();

    let n = 0;
    const secuencia = ["111111", "222222"];

    // Generador distinto por envio.
    (service as unknown as { verification: { generateCode: () => string } })
      .verification.generateCode = () => secuencia[n++];

    await service.register(registro);
    await service.verifyEmail(verificacion({ code: "000000" }));

    reloj.ahora += 61_000;

    const reenvio = await service.resendCode({ email: registro.email });

    expect(reenvio.success).toBe(true);
    expect(mailer.buzon).toHaveLength(2);
    expect([...codes.codes.values()][0].attempts).toBe(0);

    const viejo = await service.verifyEmail(verificacion({ code: "111111" }));
    expect(viejo.success).toBe(false);

    const nuevo = await service.verifyEmail(verificacion({ code: "222222" }));
    expect(nuevo.success).toBe(true);

  });


  it("debe no aceptar en el correo nuevo un codigo emitido para el anterior", async () => {

    const { service, users, codes } = crear();

    await service.register(registro);
    users.users[0].email = "victima@test.com";

    expect(codes.codes.size).toBe(1);
    expect(await service.verifyEmail(verificacion({ email: "victima@test.com" })))
      .toMatchObject({ error: "INVALID_VERIFICATION_CODE" });
    expect(users.users[0].email_verified_at).toBeNull();

  });


  it("debe no verificar si el correo cambia entre la comprobacion y el guardado", async () => {

    const { service, users, codes } = crear();

    await service.register(registro);
    const original = codes.completeVerification.bind(codes);
    codes.completeVerification = async (data) => {
      users.users[0].email = "victima@test.com";
      return original(data);
    };

    expect(await service.verifyEmail(verificacion()))
      .toMatchObject({ error: "INVALID_VERIFICATION_CODE" });
    expect(users.users[0].email_verified_at).toBeNull();
    expect(users.users[0].password_hash).toBeNull();

  });


  it("debe no emitir token si no se guarda la verificacion y la cuenta sigue sin verificar", async () => {

    const { service, users, codes } = crear();

    await service.register(registro);
    codes.completeVerification = async () => false;

    expect(await service.verifyEmail(verificacion()))
      .toMatchObject({ success: false, error: "INVALID_VERIFICATION_CODE" });
    expect(users.users[0].email_verified_at).toBeNull();

  });


  it("debe aplicar el cooldown de 60 s y responder igual con correo inexistente", async () => {

    const { service, reloj, mailer } = crear();

    await service.register(registro);

    const pronto = await service.resendCode({ email: registro.email });

    expect(pronto.success).toBe(false);
    if(!pronto.success){
      expect(pronto.error).toBe("RATE_LIMITED");
      expect(pronto.retryAfterSeconds).toBeGreaterThan(0);
    }

    const inexistente = await service.resendCode({ email: "nadie@test.com" });
    const inexistente2 = await service.resendCode({ email: "nadie@test.com" });

    expect(inexistente).toEqual({ success: true, data: { resendAfterSeconds: 60 } });
    expect(inexistente2.success).toBe(false);

    reloj.ahora += 61_000;

    const ok = await service.resendCode({ email: registro.email });
    expect(ok.success).toBe(true);
    expect(mailer.buzon).toHaveLength(2);

  });


  it("debe limitar a 5 envios por hora por correo y reiniciar al vencer la ventana", async () => {

    const { service, reloj, mailer } = crear();

    await service.register(registro);

    for(let i = 0; i < 4; i++){
      reloj.ahora += 61_000;
      const r = await service.resendCode({ email: registro.email });
      expect(r.success).toBe(true);
    }

    expect(mailer.buzon).toHaveLength(5);

    reloj.ahora += 61_000;
    const sexto = await service.resendCode({ email: registro.email });

    expect(sexto.success).toBe(false);
    if(!sexto.success){
      expect(sexto.error).toBe("RATE_LIMITED");
    }

    reloj.ahora += 3_600_000;
    const tras = await service.resendCode({ email: registro.email });
    expect(tras.success).toBe(true);

  });


  it("debe limitar a 5 registros por hora por IP", async () => {

    const { service } = crear();

    const resultados: string[] = [];

    for(let i = 0; i < 6; i++){
      const r = await service.register(
        { ...registro, email: `u${i}@test.com` },
        { ip: "10.0.0.1" }
      );
      resultados.push(r.success ? "ok" : r.error);
    }

    expect(resultados).toEqual(["ok", "ok", "ok", "ok", "ok", "RATE_LIMITED"]);

  });


  it("debe limitar a 80 envios por dia en total", async () => {

    const { service } = crear();

    let limitado = 0;

    for(let i = 0; i < 82; i++){
      const r = await service.register(
        { ...registro, email: `g${i}@test.com` },
        { ip: `10.0.${Math.floor(i / 4)}.${i % 4}` }
      );
      if(!r.success && r.error === "RATE_LIMITED"){
        limitado++;
      }
    }

    expect(limitado).toBe(2);

  });


  it("debe tratar el registro repetido de una cuenta sin verificar como reintento", async () => {

    const { service, users, reloj, mailer } = crear();

    await service.register(registro);

    reloj.ahora += 61_000;

    const r = await service.register({ ...registro, nombre: "Ana Nueva", password: "OtraClave123" });

    expect(r.success).toBe(true);
    expect(users.users).toHaveLength(1);
    expect(users.users[0].nombre).toBe("Ana Nueva");
    expect(mailer.buzon).toHaveLength(2);

  });


  it("debe conservar el 409 sin cambios si el correo ya esta verificado", async () => {

    const { service, users } = crear();

    await service.register(registro);
    await service.verifyEmail(verificacion());

    const antes = JSON.stringify(users.users);
    const r = await service.register({ ...registro, nombre: "Otro", password: "OtraClave123" });

    expect(r.success).toBe(false);
    if(!r.success){
      expect(r.error).toBe("EMAIL_ALREADY_REGISTERED");
    }
    expect(JSON.stringify(users.users)).toBe(antes);

  });


  it("debe devolver EMAIL_DELIVERY_FAILED y dejar la cuenta sin verificar si falla el proveedor", async () => {

    const { service, users, mailer } = crear();

    mailer.fallar = true;

    const r = await service.register(registro);

    expect(r.success).toBe(false);
    if(!r.success){
      expect(r.error).toBe("EMAIL_DELIVERY_FAILED");
    }

    expect(users.users[0].email_verified_at).toBeNull();

  });


  it("debe devolver CONFIGURATION_ERROR si el proveedor no esta configurado", async () => {

    const users = new FakeAuthRepository();

    const { EnvioCorreoNoConfigurado } = await import("../src/auth/correo/envio-correo-http");

    const service = new AuthService(users, jwtSecret, {
      enabled: true,
      codes: new FakeVerificationRepository(users),
      limits: new FakeRateLimitRepository(),
      mailer: new EnvioCorreoNoConfigurado()
    });

    const r = await service.register(registro);

    expect(r.success).toBe(false);
    if(!r.success){
      expect(r.error).toBe("CONFIGURATION_ERROR");
    }

  });


  it("debe devolver codigoPrueba y no enviar correo con el modo test-code", async () => {

    const { service, mailer } = crear();

    const r = await service.register(registro, { bypass: "test-code" });

    expect(r.success).toBe(true);
    if(r.success && "verificationRequired" in r.data){
      expect(r.data.codigoPrueba).toBe("123456");
    }

    expect(mailer.buzon).toHaveLength(0);

  });


  it("debe crear la cuenta verificada con token con el modo verified", async () => {

    const { service, users, mailer } = crear();

    const r = await service.register(registro, { bypass: "verified" });

    expect(r.success).toBe(true);
    if(r.success){
      expect("accessToken" in r.data).toBe(true);
    }

    expect(users.users[0].email_verified_at).not.toBeNull();
    expect(mailer.buzon).toHaveLength(0);

  });


  it("debe responder igual en verify y resend para un correo inexistente", async () => {

    const { service } = crear();

    const verify = await service.verifyEmail(verificacion({ email: "nadie@test.com" }));

    expect(verify.success).toBe(false);
    if(!verify.success){
      expect(verify.error).toBe("INVALID_VERIFICATION_CODE");
    }

    const resend = await service.resendCode({ email: "nadie@test.com" });

    expect(resend).toEqual({ success: true, data: { resendAfterSeconds: 60 } });

  });


});

import { PasswordResetService } from "../../src/auth/password-reset.service";
import { VerificationService } from "../../src/auth/verification.service";
import { EnvioCorreoSimulado } from "../../src/auth/correo/envio-correo-simulado";
import type { UserInfo } from "../../src/auth/auth.repository";
import { FakeAuthRepository } from "./fake-auth.repository";
import {
  FakeVerificationRepository,
  FakeRateLimitRepository
} from "./fake-verification.repository";
import { FakePasswordResetRepository } from "./fake-password-reset.repository";


export const JWT_SECRET_PRUEBA = "secret-test-key";


/** Servicio de recuperacion sobre repositorios falsos, con reloj y codigos controlados. */
export function crearRecuperacion(opciones: { mailConfigured?: boolean } = {}){

  const users = new FakeAuthRepository();
  const verificationCodes = new FakeVerificationRepository(users);
  const codes = new FakePasswordResetRepository(users, verificationCodes);
  const limits = new FakeRateLimitRepository();
  const mailer = new EnvioCorreoSimulado();
  const reloj = { ahora: 1_700_000_000_000 };
  const generados = ["123456", "234567", "345678", "456789"];
  const hashes: string[] = [];
  /** Tareas diferidas por forgot; esperarlas equivale a que termine waitUntil. */
  const tareas: Promise<void>[] = [];
  let emitidos = 0;

  const keys = new VerificationService(
    { enabled: false, codes: verificationCodes, limits, mailer },
    JWT_SECRET_PRUEBA
  );

  const service = new PasswordResetService(
    {
      users,
      codes,
      limits,
      keys,
      mailer,
      mailConfigured: opciones.mailConfigured ?? true,
      now: () => reloj.ahora,
      generateCode: () => generados[emitidos++ % generados.length],
      hashPassword: async (password) => {
        hashes.push(password);
        return `hash:${password}`;
      }
    },
    JWT_SECRET_PRUEBA
  );

  function agregarUsuario(extra: Partial<UserInfo> = {}){

    const user: UserInfo = {
      id: `user-${users.users.length + 1}`,
      email: "ana@test.com",
      nombre: "Ana",
      password_hash: "hash-anterior",
      active: 1,
      deleted_at: null,
      email_verified_at: "2026-01-01 00:00:00",
      email_verified_via: "CODE",
      google_sub: null,
      ...extra
    };

    users.users.push(user);

    return user;

  }

  async function pedir(email = "ana@test.com", ip = "10.0.0.1"){

    const result = await service.requestCode(
      { email },
      { ip },
      (tarea) => { tareas.push(tarea); }
    );

    await Promise.all(tareas);

    return result;

  }

  return {
    service, users, codes, verificationCodes, limits, mailer, reloj,
    keys, hashes, tareas, agregarUsuario, pedir
  };

}

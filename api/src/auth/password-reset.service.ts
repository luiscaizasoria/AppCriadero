/**
 * Recuperacion (o creacion) de contraseña con un codigo por correo.
 * Sin Hono ni D1 directo. El codigo y la contraseña nunca se registran.
 */

import { SignJWT } from 'jose';
import { v7 as uuidv7 } from 'uuid';
import {
  constantTimeCompare,
  generateNumericCode,
  generateSaltBase64,
  sha256Hex,
} from '../shared/crypto';
import { hashPassword, type AuthRepository, type UserInfo } from './auth.repository';
import {
  CODE_EXPIRES_IN_SECONDS,
  RESEND_AFTER_SECONDS,
  type AuthResponse,
  type ErrorResponse,
  type ForgotPasswordRequest,
  type ForgotPasswordResponse,
  type RequestContext,
  type ResetPasswordRequest,
} from './auth.types';
import { EnvioCorreoError, type EnvioCorreo } from './correo/envio-correo';
import type { PasswordResetRepository } from './password-reset.repository';
import type { RateLimitRepository } from './rate-limit.repository';
import { VERIFICATION_LIMITS, type VerificationService } from './verification.service';

/** Los buckets send_* son los mismos de la verificacion (cupo compartido). */
export const PASSWORD_RESET_LIMITS = {
  reset_cooldown: { windowMs: 60_000, max: 1 },
  send_email: VERIFICATION_LIMITS.send_email,
  reset_email_day: { windowMs: 86_400_000, max: 10 },
  send_ip: VERIFICATION_LIMITS.send_ip,
  reset_global: { windowMs: 86_400_000, max: 30 },
  send_global: VERIFICATION_LIMITS.send_global,
  reset_verify_email: { windowMs: 600_000, max: 10 },
  reset_verify_ip: { windowMs: 3_600_000, max: 40 },
} as const;

export type PasswordResetBucket = keyof typeof PASSWORD_RESET_LIMITS;

/** Unico dominio para el que el secreto de pruebas puede devolver el codigo. */
export const TEST_EMAIL_SUFFIX = '@kikirikis.test';

const JWT_EXPIRES_IN_SECONDS = 3600;
/** Id que ninguna cuenta puede tener (las cuentas usan UUID v7). */
const NO_USER_ID = '00000000-0000-0000-0000-000000000000';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const INVALID_CODE_ERROR: ErrorResponse = {
  success: false,
  error: 'INVALID_VERIFICATION_CODE',
  message: 'Código incorrecto o vencido. Revisa el código o solicita uno nuevo.',
};

function validationError(message: string): ErrorResponse {
  return { success: false, error: 'VALIDATION_ERROR', message };
}

/**
 * Entrega una tarea para que termine despues de responder (waitUntil). Si no hay
 * donde diferirla, devuelve la promesa para que se espere.
 */
export type ProgramarTarea = (tarea: Promise<void>) => void | Promise<void>;

export interface PasswordResetDeps {
  users: Pick<AuthRepository, 'findUserByEmail'>;
  codes: PasswordResetRepository;
  limits: RateLimitRepository;
  /** Claves de rate_limits identicas a las de la verificacion. */
  keys: Pick<VerificationService, 'emailKey' | 'ipKey'>;
  mailer: EnvioCorreo;
  /** false = no hay proveedor de correo: forgot responde CONFIGURATION_ERROR. */
  mailConfigured: boolean;
  /** Reloj inyectable (epoch ms). */
  now?: () => number;
  /** Generador de codigo inyectable (tests). */
  generateCode?: () => string;
  /** Hash de contraseña inyectable (tests). */
  hashPassword?: (password: string) => Promise<string>;
}

export class PasswordResetService {
  private readonly now: () => number;
  private readonly generateCode: () => string;
  private readonly hash: (password: string) => Promise<string>;

  constructor(
    private readonly deps: PasswordResetDeps,
    private readonly jwtSecret: string
  ) {
    this.now = deps.now ?? (() => Date.now());
    this.generateCode = deps.generateCode ?? generateNumericCode;
    this.hash = deps.hashPassword ?? hashPassword;
  }

  /**
   * POST /auth/password/forgot: la respuesta no depende de la cuenta. Solo el
   * bypass 'test-code' con un correo de pruebas procesa en linea y devuelve el codigo.
   */
  async requestCode(
    request: ForgotPasswordRequest,
    context: RequestContext,
    schedule: ProgramarTarea
  ): Promise<ForgotPasswordResponse | ErrorResponse> {
    const email = typeof request?.email === 'string' ? request.email.trim().toLowerCase() : '';

    if (!email) {
      return validationError('Email es requerido');
    }
    if (!EMAIL_REGEX.test(email)) {
      return validationError('Formato de email inválido');
    }
    if (!this.deps.mailConfigured) {
      return {
        success: false,
        error: 'CONFIGURATION_ERROR',
        message: 'El servicio de correo no está configurado',
      };
    }

    const data = {
      expiresIn: CODE_EXPIRES_IN_SECONDS,
      resendAfterSeconds: RESEND_AFTER_SECONDS,
    };

    try {
      const emailKey = await this.deps.keys.emailKey(email);
      const limited = await this.checkLimits([
        ['reset_cooldown', emailKey],
        ['send_ip', await this.deps.keys.ipKey(context.ip)],
        ['send_email', emailKey],
        ['reset_email_day', emailKey],
      ]);
      if (limited) {
        return limited;
      }

      const testCode =
        context.bypass === 'test-code' && email.endsWith(TEST_EMAIL_SUFFIX);

      if (testCode) {
        const codigoPrueba = await this.issueCode(email, true);
        return {
          success: true,
          data: { ...data, ...(codigoPrueba ? { codigoPrueba } : {}) },
        };
      }

      await schedule(this.issueCode(email, false).then(() => undefined));
      return { success: true, data };
    } catch (error) {
      console.error('Error al solicitar la recuperacion:', errorMessage(error));
      return {
        success: false,
        error: 'INTERNAL_ERROR',
        message: 'Error al solicitar el código',
      };
    }
  }

  /** POST /auth/password/reset */
  async resetPassword(
    request: ResetPasswordRequest,
    context: RequestContext = {}
  ): Promise<AuthResponse | ErrorResponse> {
    const email = typeof request?.email === 'string' ? request.email.trim().toLowerCase() : '';
    const code = typeof request?.code === 'string' ? request.code.trim() : '';
    const password = typeof request?.password === 'string' ? request.password : '';

    if (!email || !code || !password) {
      return validationError('Todos los campos son requeridos');
    }
    if (!/^\d{6}$/.test(code)) {
      return validationError('El código debe tener 6 dígitos');
    }
    if (password.length < 8) {
      return validationError('La contraseña debe tener al menos 8 caracteres');
    }

    try {
      const limited = await this.checkLimits([
        ['reset_verify_email', await this.deps.keys.emailKey(email)],
        ['reset_verify_ip', await this.deps.keys.ipKey(context.ip)],
      ]);
      if (limited) {
        return limited;
      }

      const found = await this.deps.users.findUserByEmail(email);
      const user = isEligible(found) ? found : null;

      // El intento se suma antes de comparar; agotado devuelve el mismo error.
      // Sin cuenta apta se consulta un id ficticio: mismos viajes a D1.
      const stored = await this.deps.codes.registerAttempt(
        user?.id ?? NO_USER_ID,
        this.now()
      );
      if (!user || !stored) {
        return INVALID_CODE_ERROR;
      }
      const candidate = await hashCode(stored.salt, email, code);
      if (!constantTimeCompare(candidate, stored.codeHash)) {
        return INVALID_CODE_ERROR;
      }

      // Unico PBKDF2, solo con el codigo correcto.
      const passwordHash = await this.hash(password);
      const changed = await this.deps.codes.completeReset({
        userId: user.id,
        email,
        codeHash: stored.codeHash,
        passwordHash,
      });
      if (!changed) {
        return INVALID_CODE_ERROR;
      }

      return {
        success: true,
        data: {
          user: { id: user.id, email: user.email, nombre: user.nombre },
          accessToken: await this.generateToken(user.id, user.email),
          expiresIn: JWT_EXPIRES_IN_SECONDS,
        },
      };
    } catch (error) {
      console.error('Error al cambiar la contraseña:', errorMessage(error));
      return {
        success: false,
        error: 'INTERNAL_ERROR',
        message: 'Error al cambiar la contraseña',
      };
    }
  }

  /**
   * Busca la cuenta, guarda un codigo nuevo y lo envia. Nunca rechaza: los fallos
   * y los topes globales solo se registran. Con testCode no envia correo ni
   * consume los topes globales y devuelve el codigo.
   */
  private async issueCode(
    email: string,
    testCode: boolean
  ): Promise<string | undefined> {
    try {
      const user = await this.deps.users.findUserByEmail(email);
      if (!isEligible(user)) {
        return undefined;
      }

      if (!testCode) {
        // Antes de guardar: con el tope agotado el codigo anterior sigue valiendo.
        const limited = await this.checkLimits([
          ['reset_global', 'global'],
          ['send_global', 'global'],
        ]);
        if (limited) {
          console.error('Recuperacion: tope global de envios agotado');
          return undefined;
        }
      }

      const codigo = this.generateCode();
      const salt = generateSaltBase64();
      const codeHash = await hashCode(salt, user.email, codigo);
      const now = this.now();

      await this.deps.codes.upsertCode({
        id: uuidv7(),
        userId: user.id,
        codeHash,
        salt,
        expiresAt: now + CODE_EXPIRES_IN_SECONDS * 1000,
        sentAt: now,
      });

      if (testCode) {
        return codigo;
      }

      await this.deps.mailer.enviarCodigoRecuperacion({
        to: user.email,
        nombre: user.nombre,
        codigo,
        expiraEnMinutos: CODE_EXPIRES_IN_SECONDS / 60,
      });
    } catch (error) {
      // Solo los errores de correo propios y los de D1, que no llevan datos del codigo.
      console.error('Fallo la emision del codigo de recuperacion:', errorMessage(error));
    }
    return undefined;
  }

  /** Suma un golpe por bucket y se detiene en el primero que supere su maximo. */
  private async checkLimits(
    checks: Array<[PasswordResetBucket, string]>
  ): Promise<ErrorResponse | null> {
    for (const [bucket, key] of checks) {
      const rule = PASSWORD_RESET_LIMITS[bucket];
      const now = this.now();
      const hit = await this.deps.limits.hit(bucket, key, now, rule.windowMs);

      if (hit.count > rule.max) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((hit.windowStart + rule.windowMs - now) / 1000)
        );
        return {
          success: false,
          error: 'RATE_LIMITED',
          message: `Demasiadas solicitudes. Intenta de nuevo en ${retryAfterSeconds} segundos.`,
          retryAfterSeconds,
        };
      }
    }
    return null;
  }

  /** Mismo token que el login (HS256, sub y email). */
  private async generateToken(userId: string, email: string): Promise<string> {
    return new SignJWT({ sub: userId, email })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime(`${JWT_EXPIRES_IN_SECONDS}s`)
      .sign(new TextEncoder().encode(this.jwtSecret));
  }
}

/** El hash queda ligado al correo: el codigo no vale si la cuenta cambia de correo. */
function hashCode(salt: string, email: string, code: string): Promise<string> {
  return sha256Hex(`${salt}${email}${code}`);
}

/** Cuentas a las que se puede enviar un codigo: existentes, activas y sin baja. */
function isEligible(user: UserInfo | null): user is UserInfo {
  return user !== null && user.deleted_at === null && user.active === 1;
}

function errorMessage(error: unknown): string {
  if (error instanceof EnvioCorreoError) {
    return `${error.name}: ${error.message}`;
  }
  return error instanceof Error ? error.message : 'error desconocido';
}

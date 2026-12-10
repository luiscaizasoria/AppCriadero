/**
 * Eliminar cuenta (spec auth-eliminar-cuenta). Sin Hono ni D1 directo.
 * Nunca se registran contrasenas, ID tokens ni correos.
 */

import { sha256Hex } from '../shared/crypto';
import { prefijoCriadero } from '../shared/fotos';
import { verifyPassword } from './auth.repository';
import { GoogleTokenError, verificarIdTokenGoogle } from './google-token';
import type { GoogleIdentity } from './google-token';
import type { GoogleDeps } from './auth.service';
import type {
  BucketCuenta,
  DeleteAccountRequest,
  DeleteAccountResponse,
  ErrorResponse,
} from './auth.types';
import type { AccountRepository, CuentaFila } from './account.repository';
import type { RateLimitRepository } from './rate-limit.repository';

export const DELETE_ACCOUNT_LIMIT = { windowMs: 600_000, max: 5 } as const;

/** Tope de llamadas (list + delete) a R2 por invocacion. */
export const MAX_LLAMADAS_R2 = 30;
const PAGINA_R2 = 1000;

const ERROR_INTERNO: ErrorResponse = {
  success: false,
  error: 'INTERNAL_ERROR',
  message: 'No se pudo completar. Vuelve a intentarlo.',
};

const CUENTA_INEXISTENTE: ErrorResponse = {
  success: false,
  error: 'UNAUTHORIZED',
  message: 'La cuenta ya no existe',
};

const SIN_CONTRASENA: ErrorResponse = {
  success: false,
  error: 'INVALID_CREDENTIALS',
  message: 'Esta cuenta no tiene contraseña. Confirma con Google.',
};

const CONTRASENA_INCORRECTA: ErrorResponse = {
  success: false,
  error: 'INVALID_CREDENTIALS',
  message: 'Contraseña incorrecta',
};

const GOOGLE_INVALIDO: ErrorResponse = {
  success: false,
  error: 'INVALID_GOOGLE_TOKEN',
  message: 'No fue posible confirmar con Google.',
};

export interface AccountDeps {
  accounts: AccountRepository;
  limits: RateLimitRepository;
  /** Sin binding: solo se puede borrar una cuenta sin filas en `fotos`. */
  bucket?: BucketCuenta;
  google: GoogleDeps;
  /** Reloj inyectable (epoch ms). */
  now?: () => number;
}

function validationError(message: string): ErrorResponse {
  return { success: false, error: 'VALIDATION_ERROR', message };
}

function esTexto(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.length > 0;
}

export class AccountService {
  private readonly now: () => number;

  constructor(private readonly deps: AccountDeps) {
    this.now = deps.now ?? (() => Date.now());
  }

  /** `userId` sale del JWT; el cuerpo solo lleva la credencial. */
  async eliminar(
    userId: string,
    request: DeleteAccountRequest
  ): Promise<DeleteAccountResponse | ErrorResponse> {
    const tienePassword = request?.password !== undefined;
    const tieneIdToken = request?.idToken !== undefined;

    if (tienePassword === tieneIdToken) {
      return validationError('Envía exactamente una credencial: password o idToken');
    }
    if (tienePassword && !esTexto(request.password)) {
      return validationError('password debe ser un texto no vacío');
    }
    if (tieneIdToken && (!esTexto(request.idToken) || request.idToken.trim().length === 0)) {
      return validationError('idToken debe ser un texto no vacío');
    }

    try {
      const limited = await this.checkLimit(userId);
      if (limited) {
        return limited;
      }

      const usuario = await this.deps.accounts.findUser(userId);
      if (!usuario) {
        return CUENTA_INEXISTENTE;
      }

      const rechazo = tienePassword
        ? await this.verificarPassword(usuario, request.password as string)
        : await this.verificarGoogle(usuario, (request.idToken as string).trim());
      if (rechazo) {
        return rechazo;
      }

      const criaderoIds = await this.deps.accounts.listCriaderoIds(userId);

      // R2 primero: si falla, D1 queda intacto y el reintento continua.
      const fotos = await this.vaciarR2(userId, criaderoIds);
      if ('error' in fotos) {
        return fotos.error;
      }

      await this.deps.accounts.deleteAccountData(
        userId,
        await sha256Hex(`email:${usuario.email}`)
      );

      return {
        success: true,
        data: { eliminada: true, criaderoIds, fotosEliminadas: fotos.eliminadas },
      };
    } catch (error) {
      // Solo el tipo: el mensaje podria incluir datos de la cuenta.
      console.error(
        'Error al eliminar la cuenta:',
        error instanceof Error ? error.name : 'desconocido'
      );
      return ERROR_INTERNO;
    }
  }

  private async checkLimit(userId: string): Promise<ErrorResponse | null> {
    const rule = DELETE_ACCOUNT_LIMIT;
    const now = this.now();
    const hit = await this.deps.limits.hit('delete_account', userId, now, rule.windowMs);

    if (hit.count <= rule.max) {
      return null;
    }

    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((hit.windowStart + rule.windowMs - now) / 1000)
    );
    return {
      success: false,
      error: 'RATE_LIMITED',
      message: `Demasiados intentos. Intenta de nuevo en ${retryAfterSeconds} segundos.`,
      retryAfterSeconds,
    };
  }

  private async verificarPassword(
    usuario: CuentaFila,
    password: string
  ): Promise<ErrorResponse | null> {
    if (!usuario.password_hash) {
      return SIN_CONTRASENA;
    }
    return (await verifyPassword(password, usuario.password_hash))
      ? null
      : CONTRASENA_INCORRECTA;
  }

  private async verificarGoogle(
    usuario: CuentaFila,
    idToken: string
  ): Promise<ErrorResponse | null> {
    const { clientIds, jwks, now } = this.deps.google;
    if (clientIds.length === 0) {
      return {
        success: false,
        error: 'GOOGLE_NOT_CONFIGURED',
        message: 'El acceso con Google no está configurado.',
      };
    }
    if (!usuario.google_sub) {
      return GOOGLE_INVALIDO;
    }

    let identity: GoogleIdentity;
    try {
      identity = await verificarIdTokenGoogle(idToken, { clientIds, jwks, now });
    } catch (error) {
      if (error instanceof GoogleTokenError && error.kind === 'UNAVAILABLE') {
        return {
          success: false,
          error: 'GOOGLE_UNAVAILABLE',
          message: 'No fue posible validar con Google. Intenta de nuevo.',
        };
      }
      return GOOGLE_INVALIDO;
    }

    return identity.sub === usuario.google_sub ? null : GOOGLE_INVALIDO;
  }

  /**
   * Lista y borra por paginas los objetos de cada criadero. Lanza si R2 falla
   * (el llamador responde INTERNAL_ERROR sin tocar D1).
   */
  private async vaciarR2(
    userId: string,
    criaderoIds: string[]
  ): Promise<{ eliminadas: number } | { error: ErrorResponse }> {
    const bucket = this.deps.bucket;

    if (!bucket) {
      // Sin binding nunca pudo subirse nada; con filas en `fotos` no se puede continuar.
      if ((await this.deps.accounts.countFotos(userId)) > 0) {
        return {
          error: {
            success: false,
            error: 'CONFIGURATION_ERROR',
            message: 'El almacenamiento de fotos no está configurado',
          },
        };
      }
      return { eliminadas: 0 };
    }

    let llamadas = 0;
    let eliminadas = 0;
    const gastar = () => {
      if (llamadas >= MAX_LLAMADAS_R2) {
        throw new Error('Presupuesto de llamadas a R2 agotado');
      }
      llamadas++;
    };

    for (const criaderoId of criaderoIds) {
      let cursor: string | undefined;
      for (;;) {
        gastar();
        const pagina = await bucket.list({
          prefix: prefijoCriadero(criaderoId),
          limit: PAGINA_R2,
          ...(cursor ? { cursor } : {}),
        });

        if (pagina.objects.length > 0) {
          gastar();
          await bucket.delete(pagina.objects.map((objeto) => objeto.key));
          eliminadas += pagina.objects.length;
        }

        if (!pagina.truncated || !pagina.cursor) {
          break;
        }
        cursor = pagina.cursor;
      }
    }

    return { eliminadas };
  }
}

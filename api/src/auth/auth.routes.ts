/**
 * Rutas para el módulo de Autenticación
 */

import { Hono } from 'hono';
import type { Context } from 'hono';
import type { D1Database } from '@cloudflare/workers-types';
import type { JWTVerifyGetKey } from 'jose';
import { createAccountService, createAuthService, createPasswordResetService } from './auth.factory';
import { jwtMiddleware, type AuthVariables } from './auth.middleware';
import type { AccountService } from './account.service';
import type { PasswordResetService, ProgramarTarea } from './password-reset.service';
import type {
  BucketCuenta,
  DeleteAccountRequest,
  RegisterRequest,
  LoginRequest,
  VerifyRequest,
  ResendRequest,
  GoogleLoginRequest,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  RequestContext,
  ErrorResponse,
  VerificationBypass,
} from './auth.types';
import { secretsMatch } from '../shared/crypto';
import { isJwtSecretValid, jwtSecretErrorBody } from './jwt-secret';

type Env = {
  DB: D1Database;
  JWT_SECRET: string;
  /** Solo "true" activa la verificación por código; ausente = apagada. */
  EMAIL_VERIFICATION_REQUIRED?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  /** "simulado" | "gmail-smtp"; ausente o desconocido = comportamiento por defecto. */
  EMAIL_PROVIDER?: string;
  SMTP_USER?: string;
  SMTP_PASSWORD?: string;
  EMAIL_FROM_NAME?: string;
  /** Solo en el Worker de pruebas. Si no está definido, las cabeceras de omisión se ignoran. */
  VERIFICATION_BYPASS_SECRET?: string;
  /** IDs de cliente OAuth de Google admitidos como `aud`, separados por comas. */
  GOOGLE_CLIENT_IDS?: string;
  /** Binding de R2 (solo en algunos entornos). */
  FOTOS?: BucketCuenta;
};

type AuthContext = Context<{ Bindings: Env }>;

export const BYPASS_HEADER = 'X-Verification-Bypass';
export const TEST_CODE_HEADER = 'X-Verification-Test-Code';

const authRouter = new Hono<{ Bindings: Env }>();

type ErrorStatus = 400 | 401 | 403 | 409 | 429 | 500 | 502 | 503;

function statusFor(error: string): ErrorStatus {
  switch (error) {
    case 'VALIDATION_ERROR':
    case 'INVALID_VERIFICATION_CODE':
      return 400;
    case 'UNAUTHORIZED':
    case 'INVALID_CREDENTIALS':
    case 'INVALID_GOOGLE_TOKEN':
    case 'GOOGLE_EMAIL_NOT_VERIFIED':
      return 401;
    case 'USER_INACTIVE':
    case 'GOOGLE_REQUIRES_EMAIL_VERIFICATION':
      return 403;
    case 'EMAIL_ALREADY_REGISTERED':
    case 'GOOGLE_ACCOUNT_CONFLICT':
      return 409;
    case 'GOOGLE_NOT_CONFIGURED':
    case 'GOOGLE_UNAVAILABLE':
      return 503;
    case 'RATE_LIMITED':
    case 'VERIFICATION_ATTEMPTS_EXCEEDED':
      return 429;
    case 'EMAIL_DELIVERY_FAILED':
      return 502;
    default:
      return 500;
  }
}

/** Con VERIFICATION_BYPASS_SECRET ausente o vacío no existe ningún bypass. */
function resolveBypass(c: AuthContext): VerificationBypass | undefined {
  const secret = c.env.VERIFICATION_BYPASS_SECRET;
  if (!secret) {
    return undefined;
  }
  if (secretsMatch(secret, c.req.header(BYPASS_HEADER))) {
    return 'verified';
  }
  if (secretsMatch(secret, c.req.header(TEST_CODE_HEADER))) {
    return 'test-code';
  }
  return undefined;
}

function requestContext(c: AuthContext): RequestContext {
  return {
    ip: c.req.header('CF-Connecting-IP') ?? undefined,
    bypass: resolveBypass(c),
  };
}

function respondError(c: AuthContext, result: ErrorResponse) {
  const status = statusFor(result.error);
  if (result.error === 'RATE_LIMITED' && result.retryAfterSeconds) {
    c.header('Retry-After', String(result.retryAfterSeconds));
  }
  return c.json(result, status);
}

function mailOptions(c: AuthContext) {
  return {
    emailVerificationRequired: c.env.EMAIL_VERIFICATION_REQUIRED,
    resendApiKey: c.env.RESEND_API_KEY,
    emailFrom: c.env.EMAIL_FROM,
    emailProvider: c.env.EMAIL_PROVIDER,
    smtpUser: c.env.SMTP_USER,
    smtpPassword: c.env.SMTP_PASSWORD,
    emailFromName: c.env.EMAIL_FROM_NAME,
  };
}

function buildService(c: AuthContext) {
  return createAuthService(c.env.DB, c.env.JWT_SECRET, mailOptions(c));
}

function missingSecret(c: AuthContext) {
  return c.json(jwtSecretErrorBody(), 500);
}

function internalError(c: AuthContext, label: string, error: unknown) {
  console.error(`Error en endpoint ${label}:`, error);
  return c.json(
    {
      success: false,
      error: 'INTERNAL_ERROR',
      message: 'Error interno del servidor',
    },
    500
  );
}

// POST /api/v1/auth/register
authRouter.post('/register', async (c) => {
  if (!isJwtSecretValid(c.env.JWT_SECRET)) {
    return missingSecret(c);
  }

  const service = buildService(c);

  try {
    const body = await c.req.json<RegisterRequest>();
    const result = await service.register(body, requestContext(c));

    return result.success ? c.json(result, 201) : respondError(c, result);
  } catch (error) {
    return internalError(c, 'POST /auth/register', error);
  }
});

// POST /api/v1/auth/login
authRouter.post('/login', async (c) => {
  if (!isJwtSecretValid(c.env.JWT_SECRET)) {
    return missingSecret(c);
  }

  const service = buildService(c);

  try {
    const body = await c.req.json<LoginRequest>();
    const result = await service.login(body);

    return result.success ? c.json(result, 200) : respondError(c, result);
  } catch (error) {
    return internalError(c, 'POST /auth/login', error);
  }
});

// POST /api/v1/auth/verification/verify
authRouter.post('/verification/verify', async (c) => {
  if (!isJwtSecretValid(c.env.JWT_SECRET)) {
    return missingSecret(c);
  }

  const service = buildService(c);

  try {
    const body = await c.req.json<VerifyRequest>();
    const result = await service.verifyEmail(body, requestContext(c));

    return result.success ? c.json(result, 200) : respondError(c, result);
  } catch (error) {
    return internalError(c, 'POST /auth/verification/verify', error);
  }
});

// POST /api/v1/auth/verification/resend
authRouter.post('/verification/resend', async (c) => {
  if (!isJwtSecretValid(c.env.JWT_SECRET)) {
    return missingSecret(c);
  }

  const service = buildService(c);

  try {
    const body = await c.req.json<ResendRequest>();
    const result = await service.resendCode(body, requestContext(c));

    return result.success ? c.json(result, 200) : respondError(c, result);
  } catch (error) {
    return internalError(c, 'POST /auth/verification/resend', error);
  }
});

// POST /api/v1/auth/google
function googleHandler(googleJwks?: JWTVerifyGetKey) {
  return async (c: AuthContext) => {
    if (!isJwtSecretValid(c.env.JWT_SECRET)) {
      return missingSecret(c);
    }

    const service = createAuthService(c.env.DB, c.env.JWT_SECRET, {
      ...mailOptions(c),
      googleClientIds: c.env.GOOGLE_CLIENT_IDS,
      googleJwks,
    });

    try {
      let body: GoogleLoginRequest;
      try {
        body = await c.req.json<GoogleLoginRequest>();
      } catch {
        // Cuerpo ausente o no JSON: el servicio responde VALIDATION_ERROR.
        body = {} as GoogleLoginRequest;
      }
      const { result, created } = await service.loginWithGoogle(body);

      return result.success
        ? c.json(result, created ? 201 : 200)
        : respondError(c, result);
    } catch (error) {
      return internalError(c, 'POST /auth/google', error);
    }
  };
}

authRouter.post('/google', googleHandler());

type PasswordResetBuilder = (c: AuthContext) => PasswordResetService;

const buildPasswordReset: PasswordResetBuilder = (c) =>
  createPasswordResetService(c.env.DB, c.env.JWT_SECRET, mailOptions(c));

/** La cabecera de omision 'verified' no tiene efecto en la recuperacion. */
function passwordResetContext(c: AuthContext): RequestContext {
  const testCode = secretsMatch(
    c.env.VERIFICATION_BYPASS_SECRET,
    c.req.header(TEST_CODE_HEADER)
  );
  return {
    ip: c.req.header('CF-Connecting-IP') ?? undefined,
    bypass: testCode ? 'test-code' : undefined,
  };
}

/** En el Worker difiere con waitUntil; sin ExecutionContext la tarea se espera. */
function taskScheduler(c: AuthContext): ProgramarTarea {
  return (tarea) => {
    let executionCtx: AuthContext['executionCtx'];
    try {
      // Hono lanza al leer executionCtx si la peticion no lo tiene.
      executionCtx = c.executionCtx;
    } catch {
      return tarea;
    }
    executionCtx.waitUntil(tarea);
  };
}

/**
 * Cuerpo ausente o no JSON = objeto vacio (el servicio responde VALIDATION_ERROR).
 * No se registra el error de lectura: podria incluir la contraseña.
 */
async function readBody<T>(c: AuthContext): Promise<T> {
  try {
    return (await c.req.json()) as T;
  } catch {
    return {} as T;
  }
}

// POST /api/v1/auth/password/forgot
function forgotHandler(build: PasswordResetBuilder) {
  return async (c: AuthContext) => {
    if (!isJwtSecretValid(c.env.JWT_SECRET)) {
      return missingSecret(c);
    }

    try {
      const body = await readBody<ForgotPasswordRequest>(c);
      const result = await build(c).requestCode(
        body,
        passwordResetContext(c),
        taskScheduler(c)
      );

      return result.success ? c.json(result, 200) : respondError(c, result);
    } catch (error) {
      return internalError(c, 'POST /auth/password/forgot', error);
    }
  };
}

// POST /api/v1/auth/password/reset
function resetHandler(build: PasswordResetBuilder) {
  return async (c: AuthContext) => {
    if (!isJwtSecretValid(c.env.JWT_SECRET)) {
      return missingSecret(c);
    }

    try {
      const body = await readBody<ResetPasswordRequest>(c);
      const result = await build(c).resetPassword(body, passwordResetContext(c));

      return result.success ? c.json(result, 200) : respondError(c, result);
    } catch (error) {
      return internalError(c, 'POST /auth/password/reset', error);
    }
  };
}

authRouter.post('/password/forgot', forgotHandler(buildPasswordReset));
authRouter.post('/password/reset', resetHandler(buildPasswordReset));

type AccountContext = Context<{ Bindings: Env; Variables: AuthVariables }>;

type AccountBuilder = (c: AccountContext) => AccountService;

/** Credencial incorrecta = 403 (un 401 haria que la app cerrara la sesion sin borrar nada). */
function accountStatus(error: string): ErrorStatus {
  return error === 'INVALID_CREDENTIALS' || error === 'INVALID_GOOGLE_TOKEN'
    ? 403
    : statusFor(error);
}

function buildAccount(googleJwks?: JWTVerifyGetKey): AccountBuilder {
  return (c) =>
    createAccountService(c.env.DB, {
      googleClientIds: c.env.GOOGLE_CLIENT_IDS,
      googleJwks,
      bucket: c.env.FOTOS,
    });
}

/** POST /api/v1/auth/account/delete (con JWT; el userId sale solo del token). */
function createAccountRouter(build: AccountBuilder) {
  const router = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

  router.post('/account/delete', jwtMiddleware, async (c) => {
    if (!isJwtSecretValid(c.env.JWT_SECRET)) {
      return c.json(jwtSecretErrorBody(), 500);
    }

    try {
      let body: DeleteAccountRequest;
      try {
        const leido: unknown = await c.req.json();
        body =
          typeof leido === 'object' && leido !== null && !Array.isArray(leido)
            ? (leido as DeleteAccountRequest)
            : {};
      } catch {
        // Cuerpo ausente o no JSON: el servicio responde VALIDATION_ERROR.
        body = {};
      }

      // Solo se toman las dos credenciales: un userId en el cuerpo se ignora.
      const result = await build(c).eliminar(c.get('user').id, {
        password: body.password,
        idToken: body.idToken,
      });

      if (result.success) {
        return c.json(result, 200);
      }
      if (result.error === 'RATE_LIMITED' && result.retryAfterSeconds) {
        c.header('Retry-After', String(result.retryAfterSeconds));
      }
      return c.json(result, accountStatus(result.error));
    } catch (error) {
      console.error('Error en endpoint POST /auth/account/delete:', error instanceof Error ? error.name : 'desconocido');
      return c.json(
        { success: false, error: 'INTERNAL_ERROR', message: 'Error interno del servidor' },
        500
      );
    }
  });

  return router;
}

authRouter.route('/', createAccountRouter(buildAccount()));

/** Router con JWKS de Google y servicios de recuperacion y de cuenta inyectables (tests). */
export function createAuthRouter(
  options: {
    googleJwks?: JWTVerifyGetKey;
    passwordReset?: PasswordResetBuilder;
    account?: AccountBuilder;
  } = {}
) {
  const router = new Hono<{ Bindings: Env }>();
  router.post('/google', googleHandler(options.googleJwks));
  router.route('/', createAccountRouter(options.account ?? buildAccount(options.googleJwks)));
  if (options.passwordReset) {
    router.post('/password/forgot', forgotHandler(options.passwordReset));
    router.post('/password/reset', resetHandler(options.passwordReset));
  }
  router.route('/', authRouter);
  return router;
}

export default authRouter;

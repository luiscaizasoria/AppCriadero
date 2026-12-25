/**
 * Validación única del secreto con el que se firman y verifican los JWT (HS256).
 * Un secreto ausente o corto debilita todas las sesiones, por eso se rechaza
 * antes de firmar o verificar. Nunca se imprime el valor ni su longitud.
 */

/** Longitud mínima (en caracteres) de JWT_SECRET. */
export const JWT_SECRET_MIN_LENGTH = 32;

export const JWT_SECRET_ERROR_MESSAGE =
  'JWT_SECRET no configurado o demasiado corto (mínimo 32 caracteres)';

export function isJwtSecretValid(secret: unknown): secret is string {
  return typeof secret === 'string' && secret.length >= JWT_SECRET_MIN_LENGTH;
}

/** Cuerpo de la respuesta 500 CONFIGURATION_ERROR. */
export function jwtSecretErrorBody() {
  return {
    success: false as const,
    error: 'CONFIGURATION_ERROR' as const,
    message: JWT_SECRET_ERROR_MESSAGE,
  };
}

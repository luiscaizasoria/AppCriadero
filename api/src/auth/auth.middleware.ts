/**
 * Middleware para autenticación JWT
 */

import { jwtVerify } from 'jose';
import type { Context, Next } from 'hono';
import type { D1Database } from '@cloudflare/workers-types';
import type { Variables } from 'hono/types';

export interface AuthUser {
  id: string;
  email: string;
}

export type AuthVariables = {
  user: AuthUser;
};

/** Solo existencia: no mira active ni deleted_at. */
async function usuarioExiste(db: D1Database, userId: string): Promise<boolean> {
  const fila = await db
    .prepare('SELECT 1 AS existe FROM users WHERE id = ?')
    .bind(userId)
    .first<{ existe: number }>();

  return fila !== null && fila !== undefined;
}

export async function jwtMiddleware(c: Context<{ Bindings: { DB: D1Database; JWT_SECRET: string }, Variables: AuthVariables }>, next: Next) {
  const authHeader = c.req.header('Authorization');

  if (!authHeader) {
    return c.json(
      {
        success: false,
        error: 'UNAUTHORIZED',
        message: 'Token requerido',
      },
      401
    );
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return c.json(
      {
        success: false,
        error: 'INVALID_TOKEN',
        message: 'Token inválido',
      },
      401
    );
  }

  const token = parts[1];
  const jwtSecret = c.env.JWT_SECRET;

  if (!jwtSecret) {
    return c.json(
      {
        success: false,
        error: 'CONFIGURATION_ERROR',
        message: 'JWT_SECRET no configurado',
      },
      500
    );
  }

  try {
    const secret = new TextEncoder().encode(jwtSecret);
    const { payload } = await jwtVerify(token, secret);

    if (!payload.sub || !payload.email) {
      return c.json(
        {
          success: false,
          error: 'INVALID_TOKEN',
          message: 'Token inválido',
        },
        401
      );
    }

    const user: AuthUser = {
      id: payload.sub as string,
      email: payload.email as string,
    };

    // Un token de una cuenta eliminada deja de valer en todas las rutas
    // protegidas. Sin binding DB (pruebas HTTP sin base) no hay nada que leer.
    if (c.env.DB) {
      let existe: boolean;
      try {
        existe = await usuarioExiste(c.env.DB, user.id);
      } catch {
        return c.json(
          {
            success: false,
            error: 'INTERNAL_ERROR',
            message: 'Error interno del servidor',
          },
          500
        );
      }
      if (!existe) {
        return c.json(
          {
            success: false,
            error: 'ACCOUNT_DELETED',
            message: 'La cuenta ya no existe.',
          },
          401
        );
      }
    }

    c.set('user', user);
    await next();
  } catch (error) {
    return c.json(
      {
        success: false,
        error: 'INVALID_TOKEN',
        message: 'Token inválido',
      },
      401
    );
  }
}

/**
 * Rutas para el mÃ³dulo de Criaderos
 */

import { Hono } from 'hono';
import type { D1Database } from '@cloudflare/workers-types';
import { createCriaderoDependencies } from './criaderos.factory';
import type { CreateCriaderoRequest } from './criaderos.types';
import { jwtMiddleware, type AuthUser, type AuthVariables } from '../auth/auth.middleware';

type Env = {
  DB: D1Database;
  JWT_SECRET: string;
};

const criaderosRouter = new Hono<{ Bindings: Env, Variables: AuthVariables }>();

// Aplicar middleware JWT a todas las rutas de criaderos
criaderosRouter.use('*', jwtMiddleware);

// GET /api/v1/criaderos
criaderosRouter.get('/', async (c) => {
  const db = c.env.DB;
  const { service } = createCriaderoDependencies(db);
  const user = c.get('user') as AuthUser;

  try {
    const result = await service.listCriaderos(user.id);

    return c.json(result, 200);
  } catch (error) {
    console.error('Error en endpoint GET /criaderos:', error);
    return c.json(
      {
        success: false,
        error: 'INTERNAL_ERROR',
        message: 'Error interno del servidor',
      },
      500
    );
  }
});

// GET /api/v1/criaderos/:criaderoId
criaderosRouter.get('/:criaderoId', async (c) => {
  const { service } = createCriaderoDependencies(c.env.DB);
  const user = c.get('user') as AuthUser;

  try {
    const result = await service.getCriadero(user.id, c.req.param('criaderoId'));

    return c.json(result, result.success ? 200 : 403);
  } catch (error) {
    console.error('Error en endpoint GET /criaderos/:criaderoId:', error);
    return c.json(
      {
        success: false,
        error: 'INTERNAL_ERROR',
        message: 'Error interno del servidor',
      },
      500
    );
  }
});

// POST /api/v1/criaderos
criaderosRouter.post('/', async (c) => {
  const db = c.env.DB;
  const { service, repository } = createCriaderoDependencies(db);
  const user = c.get('user') as AuthUser;

  try {
    const body = await c.req.json<CreateCriaderoRequest>();

    const result = await service.createCriadero(user.id, body);

    if (result.success) {
      return c.json(result, 201);
    } else {
      if (result.error === 'VALIDATION_ERROR') {
        return c.json(result, 400);
      }
      if (result.error === 'USER_NOT_FOUND') {
        return c.json(result, 404);
      }
      return c.json(result, 500);
    }
  } catch (error) {
    console.error('Error en endpoint POST /criaderos:', error);
    return c.json(
      {
        success: false,
        error: 'INTERNAL_ERROR',
        message: 'Error interno del servidor',
      },
      500
    );
  }
});

export default criaderosRouter;

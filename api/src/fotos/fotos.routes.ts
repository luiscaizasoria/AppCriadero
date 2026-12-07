/**
 * Rutas del modulo de Fotos: /api/v1/criaderos/:criaderoId/fotos
 *   PUT  /:fotoId?aveId=&evolucionId=&fotoAnterior=   (cuerpo JPEG)
 *   POST /enlaces  { claves: [...] }
 */

import { Hono } from 'hono';
import { jwtMiddleware, type AuthUser, type AuthVariables } from '../auth/auth.middleware';
import { createFotoDependencies, type FotoDependencies } from './fotos.factory';
import { errorFotoGrande } from './fotos.service';
import type { FotosEnv, ResultadoFotos } from './fotos.types';

type Env = FotosEnv & {
  DB: D1Database;
  JWT_SECRET: string;
};

type DependenciesFactory = (env: Env) => FotoDependencies;

function statusDeError(error: string): 400 | 404 | 409 | 429 | 500 | 503 {
  if (error === 'VALIDATION_ERROR') return 400;
  if (error === 'AVE_NO_ENCONTRADA') return 404;
  if (error === 'FOTO_CUOTA_CRIADERO') return 409;
  if (error === 'FOTO_LIMITE_HORA') return 429;
  if (error === 'FOTO_ALMACEN_LLENO' || error === 'FOTO_LIMITE_MENSUAL') return 503;
  return 500;
}

/** Lee el cuerpo sin pasar del maximo; null si lo supera. */
async function leerCuerpo(request: Request, maximo: number): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array(0);

  // Con un tamano declarado valido se lee de una vez: recorrer los trozos y
  // copiarlos cuesta CPU. Los bytes reales se vuelven a contar.
  const declarado = Number(request.headers.get('Content-Length'));

  if (declarado > 0 && declarado <= maximo) {
    const completo = new Uint8Array(await request.arrayBuffer());
    return completo.byteLength > maximo ? null : completo;
  }

  const lector = request.body.getReader();
  const trozos: Uint8Array[] = [];
  let total = 0;

  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;

    total += value.byteLength;

    if (total > maximo) {
      await lector.cancel();
      return null;
    }

    trozos.push(value);
  }

  const bytes = new Uint8Array(total);
  let posicion = 0;

  for (const trozo of trozos) {
    bytes.set(trozo, posicion);
    posicion += trozo.byteLength;
  }

  return bytes;
}

/** Permite inyectar dependencias falsas en las pruebas. */
export function createFotosRouter(buildDependencies: DependenciesFactory = createFotoDependencies) {

  const router = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

  router.use('*', jwtMiddleware);

  // Propiedad del criadero antes de cualquier consulta o cambio.
  router.use('*', async (c, next) => {
    const user = c.get('user') as AuthUser;
    const { userOwnsCriadero } = buildDependencies(c.env);
    const criaderoId = c.req.param('criaderoId') ?? '';

    if (!(await userOwnsCriadero(user.id, criaderoId))) {
      return c.json(
        {
          success: false,
          error: 'FORBIDDEN',
          message: 'No tiene permisos sobre este criadero',
        },
        403
      );
    }

    await next();
  });

  router.onError((error, c) => {
    // Solo el tipo: el mensaje podria incluir claves o URLs.
    console.error('Error en endpoint de fotos:', error.name);
    return c.json(
      {
        success: false,
        error: 'INTERNAL_ERROR',
        message: 'Error interno del servidor',
      },
      500
    );
  });

  function responder(c: any, resultado: ResultadoFotos<unknown>) {
    if (resultado.success) return c.json(resultado, 200);

    if (resultado.retryAfterSeconds) {
      c.header('Retry-After', String(resultado.retryAfterSeconds));
    }

    return c.json(resultado, statusDeError(resultado.error));
  }

  router.post('/enlaces', async (c) => {
    const { service } = buildDependencies(c.env);
    let body: unknown;

    try {
      body = await c.req.json();
    } catch {
      return c.json({ success: false, error: 'VALIDATION_ERROR', message: 'Cuerpo JSON inválido' }, 400);
    }

    return responder(c, await service.enlaces(c.req.param('criaderoId')!, body));
  });

  router.put('/:fotoId', async (c) => {
    const { service } = buildDependencies(c.env);

    // Rechazo por cabecera antes de leer; despues se cuentan los bytes reales.
    if (Number(c.req.header('Content-Length') ?? 0) > service.maxBytes) {
      return responder(c, errorFotoGrande(service.maxBytes));
    }

    const bytes = await leerCuerpo(c.req.raw, service.maxBytes);

    if (!bytes) return responder(c, errorFotoGrande(service.maxBytes));

    return responder(
      c,
      await service.subir({
        userId: (c.get('user') as AuthUser).id,
        criaderoId: c.req.param('criaderoId')!,
        fotoId: c.req.param('fotoId'),
        aveId: c.req.query('aveId') ?? '',
        evolucionIds: c.req.queries('evolucionId') ?? [],
        fotoAnterior: c.req.query('fotoAnterior') ?? '',
        contentType: c.req.header('Content-Type') ?? '',
        bytes,
      })
    );
  });

  return router;

}

export default createFotosRouter();

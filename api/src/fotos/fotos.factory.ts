import { D1RateLimitRepository } from '../auth/rate-limit.repository';
import { D1CriaderoRepository } from '../criaderos/criaderos.repository';
import { D1FotoRepository } from './fotos.repository';
import { FotoService } from './fotos.service';
import type { FotosConfig, FotosEnv } from './fotos.types';


export interface FotoDependencies {
  service: FotoService;
  userOwnsCriadero(userId: string, criaderoId: string): Promise<boolean>;
}


/** Entero no negativo en texto; si falta o no es valido, el valor por defecto. */
function numero(valor: string | undefined, porDefecto: number, minimo = 0, maximo = Number.MAX_SAFE_INTEGER): number {
  const texto = typeof valor === 'string' ? valor.trim() : '';
  if (!/^\d+$/.test(texto)) return porDefecto;

  const n = Number(texto);
  return n >= minimo && n <= maximo ? n : porDefecto;
}


export function leerFotosConfig(env: FotosEnv): FotosConfig {

  return {
    maxBytes: numero(env.FOTOS_MAX_BYTES, 1_048_576),
    cuotaCriaderoBytes: numero(env.FOTOS_CUOTA_CRIADERO_BYTES, 104_857_600),
    subidasPorHora: numero(env.FOTOS_SUBIDAS_POR_HORA, 60),
    subidasPorHoraCriaderoNuevo: numero(env.FOTOS_SUBIDAS_POR_HORA_CRIADERO_NUEVO, 120),
    almacenGlobalBytes: numero(env.FOTOS_ALMACEN_GLOBAL_BYTES, 10_000_000_000),
    frenoPorcentaje: numero(env.FOTOS_FRENO_PORCENTAJE, 80, 0, 100),
    subidasPorMes: numero(env.FOTOS_SUBIDAS_POR_MES, 900_000),
    enlacesPorTanda: numero(env.FOTOS_ENLACES_POR_TANDA, 20),
    // SigV4 admite de 1 segundo a 7 dias.
    enlaceSegundos: numero(env.FOTOS_ENLACE_SEGUNDOS, 600, 1, 604_800),
    bucketName: env.R2_BUCKET_NAME,
    accountId: env.R2_ACCOUNT_ID,
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY
  };

}


export function createFotoDependencies(env: FotosEnv & { DB: D1Database }): FotoDependencies {

  const service = new FotoService(
    new D1FotoRepository(env.DB),
    new D1RateLimitRepository(env.DB),
    env.FOTOS,
    leerFotosConfig(env)
  );

  const criaderos = new D1CriaderoRepository(env.DB);


  return {
    service,
    userOwnsCriadero: (userId, criaderoId) =>
      criaderos.userOwnsCriadero(userId, criaderoId)
  };

}

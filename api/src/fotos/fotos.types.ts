/**
 * Contratos del modulo de Fotos (documents/specs/fotos-r2.md).
 */

export type FotosEnv = {
  FOTOS?: R2Bucket;
  FOTOS_MAX_BYTES?: string;
  FOTOS_CUOTA_CRIADERO_BYTES?: string;
  FOTOS_SUBIDAS_POR_HORA?: string;
  FOTOS_SUBIDAS_POR_HORA_CRIADERO_NUEVO?: string;
  FOTOS_ALMACEN_GLOBAL_BYTES?: string;
  FOTOS_FRENO_PORCENTAJE?: string;
  FOTOS_SUBIDAS_POR_MES?: string;
  FOTOS_ENLACES_POR_TANDA?: string;
  FOTOS_ENLACE_SEGUNDOS?: string;
  R2_BUCKET_NAME?: string;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
};

export interface FotosConfig {
  maxBytes: number;
  cuotaCriaderoBytes: number;
  subidasPorHora: number;
  /** Tope por hora si el criadero de la subida tiene menos de 24 h. */
  subidasPorHoraCriaderoNuevo: number;
  almacenGlobalBytes: number;
  frenoPorcentaje: number;
  subidasPorMes: number;
  enlacesPorTanda: number;
  enlaceSegundos: number;
  /** Solo para firmar enlaces de lectura. */
  bucketName?: string;
  accountId?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
}

/** Lo que se usa del binding de R2 (R2Bucket lo cumple). */
export interface BucketFotos {
  put(
    key: string,
    value: Uint8Array,
    options?: { httpMetadata?: { contentType?: string } }
  ): Promise<unknown>;
  delete(key: string): Promise<void>;
}

export interface SubirFotoInput {
  userId: string;
  criaderoId: string;
  fotoId: string;
  aveId: string;
  evolucionIds: string[];
  fotoAnterior: string;
  contentType: string;
  bytes: Uint8Array;
}

export interface FotoSubida {
  fotoKey: string;
  vinculada: boolean;
}

export interface EnlaceFoto {
  clave: string;
  url: string;
  /** ISO 8601 UTC. */
  caducaEn: string;
}

export interface ErrorFotos {
  success: false;
  error: string;
  message: string;
  retryAfterSeconds?: number;
}

export type ResultadoFotos<T> = { success: true; data: T } | ErrorFotos;

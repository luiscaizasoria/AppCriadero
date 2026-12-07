/**
 * Service de Fotos: validacion del JPEG, topes, reserva, subida a R2,
 * vinculacion, borrado de la foto anterior y enlaces firmados de lectura.
 * No importa Hono ni D1. No registra claves, URLs ni credenciales.
 */

import type { RateLimitRepository } from '../auth/rate-limit.repository';
import { claveFoto, fotoPropia, prefijoFotos } from '../shared/fotos';
import { firmarEnlacesLectura } from './fotos.firma';
import { esJpeg } from './fotos.jpeg';
import type { FotoRepository, VincularInput } from './fotos.repository';
import type {
  BucketFotos,
  EnlaceFoto,
  ErrorFotos,
  FotoSubida,
  FotosConfig,
  ResultadoFotos,
  SubirFotoInput,
} from './fotos.types';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HORA_MS = 3_600_000;
const BUCKET_LIMITE_HORA = 'fotos_subida';
const CRIADERO_NUEVO_MS = 24 * HORA_MS;
/** Formato de CURRENT_TIMESTAMP en D1 (UTC, sin zona). */
const FECHA_D1 = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/;

function fallo(error: string, message: string): ErrorFotos {
  return { success: false, error, message };
}

function validacion(message: string): ErrorFotos {
  return fallo('VALIDATION_ERROR', message);
}

function megas(bytes: number): string {
  return `${Math.round((bytes / 1_048_576) * 10) / 10} MB`;
}

export function errorFotoGrande(maxBytes: number): ErrorFotos {
  return validacion(`La foto supera el tamaño máximo permitido (${megas(maxBytes)}).`);
}

function sinConfiguracion(): ErrorFotos {
  return fallo('CONFIGURATION_ERROR', 'El servicio de fotos no está configurado');
}

function subida(fotoKey: string, vinculada: boolean): ResultadoFotos<FotoSubida> {
  return { success: true, data: { fotoKey, vinculada } };
}

/** El id ya esta registrado en otro criadero: no se revela nada de el. */
function idNoValido(): ErrorFotos {
  return validacion('El identificador de la foto no es válido');
}

/** El mismo fotoId debe llevar los mismos bytes: si no, la reserva no cubre el tope. */
function otroContenido() {
  return validacion('El identificador de la foto ya se usó con otro contenido');
}

export class FotoService {
  constructor(
    private repository: FotoRepository,
    private limits: RateLimitRepository,
    private bucket: BucketFotos | undefined,
    private config: FotosConfig,
    private now: () => number = () => Date.now()
  ) {}

  get maxBytes(): number {
    return this.config.maxBytes;
  }

  async subir(input: SubirFotoInput): Promise<ResultadoFotos<FotoSubida>> {
    const bucket = this.bucket;
    if (!bucket) return sinConfiguracion();

    const { criaderoId, bytes } = input;

    if (!UUID_V7.test(input.fotoId)) return validacion('El identificador de la foto no es válido');

    if (input.contentType.split(';')[0].trim().toLowerCase() !== 'image/jpeg') {
      return validacion('La foto debe enviarse como image/jpeg');
    }

    if (bytes.length === 0) return validacion('La foto está vacía');
    if (bytes.length > this.config.maxBytes) return errorFotoGrande(this.config.maxBytes);
    if (!esJpeg(bytes)) return validacion('El archivo no es una imagen JPEG válida');
    if (!input.aveId) return validacion('El parámetro aveId es obligatorio');

    const fotoId = input.fotoId.toLowerCase();
    const clave = claveFoto(criaderoId, fotoId);

    const existente = await this.repository.buscarPorId(fotoId);

    if (existente && existente.criaderoId !== criaderoId) return idNoValido();

    const ave = await this.repository.obtenerAve(criaderoId, input.aveId);
    if (!ave) return fallo('AVE_NO_ENCONTRADA', 'AVE_NO_ENCONTRADA');

    const evolucionIds = [...new Set(input.evolucionIds.filter(Boolean))];
    const evoluciones = evolucionIds.length
      ? await this.repository.obtenerEvoluciones(criaderoId, input.aveId, evolucionIds)
      : [];

    if (evoluciones.length !== evolucionIds.length) {
      return validacion('La evolución indicada no pertenece a esta ave');
    }

    const anterior = fotoPropia(criaderoId, input.fotoAnterior);
    const vinculacion: VincularInput = {
      criaderoId,
      fotoId,
      clave,
      aveId: input.aveId,
      evolucionIds,
      fotoAnterior: anterior,
    };

    // Repeticion de una foto confirmada: ni put, ni contadores, ni tope por hora.
    if (existente?.subidaAt) return this.vincularConfirmada(bucket, vinculacion);

    const sigueAnterior = [ave, ...evoluciones].some(
      (fila) => fotoPropia(criaderoId, fila.foto) === anterior
    );

    if (!sigueAnterior) {
      // Gano una foto mas nueva: no se guarda nada.
      if (await this.repository.claveEnUso(clave)) return subida(clave, true);
      if (existente) await this.borrarSiNadieLaUsa(bucket, criaderoId, clave);
      return subida(clave, false);
    }

    const limiteHora = await this.comprobarLimiteHora(input.userId, criaderoId);
    if (limiteHora) return limiteHora;

    let reservaNueva = false;

    if (existente) {
      if (existente.sizeBytes !== bytes.length) return otroContenido();
    } else {
      const mes = new Date(this.now()).toISOString().slice(0, 7);
      const topeGlobalBytes = Math.floor(
        (this.config.almacenGlobalBytes * this.config.frenoPorcentaje) / 100
      );

      reservaNueva = await this.repository.reservar({
        id: fotoId,
        criaderoId,
        clave,
        contentType: 'image/jpeg',
        sizeBytes: bytes.length,
        mes,
        cuotaCriaderoBytes: this.config.cuotaCriaderoBytes,
        topeGlobalBytes,
        subidasPorMes: this.config.subidasPorMes,
      });

      if (!reservaNueva) {
        // Otra peticion con el mismo id se adelanto, o no cabe en un tope.
        const otra = await this.repository.buscarPorId(fotoId);
        if (!otra) return this.topeSuperado(criaderoId, mes, bytes.length, topeGlobalBytes);

        if (otra.criaderoId !== criaderoId) return idNoValido();
        if (otra.subidaAt) return this.vincularConfirmada(bucket, vinculacion);
        if (otra.sizeBytes !== bytes.length) return otroContenido();
      }
    }

    try {
      await bucket.put(clave, bytes, { httpMetadata: { contentType: 'image/jpeg' } });
    } catch {
      console.error('No se pudo guardar una foto en R2');
      // Una reserva previa puede tener ya su objeto: se conserva para el reintento.
      if (reservaNueva) await this.repository.liberarReserva(criaderoId, fotoId);
      return fallo('INTERNAL_ERROR', 'No fue posible guardar la foto. Intenta de nuevo.');
    }

    const resultado = await this.repository.confirmarYVincular(vinculacion);

    if (resultado.vinculadas === 0) {
      // Carrera: otra peticion con la misma clave pudo vincularla.
      if (await this.repository.claveEnUso(clave)) return subida(clave, true);

      await this.borrarSiNadieLaUsa(bucket, criaderoId, clave);

      return resultado.filaPresente
        ? subida(clave, false)
        : fallo('INTERNAL_ERROR', 'No fue posible guardar la foto. Intenta de nuevo.');
    }

    await this.borrarAnterior(bucket, vinculacion);

    return subida(clave, true);
  }

  async enlaces(criaderoId: string, body: unknown): Promise<ResultadoFotos<{ enlaces: EnlaceFoto[] }>> {
    const { accountId, accessKeyId, secretAccessKey, bucketName } = this.config;

    if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) return sinConfiguracion();

    const claves = typeof body === 'object' && body !== null ? (body as { claves?: unknown }).claves : undefined;

    if (!Array.isArray(claves) || claves.some((clave) => typeof clave !== 'string')) {
      return validacion('El campo claves debe ser una lista de textos');
    }

    if (claves.length > this.config.enlacesPorTanda) {
      return validacion(`Se pueden pedir como máximo ${this.config.enlacesPorTanda} enlaces por petición`);
    }

    const propias = [...new Set(claves as string[])].filter((clave) =>
      clave.startsWith(prefijoFotos(criaderoId))
    );

    if (propias.length === 0) return { success: true, data: { enlaces: [] } };

    const confirmadas = new Set(await this.repository.clavesConfirmadas(criaderoId, propias));
    const validas = propias.filter((clave) => confirmadas.has(clave));
    const ahora = this.now();

    const urls = await firmarEnlacesLectura({
      accountId,
      accessKeyId,
      secretAccessKey,
      bucket: bucketName,
      claves: validas,
      expiraSegundos: this.config.enlaceSegundos,
      ahora,
    });

    // La validez cuenta desde el segundo de la firma.
    const caducaEn = new Date(
      Math.floor(ahora / 1000) * 1000 + this.config.enlaceSegundos * 1000
    ).toISOString();

    return {
      success: true,
      data: { enlaces: validas.map((clave, i) => ({ clave, url: urls[i], caducaEn })) },
    };
  }

  /**
   * Asocia una foto ya confirmada a las filas que sigan en fotoAnterior. Solo si
   * algo la usa: sin referencias su objeto pudo borrarse (borrarSiNadieLaUsa) y
   * no se vincula una clave sin objeto.
   */
  private async vincularConfirmada(
    bucket: BucketFotos,
    vinculacion: VincularInput
  ): Promise<ResultadoFotos<FotoSubida>> {
    const { clave } = vinculacion;
    if (!(await this.repository.claveEnUso(clave))) return subida(clave, false);

    const { vinculadas } = await this.repository.confirmarYVincular(vinculacion);
    if (vinculadas > 0) await this.borrarAnterior(bucket, vinculacion);

    return subida(clave, true);
  }

  private async borrarAnterior(bucket: BucketFotos, vinculacion: VincularInput): Promise<void> {
    const { criaderoId, clave, fotoAnterior } = vinculacion;

    if (fotoAnterior && fotoAnterior !== clave) {
      await this.borrarSiNadieLaUsa(bucket, criaderoId, fotoAnterior);
    }
  }

  /** Tope mayor solo con menos de 24 h; si la fecha no se puede leer, el normal. */
  private async topePorHora(criaderoId: string, ahora: number): Promise<number> {
    let creado: string | null = null;

    try {
      creado = await this.repository.obtenerFechaCreacionCriadero(criaderoId);
    } catch {
      console.error('No se pudo leer la fecha del criadero; se usa el tope normal de fotos');
    }

    const partes = FECHA_D1.exec(creado ?? '');
    // Una fecha ilegible da NaN y la comparacion es falsa.
    const creadoMs = partes ? Date.parse(`${partes[1]}T${partes[2]}Z`) : NaN;

    return ahora - creadoMs < CRIADERO_NUEVO_MS
      ? this.config.subidasPorHoraCriaderoNuevo
      : this.config.subidasPorHora;
  }

  /** El contador es por usuario; el tope depende del criadero de la subida. */
  private async comprobarLimiteHora(userId: string, criaderoId: string): Promise<ErrorFotos | null> {
    const ahora = this.now();
    const tope = await this.topePorHora(criaderoId, ahora);
    const golpe = await this.limits.hit(BUCKET_LIMITE_HORA, userId, ahora, HORA_MS);

    if (golpe.count <= tope) return null;

    const retryAfterSeconds = Math.max(1, Math.ceil((golpe.windowStart + HORA_MS - ahora) / 1000));

    return {
      success: false,
      error: 'FOTO_LIMITE_HORA',
      message: `Solo se permiten ${tope} fotos por hora. Espera un poco para subir la siguiente tanda.`,
      retryAfterSeconds,
    };
  }

  private async topeSuperado(
    criaderoId: string,
    mes: string,
    sizeBytes: number,
    topeGlobalBytes: number
  ): Promise<ErrorFotos> {
    const uso = await this.repository.obtenerUso(criaderoId, mes);

    if (uso.criaderoBytes + sizeBytes > this.config.cuotaCriaderoBytes) {
      return fallo(
        'FOTO_CUOTA_CRIADERO',
        `El criadero alcanzó su espacio máximo para fotos (${megas(this.config.cuotaCriaderoBytes)}).`
      );
    }

    if (uso.globalBytes + sizeBytes > topeGlobalBytes) {
      return fallo(
        'FOTO_ALMACEN_LLENO',
        'El almacenamiento de fotos del servicio está lleno. Por ahora no se pueden subir más fotos.'
      );
    }

    if (uso.subidasMes >= this.config.subidasPorMes) {
      return fallo(
        'FOTO_LIMITE_MENSUAL',
        'El servicio alcanzó su límite de fotos de este mes. Se podrán subir de nuevo el próximo mes.'
      );
    }

    // El espacio se libero entre la reserva y la consulta: basta reintentar.
    return fallo('INTERNAL_ERROR', 'No fue posible guardar la foto. Intenta de nuevo.');
  }

  /** Decision A. Si algo falla la foto queda huerfana y la peticion sigue. */
  private async borrarSiNadieLaUsa(bucket: BucketFotos, criaderoId: string, clave: string): Promise<void> {
    try {
      if (await this.repository.claveEnUso(clave)) return;
      await bucket.delete(clave);
      await this.repository.eliminarPorClave(criaderoId, clave);
    } catch {
      console.error('No se pudo borrar una foto; queda huérfana');
    }
  }
}

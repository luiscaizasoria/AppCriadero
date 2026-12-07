/**
 * Repository de Fotos (SQL). Los contadores de bytes y de subidas del mes se
 * mantienen en el mismo batch que la fila de `fotos` (no hay triggers).
 */

import { prefijoFotos } from '../shared/fotos';

export interface FotoFila {
  id: string;
  criaderoId: string;
  sizeBytes: number;
  subidaAt: string | null;
}

export interface ReservaInput {
  id: string;
  criaderoId: string;
  clave: string;
  contentType: string;
  sizeBytes: number;
  /** 'AAAA-MM' UTC */
  mes: string;
  cuotaCriaderoBytes: number;
  topeGlobalBytes: number;
  subidasPorMes: number;
}

export interface UsoFotos {
  criaderoBytes: number;
  globalBytes: number;
  subidasMes: number;
}

export interface VincularInput {
  criaderoId: string;
  fotoId: string;
  clave: string;
  aveId: string;
  evolucionIds: string[];
  /** Clave anterior del criadero, o null si no habia foto. */
  fotoAnterior: string | null;
}

export interface FotoRepository {
  buscarPorId(fotoId: string): Promise<FotoFila | null>;
  /** created_at del criadero: 'AAAA-MM-DD HH:MM:SS' en UTC. */
  obtenerFechaCreacionCriadero(criaderoId: string): Promise<string | null>;
  obtenerAve(criaderoId: string, aveId: string): Promise<{ foto: string | null } | null>;
  /** Solo las evoluciones indicadas que sean de esa ave y criadero. */
  obtenerEvoluciones(
    criaderoId: string,
    aveId: string,
    ids: string[]
  ): Promise<Array<{ id: string; foto: string | null }>>;
  /** Atomico: inserta la fila y suma contadores solo si caben los tres topes. */
  reservar(input: ReservaInput): Promise<boolean>;
  obtenerUso(criaderoId: string, mes: string): Promise<UsoFotos>;
  /** Quita una reserva sin confirmar y descuenta sus bytes (nunca el mes). */
  liberarReserva(criaderoId: string, fotoId: string): Promise<void>;
  /**
   * Un batch: confirma la fila y pone la clave en el ave y evoluciones que sigan
   * en fotoAnterior. filaPresente=false si la reserva ya no existia.
   */
  confirmarYVincular(input: VincularInput): Promise<{ filaPresente: boolean; vinculadas: number }>;
  /** Cualquier ave o evolucion, sin filtrar por estado. */
  claveEnUso(clave: string): Promise<boolean>;
  /** Tras borrar el objeto: quita la fila y descuenta sus bytes. */
  eliminarPorClave(criaderoId: string, clave: string): Promise<void>;
  clavesConfirmadas(criaderoId: string, claves: string[]): Promise<string[]>;
}

export class D1FotoRepository implements FotoRepository {
  constructor(private db: D1Database) {}

  async buscarPorId(fotoId: string): Promise<FotoFila | null> {
    const fila = await this.db
      .prepare(`
        SELECT id, criadero_id AS criaderoId, size_bytes AS sizeBytes, subida_at AS subidaAt
        FROM fotos WHERE id = ?
      `)
      .bind(fotoId)
      .first<FotoFila>();

    return fila ?? null;
  }

  async obtenerFechaCreacionCriadero(criaderoId: string): Promise<string | null> {
    const fila = await this.db
      .prepare('SELECT created_at AS creado FROM criaderos WHERE id = ?')
      .bind(criaderoId)
      .first<{ creado: string | null }>();

    return fila?.creado ?? null;
  }

  async obtenerAve(criaderoId: string, aveId: string): Promise<{ foto: string | null } | null> {
    const fila = await this.db
      .prepare('SELECT foto_r2_key AS foto FROM aves WHERE id = ? AND criadero_id = ?')
      .bind(aveId, criaderoId)
      .first<{ foto: string | null }>();

    return fila ?? null;
  }

  async obtenerEvoluciones(
    criaderoId: string,
    aveId: string,
    ids: string[]
  ): Promise<Array<{ id: string; foto: string | null }>> {
    const resultado = await this.db
      .prepare(`
        SELECT id, foto_r2_key AS foto FROM ave_evolucion
        WHERE ave_id = ? AND criadero_id = ? AND id IN (SELECT value FROM json_each(?))
      `)
      .bind(aveId, criaderoId, JSON.stringify(ids))
      .all<{ id: string; foto: string | null }>();

    return resultado.results;
  }

  async reservar(input: ReservaInput): Promise<boolean> {
    // changes() = filas de la sentencia anterior: si no se inserto la foto,
    // ningun contador se mueve (la cadena queda en 0).
    const sumarUso = `
      INSERT INTO fotos_uso (ambito, bytes)
      SELECT ?, ? WHERE changes() = 1
      ON CONFLICT(ambito) DO UPDATE SET bytes = bytes + excluded.bytes
    `;

    const resultados = await this.db.batch([
      this.db
        .prepare(`
          INSERT INTO fotos (id, criadero_id, r2_object_key, content_type, size_bytes)
          SELECT ?, ?, ?, ?, ?
          WHERE COALESCE((SELECT bytes FROM fotos_uso WHERE ambito = ?), 0) + ? <= ?
            AND COALESCE((SELECT bytes FROM fotos_uso WHERE ambito = 'global'), 0) + ? <= ?
            AND COALESCE((SELECT subidas FROM fotos_subidas_mensuales WHERE mes = ?), 0) < ?
          ON CONFLICT(id) DO NOTHING
        `)
        .bind(
          input.id, input.criaderoId, input.clave, input.contentType, input.sizeBytes,
          input.criaderoId, input.sizeBytes, input.cuotaCriaderoBytes,
          input.sizeBytes, input.topeGlobalBytes,
          input.mes, input.subidasPorMes
        ),
      this.db.prepare(sumarUso).bind(input.criaderoId, input.sizeBytes),
      this.db.prepare(sumarUso).bind('global', input.sizeBytes),
      this.db
        .prepare(`
          INSERT INTO fotos_subidas_mensuales (mes, subidas)
          SELECT ?, 1 WHERE changes() = 1
          ON CONFLICT(mes) DO UPDATE SET subidas = subidas + 1
        `)
        .bind(input.mes),
    ]);

    return resultados[0].meta.changes > 0;
  }

  async obtenerUso(criaderoId: string, mes: string): Promise<UsoFotos> {
    const fila = await this.db
      .prepare(`
        SELECT
          COALESCE((SELECT bytes FROM fotos_uso WHERE ambito = ?), 0) AS criaderoBytes,
          COALESCE((SELECT bytes FROM fotos_uso WHERE ambito = 'global'), 0) AS globalBytes,
          COALESCE((SELECT subidas FROM fotos_subidas_mensuales WHERE mes = ?), 0) AS subidasMes
      `)
      .bind(criaderoId, mes)
      .first<UsoFotos>();

    return fila ?? { criaderoBytes: 0, globalBytes: 0, subidasMes: 0 };
  }

  async liberarReserva(criaderoId: string, fotoId: string): Promise<void> {
    await this.db.batch([
      this.db
        .prepare(`
          UPDATE fotos_uso
          SET bytes = bytes - (SELECT size_bytes FROM fotos WHERE id = ? AND criadero_id = ?)
          WHERE ambito IN (?, 'global')
            AND EXISTS (SELECT 1 FROM fotos WHERE id = ? AND criadero_id = ? AND subida_at IS NULL)
        `)
        .bind(fotoId, criaderoId, criaderoId, fotoId, criaderoId),
      this.db
        .prepare('DELETE FROM fotos WHERE id = ? AND criadero_id = ? AND subida_at IS NULL')
        .bind(fotoId, criaderoId),
    ]);
  }

  async confirmarYVincular(input: VincularInput): Promise<{ filaPresente: boolean; vinculadas: number }> {
    const prefijo = prefijoFotos(input.criaderoId);
    // Una ruta local antigua (sin el prefijo) cuenta como "sin foto".
    const coincide = input.fotoAnterior
      ? 'foto_r2_key = ?'
      : '(foto_r2_key IS NULL OR substr(foto_r2_key, 1, ?) <> ?)';
    const parametros = input.fotoAnterior ? [input.fotoAnterior] : [prefijo.length, prefijo];
    const hayFila = 'EXISTS (SELECT 1 FROM fotos WHERE id = ? AND criadero_id = ?)';

    const resultados = await this.db.batch([
      this.db
        .prepare('UPDATE fotos SET subida_at = CURRENT_TIMESTAMP WHERE id = ? AND criadero_id = ?')
        .bind(input.fotoId, input.criaderoId),
      this.db
        .prepare(`
          UPDATE aves SET foto_r2_key = ?, fecha_actualizacion = CURRENT_TIMESTAMP
          WHERE id = ? AND criadero_id = ? AND ${hayFila} AND ${coincide}
        `)
        .bind(
          input.clave, input.aveId, input.criaderoId,
          input.fotoId, input.criaderoId, ...parametros
        ),
      this.db
        .prepare(`
          UPDATE ave_evolucion SET foto_r2_key = ?
          WHERE ave_id = ? AND criadero_id = ? AND id IN (SELECT value FROM json_each(?))
            AND ${hayFila} AND ${coincide}
        `)
        .bind(
          input.clave, input.aveId, input.criaderoId, JSON.stringify(input.evolucionIds),
          input.fotoId, input.criaderoId, ...parametros
        ),
    ]);

    return {
      filaPresente: resultados[0].meta.changes > 0,
      vinculadas: resultados[1].meta.changes + resultados[2].meta.changes,
    };
  }

  async claveEnUso(clave: string): Promise<boolean> {
    const fila = await this.db
      .prepare(`
        SELECT
          EXISTS (SELECT 1 FROM aves WHERE foto_r2_key = ?)
          OR EXISTS (SELECT 1 FROM ave_evolucion WHERE foto_r2_key = ?) AS enUso
      `)
      .bind(clave, clave)
      .first<{ enUso: number }>();

    return Number(fila?.enUso ?? 0) === 1;
  }

  async eliminarPorClave(criaderoId: string, clave: string): Promise<void> {
    await this.db.batch([
      this.db
        .prepare(`
          UPDATE fotos_uso
          SET bytes = bytes - (SELECT size_bytes FROM fotos WHERE r2_object_key = ? AND criadero_id = ?)
          WHERE ambito IN (?, 'global')
            AND EXISTS (SELECT 1 FROM fotos WHERE r2_object_key = ? AND criadero_id = ?)
        `)
        .bind(clave, criaderoId, criaderoId, clave, criaderoId),
      this.db
        .prepare('DELETE FROM fotos WHERE r2_object_key = ? AND criadero_id = ?')
        .bind(clave, criaderoId),
    ]);
  }

  async clavesConfirmadas(criaderoId: string, claves: string[]): Promise<string[]> {
    const resultado = await this.db
      .prepare(`
        SELECT r2_object_key AS clave FROM fotos
        WHERE criadero_id = ? AND subida_at IS NOT NULL
          AND r2_object_key IN (SELECT value FROM json_each(?))
      `)
      .bind(criaderoId, JSON.stringify(claves))
      .all<{ clave: string }>();

    return resultado.results.map((fila) => fila.clave);
  }
}

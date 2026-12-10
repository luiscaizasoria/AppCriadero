/**
 * Repository de eliminar cuenta (SQL). El borrado de D1 es un unico batch de
 * hijos a padres: o se borra todo o nada.
 */

import type { D1Database } from '@cloudflare/workers-types';

export interface CuentaFila {
  id: string;
  email: string;
  password_hash: string | null;
  google_sub: string | null;
}

export interface AccountRepository {
  /** Sin filtrar active ni deleted_at: el titular siempre puede borrar sus datos. */
  findUser(userId: string): Promise<CuentaFila | null>;
  /** Todos los criaderos del usuario, sin filtrar deleted_at. */
  listCriaderoIds(userId: string): Promise<string[]>;
  /** Filas de `fotos` (confirmadas o reservadas) de sus criaderos. */
  countFotos(userId: string): Promise<number>;
  /**
   * Un solo batch atomico. `emailKey` es la clave de rate_limits ligada al
   * correo (sha256 de 'email:' + correo); tambien se borra la del userId.
   */
  deleteAccountData(userId: string, emailKey: string): Promise<void>;
}

export class D1AccountRepository implements AccountRepository {
  constructor(private db: D1Database) {}

  async findUser(userId: string): Promise<CuentaFila | null> {
    const fila = await this.db
      .prepare('SELECT id, email, password_hash, google_sub FROM users WHERE id = ?')
      .bind(userId)
      .first<CuentaFila>();

    return fila ?? null;
  }

  async listCriaderoIds(userId: string): Promise<string[]> {
    const resultado = await this.db
      .prepare('SELECT id FROM criaderos WHERE user_id = ? ORDER BY id')
      .bind(userId)
      .all<{ id: string }>();

    return resultado.results.map((fila) => fila.id);
  }

  async countFotos(userId: string): Promise<number> {
    const fila = await this.db
      .prepare(`
        SELECT COUNT(*) AS total FROM fotos
        WHERE criadero_id IN (SELECT id FROM criaderos WHERE user_id = ?)
      `)
      .bind(userId)
      .first<{ total: number }>();

    return Number(fila?.total ?? 0);
  }

  async deleteAccountData(userId: string, emailKey: string): Promise<void> {
    const criaderos = '(SELECT id FROM criaderos WHERE user_id = ?)';
    const hijas = (tabla: string) =>
      this.db.prepare(`DELETE FROM ${tabla} WHERE criadero_id IN ${criaderos}`).bind(userId);

    await this.db.batch([
      hijas('ave_historial'),
      hijas('jaula_historial'),
      hijas('ave_evolucion'),
      hijas('huevos'),
      hijas('tratamientos_ave'),
      hijas('diagnosticos_ave'),
      hijas('movimientos_financieros_historial'),
      hijas('movimientos_financieros'),
      hijas('bajas_ave'),
      this.db
        .prepare(`UPDATE aves SET padre_id = NULL, madre_id = NULL WHERE criadero_id IN ${criaderos}`)
        .bind(userId),
      hijas('aves'),
      hijas('alimentacion_jaula'),
      hijas('bebida_jaula'),
      hijas('sanidad_jaula'),
      hijas('jaulas'),
      hijas('catalogo_items'),
      hijas('criadero_configuracion'),
      // Antes de borrar `fotos`: incluye reservas sin confirmar (ya sumaron bytes).
      this.db
        .prepare(`
          UPDATE fotos_uso
          SET bytes = bytes - (SELECT COALESCE(SUM(size_bytes), 0) FROM fotos WHERE criadero_id IN ${criaderos})
          WHERE ambito = 'global'
        `)
        .bind(userId),
      this.db
        .prepare(`DELETE FROM fotos_uso WHERE ambito IN ${criaderos}`)
        .bind(userId),
      hijas('fotos'),
      this.db
        .prepare('DELETE FROM rate_limits WHERE key IN (?, ?)')
        .bind(emailKey, userId),
      this.db.prepare('DELETE FROM criaderos WHERE user_id = ?').bind(userId),
      // email_verification_codes y password_reset_codes caen por ON DELETE CASCADE.
      this.db.prepare('DELETE FROM users WHERE id = ?').bind(userId),
    ]);
  }
}

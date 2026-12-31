/**
 * Repository para operaciones de base de datos de Criaderos
 */

import { v7 as uuidv7 } from 'uuid';
import type { CriaderoDetalle } from './criaderos.types';

export interface CriaderoResumen {
  id: string;
  nombre: string;
  onboardingCompletado: number;
}

export interface CriaderoRepository {
  listCriaderosByUser(userId: string): Promise<CriaderoResumen[]>;
  /** null si el criadero no existe, está eliminado o no es del usuario. */
  getCriaderoDetalle(userId: string, criaderoId: string): Promise<CriaderoDetalle | null>;
  userExistsAndActive(userId: string): Promise<boolean>;
  userOwnsCriadero(userId: string, criaderoId: string): Promise<boolean>;
  getCatalogosByCodigo(codigos: string[]): Promise<Map<string, string>>;
  executeBatch(statements: D1PreparedStatement[]): Promise<void>;
  getDb(): D1Database;
}

export class D1CriaderoRepository implements CriaderoRepository {
  constructor(private db: D1Database) {}

  async listCriaderosByUser(userId: string): Promise<CriaderoResumen[]> {
    const result = await this.db
      .prepare(`
        SELECT
          id,
          nombre,
          onboarding_completado as onboardingCompletado
        FROM criaderos
        WHERE user_id = ? AND deleted_at IS NULL
        ORDER BY created_at, id
      `)
      .bind(userId)
      .all<CriaderoResumen>();

    return result.results;
  }

  async getCriaderoDetalle(userId: string, criaderoId: string): Promise<CriaderoDetalle | null> {
    return this.db
      .prepare(`
        SELECT
          c.id,
          c.nombre,
          c.pais,
          c.provincia,
          c.ciudad,
          c.telefono,
          u.email AS correoCuenta
        FROM criaderos c
        INNER JOIN users u ON u.id = c.user_id
        WHERE c.id = ? AND c.user_id = ? AND c.deleted_at IS NULL
      `)
      .bind(criaderoId, userId)
      .first<CriaderoDetalle>();
  }

  async userExistsAndActive(userId: string): Promise<boolean> {
    const result = await this.db
      .prepare('SELECT id FROM users WHERE id = ? AND active = 1 AND deleted_at IS NULL')
      .bind(userId)
      .first<{ id: string }>();

    return !!result;
  }

  async userOwnsCriadero(userId: string, criaderoId: string): Promise<boolean> {
    const result = await this.db
      .prepare('SELECT id FROM criaderos WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
      .bind(criaderoId, userId)
      .first<{ id: string }>();

    return !!result;
  }

  async getCatalogosByCodigo(codigos: string[]): Promise<Map<string, string>> {
    if (codigos.length === 0) {
      return new Map();
    }

    const placeholders = codigos.map(() => '?').join(',');
    const result = await this.db
      .prepare(`SELECT codigo, id FROM catalogos WHERE codigo IN (${placeholders})`)
      .bind(...codigos)
      .all<{ codigo: string; id: string }>();

    const map = new Map<string, string>();
    for (const row of result.results) {
      map.set(row.codigo, row.id);
    }

    return map;
  }

  async executeBatch(statements: D1PreparedStatement[]): Promise<void> {
    if (statements.length === 0) {
      return;
    }

    await this.db.batch(statements);
  }

  getDb(): D1Database {
    return this.db;
  }
}

export function generateCriaderoId(): string {
  return uuidv7();
}

export function generateCatalogoItemId(): string {
  return uuidv7();
}

export function generateConfiguracionId(): string {
  return uuidv7();
}

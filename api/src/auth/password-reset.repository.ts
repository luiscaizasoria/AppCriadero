/**
 * Repository de codigos de recuperacion de contraseña (D1).
 * Fechas expires_at / sent_at en epoch ms.
 */

import type { D1Database } from '@cloudflare/workers-types';
import { MAX_VERIFICATION_ATTEMPTS, type StoredCode } from './verification.repository';

export interface PasswordResetRepository {
  /** Un codigo activo por cuenta: reemplaza hash, sal y vigencia y pone attempts = 0. */
  upsertCode(data: {
    id: string;
    userId: string;
    codeHash: string;
    salt: string;
    expiresAt: number;
    sentAt: number;
  }): Promise<void>;

  /**
   * Suma un intento de forma atomica ANTES de comparar. Devuelve null si no hay
   * codigo, esta vencido o ya agoto los intentos.
   */
  registerAttempt(userId: string, now: number): Promise<StoredCode | null>;

  /**
   * Atomico y condicionado al hash del codigo y a que la cuenta siga activa y
   * con ese correo: guarda la contraseña, marca el correo verificado por codigo
   * y borra los codigos de recuperacion y de verificacion. Devuelve false, sin
   * borrar nada, si no cambio ninguna cuenta.
   */
  completeReset(data: {
    userId: string;
    email: string;
    codeHash: string;
    passwordHash: string;
  }): Promise<boolean>;
}

export class D1PasswordResetRepository implements PasswordResetRepository {
  constructor(private db: D1Database) {}

  async upsertCode(data: {
    id: string;
    userId: string;
    codeHash: string;
    salt: string;
    expiresAt: number;
    sentAt: number;
  }): Promise<void> {
    await this.db
      .prepare(`
        INSERT INTO password_reset_codes
          (id, user_id, code_hash, salt, expires_at, attempts, sent_at)
        VALUES (?, ?, ?, ?, ?, 0, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          code_hash = excluded.code_hash,
          salt = excluded.salt,
          expires_at = excluded.expires_at,
          sent_at = excluded.sent_at,
          attempts = 0,
          updated_at = CURRENT_TIMESTAMP
      `)
      .bind(
        data.id,
        data.userId,
        data.codeHash,
        data.salt,
        data.expiresAt,
        data.sentAt
      )
      .run();
  }

  async registerAttempt(
    userId: string,
    now: number
  ): Promise<StoredCode | null> {
    const row = await this.db
      .prepare(`
        UPDATE password_reset_codes
           SET attempts = attempts + 1, updated_at = CURRENT_TIMESTAMP
         WHERE user_id = ? AND attempts < ? AND expires_at > ?
        RETURNING code_hash, salt, attempts
      `)
      .bind(userId, MAX_VERIFICATION_ATTEMPTS, now)
      .first<{ code_hash: string; salt: string; attempts: number }>();

    if (!row) {
      return null;
    }

    return { codeHash: row.code_hash, salt: row.salt, attempts: row.attempts };
  }

  async completeReset(data: {
    userId: string;
    email: string;
    codeHash: string;
    passwordHash: string;
  }): Promise<boolean> {
    // El codigo de recuperacion se borra al final: las dos primeras
    // sentencias dependen de que siga existiendo con ese hash. Los borrados
    // repiten la condicion de la cuenta: solo ocurren si el UPDATE aplica.
    const results = await this.db.batch([
      this.db
        .prepare(`
          UPDATE users
             SET password_hash = ?,
                 email_verified_at = COALESCE(email_verified_at, CURRENT_TIMESTAMP),
                 email_verified_via = 'CODE',
                 updated_at = CURRENT_TIMESTAMP
           WHERE id = ? AND email = ? AND active = 1 AND deleted_at IS NULL
             AND EXISTS (SELECT 1 FROM password_reset_codes WHERE user_id = ? AND code_hash = ?)
        `)
        .bind(data.passwordHash, data.userId, data.email, data.userId, data.codeHash),
      this.db
        .prepare(`
          DELETE FROM email_verification_codes
           WHERE user_id = ?
             AND EXISTS (SELECT 1 FROM password_reset_codes WHERE user_id = ? AND code_hash = ?)
             AND EXISTS (SELECT 1 FROM users
                          WHERE id = ? AND email = ? AND active = 1 AND deleted_at IS NULL)
        `)
        .bind(data.userId, data.userId, data.codeHash, data.userId, data.email),
      this.db
        .prepare(`
          DELETE FROM password_reset_codes
           WHERE user_id = ? AND code_hash = ?
             AND EXISTS (SELECT 1 FROM users
                          WHERE id = ? AND email = ? AND active = 1 AND deleted_at IS NULL)
        `)
        .bind(data.userId, data.codeHash, data.userId, data.email),
    ]);

    return (results[0]?.meta?.changes ?? 0) > 0;
  }
}

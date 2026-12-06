import type { PasswordResetRepository } from "../../src/auth/password-reset.repository";
import type { StoredCode } from "../../src/auth/verification.repository";
import type { FakeAuthRepository } from "./fake-auth.repository";
import type { FakeVerificationRepository } from "./fake-verification.repository";


type ResetRow = {
  codeHash: string;
  salt: string;
  expiresAt: number;
  attempts: number;
};


export class FakePasswordResetRepository implements PasswordResetRepository {


  codes = new Map<string, ResetRow>();


  constructor(
    private users: FakeAuthRepository,
    private verification: FakeVerificationRepository
  ){
    // Espejo del SQL: al verificar por codigo tambien se borran los de recuperacion.
    verification.alVerificar.push((userId) => this.codes.delete(userId));
  }


  async upsertCode(data: {
    id: string;
    userId: string;
    codeHash: string;
    salt: string;
    expiresAt: number;
    sentAt: number;
  }): Promise<void> {

    this.codes.set(data.userId, {
      codeHash: data.codeHash,
      salt: data.salt,
      expiresAt: data.expiresAt,
      attempts: 0
    });

  }


  async registerAttempt(
    userId: string,
    now: number
  ): Promise<StoredCode | null> {

    const row = this.codes.get(userId);

    if(!row || row.attempts >= 5 || row.expiresAt <= now){
      return null;
    }

    row.attempts += 1;

    return {
      codeHash: row.codeHash,
      salt: row.salt,
      attempts: row.attempts
    };

  }


  async completeReset(data: {
    userId: string;
    email: string;
    codeHash: string;
    passwordHash: string;
  }): Promise<boolean> {

    // Espejo del SQL: todo condicionado a que siga el mismo codigo.
    if(this.codes.get(data.userId)?.codeHash !== data.codeHash){
      return false;
    }

    const user = this.users.users.find(
      x => x.id === data.userId && x.email === data.email &&
        x.active === 1 && x.deleted_at === null
    );

    if(!user){
      return false;
    }

    user.password_hash = data.passwordHash;
    user.email_verified_at = user.email_verified_at ?? "2026-01-01 00:00:00";
    user.email_verified_via = "CODE";

    this.verification.codes.delete(data.userId);
    this.codes.delete(data.userId);

    return true;

  }


}

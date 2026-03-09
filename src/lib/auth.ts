import bcrypt from "bcryptjs";
import { db, initDatabase } from "./db";

initDatabase();

export function generateAccountNumber(): string {
  const prefix = "00";
  const random = Math.floor(1000000000 + Math.random() * 9000000000);
  return `${prefix}${random}`;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function getUserByEmail(email: string) {
  return db.prepare("SELECT * FROM users WHERE email = ?").get(email);
}

export function getUserById(id: number) {
  return db.prepare("SELECT id, email, full_name, account_number, balance, mfa_enabled, created_at FROM users WHERE id = ?").get(id);
}

export function getUserByAccountNumber(accountNumber: string) {
  return db.prepare("SELECT id, email, full_name, account_number FROM users WHERE account_number = ?").get(accountNumber);
}

export function getMfaSecret(userId: number) {
  const user = db.prepare("SELECT mfa_secret FROM users WHERE id = ?").get(userId) as { mfa_secret: string | null } | undefined;
  return user?.mfa_secret;
}

export function resetLoginAttempts(userId: number) {
  db.prepare("UPDATE users SET login_attempts = 0, locked_until = NULL WHERE id = ?").run(userId);
}

export function incrementLoginAttempts(userId: number): { attempts: number; lockedUntil: string | null } {
  const LOCKOUT_MINUTES = 15;
  db.prepare("UPDATE users SET login_attempts = login_attempts + 1 WHERE id = ?").run(userId);
  const row = db.prepare("SELECT login_attempts FROM users WHERE id = ?").get(userId) as { login_attempts: number };
  const attempts = row?.login_attempts ?? 0;
  let lockedUntil: string | null = null;
  if (attempts >= 5) {
    const until = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000).toISOString();
    db.prepare("UPDATE users SET locked_until = ? WHERE id = ?").run(until, userId);
    lockedUntil = until;
  }
  return { attempts, lockedUntil };
}

export function updateLastLogin(userId: number, ip?: string, userAgent?: string) {
  if (ip != null && userAgent != null) {
    db.prepare(
      "UPDATE users SET last_login_at = CURRENT_TIMESTAMP, login_attempts = 0, locked_until = NULL, last_login_ip = ?, last_login_user_agent = ? WHERE id = ?"
    ).run(ip, userAgent, userId);
  } else {
    db.prepare("UPDATE users SET last_login_at = CURRENT_TIMESTAMP, login_attempts = 0, locked_until = NULL WHERE id = ?").run(userId);
  }
}

const TRANSFER_BIN_LENGTH = 6;

export function isTransferBinValid(bin: string): boolean {
  const s = String(bin).replace(/\D/g, "");
  return s.length === TRANSFER_BIN_LENGTH && /^\d{6}$/.test(s);
}

export async function hashTransferBin(bin: string): Promise<string> {
  return bcrypt.hash(bin, 10);
}

export async function verifyTransferBin(bin: string, hash: string): Promise<boolean> {
  return bcrypt.compare(bin, hash);
}

export function getTransferBinHash(userId: number): string | null {
  const row = db.prepare("SELECT transfer_bin_hash FROM users WHERE id = ?").get(userId) as { transfer_bin_hash: string | null } | undefined;
  return row?.transfer_bin_hash ?? null;
}

export function setTransferBinHash(userId: number, hash: string): void {
  db.prepare("UPDATE users SET transfer_bin_hash = ? WHERE id = ?").run(hash, userId);
}

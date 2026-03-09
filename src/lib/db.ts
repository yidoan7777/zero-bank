import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const dataDir = path.join(process.cwd(), "data");
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, "banking.db");

export const db = new Database(dbPath);

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      full_name TEXT NOT NULL,
      account_number TEXT UNIQUE NOT NULL,
      balance REAL DEFAULT 20000000,
      mfa_enabled INTEGER DEFAULT 0,
      mfa_secret TEXT,
      last_login_at DATETIME,
      login_attempts INTEGER DEFAULT 0,
      locked_until DATETIME,
      role TEXT DEFAULT 'user',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at DATETIME NOT NULL,
      ip TEXT,
      user_agent TEXT,
      step_up_verified_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_user_id INTEGER,
      to_user_id INTEGER,
      amount REAL NOT NULL,
      type TEXT NOT NULL,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (from_user_id) REFERENCES users(id),
      FOREIGN KEY (to_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS security_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT NOT NULL,
      detail TEXT,
      ip_or_agent TEXT,
      success INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS beneficiaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      account_number TEXT NOT NULL,
      short_name TEXT NOT NULL,
      bank_name TEXT DEFAULT 'Zero Bank',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, account_number),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      message TEXT,
      type TEXT DEFAULT 'info',
      read_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS email_otp (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      code TEXT NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_email_otp_user ON email_otp(user_id);
    CREATE INDEX IF NOT EXISTS idx_email_otp_expires ON email_otp(expires_at);

    CREATE TABLE IF NOT EXISTS pending_registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      otp_code TEXT NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_pending_reg_email ON pending_registrations(email);
    CREATE INDEX IF NOT EXISTS idx_pending_reg_expires ON pending_registrations(expires_at);

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS face_enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      descriptor_json TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_face_enrollments_user ON face_enrollments(user_id);

    CREATE TABLE IF NOT EXISTS term_deposits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      term_months INTEGER NOT NULL,
      interest_rate REAL NOT NULL,
      interest_amount REAL DEFAULT 0,
      status TEXT DEFAULT 'active',
      start_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      maturity_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_term_deposits_user ON term_deposits(user_id);

    CREATE TABLE IF NOT EXISTS savings_goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      target_amount REAL NOT NULL,
      current_amount REAL DEFAULT 0,
      deadline DATE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_savings_goals_user ON savings_goals(user_id);

    CREATE TABLE IF NOT EXISTS scheduled_transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      to_account_number TEXT NOT NULL,
      amount REAL NOT NULL,
      description TEXT,
      frequency TEXT NOT NULL,
      next_run_at DATETIME NOT NULL,
      last_run_at DATETIME,
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_scheduled_transfers_user ON scheduled_transfers(user_id);

    CREATE TABLE IF NOT EXISTS cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      card_number_masked TEXT NOT NULL,
      card_type TEXT DEFAULT 'virtual',
      status TEXT DEFAULT 'active',
      daily_limit REAL DEFAULT 50000000,
      expiry_month INTEGER,
      expiry_year INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_cards_user ON cards(user_id);

    CREATE TABLE IF NOT EXISTS user_limits (
      user_id INTEGER PRIMARY KEY,
      daily_transfer_limit REAL,
      per_transaction_limit REAL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    -- WebAuthn / Passkey credentials
    CREATE TABLE IF NOT EXISTS webauthn_credentials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      credential_id TEXT NOT NULL UNIQUE,
      public_key TEXT NOT NULL,
      counter INTEGER DEFAULT 0,
      transports TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    -- Lưu challenge tạm thời cho đăng ký/đăng nhập passkey
    CREATE TABLE IF NOT EXISTS webauthn_challenges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL, -- 'registration' | 'login'
      challenge TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      expires_at DATETIME NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS bill_providers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      min_amount REAL DEFAULT 0,
      max_amount REAL DEFAULT 10000000
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_users_account ON users(account_number);
    CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(from_user_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_to_user ON transactions(to_user_id);
    CREATE INDEX IF NOT EXISTS idx_security_log_user ON security_log(user_id);
    CREATE INDEX IF NOT EXISTS idx_beneficiaries_user ON beneficiaries(user_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
    CREATE INDEX IF NOT EXISTS idx_webauthn_credentials_user ON webauthn_credentials(user_id);
    CREATE INDEX IF NOT EXISTS idx_webauthn_challenges_user_type ON webauthn_challenges(user_id, type);
  `);
  // Add new columns if they don't exist (migration)
  try {
    db.exec(`ALTER TABLE users ADD COLUMN last_login_at DATETIME`);
  } catch {}
  try {
    db.exec(`ALTER TABLE users ADD COLUMN login_attempts INTEGER DEFAULT 0`);
  } catch {}
  try {
    db.exec(`ALTER TABLE users ADD COLUMN locked_until DATETIME`);
  } catch {}
  try {
    db.exec(`ALTER TABLE users ADD COLUMN role TEXT DEFAULT 'user'`);
  } catch {}
  try {
    db.exec(`ALTER TABLE users ADD COLUMN last_login_ip TEXT`);
  } catch {}
  try {
    db.exec(`ALTER TABLE users ADD COLUMN last_login_user_agent TEXT`);
  } catch {}
  try {
    db.exec(`ALTER TABLE sessions ADD COLUMN client_public_ip TEXT`);
  } catch {}
  try {
    db.exec(`ALTER TABLE users ADD COLUMN transfer_bin_hash TEXT`);
  } catch {}
  // Một lần: set số dư mỗi tài khoản = 20.000.000 VNĐ
  try {
    const ran = db.prepare("SELECT value FROM system_settings WHERE key = ?").get("balance_default_20m") as { value: string } | undefined;
    if (!ran) {
      db.prepare("UPDATE users SET balance = 20000000").run();
      db.prepare("INSERT OR REPLACE INTO system_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)").run("balance_default_20m", "1");
    }
  } catch {}

  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS transfer_otp (
        user_id INTEGER PRIMARY KEY,
        code TEXT NOT NULL,
        expires_at DATETIME NOT NULL,
        to_account_number TEXT NOT NULL,
        amount REAL NOT NULL,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_transfer_otp_expires ON transfer_otp(expires_at)`);
  } catch {}
  // Seed bill providers if empty
  const count = db.prepare("SELECT COUNT(*) as c FROM bill_providers").get() as { c: number };
  if (count.c === 0) {
    db.prepare(
      `INSERT INTO bill_providers (code, name, min_amount, max_amount) VALUES (?, ?, ?, ?)`
    ).run("EVN", "Điện lực (EVN)", 20000, 50000000);
    db.prepare(
      `INSERT INTO bill_providers (code, name, min_amount, max_amount) VALUES (?, ?, ?, ?)`
    ).run("WATER", "Nước", 10000, 5000000);
    db.prepare(
      `INSERT INTO bill_providers (code, name, min_amount, max_amount) VALUES (?, ?, ?, ?)`
    ).run("INTERNET", "Internet (VNPT/FPT)", 50000, 5000000);
    db.prepare(
      `INSERT INTO bill_providers (code, name, min_amount, max_amount) VALUES (?, ?, ?, ?)`
    ).run("VIETTEL", "Điện thoại Viettel", 10000, 5000000);
    db.prepare(
      `INSERT INTO bill_providers (code, name, min_amount, max_amount) VALUES (?, ?, ?, ?)`
    ).run("VINAPHONE", "Điện thoại Vinaphone", 10000, 5000000);
    db.prepare(
      `INSERT INTO bill_providers (code, name, min_amount, max_amount) VALUES (?, ?, ?, ?)`
    ).run("MOBIFONE", "Điện thoại Mobifone", 10000, 5000000);
  }
}

export type User = {
  id: number;
  email: string;
  password: string;
  full_name: string;
  account_number: string;
  balance: number;
  mfa_enabled: number;
  mfa_secret: string | null;
  created_at: string;
};

export type Transaction = {
  id: number;
  from_user_id: number | null;
  to_user_id: number | null;
  amount: number;
  type: string;
  description: string | null;
  created_at: string;
};

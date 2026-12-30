// Created by the first-time setup, so no SQL has to be run by hand.
const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS admin_users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    department TEXT NOT NULL DEFAULT '',
    salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admin_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admin_login_attempts (
    ip TEXT NOT NULL,
    email TEXT NOT NULL,
    at INTEGER NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS idx_login_attempts_at ON admin_login_attempts (at)',
  // One row per published version. The primary key makes two people publishing
  // on top of the same version a conflict instead of a silent overwrite.
  `CREATE TABLE IF NOT EXISTS site_content (
    key TEXT NOT NULL,
    version INTEGER NOT NULL,
    value TEXT,
    updated_at INTEGER NOT NULL,
    updated_by TEXT NOT NULL,
    PRIMARY KEY (key, version)
  )`
];

export const createSchema = (db) => db.batch(STATEMENTS.map((sql) => db.prepare(sql)));

export const isMissingTable = (error) => /no such table/i.test(String(error?.message || error));

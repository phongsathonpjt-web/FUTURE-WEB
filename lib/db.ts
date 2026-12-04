import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export function openDatabase(path: string) {
  if (path !== ':memory:') mkdirSync(dirname(resolve(path)), {recursive:true});
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout=5000;
    PRAGMA foreign_keys=ON;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, landing TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS role_grants (
      role_id INTEGER NOT NULL REFERENCES roles(id), menu TEXT NOT NULL,
      PRIMARY KEY(role_id,menu)
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL, password_hash TEXT NOT NULL,
      role_id INTEGER NOT NULL REFERENCES roles(id), active INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS sessions (
      digest TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS school_settings (
      id INTEGER PRIMARY KEY CHECK(id=1), name TEXT NOT NULL, address TEXT NOT NULL, phone TEXT NOT NULL
    );
    INSERT OR IGNORE INTO school_settings(id,name,address,phone) VALUES(1,'FUTURE','','');
  `);
  if (!db.prepare("PRAGMA table_info(school_settings)").all().some(column => column.name === 'logo')) {
    db.exec("ALTER TABLE school_settings ADD COLUMN logo TEXT NOT NULL DEFAULT ''");
  }
  db.exec("CREATE TABLE IF NOT EXISTS backup_status(id INTEGER PRIMARY KEY CHECK(id=1), verified_at TEXT NOT NULL, file TEXT NOT NULL)");
  return db;
}

let database: DatabaseSync | undefined;
export function getDb() {
  return database ??= openDatabase(process.env.FUTURE_DB_PATH || resolve('data','future.sqlite'));
}

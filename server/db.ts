import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

if (config.dbPath !== ':memory:') {
  fs.mkdirSync(path.dirname(path.resolve(config.dbPath)), { recursive: true });
}

export const db = new DatabaseSync(config.dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    csrf_token TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS buildings (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    address TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  -- Tabela pięter (historyczna nazwa „rooms” zachowana dla zgodności z istniejącymi bazami).
  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    building_id TEXT NOT NULL DEFAULT 'bld_main',
    name TEXT NOT NULL,
    floor_number INTEGER NOT NULL DEFAULT 1,
    description TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS room_states (
    room_id TEXT PRIMARY KEY,
    state_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
  );

  -- Podkład: obraz rzutu, po którym rysuje się plan, i jego położenie na mapie.
  CREATE TABLE IF NOT EXISTS room_underlays (
    room_id TEXT PRIMARY KEY,
    mime TEXT NOT NULL,
    image BLOB NOT NULL,
    placement_json TEXT NOT NULL,
    version TEXT NOT NULL,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
  );

  -- Własne rodzaje obiektów, wspólne dla wszystkich pięter.
  CREATE TABLE IF NOT EXISTS custom_assets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    width REAL NOT NULL,
    height REAL NOT NULL,
    color TEXT NOT NULL,
    is_device INTEGER NOT NULL DEFAULT 0,
    icon TEXT NOT NULL DEFAULT ''
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
  CREATE INDEX IF NOT EXISTS idx_rooms_building ON rooms(building_id);
`);

// Pierwsza wersja tabeli własnych obiektów nie miała emotek.
if (!db.prepare("SELECT 1 FROM pragma_table_info('custom_assets') WHERE name = 'icon'").get()) {
  db.exec("ALTER TABLE custom_assets ADD COLUMN icon TEXT NOT NULL DEFAULT ''");
}

export function transaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/** Świeża baza dostaje jeden budynek z jednym pustym piętrem. */
function seedEmptyDatabase() {
  const { cnt } = db.prepare('SELECT COUNT(*) AS cnt FROM buildings').get() as { cnt: number };
  if (cnt > 0) return;

  const now = new Date().toISOString();
  transaction(() => {
    db.prepare('INSERT INTO buildings (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)').run(
      'bld_main',
      'Siedziba główna',
      now,
      now
    );
    db.prepare(
      'INSERT OR IGNORE INTO rooms (id, building_id, name, floor_number, updated_at) VALUES (?, ?, ?, ?, ?)'
    ).run('room_default', 'bld_main', 'Piętro 1', 1, now);
  });
}

seedEmptyDatabase();

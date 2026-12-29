import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(PROJECT_ROOT, 'data');

/** Bazy z czasów wcześniejszych nazw projektu - używane dalej, jeśli istnieją. */
const LEGACY_DBS = ['office-maps.db', 'biuromap.db'].map((name) => path.join(DATA_DIR, name));

function resolveDbPath(): string {
  if (process.env.DB_PATH) return process.env.DB_PATH;
  return LEGACY_DBS.find((file) => fs.existsSync(file)) ?? path.join(DATA_DIR, 'flooratlas.db');
}

export const config = {
  port: Number(process.env.PORT || 3000),
  dbPath: resolveDbPath(),
  distDir: path.join(PROJECT_ROOT, 'dist'),
  isProduction: process.env.NODE_ENV === 'production',
  /** Włączaj tylko za reverse proxy - inaczej klient może podszyć się pod dowolny adres IP. */
  trustProxy: process.env.TRUST_PROXY === 'true',
  forceSecureCookie: process.env.COOKIE_SECURE === 'true',
  setupToken: process.env.SETUP_TOKEN || ''
};

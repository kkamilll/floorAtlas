import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** Otwiera tę samą bazę co serwer (patrz `server/config.ts`). */
export function openDatabase() {
  const dataDir = path.resolve(import.meta.dirname, '..', 'data');
  const candidates = process.env.DB_PATH
    ? [path.resolve(process.env.DB_PATH)]
    : ['office-maps.db', 'biuromap.db', 'flooratlas.db'].map((name) => path.join(dataDir, name));
  const file = candidates.find((candidate) => fs.existsSync(candidate));
  if (!file) {
    console.error(`Nie znaleziono bazy: ${candidates.join(', ')}`);
    process.exit(1);
  }
  return { db: new DatabaseSync(file), file };
}

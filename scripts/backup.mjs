// Spójna kopia bazy - można ją wykonać przy działającym serwerze.
import fs from 'node:fs';
import path from 'node:path';
import { openDatabase } from './database.mjs';

const { db, file } = openDatabase();
const dir = path.join(path.dirname(file), 'backups');
fs.mkdirSync(dir, { recursive: true });
const target = path.join(dir, `flooratlas-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
db.prepare('VACUUM INTO ?').run(target);
db.close();
console.log(`Kopia zapisana: ${target}`);

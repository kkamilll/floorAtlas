import { createApp } from './app.js';
import { config } from './config.js';
import { db } from './db.js';

const server = createApp().listen(config.port, () => {
  console.log(`FloorAtlas działa: http://localhost:${config.port}`);
  console.log(`Baza danych:     ${config.dbPath}`);
  if (config.isProduction && !config.setupToken && !db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
    console.warn(
      '[Uwaga] Brak SETUP_TOKEN: pierwsza osoba, która otworzy stronę, założy konto administratora.'
    );
  }
});

server.on('error', (err: NodeJS.ErrnoException) => {
  console.error(err.code === 'EADDRINUSE' ? `Port ${config.port} jest już zajęty.` : err);
  process.exit(1);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
  server.closeIdleConnections();
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

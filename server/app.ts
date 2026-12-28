import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { config } from './config.js';
import { HttpError, errorHandler } from './http.js';
import { authRouter } from './routes/auth.js';
import { buildingsRouter } from './routes/buildings.js';
import { customAssetsRouter } from './routes/customAssets.js';
import { floorsRouter } from './routes/floors.js';
import { overviewRouter } from './routes/overview.js';
import { usersRouter } from './routes/users.js';

export function createApp() {
  const app = express();
  if (config.trustProxy) app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'", 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"],
          baseUri: ["'self'"]
        }
      }
    })
  );

  app.use(
    '/api',
    rateLimit({
      windowMs: 60 * 1000,
      limit: 400,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Zbyt wiele zapytań. Odczekaj chwilę.' }
    }),
    express.json({ limit: '5mb' }),
    cookieParser()
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/buildings', buildingsRouter);
  app.use('/api/floors', floorsRouter);
  app.use('/api/custom-assets', customAssetsRouter);
  app.use('/api', overviewRouter);
  app.use('/api', () => {
    throw new HttpError(404, 'Nie znaleziono zasobu.');
  });

  // Zbudowany frontend — w trybie deweloperskim serwuje go Vite.
  if (fs.existsSync(config.distDir)) {
    app.use(
      '/assets',
      express.static(path.join(config.distDir, 'assets'), {
        immutable: true,
        maxAge: '1y',
        fallthrough: false
      })
    );
    app.use(express.static(config.distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile('index.html', { root: config.distDir });
    });
  }

  app.use(errorHandler);
  return app;
}

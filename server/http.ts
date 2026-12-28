import crypto from 'node:crypto';
import type { ErrorRequestHandler } from 'express';
import type { z } from 'zod';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

/** Waliduje dane wejściowe; przy błędzie przerywa żądanie odpowiedzią 400. */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new HttpError(400, result.error.issues[0]?.message || 'Nieprawidłowe dane.');
  }
  return result.data;
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  // Błędy parsera body (uszkodzony JSON, zbyt duże żądanie) mają własny status 4xx.
  const status = Number(err?.status);
  if (status === 413) {
    res.status(413).json({ error: 'Przesłane dane są zbyt duże.' });
    return;
  }
  if (status >= 400 && status < 500) {
    res.status(status).json({ error: 'Nieprawidłowe żądanie.' });
    return;
  }
  console.error('[Błąd serwera]', err);
  res.status(500).json({ error: 'Wewnętrzny błąd serwera.' });
};

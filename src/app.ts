import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { ZodError } from 'zod';
import { ClaimsService } from './claims/service.ts';
import type { Db } from './db.ts';
import { AppError } from './errors.ts';
import { claimRoutes } from './routes/claims.ts';
import { referenceRoutes } from './routes/reference.ts';

export interface AppOptions extends FastifyServerOptions {
  /** Directory holding the built web console (web/dist). Served at /app/ when given. */
  webRoot?: string;
}

export function buildApp(db: Db, { webRoot, ...opts }: AppOptions = {}) {
  const app = Fastify(opts);

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: err.issues });
    }
    if (err instanceof AppError) {
      return reply.code(err.statusCode).send({ error: err.code, message: err.message });
    }
    // Prisma unique-constraint violation.
    if (typeof err === 'object' && err !== null && 'code' in err && err.code === 'P2002') {
      return reply.code(409).send({ error: 'CONFLICT', message: 'Record already exists' });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status >= 400 && status < 500) {
      return reply.code(status).send({ error: 'BAD_REQUEST', message: (err as Error).message });
    }
    req.log.error(err);
    return reply.code(500).send({ error: 'INTERNAL_ERROR' });
  });

  app.get('/health', async (req, reply) => {
    try {
      await db.$queryRaw`SELECT 1`;
      return { status: 'ok' };
    } catch (err) {
      req.log.warn({ err }, 'health check: database unreachable');
      return reply.code(503).send({ status: 'unavailable' });
    }
  });

  referenceRoutes(app, db);
  claimRoutes(app, new ClaimsService(db));

  if (webRoot) {
    // The console uses client-side routing under /app/, so unknown /app/* paths get index.html.
    void app.register(fastifyStatic, { root: webRoot, prefix: '/app/' });
    app.get('/', (_req, reply) => reply.redirect('/app/'));
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && req.url.startsWith('/app/')) {
        return reply.sendFile('index.html');
      }
      return reply.code(404).send({ error: 'NOT_FOUND', message: `Route ${req.url} not found` });
    });
  }

  app.addHook('onClose', () => db.$disconnect());
  return app;
}

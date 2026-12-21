// Server entry point. Configured by environment variables (or a .env file in development):
//   DATABASE_URL  Postgres connection string (required)
//   PORT          port to listen on (default 3000)
//   WEB_ROOT      directory of the built console (default web/dist; not served if missing)
import 'dotenv/config';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildApp } from './app.ts';
import { createDb } from './db.ts';

// Serve the built web console if it exists (`npm run build`). In development, use `npm run dev:web`.
const webRoot = resolve(process.env['WEB_ROOT'] ?? 'web/dist');
const app = buildApp(createDb(), {
  logger: true,
  webRoot: existsSync(resolve(webRoot, 'index.html')) ? webRoot : undefined,
});
const port = Number(process.env['PORT'] ?? 3000);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    app.log.info(`${signal} received, shutting down`);
    void app.close().then(() => process.exit(0));
  });
}

await app.listen({ port, host: '0.0.0.0' });

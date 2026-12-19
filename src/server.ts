import 'dotenv/config';
import { buildApp } from './app.ts';
import { createDb } from './db.ts';

const app = buildApp(createDb(), { logger: true });
const port = Number(process.env['PORT'] ?? 3000);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    app.log.info(`${signal} received, shutting down`);
    void app.close().then(() => process.exit(0));
  });
}

await app.listen({ port, host: '0.0.0.0' });

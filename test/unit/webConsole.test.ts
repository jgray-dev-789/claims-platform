// Serving the built console. Uses a stand-in build directory and no database.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.ts';
import type { Db } from '../../src/db.ts';

const webRoot = mkdtempSync(join(tmpdir(), 'web-'));
writeFileSync(join(webRoot, 'index.html'), '<!doctype html><title>console</title>');
writeFileSync(join(webRoot, 'app.js'), 'console.log(1)');

const fakeDb = { $disconnect: async () => {} } as unknown as Db;
const app = buildApp(fakeDb, { webRoot });

afterAll(async () => {
  await app.close();
  rmSync(webRoot, { recursive: true });
});

describe('web console serving', () => {
  it('redirects / to the console', async () => {
    const res = await app.inject('/');
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe('/app/');
  });

  it('serves the console and its assets', async () => {
    const index = await app.inject('/app/');
    expect(index.statusCode).toBe(200);
    expect(index.body).toContain('<title>console</title>');
    expect((await app.inject('/app/app.js')).body).toBe('console.log(1)');
  });

  it('serves index.html for client-side routes', async () => {
    const res = await app.inject('/app/claims/123');
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
  });

  it('still returns JSON 404s outside the console', async () => {
    const res = await app.inject('/nope');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ error: 'NOT_FOUND' });
  });

  it('serves no console when webRoot is not set', async () => {
    const bare = buildApp(fakeDb);
    expect((await bare.inject('/app/')).statusCode).toBe(404);
    await bare.close();
  });
});

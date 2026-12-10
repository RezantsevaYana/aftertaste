import type { Server } from 'node:http';
import express from 'express';
import request from 'supertest';
import { authRateLimit, requestSecurity } from './request-security.js';

const servers: Server[] = [];
afterEach(async () => {
  await Promise.all(
    servers
      .splice(0)
      .map(
        (server) =>
          new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
          ),
      ),
  );
});

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(requestSecurity, authRateLimit);
  app.post(
    [
      '/api/auth/register',
      '/api/auth/password-reset',
      '/api/auth/password-reset/request',
      '/api/auth/password-reset/check',
    ],
    (_req, res) => res.sendStatus(204),
  );
  app.all('/api/auth/login', (_req, res) => res.status(200).json({ ok: true }));
  app.post('/api/auth/password', (_req, res) => res.sendStatus(204));
  app.get('/api/entries', (_req, res) => res.json([]));
  const server = await new Promise<Server>((resolve) => {
    const running = app.listen(0, '127.0.0.1', () => resolve(running));
  });
  servers.push(server);
  return server;
}

describe('Request security', () => {
  it('rejects mutation without custom header but permits ordinary reads', async () => {
    const app = await createApp();
    await request(app).post('/api/auth/login').expect(403);
    await request(app)
      .post('/api/auth/login')
      .set('X-Aftertaste-Request', '1')
      .expect(200);
    const result = await request(app).get('/api/entries').expect(200);
    expect(result.headers['cache-control']).toBe('no-store');
  });

  it('limits attempts independently for client addresses supplied by the trusted proxy', async () => {
    const app = await createApp();
    for (let i = 0; i < 20; i++) {
      await request(app)
        .post('/api/auth/login')
        .set('X-Aftertaste-Request', '1')
        .set('X-Forwarded-For', '192.0.2.21')
        .expect(200);
    }
    const blocked = await request(app)
      .post('/api/auth/login')
      .set('X-Aftertaste-Request', '1')
      .set('X-Forwarded-For', '192.0.2.21')
      .expect(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    await request(app)
      .post('/api/auth/login')
      .set('X-Aftertaste-Request', '1')
      .set('X-Forwarded-For', '192.0.2.22')
      .expect(200);
    await request(app)
      .get('/api/entries')
      .set('X-Forwarded-For', '192.0.2.21')
      .expect(200);
  });

  it('protects password changes with the custom header and attempt limit', async () => {
    const app = await createApp();
    await request(app).post('/api/auth/password').expect(403);
    for (let i = 0; i < 20; i++) {
      await request(app)
        .post('/api/auth/password')
        .set('X-Aftertaste-Request', '1')
        .set('X-Forwarded-For', '192.0.2.23')
        .expect(204);
    }
    await request(app)
      .post('/api/auth/password')
      .set('X-Aftertaste-Request', '1')
      .set('X-Forwarded-For', '192.0.2.23')
      .expect(429);
  });
});

describe('Equivalent auth routes', () => {
  const paths = [
    '/api/auth/login',
    '/api/auth/register',
    '/api/auth/password',
    '/api/auth/password-reset',
    '/api/auth/password-reset/request',
    '/api/auth/password-reset/check',
  ];
  it.each(paths)(
    'shares one rate limit across equivalent variants of %s',
    async (path) => {
      const app = await createApp();
      const ip = `192.0.2.${100 + paths.indexOf(path)}`;
      for (let index = 0; index < 20; index++) {
        const variant = index % 2 ? path.toUpperCase() + '/' : path;
        const response = await request(app)
          .post(variant)
          .set('X-Aftertaste-Request', '1')
          .set('X-Forwarded-For', ip);
        expect(response.status).toBeLessThan(400);
      }
      for (const variant of [
        path,
        path + '/',
        path.toUpperCase(),
        path.toUpperCase() + '/',
      ]) {
        await request(app)
          .post(variant)
          .set('X-Aftertaste-Request', '1')
          .set('X-Forwarded-For', ip)
          .expect(429);
      }
    },
  );
  it.each(paths)(
    'requires the CSRF header for every case/slash variant of %s',
    async (path) => {
      const app = await createApp();
      for (const variant of [
        path,
        path + '/',
        path.toUpperCase(),
        path.toUpperCase() + '/',
      ]) {
        const response = await request(app).post(variant).expect(403);
        expect(response.headers['cache-control']).toBe('no-store');
      }
    },
  );
});

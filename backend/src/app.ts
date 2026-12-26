import cors from '@fastify/cors';
import Fastify from 'fastify';
import { ZodError } from 'zod';
import { env } from './config/env.js';
import { routes } from './routes/index.js';
import { ConflictError } from './services/application.service.js';

export async function buildApp() {
  const app = Fastify({ logger: { level: 'info' } });

  await app.register(cors, {
    origin: env.CORS_ORIGIN.split(','),
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  if (env.API_KEY) {
    app.addHook('onRequest', async (req, reply) => {
      if (req.url === '/health' || req.method === 'OPTIONS') return;
      if (req.headers['x-api-key'] !== env.API_KEY) {
        return reply.code(401).send({ error: 'API key inválida' });
      }
    });
  }

  app.setErrorHandler((error, _req, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({ error: 'Dados inválidos', issues: error.issues });
    }
    if (error instanceof ConflictError) {
      return reply.code(409).send({ error: error.message, existing_id: error.existingId });
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500) app.log.error(error);
    return reply.code(status).send({ error: (error as Error).message });
  });

  await app.register(routes);
  return app;
}

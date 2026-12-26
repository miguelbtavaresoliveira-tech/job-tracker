import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().default(3333),
  HOST: z.string().default('127.0.0.1'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  DB_HOST: z.string().default('127.0.0.1'),
  DB_PORT: z.coerce.number().default(3306),
  DB_USER: z.string().default('root'),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z.string().default('job_tracker'),
  // MySQL 8 (caching_sha2_password) sem TLS: permite buscar a chave RSA do servidor.
  // Só é aplicado quando DB_HOST é a própria máquina (localhost/127.0.0.1/::1).
  DB_ALLOW_PUBLIC_KEY_RETRIEVAL: z
    .enum(['true', 'false', '1', '0', ''])
    .default('false')
    .transform((v) => v === 'true' || v === '1'),
  API_KEY: z.string().optional(),
});

export const env = envSchema.parse(process.env);

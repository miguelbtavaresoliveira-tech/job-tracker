import type { ConnectionOptions } from 'mysql2';
import { env } from './env.js';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function allowPublicKeyRetrieval() {
  if (!env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL) return false;
  if (!LOOPBACK_HOSTS.has(env.DB_HOST)) {
    console.warn(
      `DB_ALLOW_PUBLIC_KEY_RETRIEVAL ignorado: só vale para conexões locais (DB_HOST=${env.DB_HOST}). ` +
        'Para um servidor remoto, use TLS.',
    );
    return false;
  }
  return true;
}

/** Opções de conexão comuns à aplicação e à migração. */
export const dbConnectionOptions: ConnectionOptions = {
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  allowPublicKeyRetrieval: allowPublicKeyRetrieval(),
};

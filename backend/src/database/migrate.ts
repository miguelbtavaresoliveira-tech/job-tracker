import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import { env } from '../config/env.js';

async function migrate() {
  const conn = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    multipleStatements: true,
  });
  await conn.query(
    `CREATE DATABASE IF NOT EXISTS \`${env.DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  );
  await conn.query(`USE \`${env.DB_NAME}\``);
  const sql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await conn.query(sql);
  await conn.end();
  console.log(`Banco "${env.DB_NAME}" pronto.`);
}

migrate().catch((err) => {
  console.error('Falha na migração:', err);
  process.exit(1);
});

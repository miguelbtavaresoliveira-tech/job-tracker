import mysql from 'mysql2/promise';
import { dbConnectionOptions } from '../config/database.js';
import { env } from '../config/env.js';

export const pool = mysql.createPool({
  ...dbConnectionOptions,
  database: env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
  timezone: 'Z',
});

// Garante que CURRENT_TIMESTAMP/NOW() gravem em UTC, independente do fuso do servidor MySQL
pool.on('connection', (conn) => {
  conn.query("SET time_zone = '+00:00'");
});

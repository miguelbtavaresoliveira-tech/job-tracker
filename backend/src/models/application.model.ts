import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../database/connection.js';
import {
  ACTIVE_STATUSES,
  type CreateApplicationInput,
  type ListQuery,
  type Status,
  type UpdateApplicationInput,
} from '../schemas/application.schema.js';

export interface ApplicationRow extends RowDataPacket {
  id: number;
  company: string;
  title: string;
  url: string | null;
  location: string | null;
  work_mode: 'remote' | 'hybrid' | 'onsite' | null;
  seniority: string | null;
  salary_range: string | null;
  source: string | null;
  status: Status;
  applied_at: string | null;
  next_action: string | null;
  next_action_at: string | null;
  description: string | null;
  notes: string | null;
  tracking_enabled: number;
  page_hash: string | null;
  page_snapshot: string | null;
  last_checked_at: string | null;
  last_check_status: string | null;
  created_at: string;
  updated_at: string;
}

const EDITABLE_FIELDS = [
  'company', 'title', 'url', 'location', 'work_mode', 'seniority', 'salary_range',
  'source', 'applied_at', 'next_action', 'next_action_at', 'description', 'notes',
  'tracking_enabled',
] as const;

function toMysqlDatetime(value: string | null | undefined) {
  if (!value) return value ?? null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toISOString().slice(0, 19).replace('T', ' ');
}

function normalize(field: string, value: unknown) {
  if (field === 'next_action_at') return toMysqlDatetime(value as string | null);
  if (field === 'tracking_enabled') return value ? 1 : 0;
  return value ?? null;
}

export const ApplicationModel = {
  async findAll(query: ListQuery) {
    const where: string[] = [];
    const params: unknown[] = [];

    if (query.status) {
      const statuses = query.status.split(',').map((s) => s.trim()).filter(Boolean);
      where.push(`status IN (${statuses.map(() => '?').join(',')})`);
      params.push(...statuses);
    }
    if (query.active === 'true') {
      where.push(`status IN (${ACTIVE_STATUSES.map(() => '?').join(',')})`);
      params.push(...ACTIVE_STATUSES);
    } else if (query.active === 'false') {
      where.push(`status NOT IN (${ACTIVE_STATUSES.map(() => '?').join(',')})`);
      params.push(...ACTIVE_STATUSES);
    }
    if (query.q) {
      where.push('(company LIKE ? OR title LIKE ? OR notes LIKE ?)');
      const like = `%${query.q}%`;
      params.push(like, like, like);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    // sort/order vêm de enum validado pelo zod, então é seguro interpolar
    const nullsLast = query.sort === 'next_action_at' ? `${query.sort} IS NULL, ` : '';
    const [rows] = await pool.query<ApplicationRow[]>(
      `SELECT * FROM applications ${whereSql}
       ORDER BY ${nullsLast}${query.sort} ${query.order}, id DESC
       LIMIT ? OFFSET ?`,
      [...params, query.limit, query.offset],
    );
    const [[{ total }]] = await pool.query<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) AS total FROM applications ${whereSql}`,
      params,
    );
    return { rows, total: Number(total) };
  },

  async findById(id: number) {
    const [rows] = await pool.query<ApplicationRow[]>('SELECT * FROM applications WHERE id = ?', [id]);
    return rows[0] ?? null;
  },

  async findByUrl(url: string) {
    const [rows] = await pool.query<ApplicationRow[]>('SELECT * FROM applications WHERE url = ? LIMIT 1', [url]);
    return rows[0] ?? null;
  },

  async create(input: CreateApplicationInput) {
    const fields = [...EDITABLE_FIELDS, 'status'] as const;
    const data = fields.map((f) => normalize(f, (input as Record<string, unknown>)[f]));
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO applications (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
      data,
    );
    return result.insertId;
  },

  async update(id: number, input: UpdateApplicationInput) {
    const sets: string[] = [];
    const params: unknown[] = [];
    for (const field of EDITABLE_FIELDS) {
      if (field in input && (input as Record<string, unknown>)[field] !== undefined) {
        sets.push(`${field} = ?`);
        params.push(normalize(field, (input as Record<string, unknown>)[field]));
      }
    }
    if (!sets.length) return;
    await pool.query(`UPDATE applications SET ${sets.join(', ')} WHERE id = ?`, [...params, id]);
  },

  async updateStatus(id: number, status: Status) {
    await pool.query('UPDATE applications SET status = ? WHERE id = ?', [status, id]);
  },

  async saveCheckResult(id: number, data: { hash: string | null; snapshot: string | null; status: string }) {
    if (data.hash === null) {
      // erro na verificação: não sobrescreve o snapshot anterior
      await pool.query(
        'UPDATE applications SET last_checked_at = UTC_TIMESTAMP(), last_check_status = ? WHERE id = ?',
        [data.status, id],
      );
      return;
    }
    await pool.query(
      `UPDATE applications
         SET page_hash = ?, page_snapshot = ?, last_checked_at = UTC_TIMESTAMP(), last_check_status = ?
       WHERE id = ?`,
      [data.hash, data.snapshot, data.status, id],
    );
  },

  async findDueForCheck(olderThanHours: number) {
    const [rows] = await pool.query<ApplicationRow[]>(
      `SELECT * FROM applications
        WHERE tracking_enabled = 1 AND url IS NOT NULL
          AND status IN (${ACTIVE_STATUSES.map(() => '?').join(',')})
          AND (last_checked_at IS NULL OR last_checked_at < UTC_TIMESTAMP() - INTERVAL ? HOUR)
        ORDER BY last_checked_at IS NULL DESC, last_checked_at ASC`,
      [...ACTIVE_STATUSES, olderThanHours],
    );
    return rows;
  },

  async remove(id: number) {
    const [result] = await pool.query<ResultSetHeader>('DELETE FROM applications WHERE id = ?', [id]);
    return result.affectedRows > 0;
  },

  async stats() {
    const [byStatus] = await pool.query<(RowDataPacket & { status: Status; count: number })[]>(
      'SELECT status, COUNT(*) AS count FROM applications GROUP BY status',
    );
    const [[week]] = await pool.query<(RowDataPacket & { count: number })[]>(
      'SELECT COUNT(*) AS count FROM applications WHERE applied_at >= CURDATE() - INTERVAL 7 DAY',
    );
    const [upcoming] = await pool.query<ApplicationRow[]>(
      `SELECT * FROM applications
        WHERE next_action_at IS NOT NULL AND status IN (${ACTIVE_STATUSES.map(() => '?').join(',')})
        ORDER BY next_action_at ASC LIMIT 10`,
      ACTIVE_STATUSES,
    );
    return { byStatus, appliedLast7Days: Number(week.count), upcoming };
  },
};

import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../database/connection.js';
import type { Author, EventType } from '../schemas/application.schema.js';

export interface EventRow extends RowDataPacket {
  id: number;
  application_id: number;
  type: EventType;
  title: string;
  description: string | null;
  metadata: unknown;
  author: Author;
  occurred_at: string;
  created_at: string;
}

export interface NewEvent {
  application_id: number;
  type: EventType;
  title: string;
  description?: string | null;
  metadata?: Record<string, unknown> | null;
  author?: Author;
  occurred_at?: string | null;
}

function toMysqlDatetime(value?: string | null) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 19).replace('T', ' ');
}

export const EventModel = {
  async findByApplication(applicationId: number) {
    const [rows] = await pool.query<EventRow[]>(
      'SELECT * FROM application_events WHERE application_id = ? ORDER BY occurred_at DESC, id DESC',
      [applicationId],
    );
    return rows;
  },

  async recent(limit: number, sinceIso?: string) {
    const params: unknown[] = [];
    let where = '';
    const since = toMysqlDatetime(sinceIso);
    if (since) {
      where = 'WHERE e.created_at >= ?';
      params.push(since);
    }
    const [rows] = await pool.query<(EventRow & { company: string; job_title: string })[]>(
      `SELECT e.*, a.company, a.title AS job_title
         FROM application_events e JOIN applications a ON a.id = e.application_id
         ${where}
        ORDER BY e.created_at DESC, e.id DESC LIMIT ?`,
      [...params, limit],
    );
    return rows;
  },

  async create(event: NewEvent) {
    const occurred = toMysqlDatetime(event.occurred_at);
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO application_events (application_id, type, title, description, metadata, author, occurred_at)
       VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, UTC_TIMESTAMP()))`,
      [
        event.application_id,
        event.type,
        event.title,
        event.description ?? null,
        event.metadata ? JSON.stringify(event.metadata) : null,
        event.author ?? 'user',
        occurred,
      ],
    );
    return result.insertId;
  },

  async remove(id: number) {
    const [result] = await pool.query<ResultSetHeader>('DELETE FROM application_events WHERE id = ?', [id]);
    return result.affectedRows > 0;
  },
};

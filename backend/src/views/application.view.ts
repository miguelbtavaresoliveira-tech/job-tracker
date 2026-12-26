import type { ApplicationRow } from '../models/application.model.js';
import type { EventRow } from '../models/event.model.js';

/** Converte 'YYYY-MM-DD HH:MM:SS' (UTC no banco) para ISO 8601. */
const iso = (value: string | null) => (value ? `${value.replace(' ', 'T')}Z` : null);

function parseJson(value: unknown) {
  if (value == null) return null;
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch { return value; }
  }
  return value;
}

export const ApplicationView = {
  summary(row: ApplicationRow) {
    return {
      id: row.id,
      company: row.company,
      title: row.title,
      url: row.url,
      location: row.location,
      work_mode: row.work_mode,
      seniority: row.seniority,
      salary_range: row.salary_range,
      source: row.source,
      status: row.status,
      applied_at: row.applied_at,
      next_action: row.next_action,
      next_action_at: iso(row.next_action_at),
      tracking_enabled: Boolean(row.tracking_enabled),
      last_checked_at: iso(row.last_checked_at),
      last_check_status: row.last_check_status,
      created_at: iso(row.created_at),
      updated_at: iso(row.updated_at),
    };
  },

  detail(row: ApplicationRow, events: EventRow[]) {
    return {
      ...ApplicationView.summary(row),
      description: row.description,
      notes: row.notes,
      has_snapshot: Boolean(row.page_snapshot),
      events: events.map(EventView.render),
    };
  },

  list(rows: ApplicationRow[], total: number, limit: number, offset: number) {
    return { data: rows.map(ApplicationView.summary), total, limit, offset };
  },
};

export const EventView = {
  render(row: EventRow & { company?: string; job_title?: string }) {
    return {
      id: row.id,
      application_id: row.application_id,
      type: row.type,
      title: row.title,
      description: row.description,
      metadata: parseJson(row.metadata),
      author: row.author,
      occurred_at: iso(row.occurred_at),
      created_at: iso(row.created_at),
      ...(row.company ? { company: row.company, job_title: row.job_title } : {}),
    };
  },
};

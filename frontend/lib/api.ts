export const STATUSES = [
  'saved', 'applied', 'screening', 'interview', 'technical_test',
  'offer', 'hired', 'rejected', 'withdrawn', 'closed',
] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<Status, string> = {
  saved: 'Salva', applied: 'Inscrito', screening: 'Triagem', interview: 'Entrevista',
  technical_test: 'Teste técnico', offer: 'Proposta', hired: 'Contratado',
  rejected: 'Reprovado', withdrawn: 'Desisti', closed: 'Vaga encerrada',
};

export const ACTIVE_STATUSES: Status[] = ['saved', 'applied', 'screening', 'interview', 'technical_test', 'offer'];

export const WORK_MODE_LABELS = { remote: 'Remoto', hybrid: 'Híbrido', onsite: 'Presencial' } as const;
export type WorkMode = keyof typeof WORK_MODE_LABELS;

export const EVENT_TYPE_LABELS: Record<string, string> = {
  created: 'Criada', status_change: 'Status', note: 'Anotação', interview: 'Entrevista',
  email: 'E-mail', contact: 'Contato', page_change: 'Página mudou',
  posting_closed: 'Vaga encerrada', check_error: 'Erro de verificação', task: 'Tarefa',
};

export interface Application {
  id: number;
  company: string;
  title: string;
  url: string | null;
  location: string | null;
  work_mode: WorkMode | null;
  seniority: string | null;
  salary_range: string | null;
  source: string | null;
  status: Status;
  applied_at: string | null;
  next_action: string | null;
  next_action_at: string | null;
  tracking_enabled: boolean;
  last_checked_at: string | null;
  last_check_status: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppEvent {
  id: number;
  application_id: number;
  type: string;
  title: string;
  description: string | null;
  metadata: Record<string, unknown> | null;
  author: 'user' | 'claude' | 'system';
  occurred_at: string;
  created_at: string;
  company?: string;
  job_title?: string;
}

export interface ApplicationDetail extends Application {
  description: string | null;
  notes: string | null;
  has_snapshot: boolean;
  events: AppEvent[];
}

export interface Stats {
  total: number;
  by_status: Record<Status, number>;
  applied_last_7_days: number;
  upcoming_actions: Application[];
}

export interface CheckResult {
  outcome: 'baseline' | 'unchanged' | 'changed' | 'closed' | 'error' | 'skipped';
  http_status?: number;
  message?: string;
}

const BASE = (process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:3333').replace(/\/$/, '');
const KEY = process.env.NEXT_PUBLIC_API_KEY;

export class ApiError extends Error {
  constructor(message: string, public status: number, public body: unknown) { super(message); }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    cache: 'no-store',
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(KEY ? { 'x-api-key': KEY } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError((data as { error?: string })?.error ?? `Erro ${res.status}`, res.status, data);
  return data as T;
}

export type ApplicationInput = Partial<Omit<Application, 'id' | 'created_at' | 'updated_at' | 'last_checked_at' | 'last_check_status'>> & {
  description?: string | null;
  notes?: string | null;
};

export const api = {
  stats: () => request<Stats>('GET', '/stats'),
  list: (params: Record<string, string | undefined> = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
    return request<{ data: Application[]; total: number }>('GET', `/applications?${qs}`);
  },
  get: (id: number) => request<ApplicationDetail>('GET', `/applications/${id}`),
  create: (input: ApplicationInput) => request<ApplicationDetail>('POST', '/applications', input),
  update: (id: number, input: ApplicationInput) => request<ApplicationDetail>('PATCH', `/applications/${id}`, input),
  setStatus: (id: number, status: Status, note?: string) =>
    request<ApplicationDetail>('PATCH', `/applications/${id}/status`, { status, note: note || undefined }),
  remove: (id: number) => request<void>('DELETE', `/applications/${id}`),
  addEvent: (id: number, input: { type: string; title: string; description?: string; occurred_at?: string }) =>
    request<AppEvent>('POST', `/applications/${id}/events`, input),
  removeEvent: (id: number) => request<void>('DELETE', `/events/${id}`),
  check: (id: number) => request<CheckResult>('POST', `/applications/${id}/check`),
  checkDue: () => request<{ checked: number; changed: number; closed: number; errors: number }>('POST', '/tracking/check-due?olderThanHours=0'),
  recent: (limit = 100) => request<AppEvent[]>('GET', `/events/recent?limit=${limit}`),
};

export function formatDate(value: string | null, withTime = false) {
  if (!value) return '—';
  const d = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  return d.toLocaleString('pt-BR', withTime
    ? { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: '2-digit', year: 'numeric' });
}

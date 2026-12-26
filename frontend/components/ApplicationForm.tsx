'use client';

import { useState, type FormEvent } from 'react';
import {
  STATUSES, STATUS_LABELS, WORK_MODE_LABELS,
  type ApplicationDetail, type ApplicationInput, type Status, type WorkMode,
} from '@/lib/api';

interface Props {
  initial?: Partial<ApplicationDetail>;
  showStatus?: boolean;
  submitLabel: string;
  onSubmit: (input: ApplicationInput) => Promise<void>;
}

const toLocalInput = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export function ApplicationForm({ initial = {}, showStatus = false, submitLabel, onSubmit }: Props) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const str = (k: string) => {
      const v = String(f.get(k) ?? '').trim();
      return v === '' ? null : v;
    };
    const nextAt = str('next_action_at');
    const input: ApplicationInput = {
      company: str('company') ?? '',
      title: str('title') ?? '',
      url: str('url'),
      location: str('location'),
      work_mode: str('work_mode') as WorkMode | null,
      seniority: str('seniority'),
      salary_range: str('salary_range'),
      source: str('source'),
      applied_at: str('applied_at'),
      next_action: str('next_action'),
      next_action_at: nextAt ? new Date(nextAt).toISOString() : null,
      description: str('description'),
      notes: str('notes'),
      tracking_enabled: f.get('tracking_enabled') === 'on',
      ...(showStatus ? { status: (str('status') ?? 'applied') as Status } : {}),
    };
    setSaving(true);
    setError(null);
    try {
      await onSubmit(input);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <form className="form card" onSubmit={handleSubmit}>
      <div className="grid-2">
        <label>Empresa *<input name="company" required defaultValue={initial.company ?? ''} /></label>
        <label>Cargo *<input name="title" required defaultValue={initial.title ?? ''} /></label>
      </div>
      <label>Link da vaga<input name="url" type="url" placeholder="https://..." defaultValue={initial.url ?? ''} /></label>
      <div className="grid-3">
        <label>Local<input name="location" defaultValue={initial.location ?? ''} /></label>
        <label>Modelo
          <select name="work_mode" defaultValue={initial.work_mode ?? ''}>
            <option value="">—</option>
            {Object.entries(WORK_MODE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label>Senioridade<input name="seniority" defaultValue={initial.seniority ?? ''} /></label>
      </div>
      <div className="grid-3">
        <label>Faixa salarial<input name="salary_range" defaultValue={initial.salary_range ?? ''} /></label>
        <label>Origem<input name="source" placeholder="LinkedIn, Gupy, indicação..." defaultValue={initial.source ?? ''} /></label>
        <label>Data da inscrição<input name="applied_at" type="date" defaultValue={initial.applied_at ?? (initial.id ? '' : today)} /></label>
      </div>
      {showStatus && (
        <label>Status
          <select name="status" defaultValue={initial.status ?? 'applied'}>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </label>
      )}
      <div className="grid-2">
        <label>Próxima ação<input name="next_action" defaultValue={initial.next_action ?? ''} /></label>
        <label>Quando<input name="next_action_at" type="datetime-local" defaultValue={toLocalInput(initial.next_action_at)} /></label>
      </div>
      <label>Descrição da vaga<textarea name="description" rows={6} defaultValue={initial.description ?? ''} /></label>
      <label>Notas<textarea name="notes" rows={3} defaultValue={initial.notes ?? ''} /></label>
      <label className="checkbox">
        <input name="tracking_enabled" type="checkbox" defaultChecked={initial.tracking_enabled ?? true} />
        Acompanhar mudanças na página da vaga
      </label>
      {error && <p className="error">{error}</p>}
      <div><button className="btn primary" disabled={saving}>{saving ? 'Salvando...' : submitLabel}</button></div>
    </form>
  );
}

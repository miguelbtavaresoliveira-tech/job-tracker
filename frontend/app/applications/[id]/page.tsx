'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApplicationForm } from '@/components/ApplicationForm';
import { StatusBadge } from '@/components/StatusBadge';
import {
  EVENT_TYPE_LABELS, STATUSES, STATUS_LABELS, WORK_MODE_LABELS, api, formatDate,
  type ApplicationDetail, type AppEvent, type Status,
} from '@/lib/api';

const AUTHOR_LABEL = { user: 'Você', claude: 'Claude', system: 'Sistema' };

function EventDiff({ event }: { event: AppEvent }) {
  const m = event.metadata as { added?: string[]; removed?: string[] } | null;
  if (event.type !== 'page_change' || !m) return null;
  return (
    <details className="diff">
      <summary>Ver mudanças</summary>
      {m.removed?.map((l, i) => <div key={`r${i}`} className="del">− {l}</div>)}
      {m.added?.map((l, i) => <div key={`a${i}`} className="add">+ {l}</div>)}
    </details>
  );
}

export default function ApplicationPage() {
  const { id: rawId } = useParams<{ id: string }>();
  const id = Number(rawId);
  const router = useRouter();
  const [app, setApp] = useState<ApplicationDetail | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setApp(await api.get(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro');
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  async function changeStatus(status: Status) {
    if (!app || status === app.status) return;
    const note = prompt(`Mudar para "${STATUS_LABELS[status]}". Alguma observação? (opcional)`);
    if (note === null) return;
    setApp(await api.setStatus(id, status, note));
  }

  async function addEvent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const when = String(f.get('occurred_at') || '');
    await api.addEvent(id, {
      type: String(f.get('type')),
      title: String(f.get('title')),
      description: String(f.get('description') || '') || undefined,
      occurred_at: when ? new Date(when).toISOString() : undefined,
    });
    form.reset();
    await load();
  }

  async function check() {
    setBusy(true);
    setInfo(null);
    try {
      const r = await api.check(id);
      const labels = {
        baseline: 'Primeira captura da página salva.', unchanged: 'Nada mudou na página.',
        changed: 'A página mudou! Veja na linha do tempo.', closed: 'A vaga parece ter sido encerrada.',
        error: `Erro ao acessar a página${r.message ? `: ${r.message}` : ''}.`, skipped: 'Sem URL para verificar.',
      };
      setInfo(labels[r.outcome]);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm('Excluir essa candidatura e todo o histórico?')) return;
    await api.remove(id);
    router.push('/');
  }

  if (error) return <div className="card error">{error}</div>;
  if (!app) return <p className="muted">Carregando...</p>;

  if (editing) {
    return (
      <>
        <h1>Editar candidatura</h1>
        <ApplicationForm
          initial={app}
          submitLabel="Salvar"
          onSubmit={async (input) => {
            setApp(await api.update(id, input));
            setEditing(false);
          }}
        />
        <button className="btn" onClick={() => setEditing(false)}>Cancelar</button>
      </>
    );
  }

  return (
    <>
      <p><Link href="/">← Voltar</Link></p>
      <div className="detail-head">
        <div>
          <h1>{app.title}</h1>
          <p className="subtitle">{app.company} {app.location && `· ${app.location}`} {app.work_mode && `· ${WORK_MODE_LABELS[app.work_mode]}`}</p>
        </div>
        <StatusBadge status={app.status} />
      </div>

      <div className="detail-grid">
        <section className="card">
          <h2>Status</h2>
          <div className="chips">
            {STATUSES.map((s) => (
              <button key={s} className={`chip ${app.status === s ? 'on' : ''}`} onClick={() => changeStatus(s)}>{STATUS_LABELS[s]}</button>
            ))}
          </div>

          <dl className="facts">
            <dt>Inscrição</dt><dd>{formatDate(app.applied_at)}</dd>
            <dt>Senioridade</dt><dd>{app.seniority ?? '—'}</dd>
            <dt>Salário</dt><dd>{app.salary_range ?? '—'}</dd>
            <dt>Origem</dt><dd>{app.source ?? '—'}</dd>
            <dt>Próxima ação</dt><dd>{app.next_action ? `${app.next_action} (${formatDate(app.next_action_at, true)})` : '—'}</dd>
            <dt>Link</dt><dd>{app.url ? <a href={app.url} target="_blank" rel="noreferrer">Abrir vaga ↗</a> : '—'}</dd>
            <dt>Monitoramento</dt>
            <dd>
              {app.tracking_enabled ? 'Ativo' : 'Desligado'} · última verificação {formatDate(app.last_checked_at, true)}
              {app.last_check_status && ` (${app.last_check_status})`}
            </dd>
          </dl>

          <div className="row">
            <button className="btn" onClick={() => setEditing(true)}>Editar</button>
            {app.url && <button className="btn" onClick={check} disabled={busy}>{busy ? 'Verificando...' : 'Verificar página agora'}</button>}
            <button className="btn danger" onClick={remove}>Excluir</button>
          </div>
          {info && <p className="muted">{info}</p>}

          {app.notes && (<><h3>Notas</h3><p className="pre">{app.notes}</p></>)}
          {app.description && (
            <details><summary>Descrição da vaga</summary><p className="pre">{app.description}</p></details>
          )}
        </section>

        <section className="card">
          <h2>Linha do tempo</h2>
          <form className="event-form" onSubmit={addEvent}>
            <div className="grid-2">
              <select name="type" defaultValue="note">
                {['note', 'interview', 'email', 'contact', 'task'].map((t) => <option key={t} value={t}>{EVENT_TYPE_LABELS[t]}</option>)}
              </select>
              <input name="occurred_at" type="datetime-local" title="Quando (padrão: agora)" />
            </div>
            <input name="title" placeholder="Ex.: Entrevista com RH marcada" required />
            <textarea name="description" rows={2} placeholder="Detalhes (opcional)" />
            <button className="btn primary small">Adicionar</button>
          </form>

          <ol className="timeline">
            {app.events.map((ev) => (
              <li key={ev.id} className={`ev ev-${ev.type}`}>
                <div className="ev-head">
                  <span className="ev-type">{EVENT_TYPE_LABELS[ev.type] ?? ev.type}</span>
                  <span className={`author author-${ev.author}`}>{AUTHOR_LABEL[ev.author]}</span>
                  <span className="muted">{formatDate(ev.occurred_at, true)}</span>
                </div>
                <strong>{ev.title}</strong>
                {ev.description && <p className="pre">{ev.description}</p>}
                <EventDiff event={ev} />
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}

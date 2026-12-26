'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { StatusBadge } from '@/components/StatusBadge';
import {
  ACTIVE_STATUSES, STATUSES, STATUS_LABELS, WORK_MODE_LABELS, api, formatDate,
  type Application, type Stats,
} from '@/lib/api';

type Filter = 'active' | 'all' | (typeof STATUSES)[number];

export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [apps, setApps] = useState<Application[]>([]);
  const [filter, setFilter] = useState<Filter>('active');
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [s, list] = await Promise.all([
        api.stats(),
        api.list({
          active: filter === 'active' ? 'true' : undefined,
          status: filter !== 'active' && filter !== 'all' ? filter : undefined,
          q: q || undefined,
          limit: '500',
        }),
      ]);
      setStats(s);
      setApps(list.data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível falar com a API');
    }
  }, [filter, q]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  async function checkAll() {
    setChecking(true);
    setMessage(null);
    try {
      const r = await api.checkDue();
      setMessage(`${r.checked} verificadas · ${r.changed} mudaram · ${r.closed} encerradas · ${r.errors} erros`);
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Erro');
    } finally {
      setChecking(false);
    }
  }

  const activeCount = stats ? ACTIVE_STATUSES.reduce((n, s) => n + stats.by_status[s], 0) : 0;

  return (
    <>
      {error && <div className="card error">⚠ {error}. O backend está rodando em {process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:3333'}?</div>}

      {stats && (
        <section className="stats">
          <div className="stat"><span>{stats.total}</span>Total</div>
          <div className="stat"><span>{activeCount}</span>Em andamento</div>
          <div className="stat"><span>{stats.by_status.interview + stats.by_status.technical_test}</span>Entrevistas / testes</div>
          <div className="stat"><span>{stats.by_status.offer + stats.by_status.hired}</span>Propostas</div>
          <div className="stat"><span>{stats.applied_last_7_days}</span>Últimos 7 dias</div>
        </section>
      )}

      {stats && stats.upcoming_actions.length > 0 && (
        <section className="card">
          <h2>Próximas ações</h2>
          <ul className="upcoming">
            {stats.upcoming_actions.map((a) => (
              <li key={a.id} className={a.next_action_at && new Date(a.next_action_at) < new Date() ? 'overdue' : ''}>
                <strong>{formatDate(a.next_action_at, true)}</strong>{' '}
                <Link href={`/applications/${a.id}`}>{a.company} — {a.title}</Link>: {a.next_action ?? 'sem descrição'}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="toolbar">
        <div className="chips">
          {(['active', 'all', ...STATUSES] as Filter[]).map((f) => (
            <button key={f} className={`chip ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>
              {f === 'active' ? 'Em andamento' : f === 'all' ? 'Todas' : STATUS_LABELS[f]}
              {stats && f !== 'active' && f !== 'all' ? ` (${stats.by_status[f]})` : ''}
            </button>
          ))}
        </div>
        <div className="row">
          <input placeholder="Buscar empresa, cargo..." value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn" onClick={checkAll} disabled={checking}>
            {checking ? 'Verificando...' : 'Verificar vagas'}
          </button>
        </div>
      </section>
      {message && <p className="muted">{message}</p>}

      <table className="table card">
        <thead>
          <tr><th>Empresa / cargo</th><th>Status</th><th>Modelo</th><th>Inscrição</th><th>Próxima ação</th><th>Página</th></tr>
        </thead>
        <tbody>
          {apps.map((a) => (
            <tr key={a.id}>
              <td>
                <Link href={`/applications/${a.id}`}><strong>{a.company}</strong><br /><span className="muted">{a.title}</span></Link>
              </td>
              <td><StatusBadge status={a.status} /></td>
              <td>{a.work_mode ? WORK_MODE_LABELS[a.work_mode] : '—'}</td>
              <td>{formatDate(a.applied_at)}</td>
              <td>{a.next_action ? <>{a.next_action}<br /><span className="muted">{formatDate(a.next_action_at, true)}</span></> : '—'}</td>
              <td>
                <span className={`dot dot-${a.last_check_status ?? 'none'}`} title={a.last_check_status ?? 'nunca verificada'} />
                <span className="muted">{a.last_checked_at ? formatDate(a.last_checked_at, true) : 'nunca'}</span>
              </td>
            </tr>
          ))}
          {apps.length === 0 && !error && (
            <tr><td colSpan={6} className="muted center">Nenhuma candidatura. <Link href="/applications/new">Registrar a primeira</Link></td></tr>
          )}
        </tbody>
      </table>
    </>
  );
}

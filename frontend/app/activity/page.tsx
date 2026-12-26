'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { EVENT_TYPE_LABELS, api, formatDate, type AppEvent } from '@/lib/api';

const AUTHOR_LABEL = { user: 'Você', claude: 'Claude', system: 'Sistema' };

export default function Activity() {
  const [events, setEvents] = useState<AppEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.recent(200).then(setEvents).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="card error">{error}</div>;
  if (!events) return <p className="muted">Carregando...</p>;

  return (
    <>
      <h1>Atividade recente</h1>
      <ol className="timeline card">
        {events.map((ev) => (
          <li key={ev.id} className={`ev ev-${ev.type}`}>
            <div className="ev-head">
              <span className="ev-type">{EVENT_TYPE_LABELS[ev.type] ?? ev.type}</span>
              <span className={`author author-${ev.author}`}>{AUTHOR_LABEL[ev.author]}</span>
              <span className="muted">{formatDate(ev.created_at, true)}</span>
            </div>
            <Link href={`/applications/${ev.application_id}`}><strong>{ev.company}</strong> — {ev.job_title}</Link>
            <div>{ev.title}</div>
          </li>
        ))}
        {events.length === 0 && <li className="muted">Nada por aqui ainda.</li>}
      </ol>
    </>
  );
}

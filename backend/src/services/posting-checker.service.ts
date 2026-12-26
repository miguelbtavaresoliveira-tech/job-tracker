import { createHash } from 'node:crypto';
import { ApplicationModel, type ApplicationRow } from '../models/application.model.js';
import { EventModel } from '../models/event.model.js';

const CLOSED_PATTERNS = [
  /vaga (encerrada|expirada|finalizada|fechada)/i,
  /inscri[çc][õo]es encerradas/i,
  /n[ãa]o (est[áa] mais|se encontra) dispon[íi]vel/i,
  /processo seletivo (encerrado|finalizado)/i,
  /no longer (accepting applications|available|open)/i,
  /(this|the) (job|position|posting) (has been|is) (closed|filled|expired|removed)/i,
  /position has been filled/i,
  /job (is )?expired/i,
];

// Linhas que mudam sozinhas (tempo relativo, contadores) e geram falso positivo
const NOISE_PATTERNS = [
  // obs.: \b do JS não reconhece letras acentuadas, por isso (^|\s) em vez de \b
  /(^|\s)h[áa]\s+(\d+|um|uma|alguns|algumas|mais de)\s+\S*\s*(minuto|hora|dia|semana|m[êe]s|meses)/i,
  /(^|\s)(\d+|an?|one)\s+(minute|hour|day|week|month)s?\s+ago/i,
  /(^|\s)(hoje|ontem|today|yesterday|just now|agora mesmo)$/i,
  /\d+\s*(candidat|applicant|inscri|visualiza|views|clicks)/i,
];

const MAX_SNAPSHOT = 200_000;

export function htmlToText(html: string) {
  return html
    .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|ul|ol)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 0 && !NOISE_PATTERNS.some((p) => p.test(l)))
    .join('\n');
}

function diffLines(before: string, after: string) {
  const a = new Set(before.split('\n'));
  const b = new Set(after.split('\n'));
  const removed = [...a].filter((l) => !b.has(l));
  const added = [...b].filter((l) => !a.has(l));
  return {
    added_count: added.length,
    removed_count: removed.length,
    added: added.slice(0, 15).map((l) => l.slice(0, 300)),
    removed: removed.slice(0, 15).map((l) => l.slice(0, 300)),
  };
}

export type CheckOutcome =
  | 'baseline'      // primeira captura
  | 'unchanged'
  | 'changed'
  | 'closed'        // vaga parece encerrada
  | 'error'
  | 'skipped';

export interface CheckResult {
  application_id: number;
  company: string;
  title: string;
  outcome: CheckOutcome;
  http_status?: number;
  message?: string;
  diff?: ReturnType<typeof diffLines>;
}

export async function checkPosting(app: ApplicationRow): Promise<CheckResult> {
  const base = { application_id: app.id, company: app.company, title: app.title };
  if (!app.url) return { ...base, outcome: 'skipped', message: 'Candidatura sem URL' };

  let res: Response;
  try {
    res = await fetch(app.url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(20_000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36',
        'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await ApplicationModel.saveCheckResult(app.id, { hash: null, snapshot: null, status: 'error' });
    await EventModel.create({
      application_id: app.id, type: 'check_error', author: 'system',
      title: 'Falha ao acessar a página da vaga', description: message,
    });
    return { ...base, outcome: 'error', message };
  }

  if (res.status === 404 || res.status === 410) {
    await ApplicationModel.saveCheckResult(app.id, { hash: null, snapshot: null, status: 'closed' });
    if (app.last_check_status !== 'closed') {
      await EventModel.create({
        application_id: app.id, type: 'posting_closed', author: 'system',
        title: `Página da vaga retornou HTTP ${res.status}`,
        description: 'A vaga provavelmente foi removida ou encerrada.',
        metadata: { http_status: res.status },
      });
    }
    return { ...base, outcome: 'closed', http_status: res.status };
  }

  if (!res.ok) {
    await ApplicationModel.saveCheckResult(app.id, { hash: null, snapshot: null, status: 'error' });
    return { ...base, outcome: 'error', http_status: res.status, message: `HTTP ${res.status}` };
  }

  const text = htmlToText(await res.text()).slice(0, MAX_SNAPSHOT);
  const hash = createHash('sha256').update(text).digest('hex');
  const closedMatch = CLOSED_PATTERNS.find((p) => p.test(text));

  if (closedMatch) {
    await ApplicationModel.saveCheckResult(app.id, { hash, snapshot: text, status: 'closed' });
    if (app.last_check_status !== 'closed') {
      await EventModel.create({
        application_id: app.id, type: 'posting_closed', author: 'system',
        title: 'A página indica que a vaga foi encerrada',
        description: text.match(closedMatch)?.[0] ?? null,
      });
    }
    return { ...base, outcome: 'closed', http_status: res.status };
  }

  if (!app.page_hash) {
    await ApplicationModel.saveCheckResult(app.id, { hash, snapshot: text, status: 'ok' });
    return { ...base, outcome: 'baseline', http_status: res.status };
  }

  if (app.page_hash === hash) {
    await ApplicationModel.saveCheckResult(app.id, { hash, snapshot: text, status: 'ok' });
    return { ...base, outcome: 'unchanged', http_status: res.status };
  }

  const diff = diffLines(app.page_snapshot ?? '', text);
  await ApplicationModel.saveCheckResult(app.id, { hash, snapshot: text, status: 'changed' });
  await EventModel.create({
    application_id: app.id, type: 'page_change', author: 'system',
    title: `Página da vaga mudou (+${diff.added_count} / -${diff.removed_count} linhas)`,
    metadata: diff,
  });
  return { ...base, outcome: 'changed', http_status: res.status, diff };
}

export async function checkDuePostings(olderThanHours = 12) {
  const due = await ApplicationModel.findDueForCheck(olderThanHours);
  const results: CheckResult[] = [];
  for (const app of due) {
    results.push(await checkPosting(app)); // sequencial para não martelar os sites
  }
  return results;
}

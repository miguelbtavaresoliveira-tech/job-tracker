#!/usr/bin/env node
/**
 * Servidor MCP do Job Tracker.
 * Expõe a API REST do backend como ferramentas para o Claude (Claude Code / Claude Desktop).
 * Toda alteração feita por aqui é registrada com author = "claude".
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const API_URL = (process.env.JOB_TRACKER_API_URL ?? 'http://127.0.0.1:3333').replace(/\/$/, '');
const API_KEY = process.env.JOB_TRACKER_API_KEY;

const STATUSES = [
  'saved', 'applied', 'screening', 'interview', 'technical_test',
  'offer', 'hired', 'rejected', 'withdrawn', 'closed',
] as const;
const EVENT_TYPES = ['note', 'interview', 'email', 'contact', 'task', 'page_change', 'posting_closed'] as const;

async function api(method: string, path: string, body?: unknown) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(API_KEY ? { 'x-api-key': API_KEY } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(`API ${method} ${path} → ${res.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean };

const ok = (data: unknown): ToolResult => ({
  content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
});

async function run(fn: () => Promise<unknown>): Promise<ToolResult> {
  try {
    return ok(await fn());
  } catch (err) {
    return { content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }], isError: true };
  }
}

const applicationFields = {
  url: z.string().url().optional().describe('Link da vaga'),
  location: z.string().optional(),
  work_mode: z.enum(['remote', 'hybrid', 'onsite']).optional(),
  seniority: z.string().optional().describe('Ex.: Júnior, Pleno, Sênior'),
  salary_range: z.string().optional(),
  source: z.string().optional().describe('Onde a vaga foi encontrada: LinkedIn, Gupy, indicação...'),
  applied_at: z.string().optional().describe('Data da inscrição, YYYY-MM-DD'),
  next_action: z.string().optional().describe('Próximo passo, ex.: "Mandar follow-up para o recrutador"'),
  next_action_at: z.string().optional().describe('Quando fazer o próximo passo (ISO 8601)'),
  description: z.string().optional().describe('Descrição/requisitos da vaga'),
  notes: z.string().optional(),
};

const server = new McpServer({ name: 'job-tracker', version: '1.0.0' });

server.registerTool('tracker_overview', {
  title: 'Visão geral',
  description: 'Totais por status, inscrições dos últimos 7 dias e próximas ações agendadas. Bom ponto de partida.',
  inputSchema: {},
}, async () => run(() => api('GET', '/stats')));

server.registerTool('list_applications', {
  title: 'Listar candidaturas',
  description: 'Lista candidaturas com filtros. Use active=true para só as em andamento.',
  inputSchema: {
    status: z.string().optional().describe(`Um ou mais status separados por vírgula: ${STATUSES.join(', ')}`),
    q: z.string().optional().describe('Busca em empresa, cargo e notas'),
    active: z.boolean().optional(),
    sort: z.enum(['updated_at', 'created_at', 'applied_at', 'company', 'next_action_at']).optional(),
    limit: z.number().int().max(500).optional(),
  },
}, async (args) => run(() => {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(args)) if (v !== undefined) params.set(k, String(v));
  return api('GET', `/applications?${params}`);
}));

server.registerTool('get_application', {
  title: 'Detalhar candidatura',
  description: 'Retorna todos os dados de uma candidatura, incluindo a linha do tempo de eventos.',
  inputSchema: { id: z.number().int() },
}, async ({ id }) => run(() => api('GET', `/applications/${id}`)));

server.registerTool('create_application', {
  title: 'Registrar candidatura',
  description: 'Registra uma nova candidatura. Se a URL já existir, retorna erro 409 com existing_id.',
  inputSchema: {
    company: z.string(),
    title: z.string().describe('Cargo'),
    status: z.enum(STATUSES).optional().describe('Padrão: applied'),
    ...applicationFields,
  },
}, async (args) => run(() => api('POST', '/applications', { ...args, author: 'claude' })));

server.registerTool('update_application', {
  title: 'Editar candidatura',
  description: 'Atualiza campos de uma candidatura (não muda o status: use update_status).',
  inputSchema: {
    id: z.number().int(),
    company: z.string().optional(),
    title: z.string().optional(),
    tracking_enabled: z.boolean().optional().describe('Liga/desliga a verificação automática da página'),
    ...applicationFields,
  },
}, async ({ id, ...rest }) => run(() => api('PATCH', `/applications/${id}`, { ...rest, author: 'claude' })));

server.registerTool('update_status', {
  title: 'Mudar status',
  description: 'Muda o status e registra o evento na linha do tempo. Inclua uma nota explicando a origem da informação.',
  inputSchema: {
    id: z.number().int(),
    status: z.enum(STATUSES),
    note: z.string().optional(),
    occurred_at: z.string().optional().describe('Quando aconteceu (ISO 8601); padrão: agora'),
  },
}, async ({ id, ...rest }) => run(() => api('PATCH', `/applications/${id}/status`, { ...rest, author: 'claude' })));

server.registerTool('add_event', {
  title: 'Registrar evento',
  description: 'Adiciona um evento à linha do tempo: anotação, entrevista agendada, e-mail recebido, contato, tarefa.',
  inputSchema: {
    id: z.number().int().describe('ID da candidatura'),
    type: z.enum(EVENT_TYPES),
    title: z.string(),
    description: z.string().optional(),
    occurred_at: z.string().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  },
}, async ({ id, ...rest }) => run(() => api('POST', `/applications/${id}/events`, { ...rest, author: 'claude' })));

server.registerTool('check_posting', {
  title: 'Verificar página da vaga',
  description: 'Baixa a página da vaga agora e compara com a última captura. Detecta mudanças e vagas encerradas.',
  inputSchema: { id: z.number().int() },
}, async ({ id }) => run(() => api('POST', `/applications/${id}/check`)));

server.registerTool('check_due_postings', {
  title: 'Verificar vagas pendentes',
  description: 'Verifica todas as candidaturas ativas cuja página não é checada há X horas.',
  inputSchema: { older_than_hours: z.number().min(0).optional().describe('Padrão: 12') },
}, async ({ older_than_hours }) =>
  run(() => api('POST', `/tracking/check-due?olderThanHours=${older_than_hours ?? 12}`)));

server.registerTool('recent_events', {
  title: 'Eventos recentes',
  description: 'Últimos eventos de todas as candidaturas. Use "since" para ver só o que mudou desde a última conversa.',
  inputSchema: {
    since: z.string().optional().describe('ISO 8601'),
    limit: z.number().int().max(200).optional(),
  },
}, async ({ since, limit }) => run(() => {
  const params = new URLSearchParams();
  if (since) params.set('since', since);
  if (limit) params.set('limit', String(limit));
  return api('GET', `/events/recent?${params}`);
}));

server.registerTool('get_posting_snapshot', {
  title: 'Texto capturado da vaga',
  description: 'Retorna o texto da página da vaga salvo na última verificação (útil quando a vaga sai do ar).',
  inputSchema: { id: z.number().int() },
}, async ({ id }) => run(() => api('GET', `/applications/${id}/snapshot`)));

await server.connect(new StdioServerTransport());

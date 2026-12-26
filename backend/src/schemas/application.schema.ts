import { z } from 'zod';

export const STATUSES = [
  'saved', 'applied', 'screening', 'interview', 'technical_test',
  'offer', 'hired', 'rejected', 'withdrawn', 'closed',
] as const;
export const WORK_MODES = ['remote', 'hybrid', 'onsite'] as const;
export const EVENT_TYPES = [
  'created', 'status_change', 'note', 'interview', 'email', 'contact',
  'page_change', 'posting_closed', 'check_error', 'task',
] as const;
export const AUTHORS = ['user', 'claude', 'system'] as const;

export type Status = (typeof STATUSES)[number];
export type EventType = (typeof EVENT_TYPES)[number];
export type Author = (typeof AUTHORS)[number];

const optionalText = (max: number) => z.string().trim().max(max).nullish();

export const createApplicationSchema = z.object({
  company: z.string().trim().min(1).max(160),
  title: z.string().trim().min(1).max(200),
  url: z.url().max(1000).nullish(),
  location: optionalText(160),
  work_mode: z.enum(WORK_MODES).nullish(),
  seniority: optionalText(60),
  salary_range: optionalText(120),
  source: optionalText(80),
  status: z.enum(STATUSES).default('applied'),
  applied_at: z.iso.date().nullish(),
  next_action: optionalText(255),
  next_action_at: z.iso.datetime({ offset: true, local: true }).nullish(),
  description: z.string().nullish(),
  notes: z.string().nullish(),
  tracking_enabled: z.boolean().default(true),
  author: z.enum(AUTHORS).default('user'),
});

export const updateApplicationSchema = createApplicationSchema
  .omit({ status: true, author: true, tracking_enabled: true })
  .partial()
  .extend({
    tracking_enabled: z.boolean().optional(),
    author: z.enum(AUTHORS).default('user'),
  });

export const updateStatusSchema = z.object({
  status: z.enum(STATUSES),
  note: z.string().nullish(),
  author: z.enum(AUTHORS).default('user'),
  occurred_at: z.iso.datetime({ offset: true, local: true }).nullish(),
});

export const createEventSchema = z.object({
  type: z.enum(EVENT_TYPES),
  title: z.string().trim().min(1).max(255),
  description: z.string().nullish(),
  metadata: z.record(z.string(), z.unknown()).nullish(),
  author: z.enum(AUTHORS).default('user'),
  occurred_at: z.iso.datetime({ offset: true, local: true }).nullish(),
});

export const listQuerySchema = z.object({
  status: z.string().optional(), // aceita lista separada por vírgula
  q: z.string().optional(),
  active: z.enum(['true', 'false']).optional(),
  sort: z.enum(['updated_at', 'created_at', 'applied_at', 'company', 'next_action_at']).default('updated_at'),
  order: z.enum(['asc', 'desc']).default('desc'),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

export const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;
export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;
export type CreateEventInput = z.infer<typeof createEventSchema>;
export type ListQuery = z.infer<typeof listQuerySchema>;

export const ACTIVE_STATUSES: Status[] = ['saved', 'applied', 'screening', 'interview', 'technical_test', 'offer'];

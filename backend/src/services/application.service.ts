import { ApplicationModel } from '../models/application.model.js';
import { EventModel } from '../models/event.model.js';
import type {
  CreateApplicationInput,
  UpdateApplicationInput,
  UpdateStatusInput,
} from '../schemas/application.schema.js';

export class NotFoundError extends Error {
  statusCode = 404;
  constructor(message = 'Candidatura não encontrada') { super(message); }
}

export class ConflictError extends Error {
  statusCode = 409;
  constructor(message: string, public existingId: number) { super(message); }
}

export const STATUS_LABELS: Record<string, string> = {
  saved: 'Salva', applied: 'Inscrito', screening: 'Triagem', interview: 'Entrevista',
  technical_test: 'Teste técnico', offer: 'Proposta', hired: 'Contratado',
  rejected: 'Reprovado', withdrawn: 'Desisti', closed: 'Vaga encerrada',
};

export const ApplicationService = {
  async getOrFail(id: number) {
    const app = await ApplicationModel.findById(id);
    if (!app) throw new NotFoundError();
    return app;
  },

  async create(input: CreateApplicationInput) {
    if (input.url) {
      const existing = await ApplicationModel.findByUrl(input.url);
      if (existing) throw new ConflictError('Já existe uma candidatura com essa URL', existing.id);
    }
    const id = await ApplicationModel.create(input);
    await EventModel.create({
      application_id: id,
      type: 'created',
      author: input.author,
      title: `Candidatura registrada (${STATUS_LABELS[input.status]})`,
    });
    return this.getOrFail(id);
  },

  async update(id: number, input: UpdateApplicationInput) {
    await this.getOrFail(id);
    await ApplicationModel.update(id, input);
    return this.getOrFail(id);
  },

  async changeStatus(id: number, input: UpdateStatusInput) {
    const app = await this.getOrFail(id);
    if (app.status !== input.status) {
      await ApplicationModel.updateStatus(id, input.status);
      await EventModel.create({
        application_id: id,
        type: 'status_change',
        author: input.author,
        occurred_at: input.occurred_at,
        title: `Status: ${STATUS_LABELS[app.status]} → ${STATUS_LABELS[input.status]}`,
        description: input.note ?? null,
        metadata: { from: app.status, to: input.status },
      });
    } else if (input.note) {
      await EventModel.create({
        application_id: id, type: 'note', author: input.author,
        occurred_at: input.occurred_at, title: 'Anotação', description: input.note,
      });
    }
    return this.getOrFail(id);
  },
};

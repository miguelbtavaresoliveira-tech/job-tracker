import type { FastifyReply, FastifyRequest } from 'fastify';
import { ApplicationModel } from '../models/application.model.js';
import { EventModel } from '../models/event.model.js';
import {
  createApplicationSchema,
  idParamSchema,
  listQuerySchema,
  updateApplicationSchema,
  updateStatusSchema,
} from '../schemas/application.schema.js';
import { ApplicationService, NotFoundError } from '../services/application.service.js';
import { ApplicationView } from '../views/application.view.js';

export const ApplicationController = {
  async index(req: FastifyRequest) {
    const query = listQuerySchema.parse(req.query);
    const { rows, total } = await ApplicationModel.findAll(query);
    return ApplicationView.list(rows, total, query.limit, query.offset);
  },

  async show(req: FastifyRequest) {
    const { id } = idParamSchema.parse(req.params);
    const app = await ApplicationService.getOrFail(id);
    const events = await EventModel.findByApplication(id);
    return ApplicationView.detail(app, events);
  },

  async store(req: FastifyRequest, reply: FastifyReply) {
    const input = createApplicationSchema.parse(req.body);
    const app = await ApplicationService.create(input);
    const events = await EventModel.findByApplication(app.id);
    return reply.code(201).send(ApplicationView.detail(app, events));
  },

  async update(req: FastifyRequest) {
    const { id } = idParamSchema.parse(req.params);
    const input = updateApplicationSchema.parse(req.body);
    const app = await ApplicationService.update(id, input);
    return ApplicationView.detail(app, await EventModel.findByApplication(id));
  },

  async updateStatus(req: FastifyRequest) {
    const { id } = idParamSchema.parse(req.params);
    const input = updateStatusSchema.parse(req.body);
    const app = await ApplicationService.changeStatus(id, input);
    return ApplicationView.detail(app, await EventModel.findByApplication(id));
  },

  async destroy(req: FastifyRequest, reply: FastifyReply) {
    const { id } = idParamSchema.parse(req.params);
    if (!(await ApplicationModel.remove(id))) throw new NotFoundError();
    return reply.code(204).send();
  },

  async snapshot(req: FastifyRequest) {
    const { id } = idParamSchema.parse(req.params);
    const app = await ApplicationService.getOrFail(id);
    return { id: app.id, last_checked_at: app.last_checked_at, text: app.page_snapshot };
  },
};

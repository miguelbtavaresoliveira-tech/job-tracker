import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { EventModel } from '../models/event.model.js';
import { createEventSchema, idParamSchema } from '../schemas/application.schema.js';
import { ApplicationService, NotFoundError } from '../services/application.service.js';
import { EventView } from '../views/application.view.js';

const recentQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  since: z.string().optional(),
});

export const EventController = {
  async index(req: FastifyRequest) {
    const { id } = idParamSchema.parse(req.params);
    await ApplicationService.getOrFail(id);
    return (await EventModel.findByApplication(id)).map(EventView.render);
  },

  async store(req: FastifyRequest, reply: FastifyReply) {
    const { id } = idParamSchema.parse(req.params);
    const input = createEventSchema.parse(req.body);
    await ApplicationService.getOrFail(id);
    const eventId = await EventModel.create({ ...input, application_id: id });
    const events = await EventModel.findByApplication(id);
    return reply.code(201).send(EventView.render(events.find((e) => e.id === eventId)!));
  },

  async recent(req: FastifyRequest) {
    const { limit, since } = recentQuery.parse(req.query);
    return (await EventModel.recent(limit, since)).map(EventView.render);
  },

  async destroy(req: FastifyRequest, reply: FastifyReply) {
    const { id } = idParamSchema.parse(req.params);
    if (!(await EventModel.remove(id))) throw new NotFoundError('Evento não encontrado');
    return reply.code(204).send();
  },
};

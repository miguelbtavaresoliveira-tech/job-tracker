import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { ApplicationModel } from '../models/application.model.js';
import { idParamSchema } from '../schemas/application.schema.js';
import { ApplicationService, STATUS_LABELS } from '../services/application.service.js';
import { checkDuePostings, checkPosting } from '../services/posting-checker.service.js';
import { ApplicationView } from '../views/application.view.js';

const dueQuery = z.object({ olderThanHours: z.coerce.number().min(0).default(12) });

export const TrackingController = {
  async checkOne(req: FastifyRequest) {
    const { id } = idParamSchema.parse(req.params);
    const app = await ApplicationService.getOrFail(id);
    return checkPosting(app);
  },

  async due(req: FastifyRequest) {
    const { olderThanHours } = dueQuery.parse(req.query);
    return (await ApplicationModel.findDueForCheck(olderThanHours)).map(ApplicationView.summary);
  },

  async checkDue(req: FastifyRequest) {
    const { olderThanHours } = dueQuery.parse(req.query);
    const results = await checkDuePostings(olderThanHours);
    return {
      checked: results.length,
      changed: results.filter((r) => r.outcome === 'changed').length,
      closed: results.filter((r) => r.outcome === 'closed').length,
      errors: results.filter((r) => r.outcome === 'error').length,
      results,
    };
  },

  async stats() {
    const { byStatus, appliedLast7Days, upcoming } = await ApplicationModel.stats();
    const counts = Object.fromEntries(Object.keys(STATUS_LABELS).map((s) => [s, 0]));
    for (const row of byStatus) counts[row.status] = Number(row.count);
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    return {
      total,
      by_status: counts,
      applied_last_7_days: appliedLast7Days,
      upcoming_actions: upcoming.map(ApplicationView.summary),
    };
  },
};

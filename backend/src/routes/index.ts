import type { FastifyInstance } from 'fastify';
import { ApplicationController } from '../controllers/application.controller.js';
import { EventController } from '../controllers/event.controller.js';
import { TrackingController } from '../controllers/tracking.controller.js';

export async function routes(app: FastifyInstance) {
  app.get('/health', async () => ({ ok: true }));

  app.get('/applications', ApplicationController.index);
  app.post('/applications', ApplicationController.store);
  app.get('/applications/:id', ApplicationController.show);
  app.patch('/applications/:id', ApplicationController.update);
  app.patch('/applications/:id/status', ApplicationController.updateStatus);
  app.delete('/applications/:id', ApplicationController.destroy);
  app.get('/applications/:id/snapshot', ApplicationController.snapshot);

  app.get('/applications/:id/events', EventController.index);
  app.post('/applications/:id/events', EventController.store);
  app.get('/events/recent', EventController.recent);
  app.delete('/events/:id', EventController.destroy);

  app.post('/applications/:id/check', TrackingController.checkOne);
  app.get('/tracking/due', TrackingController.due);
  app.post('/tracking/check-due', TrackingController.checkDue);
  app.get('/stats', TrackingController.stats);
}

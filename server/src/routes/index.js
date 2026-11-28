import { Router } from 'express';
import { createAuthRouter } from './auth.routes.js';
import userRoutes from './user.routes.js';
import metaRoutes from './meta.routes.js';
import { createEventRouter } from './event.routes.js';
import adminRoutes from './admin.routes.js';
import { createSessionRouter } from './session.routes.js';

export function createApiRouter() {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  router.use('/auth', createAuthRouter());
  router.use('/me', userRoutes);
  router.use('/meta', metaRoutes);
  router.use('/events', createEventRouter());
  router.use('/sessions', createSessionRouter());
  router.use('/admin', adminRoutes);

  return router;
}

export default createApiRouter();

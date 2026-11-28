import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import {
  createSessionSchema,
  handshakeCodeSchema,
  submitAnswerSchema,
} from '../validators/session.schema.js';
import {
  create,
  getActive,
  accept,
  decline,
  cancel,
  handshake,
  hint,
  submit,
} from '../controllers/session.controller.js';

export function createSessionRouter() {
  const router = Router();
  const playLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 20,
    keyGenerator: (req) => req.userId || req.ip,
    message: 'Too many attempts; please wait a moment',
  });

  router.use(requireAuth);

  router.post('/', validate(createSessionSchema), create);
  router.get('/active', getActive);
  router.post('/:id/accept', accept);
  router.post('/:id/decline', decline);
  router.post('/:id/cancel', cancel);
  router.post('/:id/handshake', playLimiter, validate(handshakeCodeSchema), handshake);
  router.post('/:id/hint', hint);
  router.post('/:id/submit', playLimiter, validate(submitAnswerSchema), submit);

  return router;
}

export default createSessionRouter();

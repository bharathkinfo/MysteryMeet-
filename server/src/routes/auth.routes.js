import { Router } from 'express';
import { signup, login } from '../controllers/auth.controller.js';
import { validate } from '../middleware/validate.js';
import { createAuthRateLimiter } from '../middleware/rateLimit.js';
import { signupSchema, loginSchema } from '../validators/auth.schema.js';

export function createAuthRouter() {
  const router = Router();
  const authLimiter = createAuthRateLimiter();

  router.post('/signup', authLimiter, validate(signupSchema), signup);
  router.post('/login', authLimiter, validate(loginSchema), login);

  return router;
}

export default createAuthRouter();

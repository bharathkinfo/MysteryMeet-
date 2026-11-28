import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import { validate } from '../middleware/validate.js';
import { reviewProofSchema, adminUpdateEventSchema } from '../validators/event.schema.js';
import { importChallengesSchema } from '../validators/challenge.schema.js';
import {
  listProofs,
  reviewProof,
  updateEvent,
  importChallenges,
} from '../controllers/admin.controller.js';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/proofs', listProofs);
router.patch('/proofs/:id', validate(reviewProofSchema), reviewProof);
router.patch('/events/:code', validate(adminUpdateEventSchema), updateEvent);
router.post('/challenges/import', validate(importChallengesSchema), importChallenges);

export default router;

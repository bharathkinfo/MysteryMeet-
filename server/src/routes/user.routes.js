import { Router } from 'express';
import { getMe, updateMe, getAchievements, getHistory } from '../controllers/user.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { updateProfileSchema } from '../validators/profile.schema.js';

const router = Router();

router.use(requireAuth);

router.get('/', getMe);
router.put('/', validate(updateProfileSchema), updateMe);
router.get('/achievements', getAchievements);
router.get('/history', getHistory);

export default router;

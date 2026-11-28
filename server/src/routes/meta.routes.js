import { Router } from 'express';
import { getMeta } from '../controllers/meta.controller.js';

const router = Router();

router.get('/', getMeta);
router.get('/skills', getMeta);

export default router;

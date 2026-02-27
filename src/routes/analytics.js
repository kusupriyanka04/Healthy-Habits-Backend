import { Router } from 'express';
import { getWellnessScore, getHabitAnalytics, getWeeklySummary } from '../controllers/analyticsController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticateToken);

router.get('/wellness', getWellnessScore);
router.get('/habits', getHabitAnalytics);
router.get('/weekly', getWeeklySummary);

export default router;
import { Router } from 'express';
import { getRecommendations } from '../controllers/aiController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/recommendations', authenticateToken, getRecommendations);

export default router;
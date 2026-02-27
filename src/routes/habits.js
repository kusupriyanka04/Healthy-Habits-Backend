import { Router } from 'express';
import { createHabit, getHabits, logHabit, deleteHabit, getHabitLogs, updateHabit } from '../controllers/habitController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticateToken);

router.post('/', authenticateToken, createHabit);
router.get('/',authenticateToken, getHabits);
router.put('/:habitId',authenticateToken, updateHabit);
router.post('/:habitId/log',authenticateToken, logHabit);
router.delete('/:habitId', authenticateToken, deleteHabit);
router.get('/:habitId/logs', authenticateToken, getHabitLogs)

export default router;
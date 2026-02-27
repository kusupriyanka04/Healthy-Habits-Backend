import { Router } from 'express';
import { createChallenge, getChallenges, joinChallenge, joinByInviteCode, getLeaderboard, getMyChallenges } from '../controllers/challengeController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticateToken);


router.get('/', getChallenges);
router.get('/mine', getMyChallenges);
router.post('/', createChallenge);
router.post('/join-by-code', joinByInviteCode);

router.post('/:challengeId/join', joinChallenge);
router.get('/:challengeId/leaderboard', getLeaderboard);


export default router;
import { Router } from 'express';
import { getAdvisorSchedules, createAdvisorSchedule, deleteAdvisorSchedule } from '../controllers/scheduleController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticateToken);
router.get('/', getAdvisorSchedules);
router.post('/', createAdvisorSchedule);
router.delete('/:id', deleteAdvisorSchedule);

export default router;

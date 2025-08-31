import { Router } from 'express';
import { getNotifications, deleteNotification, createPokeNotification } from '../controllers/notificationController';

const router = Router();

// Notification routes
router.get('/', getNotifications);
router.delete('/:id', deleteNotification);
router.post('/poke', createPokeNotification);

export default router;

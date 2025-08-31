import { Router } from 'express';
import { getUserProfile, updateUserProfile, getUsers } from '../controllers/userController';

const router = Router();

// User routes
router.get('/profile', getUserProfile);
router.put('/profile', updateUserProfile);
router.get('/', getUsers);

export default router;

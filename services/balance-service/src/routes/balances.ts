import { Router } from 'express';
import { getBalance, getUserBalances, refreshBalance } from '../controllers/balanceController';

const router = Router();

// Balance routes
router.get('/:userA/:userB', getBalance);
router.get('/user/:userId', getUserBalances);
router.post('/refresh/:userA/:userB', refreshBalance);

export default router;

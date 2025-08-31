import { Router } from 'express';
import { createExpense, getExpenses, getExpenseById, getExpenseShares } from '../controllers/expenseController';

const router = Router();

// Expense routes
router.post('/', createExpense);
router.get('/', getExpenses);
router.get('/:id', getExpenseById);
router.get('/:id/shares', getExpenseShares);

export default router;

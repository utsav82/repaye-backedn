import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { logger, db } from '@paye/shared';
import { CreateExpenseRequest, Expense, ExpenseShare } from '@paye/shared';

export const createExpense = async (req: Request, res: Response) => {
  try {
    const { title, currency, total_amount, note, shares }: CreateExpenseRequest = req.body;
    const owner_id = req.headers['user-id'] as string; // In real app, this would come from JWT

    // Validate input
    if (!title || !currency || !total_amount || !shares || !owner_id) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Validate that sum of shares equals total amount
    const shareSum = shares.reduce((sum, share) => sum + share.amount, 0);
    if (Math.abs(shareSum - total_amount) > 0.01) { // Allow small floating point differences
      return res.status(400).json({ error: 'Sum of shares must equal total amount' });
    }

    // Start transaction
    const client = await db.connect();
    
    try {
      await client.query('BEGIN');

      // Create expense
      const expenseId = uuidv4();
      const expenseResult = await client.query(
        'INSERT INTO expenses (id, owner_id, title, currency, total_amount, note) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
        [expenseId, owner_id, title, currency, total_amount, note]
      );

      const expense: Expense = expenseResult.rows[0];

      // Create expense shares
      const sharePromises = shares.map(async (share) => {
        const shareId = uuidv4();
        const owedToUserId = share.owed_to_user_id || owner_id;
        
        return client.query(
          'INSERT INTO expense_share (id, expense_id, participant_id, owed_to_user_id, amount) VALUES ($1, $2, $3, $4, $5) RETURNING *',
          [shareId, expenseId, share.participant_id, owedToUserId, share.amount]
        );
      });

      const shareResults = await Promise.all(sharePromises);
      const expenseShares: ExpenseShare[] = shareResults.map(result => result.rows[0]);

      await client.query('COMMIT');

      logger.info(`Expense created successfully: ${expenseId}`);
      res.status(201).json({
        expense,
        shares: expenseShares
      });

    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

  } catch (error) {
    logger.error('Create expense error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getExpenses = async (req: Request, res: Response) => {
  try {
    const owner = req.query.owner as string;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const offset = (page - 1) * limit;

    let query = 'SELECT * FROM expenses';
    let params: any[] = [];
    let countQuery = 'SELECT COUNT(*) FROM expenses';

    if (owner === 'me') {
      const userId = req.headers['user-id'] as string;
      query += ' WHERE owner_id = $1';
      countQuery += ' WHERE owner_id = $1';
      params = [userId];
    }

    query += ' ORDER BY created_at DESC LIMIT $' + (params.length + 1) + ' OFFSET $' + (params.length + 2);
    params.push(limit, offset);

    const [expensesResult, countResult] = await Promise.all([
      db.query(query, params),
      db.query(countQuery, params.slice(0, -2))
    ]);

    const expenses = expensesResult.rows;
    const total = parseInt(countResult.rows[0].count);

    res.json({
      expenses,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    logger.error('Get expenses error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getExpenseById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.headers['user-id'] as string;

    // Get expense with shares
    const expenseResult = await db.query(
      `SELECT e.*, 
              json_agg(
                json_build_object(
                  'id', es.id,
                  'participant_id', es.participant_id,
                  'owed_to_user_id', es.owed_to_user_id,
                  'amount', es.amount,
                  'status', es.status,
                  'created_at', es.created_at
                )
              ) as shares
       FROM expenses e
       LEFT JOIN expense_share es ON e.id = es.expense_id
       WHERE e.id = $1 AND (e.owner_id = $2 OR es.participant_id = $2)
       GROUP BY e.id`,
      [id, userId]
    );

    if (expenseResult.rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    res.json(expenseResult.rows[0]);

  } catch (error) {
    logger.error('Get expense by ID error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getExpenseShares = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.headers['user-id'] as string;

    // Check if user is owner
    const expenseResult = await db.query(
      'SELECT owner_id FROM expenses WHERE id = $1',
      [id]
    );

    if (expenseResult.rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    if (expenseResult.rows[0].owner_id !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get shares for the expense
    const sharesResult = await db.query(
      'SELECT * FROM expense_share WHERE expense_id = $1 ORDER BY created_at DESC',
      [id]
    );

    res.json(sharesResult.rows);

  } catch (error) {
    logger.error('Get expense shares error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

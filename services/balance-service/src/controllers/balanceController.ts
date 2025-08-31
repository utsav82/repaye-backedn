import { Request, Response } from 'express';
import { logger, db, redis } from '@paye/shared';
import { Balance } from '@paye/shared';

export const getBalance = async (req: Request, res: Response) => {
  try {
    const { userA, userB } = req.params;
    const userId = req.headers['user-id'] as string;

    if (!userId) {
      return res.status(401).json({ error: 'User ID required' });
    }

    // Check if user is authorized to view this balance
    if (userId !== userA && userId !== userB) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Try to get from cache first
    const cacheKey = `balance:${userA}:${userB}`;
    const cachedBalance = await redis.get(cacheKey);
    
    if (cachedBalance) {
      logger.info(`Balance retrieved from cache: ${cacheKey}`);
      return res.json(JSON.parse(cachedBalance));
    }

    // Calculate balance from database
    const balance = await calculateBalance(userA, userB);
    
    // Cache the result for 15 minutes
    await redis.setex(cacheKey, 900, JSON.stringify(balance));
    
    logger.info(`Balance calculated and cached: ${cacheKey}`);
    res.json(balance);

  } catch (error) {
    logger.error('Get balance error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getUserBalances = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const requestingUserId = req.headers['user-id'] as string;

    if (!requestingUserId) {
      return res.status(401).json({ error: 'User ID required' });
    }

    if (requestingUserId !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get all balances for the user
    const balances = await getAllUserBalances(userId);
    
    res.json({
      user_id: userId,
      balances
    });

  } catch (error) {
    logger.error('Get user balances error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const refreshBalance = async (req: Request, res: Response) => {
  try {
    const { userA, userB } = req.params;
    const userId = req.headers['user-id'] as string;

    if (!userId) {
      return res.status(401).json({ error: 'User ID required' });
    }

    // Check if user is authorized
    if (userId !== userA && userId !== userB) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Invalidate cache
    const cacheKey = `balance:${userA}:${userB}`;
    await redis.del(cacheKey);

    // Recalculate balance
    const balance = await calculateBalance(userA, userB);
    
    // Cache the new result
    await redis.setex(cacheKey, 900, JSON.stringify(balance));
    
    logger.info(`Balance refreshed and cached: ${cacheKey}`);
    res.json(balance);

  } catch (error) {
    logger.error('Refresh balance error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Helper function to calculate balance between two users
const calculateBalance = async (userA: string, userB: string): Promise<Balance> => {
  const result = await db.query(`
    SELECT
      COALESCE(SUM(CASE WHEN s.participant_id = $1 AND s.owed_to_user_id = $2 THEN s.amount END), 0) -
      COALESCE(SUM(CASE WHEN s.participant_id = $2 AND s.owed_to_user_id = $1 THEN s.amount END), 0)
    AS balance
    FROM expense_share s
    WHERE (s.participant_id = $1 AND s.owed_to_user_id = $2)
       OR (s.participant_id = $2 AND s.owed_to_user_id = $1)
  `, [userA, userB]);

  const balanceAmount = parseFloat(result.rows[0].balance) || 0;

  return {
    user_a_id: userA,
    user_b_id: userB,
    balance: balanceAmount,
    last_updated: new Date()
  };
};

// Helper function to get all balances for a user
const getAllUserBalances = async (userId: string): Promise<Balance[]> => {
  const result = await db.query(`
    SELECT DISTINCT
      CASE 
        WHEN s.participant_id = $1 THEN s.owed_to_user_id
        ELSE s.participant_id
      END as other_user_id
    FROM expense_share s
    WHERE s.participant_id = $1 OR s.owed_to_user_id = $1
  `, [userId]);

  const balances: Balance[] = [];
  
  for (const row of result.rows) {
    const otherUserId = row.other_user_id;
    if (otherUserId !== userId) {
      const balance = await calculateBalance(userId, otherUserId);
      balances.push(balance);
    }
  }

  return balances;
};

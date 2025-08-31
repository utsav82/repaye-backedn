import { Request, Response } from 'express';
import { logger, db } from '@paye/shared';
import { User } from '@paye/shared';

export const getUserProfile = async (req: Request, res: Response) => {
  try {
    const userId = req.headers['user-id'] as string;

    if (!userId) {
      return res.status(401).json({ error: 'User ID required' });
    }

    const result = await db.query(
      'SELECT id, name, email, created_at FROM users WHERE id = $1',
      [userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = result.rows[0];
    res.json(user);

  } catch (error) {
    logger.error('Get user profile error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateUserProfile = async (req: Request, res: Response) => {
  try {
    const userId = req.headers['user-id'] as string;
    const { name, email } = req.body;

    if (!userId) {
      return res.status(401).json({ error: 'User ID required' });
    }

    if (!name && !email) {
      return res.status(400).json({ error: 'At least one field to update is required' });
    }

    let query = 'UPDATE users SET';
    let params: any[] = [];
    let paramCount = 1;

    if (name) {
      query += ` name = $${paramCount}`;
      params.push(name);
      paramCount++;
    }

    if (email) {
      if (params.length > 0) query += ',';
      query += ` email = $${paramCount}`;
      params.push(email);
      paramCount++;
    }

    query += ` WHERE id = $${paramCount} RETURNING id, name, email, created_at`;
    params.push(userId);

    const result = await db.query(query, params);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const updatedUser = result.rows[0];
    logger.info(`User profile updated: ${userId}`);
    res.json(updatedUser);

  } catch (error) {
    logger.error('Update user profile error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getUsers = async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const offset = (page - 1) * limit;

    const [usersResult, countResult] = await Promise.all([
      db.query(
        'SELECT id, name, email, created_at FROM users ORDER BY created_at DESC LIMIT $1 OFFSET $2',
        [limit, offset]
      ),
      db.query('SELECT COUNT(*) FROM users')
    ]);

    const users = usersResult.rows;
    const total = parseInt(countResult.rows[0].count);

    res.json({
      users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    logger.error('Get users error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

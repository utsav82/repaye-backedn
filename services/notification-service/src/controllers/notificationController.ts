import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { logger, db } from '@paye/shared';
import { Notification } from '@paye/shared';

export const getNotifications = async (req: Request, res: Response) => {
  try {
    const userId = req.headers['user-id'] as string;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const offset = (page - 1) * limit;

    if (!userId) {
      return res.status(401).json({ error: 'User ID required' });
    }

    const [notificationsResult, countResult] = await Promise.all([
      db.query(
        'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3',
        [userId, limit, offset]
      ),
      db.query(
        'SELECT COUNT(*) FROM notifications WHERE user_id = $1',
        [userId]
      )
    ]);

    const notifications = notificationsResult.rows;
    const total = parseInt(countResult.rows[0].count);

    res.json({
      notifications,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    logger.error('Get notifications error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const deleteNotification = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.headers['user-id'] as string;

    if (!userId) {
      return res.status(401).json({ error: 'User ID required' });
    }

    const result = await db.query(
      'DELETE FROM notifications WHERE id = $1 AND user_id = $2 RETURNING *',
      [id, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Notification not found or access denied' });
    }

    logger.info(`Notification deleted: ${id}`);
    res.json({ message: 'Notification deleted successfully' });

  } catch (error) {
    logger.error('Delete notification error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const createPokeNotification = async (req: Request, res: Response) => {
  try {
    const { target_user_id, message } = req.body;
    const from_user_id = req.headers['user-id'] as string;

    if (!target_user_id || !message || !from_user_id) {
      return res.status(400).json({ error: 'Target user ID, message, and from user ID are required' });
    }

    // Check if target user exists
    const userResult = await db.query(
      'SELECT name FROM users WHERE id = $1',
      [target_user_id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'Target user not found' });
    }

    // Get sender's name
    const senderResult = await db.query(
      'SELECT name FROM users WHERE id = $1',
      [from_user_id]
    );

    if (senderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Sender user not found' });
    }

    const notificationId = uuidv4();
    const title = `${senderResult.rows[0].name} poked you!`;
    
    const result = await db.query(
      'INSERT INTO notifications (id, user_id, type, title, message, entity_type, entity_id) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *',
      [notificationId, target_user_id, 'POKE', title, message, 'user', from_user_id]
    );

    const notification: Notification = result.rows[0];

    logger.info(`Poke notification created: ${notificationId}`);
    res.status(201).json(notification);

  } catch (error) {
    logger.error('Create poke notification error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, JWTPayload, logger } from '@paye/shared';

export const authenticateJWT = (req: Request, res: Response, next: NextFunction) => {
  try {

    const authHeader = req.headers.authorization;
    
    if (!authHeader) {
      logger.warn(`Authentication failed: Missing authorization header from ${req.ip}`);
      return res.status(401).json({ 
        error: 'Authorization header missing',
        message: 'Please provide a valid JWT token in the Authorization header'
      });
    }

    // Check if it's a Bearer token
    if (!authHeader.startsWith('Bearer ')) {
      logger.warn(`Authentication failed: Invalid authorization format from ${req.ip}`);
      return res.status(401).json({ 
        error: 'Invalid authorization format',
        message: 'Use format: Authorization: Bearer <token>'
      });
    }

    // Extract token
    const token = authHeader.substring(7); // Remove 'Bearer ' prefix
    
    if (!token) {
      logger.warn(`Authentication failed: Empty token from ${req.ip}`);
      return res.status(401).json({ 
        error: 'Token missing',
        message: 'JWT token is required'
      });
    }

    try {
      // Verify and decode token
      const decoded = verifyAccessToken(token);
      
      // Inject user information into request
      req.user = decoded;
      
      logger.debug(`User authenticated: ${decoded.email} (${decoded.user_id})`);
      next();
    } catch (error) {
      logger.warn(`Authentication failed: Invalid token from ${req.ip} - ${error}`);
      return res.status(401).json({ 
        error: 'Invalid or expired token',
        message: 'Please login again to get a new token'
      });
    }
  } catch (error) {
    logger.error(`Authentication error: ${error}`);
    return res.status(500).json({ 
      error: 'Authentication error',
      message: 'Internal server error during authentication'
    });
  }
};

export const optionalAuth = (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      
      try {
        const decoded = verifyAccessToken(token);
        req.user = decoded;
        logger.debug(`Optional auth: User authenticated: ${decoded.email}`);
      } catch (error) {
        // Token is invalid, but we continue without user info
        logger.debug(`Optional auth: Invalid token, continuing without authentication`);
      }
    }
    
    next();
  } catch (error) {
    // Continue without authentication
    logger.debug(`Optional auth: Continuing without authentication`);
    next();
  }
};

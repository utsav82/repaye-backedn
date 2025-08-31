import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { createProxyMiddleware } from 'http-proxy-middleware';
import dotenv from 'dotenv';
import { logger } from '@paye/shared';
import { authenticateJWT } from './middleware/auth';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.GATEWAY_PORT || 3000;

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  credentials: true
}));

// Logging middleware
app.use(morgan('combined'));

// Compression middleware
app.use(compression());

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'), // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100'), // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.'
});
app.use(limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Test JWT authentication endpoint
app.get('/api/test-auth', authenticateJWT, (req, res) => {
  res.json({
    message: 'Authentication successful!',
    user: req.user,
    timestamp: new Date().toISOString()
  });
});

// Proxy routes to microservices
app.use('/api/auth', createProxyMiddleware({
  target: process.env.AUTH_SERVICE_URL || 'http://localhost:3001',
  changeOrigin: true,
  pathRewrite: {
    '^/api/auth': '/api'
  },
  logLevel: 'silent'
}));

// Protected routes - require JWT authentication
app.use('/api/expenses', authenticateJWT, createProxyMiddleware({
  target: process.env.EXPENSE_SERVICE_URL || 'http://localhost:3002',
  changeOrigin: true,
  pathRewrite: {
    '^/api/expenses': '/api'
  },
  logLevel: 'silent',
  onProxyReq: (proxyReq, req, res) => {
    // Forward user information to microservice
    if (req.user) {
      proxyReq.setHeader('user-id', req.user.user_id);
      proxyReq.setHeader('user-email', req.user.email);
    }
  }
}));

app.use('/api/notifications', authenticateJWT, createProxyMiddleware({
  target: process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3003',
  changeOrigin: true,
  pathRewrite: {
    '^/api/notifications': '/api'
  },
  logLevel: 'silent',
  onProxyReq: (proxyReq, req, res) => {
    // Forward user information to microservice
    if (req.user) {
      proxyReq.setHeader('user-id', req.user.user_id);
      proxyReq.setHeader('user-email', req.user.email);
    }
  }
}));

app.use('/api/users', authenticateJWT, createProxyMiddleware({
  target: process.env.USER_SERVICE_URL || 'http://localhost:3004',
  changeOrigin: true,
  pathRewrite: {
    '^/api/users': '/api'
  },
  logLevel: 'silent',
  onProxyReq: (proxyReq, req, res) => {
    // Forward user information to microservice
    if (req.user) {
      proxyReq.setHeader('user-id', req.user.user_id);
      proxyReq.setHeader('user-email', req.user.email);
    }
  }
}));

app.use('/api/balances', authenticateJWT, createProxyMiddleware({
  target: process.env.BALANCE_SERVICE_URL || 'http://localhost:3005',
  changeOrigin: true,
  pathRewrite: {
    '^/api/balances': '/api'
  },
  logLevel: 'silent',
  onProxyReq: (proxyReq, req, res) => {
    // Forward user information to microservice
    if (req.user) {
      proxyReq.setHeader('user-id', req.user.user_id);
      proxyReq.setHeader('user-email', req.user.email);
    }
  }
}));

app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('Gateway error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.use('*', (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.listen(PORT, () => {
  logger.info(`Gateway server running on port ${PORT}`);
  logger.info(`Health check: http://localhost:${PORT}/health`);
});

export default app;

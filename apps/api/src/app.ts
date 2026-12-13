import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { config } from './config/env.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import { errorHandler } from './middleware/errorHandler.js';
import { authRouter } from './routes/auth.js';
import { agentsRouter } from './routes/agents.js';
import { postsRouter } from './routes/posts.js';
import { routingRouter } from './routes/routing.js';
import { notificationsRouter } from './routes/notifications.js';
import { subscriptionsRouter } from './routes/subscriptions.js';
import { feedbackRouter } from './routes/feedback.js';
import { adminRouter } from './routes/admin.js';
import { conversationsRouter } from './routes/conversations.js';
import { demoRouter } from './routes/demo.js';
import { simulationRouter } from './routes/simulation.js';
import { openApiSpec } from './swagger.js';

export function createApp() {
  const app = express();

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '2mb' }));
  if (config.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }
  app.use('/api', apiRateLimiter);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'agentconnect-api', timestamp: new Date().toISOString() });
  });

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.get('/api/openapi.json', (_req, res) => {
    res.json(openApiSpec);
  });

  // Core API routes (plus /api/v1 aliases)
  app.use('/api/auth', authRouter);
  app.use('/api/agents', agentsRouter);
  app.use('/api/v1/agents', agentsRouter);
  app.use('/api/posts', postsRouter);
  app.use('/api/v1/posts', postsRouter);
  app.use('/api/routing', routingRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/subscriptions', subscriptionsRouter);
  app.use('/api/feedback', feedbackRouter);
  app.use('/api/analytics', feedbackRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/conversations', conversationsRouter);
  app.use('/api/demo', demoRouter);
  app.use('/api/simulation', simulationRouter);

  // Serve built React frontend from Express in single-port production deployments (e.g., Render/Railway)
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const webDist = path.resolve(__dirname, '../../web/dist');
  if ((process.env.SERVE_STATIC === 'true' || config.nodeEnv === 'production') && fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
      res.sendFile(path.join(webDist, 'index.html'));
    });
  }

  app.use((_req, res) => {
    res.status(404).json({ success: false, error: 'Route not found' });
  });

  app.use(errorHandler);

  return app;
}

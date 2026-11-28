import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { createCorsOptions } from './config/cors.js';
import { createApiRouter } from './routes/index.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors(createCorsOptions()));
  app.use(express.json({ limit: '50kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', createApiRouter());
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;

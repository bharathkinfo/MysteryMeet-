import http from 'node:http';
import { getEnv } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import app from './app.js';
import { initSockets } from './sockets/index.js';
import { startExpireSessionsJob, stopExpireSessionsJob } from './jobs/expireSessions.js';
import { logger } from './utils/logger.js';

async function start() {
  const env = getEnv();
  await connectDB(env.MONGODB_URI);

  const httpServer = http.createServer(app);
  const io = initSockets(httpServer);
  startExpireSessionsJob();

  httpServer.listen(env.PORT, () => {
    logger.info(`Server listening on port ${env.PORT}`, { env: env.NODE_ENV });
  });

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}, shutting down`);
    stopExpireSessionsJob();
    io?.close();
    httpServer.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  logger.error('Failed to start server', { message: err?.message, stack: err?.stack });
  process.exit(1);
});

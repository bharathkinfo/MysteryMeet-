import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';

export async function connectDB(uri) {
  if (!uri) {
    throw new Error('MONGODB_URI is required to connect to MongoDB');
  }
  await mongoose.connect(uri);
  logger.info('MongoDB connected', { host: mongoose.connection.host, name: mongoose.connection.name });
  return mongoose.connection;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('MongoDB disconnected');
  }
}

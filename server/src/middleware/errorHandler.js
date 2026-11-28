import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

export function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      error: { code: err.code, message: err.message },
    });
  }

  if (err instanceof ZodError || err?.name === 'ZodError') {
    const message = (err.issues ?? [])
      .map((issue) => (issue.path?.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message))
      .join('; ') || 'Validation failed';
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message },
    });
  }

  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Malformed JSON request body' },
    });
  }

  if (err?.name === 'ValidationError') {
    const message = Object.values(err.errors ?? {})
      .map((e) => e.message)
      .join('; ') || 'Validation failed';
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message },
    });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: `Invalid ${err.path || 'identifier'}` },
    });
  }

  if (err?.code === 11000) {
    const fields = Object.keys(err.keyPattern ?? err.keyValue ?? {});
    const message = fields.length ? `Duplicate value for ${fields.join(', ')}` : 'Resource already exists';
    return res.status(409).json({
      error: { code: 'CONFLICT', message },
    });
  }

  logger.error('Unhandled request error', {
    method: req.method,
    path: req.originalUrl,
    message: err?.message,
    stack: process.env.NODE_ENV === 'production' ? undefined : err?.stack,
  });

  return res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
  });
}

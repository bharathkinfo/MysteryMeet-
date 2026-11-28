import { ApiError } from '../utils/ApiError.js';

export function parseAllowedOrigins(rawOrigin = process.env.CLIENT_ORIGIN) {
  return String(rawOrigin ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function createCorsOptions(getOrigins = () => parseAllowedOrigins()) {
  return {
    origin(origin, callback) {
      if (!origin) {
        return callback(null, true);
      }
      const normalized = origin.replace(/\/+$/, '');
      const allowed = getOrigins();
      if (allowed.includes(normalized)) {
        return callback(null, true);
      }
      return callback(new ApiError(403, 'FORBIDDEN', 'Origin not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  };
}

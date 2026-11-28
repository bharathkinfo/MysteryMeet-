import rateLimit from 'express-rate-limit';

export function createRateLimiter({
  windowMs = 60_000,
  max = 10,
  message = 'Too many requests, please try again later',
  keyGenerator,
} = {}) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    ...(keyGenerator ? { keyGenerator } : {}),
    handler(_req, res) {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message,
        },
      });
    },
  });
}

export function createAuthRateLimiter() {
  return createRateLimiter({
    windowMs: 60_000,
    max: 10,
    message: 'Too many authentication attempts, please try again in a minute',
  });
}

import jwt from 'jsonwebtoken';
import { ApiError } from '../../utils/ApiError.js';

const TOKEN_TTL = '12h';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is required');
  }
  return secret;
}

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: String(user._id ?? user.userId),
      isAdmin: Boolean(user.isAdmin),
    },
    getJwtSecret(),
    { expiresIn: TOKEN_TTL },
  );
}

export function verifyAuthToken(token) {
  try {
    return jwt.verify(token, getJwtSecret());
  } catch {
    throw ApiError.unauthorized('Invalid or expired token');
  }
}

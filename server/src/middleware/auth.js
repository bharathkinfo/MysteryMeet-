import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { verifyAuthToken } from '../services/auth/tokenService.js';

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    throw ApiError.unauthorized('Missing or invalid Authorization header');
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    throw ApiError.unauthorized('Missing authentication token');
  }

  const payload = verifyAuthToken(token);
  const user = await User.findById(payload.sub).select('-passwordHash').lean();
  if (!user) {
    throw ApiError.unauthorized('User account not found');
  }

  req.user = user;
  req.userId = String(user._id);
  next();
});

export default requireAuth;

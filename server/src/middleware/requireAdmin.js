import { ApiError } from '../utils/ApiError.js';

export function requireAdmin(req, _res, next) {
  if (!req.user?.isAdmin) {
    return next(ApiError.forbidden('Admin access required'));
  }
  return next();
}

export default requireAdmin;

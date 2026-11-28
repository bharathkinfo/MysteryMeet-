import { asyncHandler } from '../utils/asyncHandler.js';
import { signupUser, loginUser } from '../services/auth/authService.js';

export const signup = asyncHandler(async (req, res) => {
  const result = await signupUser(req.body);
  res.status(201).json(result);
});

export const login = asyncHandler(async (req, res) => {
  const result = await loginUser(req.body);
  res.status(200).json(result);
});

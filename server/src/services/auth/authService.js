import bcrypt from 'bcryptjs';
import User from '../../models/User.js';
import { ApiError } from '../../utils/ApiError.js';
import { toOwnProfile } from '../../utils/publicProfile.js';
import { signAuthToken } from './tokenService.js';

const BCRYPT_ROUNDS = 10;

export async function signupUser(input) {
  const existing = await User.findOne({
    $or: [{ email: input.email }, { mobile: input.mobile }],
  })
    .select('_id email mobile')
    .lean();

  if (existing) {
    const field = existing.email === input.email ? 'Email' : 'Mobile number';
    throw ApiError.conflict('CONFLICT', `${field} is already registered`);
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const user = await User.create({
    name: input.name,
    email: input.email,
    mobile: input.mobile,
    passwordHash,
    college: input.college,
    dept: input.dept ?? '',
    year: input.year ?? '',
    isAdmin: false,
    profileComplete: false,
  });

  const token = signAuthToken(user);
  return { token, user: toOwnProfile(user) };
}

export async function loginUser({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash').lean();
  if (!user) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  const token = signAuthToken(user);
  return { token, user: toOwnProfile(user) };
}

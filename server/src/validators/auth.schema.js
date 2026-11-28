import { z } from 'zod';

export const signupSchema = z.preprocess(
  (raw) => {
    if (raw && typeof raw === 'object' && !raw.college && raw.collegeOrCompany) {
      return { ...raw, college: raw.collegeOrCompany };
    }
    return raw;
  },
  z.object({
    name: z.string().trim().min(2, 'name must be 2–60 characters').max(60, 'name must be 2–60 characters'),
    email: z.string().trim().toLowerCase().email('valid email is required'),
    mobile: z.string().trim().regex(/^\d{10}$/, 'mobile must be 10 digits'),
    password: z.string().min(8, 'password must be at least 8 characters').max(128),
    college: z.string().trim().min(1, 'college is required').max(120),
    dept: z.string().trim().max(80).optional().default(''),
    year: z.string().trim().max(40).optional().default(''),
  }),
);

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('valid email is required'),
  password: z.string().min(1, 'password is required'),
});

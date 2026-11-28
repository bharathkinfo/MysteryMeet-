import { z } from 'zod';
import { ROLES, SKILL_LEVELS, SKILL_TAGS, INTERESTS, LOOKING_FOR } from '../constants/skills.js';

const optionalUrl = z
  .string()
  .trim()
  .max(200)
  .refine((val) => !val || /^https?:\/\/\S+$/i.test(val), 'must be a valid http(s) URL')
  .optional()
  .default('');

const skillItemSchema = z.object({
  tag: z.enum(SKILL_TAGS),
  level: z.enum(SKILL_LEVELS),
});

const projectItemSchema = z.object({
  title: z.string().trim().min(1, 'project title is required').max(80),
  description: z.string().trim().max(240).optional().default(''),
  techUsed: z.array(z.string().trim().min(1).max(40)).max(10).optional().default([]),
});

export const updateProfileSchema = z
  .object({
    role: z.enum(ROLES),
    skills: z
      .array(skillItemSchema)
      .min(3, 'select 3 to 10 skills')
      .max(10, 'select 3 to 10 skills'),
    strongestSkill: z.string().trim().min(1, 'strongestSkill is required'),
    interests: z.array(z.enum(INTERESTS)).optional().default([]),
    projects: z.array(projectItemSchema).max(3, 'maximum 3 projects allowed').optional().default([]),
    lookingFor: z.array(z.enum(LOOKING_FOR)).optional().default([]),
    funFact: z.string().trim().max(120, 'funFact must be at most 120 characters').optional().default(''),
    appearanceHint: z
      .string()
      .trim()
      .min(1, 'appearanceHint cannot be empty')
      .max(100, 'appearanceHint must be at most 100 characters')
      .optional(),
    links: z
      .object({
        github: optionalUrl,
        linkedin: optionalUrl,
        portfolio: optionalUrl,
      })
      .optional(),
    dept: z.string().trim().max(80).optional(),
    year: z.string().trim().max(40).optional(),
  })
  .superRefine((data, ctx) => {
    const tags = data.skills.map((s) => s.tag);
    if (new Set(tags).size !== tags.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['skills'],
        message: 'duplicate skill tags are not allowed',
      });
    }
    if (!tags.includes(data.strongestSkill)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['strongestSkill'],
        message: 'strongestSkill must be one of your selected skills',
      });
    }
  });

import * as z from 'zod';

import { userRoleSchema } from '../enums.js';
import { emailSchema, idSchema, isoDateTimeSchema, personNameSchema } from '../primitives.js';
import { ValidationMessage as M } from '../validation-messages.js';

/**
 * NIST SP 800-63B: length over composition rules. 12+ characters, no maximum
 * below 64; the 128 ceiling only protects the password hasher from huge inputs.
 */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, { error: M.PASSWORD_TOO_SHORT })
  .max(PASSWORD_MAX_LENGTH, { error: M.PASSWORD_TOO_LONG });

/**
 * Login deliberately does not apply the password policy: rejecting a short
 * password with a different message than a wrong one would leak policy details
 * and make timing differ. Only bounds that protect the server remain.
 */
export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1, { error: M.REQUIRED }).max(PASSWORD_MAX_LENGTH),
});
export type LoginInput = z.output<typeof loginSchema>;

export const changePasswordSchema = z
  .strictObject({
    currentPassword: z.string().min(1, { error: M.REQUIRED }).max(PASSWORD_MAX_LENGTH),
    newPassword: newPasswordSchema,
  })
  .refine((input) => input.currentPassword !== input.newPassword, {
    error: M.PASSWORD_UNCHANGED,
    path: ['newPassword'],
  });
export type ChangePasswordInput = z.output<typeof changePasswordSchema>;

/** ADMIN only: create a staff account. */
export const staffCreateSchema = z.strictObject({
  email: emailSchema,
  fullName: personNameSchema,
  role: userRoleSchema,
  password: newPasswordSchema,
});
export type StaffCreateInput = z.output<typeof staffCreateSchema>;

/** The signed-in staff member, as returned by GET /auth/me. */
export const sessionUserSchema = z.object({
  id: idSchema,
  email: z.string(),
  fullName: z.string(),
  role: userRoleSchema,
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

/**
 * Body of POST /auth/login and POST /auth/refresh. The refresh token itself is
 * never in the body — it is set as an httpOnly cookie by the same response.
 */
export const accessTokenResponseSchema = z.object({
  accessToken: z.string(),
  tokenType: z.literal('Bearer'),
  /** Seconds until the access token expires. */
  expiresIn: z.int().positive(),
  user: sessionUserSchema,
});
export type AccessTokenResponse = z.infer<typeof accessTokenResponseSchema>;

/** Staff list entry (ADMIN only). */
export const staffMemberSchema = sessionUserSchema.extend({
  isActive: z.boolean(),
  lastLoginAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
});
export type StaffMember = z.infer<typeof staffMemberSchema>;

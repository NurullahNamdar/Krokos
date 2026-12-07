import { describe, expect, it } from 'vitest';

import { issueMessages } from '../test-utils.js';
import { ValidationMessage } from '../validation-messages.js';
import { buildPaginationMeta, toApiIssues, apiErrorSchema } from './api.js';
import { changePasswordSchema, loginSchema, staffCreateSchema } from './auth.js';
import { reservationCreateSchema } from './reservation.js';

describe('toApiIssues', () => {
  it('flattens nested paths and keeps i18n keys', () => {
    const result = reservationCreateSchema.safeParse({
      date: '2026-12-24',
      time: '20:30',
      partySize: 2,
      guest: { fullName: 'Ali Veli', email: 'nope', phone: '05321234567' },
      locale: 'tr',
      acceptPrivacyNotice: true,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(toApiIssues(result.error)).toEqual([
        { path: 'guest.email', code: 'invalid_format', message: ValidationMessage.INVALID_EMAIL },
      ]);
    }
  });
});

describe('buildPaginationMeta', () => {
  it('computes page counts', () => {
    expect(buildPaginationMeta(1, 20, 0)).toEqual({
      page: 1,
      pageSize: 20,
      totalItems: 0,
      totalPages: 0,
    });
    expect(buildPaginationMeta(2, 20, 41).totalPages).toBe(3);
  });
});

describe('apiErrorSchema', () => {
  it('accepts the error envelope and rejects unknown codes', () => {
    expect(
      apiErrorSchema.safeParse({ error: { code: 'RATE_LIMITED', message: 'Too many requests' } })
        .success,
    ).toBe(true);
    expect(apiErrorSchema.safeParse({ error: { code: 'TEAPOT', message: '' } }).success).toBe(
      false,
    );
  });
});

describe('auth schemas', () => {
  it('does not apply the password policy at login', () => {
    expect(loginSchema.safeParse({ email: 'chef@krokos.com.tr', password: 'short' }).success).toBe(
      true,
    );
  });

  it('enforces the password policy on new passwords', () => {
    const result = staffCreateSchema.safeParse({
      email: 'chef@krokos.com.tr',
      fullName: 'Yiannis Karras',
      role: 'STAFF',
      password: 'short',
    });
    expect(issueMessages(result)['password']).toEqual([ValidationMessage.PASSWORD_TOO_SHORT]);
  });

  it('rejects reusing the current password', () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: 'safran-ve-zeytin-2026',
      newPassword: 'safran-ve-zeytin-2026',
    });
    expect(issueMessages(result)['newPassword']).toEqual([ValidationMessage.PASSWORD_UNCHANGED]);
  });

  it('rejects privilege fields on login', () => {
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'x', role: 'ADMIN' }).success).toBe(
      false,
    );
  });
});

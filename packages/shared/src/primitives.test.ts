import { describe, expect, it } from 'vitest';

import {
  emailSchema,
  normalizePhoneNumber,
  personNameSchema,
  phoneSchema,
  singleLineTextSchema,
  multiLineTextSchema,
  slugSchema,
  paginationQuerySchema,
  isoDateSchema,
} from './primitives.js';
import { issueMessages } from './test-utils.js';
import { ValidationMessage } from './validation-messages.js';

describe('normalizePhoneNumber', () => {
  it.each([
    ['0532 123 45 67', '+905321234567'],
    ['(0532) 123-45-67', '+905321234567'],
    ['5321234567', '+905321234567'],
    ['0090 532 123 45 67', '+905321234567'],
    ['+90 532 123 45 67', '+905321234567'],
    ['+30 210 123 4567', '+302101234567'],
    ['0212 555 00 00', '+902125550000'],
  ])('normalises %s → %s', (input, expected) => {
    expect(normalizePhoneNumber(input)).toBe(expected);
  });
});

describe('phoneSchema', () => {
  it('accepts Turkish and international numbers and outputs E.164', () => {
    expect(phoneSchema.parse('0532 123 45 67')).toBe('+905321234567');
    expect(phoneSchema.parse('+44 20 7946 0958')).toBe('+442079460958');
  });

  it.each(['12345', 'abc', '+0123456789', '', '0532 123 45 67 89 01 23 45 67 89 01 23 45'])(
    'rejects %j',
    (input) => {
      const result = phoneSchema.safeParse(input);
      expect(result.success).toBe(false);
      expect(issueMessages(result)['']).toContain(ValidationMessage.INVALID_PHONE);
    },
  );
});

describe('emailSchema', () => {
  it('trims and lower-cases', () => {
    expect(emailSchema.parse('  Eleni.P@Example.COM ')).toBe('eleni.p@example.com');
  });

  it('rejects malformed addresses with an i18n key', () => {
    const result = emailSchema.safeParse('not-an-email');
    expect(issueMessages(result)['']).toEqual([ValidationMessage.INVALID_EMAIL]);
  });
});

describe('personNameSchema', () => {
  it.each(['Nurullah Namdar', 'Ελένη Παπαδοπούλου', "D'Angelo O’Neil", 'Ayşe-Gül Çağlar'])(
    'accepts %s',
    (name) => {
      expect(personNameSchema.parse(name)).toBe(name);
    },
  );

  it('normalises to NFC', () => {
    const decomposed = 'Şevval'; // "S" + combining cedilla
    expect(personNameSchema.parse(decomposed)).toBe('Şevval');
  });

  it.each(['A', '1234', '<script>', 'Ali‮ilaçmaz', '-Ali'])('rejects %j', (name) => {
    expect(personNameSchema.safeParse(name).success).toBe(false);
  });
});

describe('text schemas', () => {
  const singleLine = singleLineTextSchema({ max: 10 });
  const multiLine = multiLineTextSchema({ max: 50 });

  it('reports empty input as required', () => {
    expect(issueMessages(singleLine.safeParse('   '))['']).toEqual([ValidationMessage.REQUIRED]);
  });

  it('reports overly long input', () => {
    expect(issueMessages(singleLine.safeParse('x'.repeat(11)))['']).toEqual([
      ValidationMessage.TOO_LONG,
    ]);
  });

  it('rejects line breaks only in single-line fields', () => {
    expect(singleLine.safeParse('a\nb').success).toBe(false);
    expect(multiLine.parse('Doğum günü\nPasta getireceğiz')).toBe('Doğum günü\nPasta getireceğiz');
  });

  it.each(['\u0000', '\u0007', '\u007F', '​', '⁦'])('rejects hidden character U+%s', (char) => {
    expect(issueMessages(multiLine.safeParse(`note${char}`))['']).toEqual([
      ValidationMessage.INVALID_TEXT,
    ]);
  });
});

describe('slugSchema', () => {
  it('accepts kebab-case', () => {
    expect(slugSchema.parse('lamb-kleftiko')).toBe('lamb-kleftiko');
  });

  it.each(['Lamb', 'lamb_kleftiko', '-lamb', 'lamb--kleftiko', 'kuzu-kleftiko-ş'])(
    'rejects %j',
    (slug) => {
      expect(slugSchema.safeParse(slug).success).toBe(false);
    },
  );
});

describe('isoDateSchema', () => {
  it('rejects impossible calendar dates', () => {
    expect(isoDateSchema.safeParse('2026-02-30').success).toBe(false);
    expect(isoDateSchema.safeParse('2026-12-24').success).toBe(true);
  });
});

describe('paginationQuerySchema', () => {
  it('coerces query strings and applies defaults', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(paginationQuerySchema.parse({ page: '3', pageSize: '50' })).toEqual({
      page: 3,
      pageSize: 50,
    });
  });

  it('caps the page size', () => {
    expect(paginationQuerySchema.safeParse({ pageSize: '1000' }).success).toBe(false);
  });
});

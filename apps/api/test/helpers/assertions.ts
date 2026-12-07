import { expect } from 'vitest';

import { AppError } from '../../src/lib/errors.js';

/** Awaits `promise`, asserting it rejects with an AppError of the given status and code. */
export async function expectAppError(
  promise: Promise<unknown>,
  status: number,
  code: string,
): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    expect(error instanceof AppError).toBe(true);
    const appError = error as AppError;
    expect(appError.status).toBe(status);
    expect(appError.code).toBe(code);
    return appError;
  }
  throw new Error(`Expected AppError ${String(status)} ${code}, but the promise resolved`);
}

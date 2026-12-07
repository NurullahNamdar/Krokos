import { Prisma } from '@prisma/client';

import { ForeignKeyError, UniqueConstraintError } from '../domain/types.js';
import { normaliseUniqueTarget } from './unique-target.js';

function isKnownRequestError(error: unknown): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError;
}

/** Translates constraint violations into domain errors; everything else is rethrown untouched. */
export async function translatePrismaErrors<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (isKnownRequestError(error)) {
      if (error.code === 'P2002') {
        throw new UniqueConstraintError(normaliseUniqueTarget(error.meta?.['target']));
      }
      if (error.code === 'P2003') {
        const field = error.meta?.['field_name'];
        throw new ForeignKeyError(typeof field === 'string' ? field : 'unknown');
      }
    }
    throw error;
  }
}

/** Resolves to `null` when the target row does not exist (P2025), for update-by-id helpers. */
export async function nullIfMissing<T>(work: () => Promise<T>): Promise<T | null> {
  try {
    return await translatePrismaErrors(work);
  } catch (error) {
    if (isKnownRequestError(error) && error.code === 'P2025') {
      return null;
    }
    throw error;
  }
}

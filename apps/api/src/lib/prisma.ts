import { PrismaClient } from '@prisma/client';

/**
 * Query errors surface as exceptions and are logged (with request id) by the
 * error handler, so Prisma itself only reports warnings. `minimal` keeps
 * schema details out of error messages.
 */
export function createPrismaClient(): PrismaClient {
  return new PrismaClient({ log: ['warn'], errorFormat: 'minimal' });
}

export async function pingDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$queryRaw`SELECT 1`;
}

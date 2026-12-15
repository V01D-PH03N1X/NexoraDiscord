import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

export * from './generated/prisma/client.js';

let instance: PrismaClient | undefined;

/** Singleton-Prisma-Client mit PostgreSQL-Treiberadapter. */
export function getPrisma(databaseUrl = process.env.DATABASE_URL): PrismaClient {
  if (!databaseUrl) throw new Error('DATABASE_URL ist nicht gesetzt');
  instance ??= new PrismaClient({
    adapter: new PrismaPg({
      connectionString: databaseUrl,
      max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
    }),
  });
  return instance;
}

export async function disconnectPrisma(): Promise<void> {
  await instance?.$disconnect();
  instance = undefined;
}

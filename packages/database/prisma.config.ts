import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Fallback nur für `prisma generate` ohne Datenbank (z. B. im Docker-Build)
  datasource: { url: process.env.DATABASE_URL ?? 'postgresql://nexora:nexora@localhost:5432/nexora' },
});

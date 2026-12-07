import { defineConfig } from "prisma/config";

// SQLite no esboço. Para PostgreSQL: trocar o provider no schema e a URL aqui.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DATABASE_URL ?? "file:./dados-dev.db",
  },
});

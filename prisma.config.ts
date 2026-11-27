import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Same default as src/lib/db.ts (docker-compose.yml).
    url: process.env.DATABASE_URL || "postgresql://visit:visit@localhost:5432/visit_booking",
  },
});

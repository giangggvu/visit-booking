import "dotenv/config";
import { execSync } from "node:child_process";
import { createPrismaClient, DEFAULT_DATABASE_URL } from "../src/lib/db";

async function main() {
  const url = process.env.DATABASE_URL || DEFAULT_DATABASE_URL;
  const db = createPrismaClient(url);
  // Postgres needs a few seconds after `docker compose up -d` before it accepts connections.
  for (let attempt = 1; ; attempt++) {
    try {
      await db.$queryRaw`SELECT 1`;
      break;
    } catch {
      if (attempt === 30) {
        console.error("\n✖ Không kết nối được Postgres. Bạn đã chạy `docker compose up -d` chưa?\n");
        process.exit(1);
      }
      if (attempt === 1) console.log("Đang chờ Postgres khởi động…");
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  execSync("npx prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });

  if ((await db.facility.count()) === 0) {
    console.log("Database is empty, seeding demo data…");
    execSync("npx tsx prisma/seed.ts", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
  }
  await db.$disconnect();
}

main();

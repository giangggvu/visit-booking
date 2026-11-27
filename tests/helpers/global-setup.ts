/**
 * Recreates the test database schema from prisma/migrations before the
 * integration tests run. Applies the migration SQL directly with `pg`, so it
 * is the exact SQL that `prisma migrate deploy` runs in production.
 */
import "dotenv/config";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { testDatabaseUrl } from "./db";

export default async function setup() {
  const url = testDatabaseUrl();
  if (url === process.env.DATABASE_URL) throw new Error("DATABASE_URL_TEST must not be the dev database");

  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
    const dir = join(process.cwd(), "prisma", "migrations");
    const migrations = readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    for (const name of migrations) {
      await client.query(readFileSync(join(dir, name, "migration.sql"), "utf8"));
    }
  } finally {
    await client.end();
  }
}

import { execSync } from "node:child_process";
import { config } from "dotenv";
import pg from "pg";

/** Creates the test database if needed and applies all migrations to it. */
export default async function setup() {
  config({ quiet: true });
  const devUrl = new URL(process.env.DATABASE_URL!);
  const testUrl = new URL(devUrl);
  testUrl.pathname = `${devUrl.pathname.replace(/_test$/, "")}_test`;
  const dbName = testUrl.pathname.slice(1);

  const admin = new pg.Client({ connectionString: Object.assign(new URL(devUrl), { pathname: "/postgres" }).toString() });
  await admin.connect();
  const exists = await admin.query("select 1 from pg_database where datname = $1", [dbName]);
  if (exists.rowCount === 0) await admin.query(`create database "${dbName}"`);
  await admin.end();

  execSync("npx prisma migrate deploy", {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: testUrl.toString() },
  });
}

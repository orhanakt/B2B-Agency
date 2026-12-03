import { execSync } from "node:child_process";
import pg from "pg";
import { testDatabaseUrl } from "../test-db";

/** Fresh test database: migrations, the normal seed, plus a second client for isolation tests. */
export default async function globalSetup() {
  const url = testDatabaseUrl();
  const dbName = new URL(url).pathname.slice(1);
  const admin = new pg.Client({ connectionString: Object.assign(new URL(url), { pathname: "/postgres" }).toString() });
  await admin.connect();
  if ((await admin.query("select 1 from pg_database where datname = $1", [dbName])).rowCount === 0) {
    await admin.query(`create database "${dbName}"`);
  }
  await admin.end();

  const env = { ...process.env, DATABASE_URL: url };
  execSync("npx prisma migrate deploy", { stdio: "pipe", env });

  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const { rows } = await client.query(
    "select tablename from pg_tables where schemaname = 'public' and tablename <> '_prisma_migrations'",
  );
  await client.query(`truncate ${rows.map((r) => `"${r.tablename}"`).join(", ")} cascade`);
  await client.end();

  execSync("npx tsx prisma/seed.ts", { stdio: "pipe", env });

  const db = new pg.Client({ connectionString: url });
  await db.connect();
  const hash = (await db.query(`select "passwordHash" from "User" where email = 'admin@agency.test'`)).rows[0].passwordHash;
  await db.query(
    `insert into "Client" (id, "companyName", sector, "contactName", "contactEmail") values ('e2e_globex', 'Globex Ltd.', 'Retail', 'Gina Globex', 'gina@globex.test')`,
  );
  await db.query(
    `insert into "User" (id, email, name, role, "clientId", "passwordHash") values ('e2e_globex_user', 'b@globex.test', 'Gina Globex', 'CLIENT', 'e2e_globex', $1)`,
    [hash],
  );
  await db.query(
    `insert into "User" (id, email, name, role, "passwordHash") values ('e2e_editor2', 'editor2@agency.test', 'Emre Editor', 'EDITOR', $1)`,
    [hash],
  );
  await db.query(
    `insert into "User" (id, email, name, role, "passwordHash") values ('e2e_idle', 'idle@agency.test', 'Idle Editor', 'EDITOR', $1)`,
    [hash],
  );
  await db.query(
    `insert into "Package" (id, "clientId", "linkedinPosts", "blogArticles", "startMonth") values ('e2e_globex_pkg', 'e2e_globex', 1, 0, date_trunc('month', now()))`,
  );
  await db.end();
}

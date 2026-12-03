import { config } from "dotenv";

/** URL of the separate test database ("<dev db>_test"); tests never touch the dev database. */
export function testDatabaseUrl(): string {
  config({ quiet: true });
  const devUrl = process.env.DATABASE_URL;
  if (!devUrl) throw new Error("DATABASE_URL is not set (copy .env.example to .env)");
  const url = new URL(devUrl);
  url.pathname = `${url.pathname.replace(/_test$/, "")}_test`;
  return url.toString();
}

import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import pg from "pg";
import { translate } from "../../src/i18n/translate";
import { testDatabaseUrl } from "../test-db";

/** Turkish interface text for an English key, so tests read like the source code. */
export const T = (key: string, vars?: Record<string, string | number>) => translate("TR", key, vars);

export const PASSWORD = "DevPassword2026";
export const USERS = {
  admin: "admin@agency.test",
  editor: "editor@agency.test",
  client: "client@client.test",
  otherClient: "b@globex.test",
} as const;

let pool: pg.Pool | null = null;
export function db() {
  pool ??= new pg.Pool({ connectionString: testDatabaseUrl(), max: 3 });
  return pool;
}

export async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.getByRole("button", { name: T("Sign in") }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

type NewItem = {
  client?: "example" | "globex";
  status?: "PLANNED" | "DRAFTING" | "CLIENT_REVIEW" | "APPROVED";
  topic?: string;
  body?: string;
};

/** Creates a fresh content item straight in the test database, so every test has its own data. */
export async function createItem({ client = "example", status = "PLANNED", topic, body }: NewItem = {}) {
  const pool = db();
  const id = `e2e_${randomUUID().replaceAll("-", "")}`;
  const owner =
    client === "globex"
      ? { clientId: "e2e_globex", packageId: "e2e_globex_pkg", editorId: "e2e_editor2" }
      : (
          await pool.query(
            `select c.id as "clientId", p.id as "packageId", c."assignedEditorId" as "editorId"
             from "Client" c join "Package" p on p."clientId" = c.id where c."companyName" = 'Örnek Yazılım A.Ş.' limit 1`,
          )
        ).rows[0];
  const title = topic ?? `E2E ${id.slice(-6)}`;
  await pool.query(
    `insert into "ContentItem" (id, "clientId", "packageId", "periodMonth", type, status, topic, "plannedDate", "editorId", "submittedForReviewAt", "updatedAt")
     values ($1, $2, $3, date_trunc('month', now()), 'LINKEDIN_POST', $4, $5, current_date + 3, $6, $7, now())`,
    [id, owner.clientId, owner.packageId, status, title, owner.editorId, status === "CLIENT_REVIEW" ? new Date() : null],
  );
  let versionId: string | null = null;
  if (body || status !== "PLANNED") {
    versionId = `${id}_v1`;
    await pool.query(
      `insert into "ContentVersion" (id, "contentItemId", number, body, source, "authorId") values ($1, $2, 1, $3, 'EDITOR', $4)`,
      [versionId, id, body ?? "<p>Bu bir test metnidir.</p>", owner.editorId],
    );
  }
  if (status === "APPROVED") {
    await pool.query(`update "ContentItem" set "approvedVersionId" = $1, "approvedAt" = now() where id = $2`, [versionId, id]);
  }
  return { id, topic: title, versionId };
}

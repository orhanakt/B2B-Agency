import { expect, test } from "@playwright/test";
import { db, login, T, USERS } from "./support";

test.describe("Sign-in, roles and sessions", () => {
  for (const [role, email] of Object.entries(USERS)) {
    test(`${role} signs in and sees the dashboard (FR-3)`, async ({ page }) => {
      await login(page, email);
      await expect(page.getByRole("heading", { name: T("Dashboard"), level: 1 })).toBeVisible();
    });
  }

  test("pages need a session: signed-out users go to the login page", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });

  test("a session idle for more than 30 minutes ends (NFR-7)", async ({ page }) => {
    // A user of its own, so expiring its sessions cannot disturb tests running in parallel.
    await login(page, "idle@agency.test");
    const { rows } = await db().query(`select id from "User" where email = 'idle@agency.test'`);
    await db().query(`update "Session" set "lastSeenAt" = now() - interval '31 minutes' where "userId" = $1`, [rows[0].id]);
    await page.goto("/calendar");
    await expect(page).toHaveURL(/\/login/);
  });

  test("the interface switches between Turkish and English (NFR-13)", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Giriş yap" })).toBeVisible();
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await page.getByRole("button", { name: "Türkçe" }).click();
    await expect(page.getByRole("heading", { name: "Giriş yap" })).toBeVisible();
  });
});

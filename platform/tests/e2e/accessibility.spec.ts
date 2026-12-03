import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createItem, login, USERS } from "./support";

/** NFR-12: client-facing pages meet WCAG 2.1 AA (automated part) and work from 360 px wide. */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function clientPages() {
  const review = await createItem({ status: "CLIENT_REVIEW", topic: "Erişilebilirlik kontrolü" });
  return ["/dashboard", "/calendar", `/items/${review.id}`];
}

test.describe("NFR-12 accessibility", () => {
  test("login page has no WCAG 2.1 AA violations", async ({ page }) => {
    await page.goto("/login");
    const result = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });

  test("client pages have no WCAG 2.1 AA violations", async ({ page }) => {
    const paths = await clientPages();
    await login(page, USERS.client);
    const { rows } = await (await import("./support")).db().query(`select id from "Client" where "companyName" = 'Örnek Yazılım A.Ş.'`);
    paths.push(`/clients/${rows[0].id}/brief`);
    const problems: string[] = [];
    for (const path of paths) {
      await page.goto(path);
      const result = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      for (const v of result.violations) problems.push(`${path} → ${v.id}: ${v.help} (${v.nodes.length})`);
    }
    expect(problems).toEqual([]);
  });

  test("client pages fit a 360 px wide screen without sideways scrolling", async ({ page }) => {
    const paths = await clientPages();
    await page.setViewportSize({ width: 360, height: 740 });
    await login(page, USERS.client);
    for (const path of paths) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${path} overflows by ${overflow}px`).toBeLessThanOrEqual(0);
    }
  });
});

import { expect, test } from "@playwright/test";
import { createItem, login, USERS } from "./support";

test.describe("NFR-8: client data isolation", () => {
  test("a client user who opens another client's item gets access denied", async ({ page }) => {
    const foreign = await createItem({ client: "globex", status: "APPROVED", topic: "Globex secret plan" });
    await login(page, USERS.client);

    const response = await page.goto(`/items/${foreign.id}`);
    expect(response?.status()).toBe(404);
    await expect(page.getByText("Globex secret plan")).toHaveCount(0);

    // The API answers the same way, so the item cannot be read or exported either.
    const exported = await page.request.get(`/api/items/${foreign.id}/export?format=txt`);
    expect(exported.status()).toBe(404);
    const approve = await page.request.post(`/api/items/${foreign.id}/transition`, {
      data: { type: "APPROVE", versionId: foreign.versionId },
    });
    expect(approve.status()).toBe(404);
  });

  test("another client's items never appear on the dashboard or calendar", async ({ page }) => {
    await createItem({ client: "globex", status: "CLIENT_REVIEW", topic: "Globex review item" });
    await login(page, USERS.client);
    await expect(page.getByText("Globex review item")).toHaveCount(0);
    await page.goto("/calendar");
    await expect(page.getByText("Globex review item")).toHaveCount(0);
  });

  test("the other client still sees their own item", async ({ page }) => {
    const own = await createItem({ client: "globex", status: "CLIENT_REVIEW", topic: "Globex own item" });
    await login(page, USERS.otherClient);
    const response = await page.goto(`/items/${own.id}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Globex own item" })).toBeVisible();
  });
});

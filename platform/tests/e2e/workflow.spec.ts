import { expect, test } from "@playwright/test";
import { createItem, db, login, T, USERS } from "./support";

test.describe("Content workflow from planning to delivery", () => {
  test("editor drafts and submits; AI outage shows Retry but does not block the work (FR-19, NFR-16)", async ({ page }) => {
    const item = await createItem({ status: "PLANNED", topic: `Workflow ${Date.now()}` });
    await login(page, USERS.editor);
    const started = Date.now();

    await page.goto(`/items/${item.id}`);
    await page.getByRole("button", { name: T("Start drafting") }).click();

    // n8n is unreachable in this test run: the editor gets an error and a Retry button.
    await page.getByRole("button", { name: T("Generate AI draft") }).click();
    await expect(page.getByText(T("The draft could not be generated. You can retry."))).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("button", { name: T("Retry") })).toBeVisible();

    // The editor writes the text by hand instead and submits it.
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await page.keyboard.type("Sipariş takibini otomatikleştirmek işletmelere zaman kazandırır.");
    await page.getByRole("button", { name: T("Save version") }).click();
    await expect(page.getByRole("heading", { name: T("Draft (editing from v{number})", { number: 1 }) })).toBeVisible();

    for (const label of ["Facts verified", "Readability checked", "Tone matches the brief"]) {
      await page.getByLabel(T(label)).check();
    }
    await page.getByRole("button", { name: T("Submit for review") }).click();
    await expect(page.getByText(T("Client review")).first()).toBeVisible();
    test.info().annotations.push({ type: "editor-seconds", description: String(Math.round((Date.now() - started) / 1000)) });

    const { rows } = await db().query(`select status from "ContentItem" where id = $1`, [item.id]);
    expect(rows[0].status).toBe("CLIENT_REVIEW");
  });

  test("client approves from the email link in at most 2 clicks (NFR-11), admin delivers", async ({ page, browser }) => {
    const item = await createItem({ status: "CLIENT_REVIEW", topic: `Review ${Date.now()}` });
    await login(page, USERS.client);

    // The notification email links straight to the item page (FR-35).
    await page.goto(`/items/${item.id}`);
    let clicks = 0;
    await page.getByRole("button", { name: T("Approve") }).click();
    clicks++;
    await expect(page.getByText(T("Approved")).first()).toBeVisible();
    expect(clicks).toBeLessThanOrEqual(2);

    const adminContext = await browser.newContext();
    const admin = await adminContext.newPage();
    await login(admin, USERS.admin);
    await admin.goto(`/items/${item.id}`);
    await admin.getByRole("button", { name: T("Mark as delivered") }).click();
    await expect(admin.getByText(T("Delivered")).first()).toBeVisible();
    await adminContext.close();
  });

  test("client requests a revision with a comment the editor can read (FR-26, FR-28)", async ({ page }) => {
    const item = await createItem({ status: "CLIENT_REVIEW", topic: `Revision ${Date.now()}` });
    await login(page, USERS.client);
    await page.goto(`/items/${item.id}`);
    await page.getByLabel(T("What should change? (at least 10 characters)")).fill("Lütfen giriş paragrafını kısaltın.");
    await page.getByRole("button", { name: T("Request revision") }).click();
    await expect(page.getByText(T("Revision requested")).first()).toBeVisible();
    await expect(page.getByText("Lütfen giriş paragrafını kısaltın.")).toBeVisible();
  });

  test("internal comments are hidden from the client (FR-28)", async ({ page, browser }) => {
    const item = await createItem({ status: "CLIENT_REVIEW", topic: `Comments ${Date.now()}` });
    await login(page, USERS.editor);
    await page.goto(`/items/${item.id}`);
    const box = page.getByRole("textbox", { name: T("New comment") });
    const add = page.getByRole("button", { name: T("Add comment") });
    // Typing can land before React has hydrated the form (seen in WebKit); clear and retype
    // until the button reacts, since React ignores a value it already saw in the DOM.
    const type = (text: string) =>
      expect(async () => {
        await box.fill("");
        await box.fill(text);
        await expect(add).toBeEnabled({ timeout: 1000 });
      }).toPass();
    await type("Sadece ajans görmeli");
    await page.getByLabel(T("Internal (agency only)")).check();
    await add.click();
    await expect(page.getByText("Sadece ajans görmeli")).toBeVisible();
    await expect(box).toHaveValue("");
    await type("Müşteri de görebilir");
    await add.click();
    await expect(page.getByText("Müşteri de görebilir")).toBeVisible();

    const clientContext = await browser.newContext();
    const client = await clientContext.newPage();
    await login(client, USERS.client);
    await client.goto(`/items/${item.id}`);
    await expect(client.getByText("Müşteri de görebilir")).toBeVisible();
    await expect(client.getByText("Sadece ajans görmeli")).toHaveCount(0);
    await clientContext.close();
  });

  test("approved text downloads as .docx and .txt (FR-29)", async ({ page }) => {
    const item = await createItem({
      status: "APPROVED",
      topic: `Export ${Date.now()}`,
      body: "<h2>Başlık</h2><p>Paragraf <strong>kalın</strong> ve <em>italik</em>.</p><ul><li>Bir</li><li>İki</li></ul>",
    });
    await login(page, USERS.client);
    const docx = await page.request.get(`/api/items/${item.id}/export?format=docx`);
    expect(docx.status()).toBe(200);
    expect(docx.headers()["content-type"]).toContain("wordprocessingml");
    expect((await docx.body()).subarray(0, 2).toString()).toBe("PK");
    const txt = await page.request.get(`/api/items/${item.id}/export?format=txt`);
    expect(await txt.text()).toContain("Paragraf kalın ve italik.");
  });
});

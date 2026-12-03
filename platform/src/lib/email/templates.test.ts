import { describe, expect, it } from "vitest";
import { EMAIL_TEMPLATES, renderEmail } from "./templates";

const payload = {
  topic: "Sipariş takibi",
  link: "https://app.example/items/1",
  name: "Ece",
  comment: "Daha kısa olsun",
  client: "Örnek A.Ş.",
  version: "3",
  date: "2026-12-10",
  clients: "4",
  monthKey: "2026-11",
};

describe("email templates (NFR-13)", () => {
  it.each(EMAIL_TEMPLATES)("%s renders in Turkish and English with every value filled", (template) => {
    const trMail = renderEmail(template, payload, "TR");
    const enMail = renderEmail(template, payload, "EN");
    for (const mail of [trMail, enMail]) {
      expect(mail.subject.length).toBeGreaterThan(0);
      expect(`${mail.subject}\n${mail.text}`).not.toMatch(/undefined|null|\$\{/);
      expect(mail.text).toContain(payload.link);
    }
    expect(trMail.subject).not.toBe(enMail.subject);
  });

  it("formats the month in the recipient's language", () => {
    expect(renderEmail("monthly_summary_ready", payload, "TR").subject).toContain("Kasım 2026");
    expect(renderEmail("monthly_summary_ready", payload, "EN").subject).toContain("November 2026");
  });

  it("uses a translated fallback when an item has no topic yet", () => {
    expect(renderEmail("approved", { link: "x", topic: "" }, "TR").subject).toBe("Onaylandı: İçerik");
    expect(renderEmail("approved", { link: "x", topic: "Content item" }, "EN").subject).toBe("Approved: Content item");
  });

  it("defaults to Turkish", () => {
    expect(renderEmail("password_reset", { link: "x" }).subject).toBe("Şifrenizi sıfırlayın");
  });
});

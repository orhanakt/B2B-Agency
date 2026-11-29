import { describe, expect, it } from "vitest";
import { canAccessClient, canAccessItem, canSeeComment, canSeeDraftText, type Actor } from "./access";
import { toAiBriefPayload, validateBriefFile, type BriefData } from "./brief";
import { checkAiRequestAllowed, isTimedOut } from "./ai-limits";
import { isOverdue, packageProgress, planMonthlyItems, validatePackage } from "./package-plan";
import { remindersDue, workingDaysBetween } from "./working-days";
import { validatePassword } from "./password-policy";

const admin: Actor = { id: "a", role: "ADMIN", clientId: null };
const editor: Actor = { id: "e1", role: "EDITOR", clientId: null };
const otherEditor: Actor = { id: "e2", role: "EDITOR", clientId: null };
const clientUser: Actor = { id: "c", role: "CLIENT", clientId: "acme" };

const acme = { id: "acme", assignedEditorId: "e1" };
const globex = { id: "globex", assignedEditorId: "e2" };

describe("FR-5 / NFR-8 access", () => {
  it("admin sees every client", () => {
    expect(canAccessClient(admin, acme)).toBe(true);
    expect(canAccessClient(admin, globex)).toBe(true);
  });
  it("editor sees only assigned clients", () => {
    expect(canAccessClient(editor, acme)).toBe(true);
    expect(canAccessClient(editor, globex)).toBe(false);
  });
  it("client sees only their own organisation", () => {
    expect(canAccessClient(clientUser, acme)).toBe(true);
    expect(canAccessClient(clientUser, globex)).toBe(false);
  });
  it("an editor assigned to a single item can open it", () => {
    expect(canAccessItem(otherEditor, { clientId: "acme", editorId: "e2", client: acme })).toBe(true);
    expect(canAccessItem(otherEditor, { clientId: "acme", editorId: "e1", client: acme })).toBe(false);
  });
  it("FR-28 hides internal comments from clients", () => {
    expect(canSeeComment(clientUser, { internal: true })).toBe(false);
    expect(canSeeComment(editor, { internal: true })).toBe(true);
    expect(canSeeComment(clientUser, { internal: false })).toBe(true);
  });
  it("clients do not see drafts before review", () => {
    expect(canSeeDraftText(clientUser, "DRAFTING")).toBe(false);
    expect(canSeeDraftText(clientUser, "CLIENT_REVIEW")).toBe(true);
  });
});

describe("FR-10 confidential brief fields", () => {
  const brief: BriefData = {
    businessDescription: "Boutique bakery in İzmir",
    targetAudience: "Local families",
    toneOfVoice: "Warm",
    topicsToCover: "Seasonal products",
    topicsToAvoid: "Prices of competitors",
    language: "TR",
    confidentialFields: ["topicsToAvoid", "targetAudience"],
  };

  it("never includes confidential fields in the AI payload", () => {
    const payload = toAiBriefPayload(brief);
    expect(payload).not.toHaveProperty("topicsToAvoid");
    expect(payload).not.toHaveProperty("targetAudience");
    expect(payload).toMatchObject({ businessDescription: "Boutique bakery in İzmir", language: "TR" });
  });

  it("FR-8 rejects unsupported or oversized files", () => {
    expect(validateBriefFile({ type: "application/zip", size: 10 })).not.toBeNull();
    expect(validateBriefFile({ type: "image/png", size: 11 * 1024 * 1024 })).not.toBeNull();
    expect(validateBriefFile({ type: "application/pdf", size: 1024 })).toBeNull();
  });
});

describe("FR-18 / FR-19 AI limits", () => {
  const ok = { status: "SUCCEEDED" as const };
  const failed = { status: "FAILED" as const };

  it("allows five successful generations", () => {
    expect(checkAiRequestAllowed({ requests: Array(4).fill(ok), extraAiGenerations: 0 }).allowed).toBe(true);
    expect(checkAiRequestAllowed({ requests: Array(5).fill(ok), extraAiGenerations: 0 })).toEqual({
      allowed: false,
      reason: "LIMIT_REACHED",
    });
  });
  it("does not count failed attempts", () => {
    expect(checkAiRequestAllowed({ requests: [...Array(4).fill(ok), ...Array(3).fill(failed)], extraAiGenerations: 0 }).allowed).toBe(true);
  });
  it("admin can allow more", () => {
    expect(checkAiRequestAllowed({ requests: Array(5).fill(ok), extraAiGenerations: 2 }).allowed).toBe(true);
  });
  it("blocks parallel requests", () => {
    expect(checkAiRequestAllowed({ requests: [{ status: "PENDING" }], extraAiGenerations: 0 })).toEqual({
      allowed: false,
      reason: "REQUEST_IN_PROGRESS",
    });
  });
  it("times out after 90 seconds", () => {
    const start = new Date("2026-11-02T10:00:00Z");
    expect(isTimedOut(start, new Date("2026-11-02T10:01:29Z"))).toBe(false);
    expect(isTimedOut(start, new Date("2026-11-02T10:01:31Z"))).toBe(true);
  });
});

describe("FR-11 / FR-12 / FR-31..33 packages", () => {
  it("UC-2 1a rejects a package with no items", () => {
    expect(validatePackage({ linkedinPosts: 0, blogArticles: 0 })).not.toBeNull();
    expect(validatePackage({ linkedinPosts: 12, blogArticles: 2 })).toBeNull();
  });

  it("creates one planned item per package unit", () => {
    const items = planMonthlyItems({ linkedinPosts: 12, blogArticles: 2 }, new Date("2026-12-15T12:00:00Z"));
    expect(items).toHaveLength(14);
    expect(items.filter((i) => i.type === "BLOG_ARTICLE")).toHaveLength(2);
    expect(items[0].periodMonth.toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });

  it("reports '9 of 14 delivered' style progress and ignores cancelled items in the total", () => {
    const items = [
      ...Array(9).fill({ status: "DELIVERED", plannedDate: null }),
      ...Array(5).fill({ status: "DRAFTING", plannedDate: null }),
      { status: "CANCELLED", plannedDate: null },
    ];
    expect(packageProgress(items)).toMatchObject({ delivered: 9, total: 14 });
  });

  it("flags undelivered items past their planned date", () => {
    const today = new Date("2026-12-10T09:00:00Z");
    expect(isOverdue({ status: "CLIENT_REVIEW", plannedDate: new Date("2026-12-09") }, today)).toBe(true);
    expect(isOverdue({ status: "DELIVERED", plannedDate: new Date("2026-12-09") }, today)).toBe(false);
    expect(isOverdue({ status: "DRAFTING", plannedDate: new Date("2026-12-10") }, today)).toBe(false);
  });
});

describe("FR-36 reminders", () => {
  it("skips weekends", () => {
    // Friday → next Wednesday = Mon, Tue, Wed
    expect(workingDaysBetween(new Date("2026-12-04"), new Date("2026-12-09"))).toBe(3);
  });
  it("reminds the client after 3 and escalates after 5 working days", () => {
    const submitted = new Date("2026-12-04");
    expect(remindersDue(submitted, new Date("2026-12-08"))).toEqual({ remindClient: false, escalateToAdmin: false });
    expect(remindersDue(submitted, new Date("2026-12-09"))).toEqual({ remindClient: true, escalateToAdmin: false });
    expect(remindersDue(submitted, new Date("2026-12-11"))).toEqual({ remindClient: true, escalateToAdmin: true });
  });
});

describe("NFR-5 password policy", () => {
  it("needs 10 characters, a letter and a digit", () => {
    expect(validatePassword("short1")).not.toBeNull();
    expect(validatePassword("onlyletters")).not.toBeNull();
    expect(validatePassword("1234567890")).not.toBeNull();
    expect(validatePassword("letters1234")).toBeNull();
  });
});

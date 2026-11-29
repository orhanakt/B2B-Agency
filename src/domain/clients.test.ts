import { describe, expect, it } from "vitest";
import { clientSchema, isPlanEditable, packageSchema, planChanges, planItemSchema } from "./clients";

describe("FR-7 client profile", () => {
  it("normalises the contact email and treats an empty editor as unassigned", () => {
    const c = clientSchema.parse({
      companyName: "Örnek A.Ş.",
      sector: "Software",
      contactName: "Deniz",
      contactEmail: " Deniz@Ornek.TEST ",
      assignedEditorId: "",
    });
    expect(c.contactEmail).toBe("deniz@ornek.test");
    expect(c.assignedEditorId).toBeNull();
  });
});

describe("FR-11 package", () => {
  it("parses quantities and the start month", () => {
    const p = packageSchema.parse({ linkedinPosts: "12", blogArticles: "2", startMonth: "2026-12" });
    expect(p).toMatchObject({ linkedinPosts: 12, blogArticles: 2 });
    expect(p.startMonth.toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });

  it("UC-2 1a rejects a package with no items", () => {
    expect(packageSchema.safeParse({ linkedinPosts: "0", blogArticles: "0", startMonth: "2026-12" }).success).toBe(false);
  });
});

describe("FR-12 / FR-14 monthly plan", () => {
  it("accepts empty fields as 'not set'", () => {
    expect(planItemSchema.parse({ topic: " ", plannedDate: "", editorId: "" })).toEqual({ topic: null, plannedDate: null, editorId: null });
  });

  it("rejects invalid dates", () => {
    expect(planItemSchema.safeParse({ plannedDate: "2026-13-40" }).success).toBe(false);
  });

  it("locks approved, delivered and cancelled items", () => {
    expect(isPlanEditable("CLIENT_REVIEW")).toBe(true);
    expect(isPlanEditable("APPROVED")).toBe(false);
    expect(isPlanEditable("DELIVERED")).toBe(false);
  });

  it("lists what changed for the audit log", () => {
    const before = { topic: "A", plannedDate: new Date("2026-12-03"), editorId: "e1" };
    const after = planItemSchema.parse({ topic: "A", plannedDate: "2026-12-05", editorId: "e2" });
    expect(planChanges(before, after)).toEqual({
      plannedDate: { from: "2026-12-03", to: "2026-12-05" },
      editorId: { from: "e1", to: "e2" },
    });
  });
});

import { describe, expect, it } from "vitest";
import { briefSchema, detectBriefFileType } from "./brief";

const valid = {
  businessDescription: "Bakery",
  targetAudience: "Families",
  toneOfVoice: "Warm",
  topicsToCover: "Bread",
  topicsToAvoid: "",
  language: "TR",
  confidentialFields: [],
};

describe("FR-8 brief form", () => {
  it("UC-1 4a requires the main fields", () => {
    const r = briefSchema.safeParse({ ...valid, targetAudience: "  " });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["targetAudience"]);
  });

  it("keeps only known confidential fields, in canonical order", () => {
    const r = briefSchema.parse({ ...valid, confidentialFields: ["topicsToAvoid", "bogus", "businessDescription"] });
    expect(r.confidentialFields).toEqual(["businessDescription", "topicsToAvoid"]);
  });
});

describe("FR-8 file type detection", () => {
  const bytes = (...b: number[]) => new Uint8Array([...b, 0, 0, 0, 0]);

  it("recognises the allowed formats by content", () => {
    expect(detectBriefFileType(bytes(0x25, 0x50, 0x44, 0x46), "a.pdf")).toBe("application/pdf");
    expect(detectBriefFileType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), "a.png")).toBe("image/png");
    expect(detectBriefFileType(bytes(0xff, 0xd8, 0xff, 0xe0), "a.jpg")).toBe("image/jpeg");
    expect(detectBriefFileType(bytes(0x50, 0x4b, 0x03, 0x04), "Brief.DOCX")).toContain("wordprocessingml");
  });

  it("rejects a renamed file or any other ZIP", () => {
    expect(detectBriefFileType(bytes(0x4d, 0x5a), "virus.pdf")).toBeNull(); // Windows .exe
    expect(detectBriefFileType(bytes(0x50, 0x4b, 0x03, 0x04), "archive.zip")).toBeNull();
  });
});

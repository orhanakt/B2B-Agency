import { describe, expect, it } from "vitest";
import { accountStatus, activationExpiry, checkToken, newUserSchema, resetExpiry, validateNewPassword } from "./accounts";

describe("FR-1 new user input", () => {
  it("requires a client organisation for client users", () => {
    const r = newUserSchema.safeParse({ name: "Deniz Kaya", email: "d@x.test", role: "CLIENT" });
    expect(r.success).toBe(false);
  });

  it("drops the organisation for agency staff and normalises the email", () => {
    const r = newUserSchema.parse({ name: "Ece", email: " Ece@Agency.TEST ", role: "EDITOR", clientId: "c1" });
    expect(r).toEqual({ name: "Ece", email: "ece@agency.test", role: "EDITOR", clientId: null });
  });
});

describe("FR-2 activation link", () => {
  const now = new Date("2026-12-01T10:00:00Z");

  it("expires 72 hours after it is sent", () => {
    expect(activationExpiry(now).toISOString()).toBe("2026-12-04T10:00:00.000Z");
  });

  it("FR-4 reset links expire after 60 minutes", () => {
    expect(resetExpiry(now).toISOString()).toBe("2026-12-01T11:00:00.000Z");
  });

  it("is single use", () => {
    expect(checkToken({ usedAt: now, expiresAt: activationExpiry(now) }, now)).toBe("USED");
  });

  it("rejects expired and unknown links", () => {
    expect(checkToken({ usedAt: null, expiresAt: now }, now)).toBe("EXPIRED");
    expect(checkToken(null, now)).toBe("UNKNOWN");
    expect(checkToken({ usedAt: null, expiresAt: activationExpiry(now) }, now)).toBe("OK");
  });

  it("checks the password rule and confirmation", () => {
    expect(validateNewPassword("letters1234", "letters1235")).not.toBeNull();
    expect(validateNewPassword("short1", "short1")).not.toBeNull();
    expect(validateNewPassword("letters1234", "letters1234")).toBeNull();
  });

  it("derives the account status", () => {
    expect(accountStatus({ isActive: true, passwordHash: null })).toBe("PENDING_ACTIVATION");
    expect(accountStatus({ isActive: true, passwordHash: "h" })).toBe("ACTIVE");
    expect(accountStatus({ isActive: false, passwordHash: "h" })).toBe("DEACTIVATED");
  });
});

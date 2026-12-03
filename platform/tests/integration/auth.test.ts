import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { hashPassword, verifyLogin } from "@/lib/auth/login";
import { resetDatabase } from "./fixtures";

const email = "lock@test.local";
const password = "Correct2026pass";

beforeEach(async () => {
  await resetDatabase();
  await db.user.create({ data: { email, name: "Lock Test", role: "EDITOR", passwordHash: await hashPassword(password) } });
});

describe("NFR-5 / NFR-6: password storage and lockout", () => {
  it("stores the password only as a bcrypt hash", async () => {
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    expect(user.passwordHash).not.toContain(password);
    expect(user.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });

  it("accepts the right password and is case-insensitive for the email", async () => {
    expect(await verifyLogin(" LOCK@test.local ", password)).toMatchObject({ ok: true });
  });

  it("locks the account for 15 minutes after 5 wrong passwords, even for the right password", async () => {
    for (let i = 1; i <= 4; i++) expect(await verifyLogin(email, "wrong-password-1")).toEqual({ ok: false, reason: "INVALID" });
    expect(await verifyLogin(email, "wrong-password-1")).toEqual({ ok: false, reason: "LOCKED" });
    expect(await verifyLogin(email, password)).toEqual({ ok: false, reason: "LOCKED" });

    const user = await db.user.findUniqueOrThrow({ where: { email } });
    const minutes = (user.lockedUntil!.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(14);
    expect(minutes).toBeLessThanOrEqual(15);
  });

  it("logs in again once the lock has expired", async () => {
    await db.user.update({ where: { email }, data: { lockedUntil: new Date(Date.now() - 1000) } });
    expect(await verifyLogin(email, password)).toMatchObject({ ok: true });
  });

  it("gives the same answer for an unknown email and a wrong password", async () => {
    expect(await verifyLogin("nobody@test.local", password)).toEqual({ ok: false, reason: "INVALID" });
    expect(await verifyLogin(email, "wrong-password-1")).toEqual({ ok: false, reason: "INVALID" });
  });
});

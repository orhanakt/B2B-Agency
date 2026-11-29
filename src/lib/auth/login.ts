import "server-only";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { LOCKOUT_MINUTES, MAX_FAILED_LOGINS } from "@/domain/password-policy";

export type LoginResult = { ok: true; userId: string } | { ok: false; reason: "INVALID" | "LOCKED" };

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

/**
 * Email + password check with lockout after repeated failures (FR-3, NFR-6).
 * The same "INVALID" answer is returned for unknown emails and wrong passwords.
 */
export async function verifyLogin(email: string, password: string): Promise<LoginResult> {
  const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user || !user.isActive || !user.passwordHash) return { ok: false, reason: "INVALID" };

  if (user.lockedUntil && user.lockedUntil > new Date()) return { ok: false, reason: "LOCKED" };

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    const failed = user.failedLoginCount + 1;
    const lock = failed >= MAX_FAILED_LOGINS;
    await db.user.update({
      where: { id: user.id },
      data: {
        failedLoginCount: lock ? 0 : failed,
        lockedUntil: lock ? new Date(Date.now() + LOCKOUT_MINUTES * 60_000) : null,
      },
    });
    return { ok: false, reason: lock ? "LOCKED" : "INVALID" };
  }

  if (user.failedLoginCount > 0 || user.lockedUntil) {
    await db.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null } });
  }
  return { ok: true, userId: user.id };
}

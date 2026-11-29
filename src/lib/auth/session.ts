import "server-only";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { hashToken, newToken } from "@/lib/tokens";
import { SESSION_IDLE_MINUTES } from "@/domain/password-policy";

const COOKIE_NAME = "session";

export async function createSession(userId: string): Promise<void> {
  const token = newToken();
  await db.session.create({ data: { userId, tokenHash: hashToken(token) } });
  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}

/**
 * Returns the session's user id, or null. Ends sessions idle for longer than
 * SESSION_IDLE_MINUTES (NFR-7) and refreshes `lastSeenAt` on use.
 */
export async function readSession(): Promise<{ sessionId: string; userId: string } | null> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!session) return null;

  const idleMs = Date.now() - session.lastSeenAt.getTime();
  if (idleMs > SESSION_IDLE_MINUTES * 60_000) {
    await db.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  // Avoid a write on every request: refresh at most once a minute.
  if (idleMs > 60_000) {
    await db.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
  }
  return { sessionId: session.id, userId: session.userId };
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (token) {
    await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  store.delete(COOKIE_NAME);
}

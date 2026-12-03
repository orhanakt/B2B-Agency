import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { hashToken } from "@/lib/tokens";

/** How long error logs are kept (NFR-19). */
export const ERROR_LOG_RETENTION_DAYS = 90;

/**
 * NFR-19: stores an unexpected error with time, user ID and module. Never throws, so a
 * logging problem cannot turn into a second failure for the user.
 */
export async function logError(
  module: string,
  error: unknown,
  context: { userId?: string | null; data?: Prisma.InputJsonValue } = {},
): Promise<void> {
  console.error(`[${module}]`, error);
  try {
    const message = error instanceof Error ? error.message : String(error);
    await db.errorLog.create({
      data: {
        module: module.slice(0, 200),
        message: message.slice(0, 2000) || "(no message)",
        stack: error instanceof Error ? (error.stack?.slice(0, 8000) ?? null) : null,
        userId: context.userId ?? null,
        data: context.data,
      },
    });
  } catch (storeError) {
    console.error("[error-log] could not store the error", storeError);
  }
}

/** Resolves the signed-in user from a raw Cookie header, for errors caught outside a request scope. */
export async function userIdFromCookieHeader(cookieHeader: string | string[] | undefined): Promise<string | null> {
  const header = Array.isArray(cookieHeader) ? cookieHeader.join("; ") : (cookieHeader ?? "");
  const token = header
    .split(";")
    .map((part) => part.trim().split("="))
    .find(([name]) => name === "session")?.[1];
  if (!token) return null;
  const session = await db.session
    .findUnique({ where: { tokenHash: hashToken(decodeURIComponent(token)) }, select: { userId: true } })
    .catch(() => null);
  return session?.userId ?? null;
}

/** Deletes error logs older than the retention period. Run daily by the scheduled job. */
export async function pruneErrorLogs(now: Date = new Date()): Promise<{ prunedErrorLogs: number }> {
  const cutoff = new Date(now.getTime() - ERROR_LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const { count } = await db.errorLog.deleteMany({ where: { createdAt: { lt: cutoff } } });
  return { prunedErrorLogs: count };
}

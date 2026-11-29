import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** Random URL-safe token for session cookies and emailed links. */
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Only hashes are stored, so a database leak does not expose live sessions or links. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

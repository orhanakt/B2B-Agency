/**
 * Account rules (FR-1, FR-2).
 */

import { z } from "zod";
import { ACTIVATION_LINK_HOURS, RESET_LINK_MINUTES, validatePassword } from "./password-policy";
import { tk } from "../i18n/translate";

export const newUserSchema = z
  .object({
    name: z.string().trim().min(2, tk("Enter the full name")).max(100),
    email: z.string().trim().toLowerCase().pipe(z.email(tk("Enter a valid email address"))),
    role: z.enum(["ADMIN", "EDITOR", "CLIENT"]),
    clientId: z.string().trim().optional(),
  })
  .superRefine((v, ctx) => {
    // FR-1: client users belong to a client organisation; agency staff do not.
    if (v.role === "CLIENT" && !v.clientId) {
      ctx.addIssue({ code: "custom", path: ["clientId"], message: tk("Choose the client organisation") });
    }
  })
  .transform((v) => ({ ...v, clientId: v.role === "CLIENT" ? v.clientId! : null }));

export type NewUser = z.output<typeof newUserSchema>;

export function activationExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + ACTIVATION_LINK_HOURS * 3_600_000);
}

/** FR-4: reset links expire 60 minutes after they are sent. */
export function resetExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + RESET_LINK_MINUTES * 60_000);
}

export type TokenCheck ="OK" | "UNKNOWN" | "USED" | "EXPIRED";

export function checkToken(token: { usedAt: Date | null; expiresAt: Date } | null, now: Date = new Date()): TokenCheck {
  if (!token) return "UNKNOWN";
  if (token.usedAt) return "USED";
  if (token.expiresAt.getTime() <= now.getTime()) return "EXPIRED";
  return "OK";
}

export function validateNewPassword(password: string, confirm: string): string | null {
  if (password !== confirm) return tk("The two passwords do not match");
  return validatePassword(password);
}

export type AccountStatus = "ACTIVE" | "PENDING_ACTIVATION" | "DEACTIVATED";

export function accountStatus(user: { isActive: boolean; passwordHash: string | null }): AccountStatus {
  if (!user.isActive) return "DEACTIVATED";
  return user.passwordHash ? "ACTIVE" : "PENDING_ACTIVATION";
}

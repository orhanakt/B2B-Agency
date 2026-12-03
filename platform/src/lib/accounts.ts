import "server-only";
import { db, type Tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { enqueueEmail } from "@/lib/email/outbox";
import { hashPassword } from "@/lib/auth/login";
import { hashToken, newToken } from "@/lib/tokens";
import { activationExpiry, checkToken, resetExpiry, validateNewPassword, type NewUser, type TokenCheck } from "@/domain/accounts";
import { tk } from "@/i18n/translate";

const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";

export class AccountError extends Error {
  constructor(public readonly code: "EMAIL_TAKEN" | "UNKNOWN_CLIENT" | "ALREADY_ACTIVE" | "NOT_FOUND" | "SELF") {
    super(code);
    this.name = "AccountError";
  }
}

/**
 * FR-1 + FR-2: the Administrator creates an account; the user gets a single-use activation
 * link (72 h) by email. Returns the link so development builds can show it on screen.
 */
export async function createAccount(adminId: string, input: NewUser): Promise<{ userId: string; link: string }> {
  return db.$transaction(async (tx) => {
    if (await tx.user.findUnique({ where: { email: input.email }, select: { id: true } })) {
      throw new AccountError("EMAIL_TAKEN");
    }
    if (input.clientId && !(await tx.client.findUnique({ where: { id: input.clientId }, select: { id: true } }))) {
      throw new AccountError("UNKNOWN_CLIENT");
    }
    const user = await tx.user.create({
      data: { name: input.name, email: input.email, role: input.role, clientId: input.clientId },
    });
    const link = await issueActivation(tx, user);
    await audit(tx, {
      actorId: adminId,
      action: "user.created",
      entityType: "User",
      entityId: user.id,
      data: { email: user.email, role: user.role, clientId: user.clientId },
    });
    return { userId: user.id, link };
  });
}

/** Sends a fresh activation link and invalidates older unused ones. */
export async function resendActivation(adminId: string, userId: string): Promise<{ link: string }> {
  return db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user) throw new AccountError("NOT_FOUND");
    if (user.passwordHash) throw new AccountError("ALREADY_ACTIVE");
    const link = await issueActivation(tx, user);
    await audit(tx, { actorId: adminId, action: "user.activation_resent", entityType: "User", entityId: userId });
    return { link };
  });
}

/** Single-use emailed links: account activation (FR-2) and password reset (FR-4). */
type Purpose = "ACTIVATION" | "PASSWORD_RESET";

async function issueToken(tx: Tx, userId: string, purpose: Purpose): Promise<string> {
  // Older unused links of the same kind stop working when a new one is sent.
  await tx.authToken.updateMany({ where: { userId, purpose, usedAt: null }, data: { expiresAt: new Date() } });
  const token = newToken();
  await tx.authToken.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      purpose,
      expiresAt: purpose === "ACTIVATION" ? activationExpiry() : resetExpiry(),
    },
  });
  return token;
}

async function issueActivation(tx: Tx, user: { id: string; name: string; email: string }): Promise<string> {
  const token = await issueToken(tx, user.id, "ACTIVATION");
  const link = `${appUrl()}/activate?token=${encodeURIComponent(token)}`;
  await enqueueEmail(tx, user.email, "activation", { name: user.name, link });
  return link;
}

async function inspectToken(token: string, purpose: Purpose): Promise<{ check: TokenCheck; name?: string; email?: string }> {
  const record = await db.authToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { name: true, email: true, isActive: true } } },
  });
  if (!record || record.purpose !== purpose || !record.user.isActive) return { check: "UNKNOWN" };
  return { check: checkToken(record), name: record.user.name, email: record.user.email };
}

export const inspectActivationToken = (token: string) => inspectToken(token, "ACTIVATION");
export const inspectResetToken = (token: string) => inspectToken(token, "PASSWORD_RESET");

/**
 * Sets a password through a single-use emailed link (FR-2 activation, FR-4 reset).
 * A reset also signs the user out everywhere, so an attacker's session does not survive it.
 */
async function setPasswordWithToken(
  token: string,
  purpose: Purpose,
  password: string,
  confirm: string,
): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const problem = validateNewPassword(password, confirm);
  if (problem) return { ok: false, error: problem };
  const passwordHash = await hashPassword(password);

  return db.$transaction(async (tx) => {
    const record = await tx.authToken.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
    const check = record && record.purpose === purpose && record.user.isActive ? checkToken(record) : "UNKNOWN";
    if (check !== "OK" || !record) {
      return { ok: false as const, error: check === "EXPIRED" ? tk("This link has expired. Ask for a new one.") : tk("This link is not valid any more.") };
    }
    // Mark used first; the condition makes a double submit fail instead of reusing the link.
    const { count } = await tx.authToken.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: new Date() } });
    if (count === 0) return { ok: false as const, error: tk("This link is not valid any more.") };

    await tx.user.update({ where: { id: record.userId }, data: { passwordHash, failedLoginCount: 0, lockedUntil: null } });
    if (purpose === "PASSWORD_RESET") await tx.session.deleteMany({ where: { userId: record.userId } });
    await audit(tx, {
      actorId: record.userId,
      action: purpose === "ACTIVATION" ? "user.activated" : "user.password_reset",
      entityType: "User",
      entityId: record.userId,
    });
    return { ok: true as const, userId: record.userId };
  });
}

/** FR-2: set the password through the activation link. */
export const activateAccount = (token: string, password: string, confirm: string) =>
  setPasswordWithToken(token, "ACTIVATION", password, confirm);

/** FR-4: set a new password through the reset link (valid 60 minutes). */
export const resetPassword = (token: string, password: string, confirm: string) =>
  setPasswordWithToken(token, "PASSWORD_RESET", password, confirm);

/**
 * FR-4: email a reset link. The answer is the same whether or not the email exists, so the
 * form cannot be used to find out who has an account. Returns the link for development builds only.
 */
export async function requestPasswordReset(email: string): Promise<{ link: string | null }> {
  const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  // Accounts that were never activated use the activation link instead.
  if (!user || !user.isActive || !user.passwordHash) return { link: null };
  return db.$transaction(async (tx) => {
    const token = await issueToken(tx, user.id, "PASSWORD_RESET");
    const link = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
    await enqueueEmail(tx, user.email, "password_reset", { link });
    await audit(tx, { actorId: user.id, action: "user.password_reset_requested", entityType: "User", entityId: user.id });
    return { link };
  });
}

/**
 * FR-6: a deactivated user cannot log in; their comments and approvals stay stored.
 * Existing sessions end immediately. The Administrator cannot deactivate themselves.
 */
export async function setAccountActive(adminId: string, userId: string, active: boolean) {
  if (adminId === userId) throw new AccountError("SELF");
  return db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw new AccountError("NOT_FOUND");
    await tx.user.update({ where: { id: userId }, data: { isActive: active } });
    if (!active) await tx.session.deleteMany({ where: { userId } });
    await audit(tx, {
      actorId: adminId,
      action: active ? "user.reactivated" : "user.deactivated",
      entityType: "User",
      entityId: userId,
    });
  });
}

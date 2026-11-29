"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/current-user";
import { AccountError, createAccount, resendActivation, setAccountActive } from "@/lib/accounts";
import { newUserSchema } from "@/domain/accounts";
import { tk } from "@/i18n/translate";
import { getT } from "@/i18n/server";

export type UserFormState = {
  ok: boolean;
  message: string | null;
  fieldErrors?: Record<string, string>;
  /** Shown only in development, where emails go to Mailpit rather than a real inbox. */
  devLink?: string;
};

const ERRORS: Record<AccountError["code"], string> = {
  EMAIL_TAKEN: tk("An account with this email already exists."),
  UNKNOWN_CLIENT: tk("The selected client does not exist."),
  ALREADY_ACTIVE: tk("This account is already active."),
  NOT_FOUND: tk("Account not found."),
  SELF: tk("You cannot deactivate your own account."),
};

/** FR-6: deactivate or reactivate an account. */
export async function setActiveAction(userId: string, active: boolean): Promise<UserFormState> {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "ADMIN") return { ok: false, message: tk("Only the Administrator can do this.") };
  try {
    await setAccountActive(admin.id, userId, active);
    refresh();
    return { ok: true, message: active ? tk("Account reactivated.") : tk("Account deactivated.") };
  } catch (e) {
    if (e instanceof AccountError) return { ok: false, message: ERRORS[e.code] };
    throw e;
  }
}

const devLink = (link: string) => (process.env.NODE_ENV === "production" ? undefined : link);

/** FR-1: Administrator creates an Editor, Administrator or Client Representative account. */
export async function createUserAction(_prev: UserFormState, formData: FormData): Promise<UserFormState> {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "ADMIN") return { ok: false, message: tk("Only the Administrator can create accounts.") };

  const parsed = newUserSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    role: formData.get("role"),
    clientId: formData.get("clientId") || undefined,
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { ok: false, message: tk("Please fix the highlighted fields."), fieldErrors };
  }

  try {
    const { link } = await createAccount(admin.id, parsed.data);
    refresh();
    const { t } = await getT();
    return {
      ok: true,
      message: t("Account created. An activation link was emailed to {email} (valid 72 hours).", { email: parsed.data.email }),
      devLink: devLink(link),
    };
  } catch (e) {
    if (e instanceof AccountError) return { ok: false, message: ERRORS[e.code], fieldErrors: e.code === "EMAIL_TAKEN" ? { email: ERRORS[e.code] } : undefined };
    throw e;
  }
}

export async function resendActivationAction(userId: string): Promise<UserFormState> {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "ADMIN") return { ok: false, message: tk("Only the Administrator can do this.") };
  try {
    const { link } = await resendActivation(admin.id, userId);
    refresh();
    return { ok: true, message: tk("A new activation link was emailed."), devLink: devLink(link) };
  } catch (e) {
    if (e instanceof AccountError) return { ok: false, message: ERRORS[e.code] };
    throw e;
  }
}

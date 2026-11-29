"use server";

import { redirect } from "next/navigation";
import { resetPassword } from "@/lib/accounts";
import { createSession } from "@/lib/auth/session";

export type ResetState = { error: string | null };

/** FR-4: choose a new password through the emailed link, then sign in. */
export async function resetPasswordAction(token: string, _prev: ResetState, formData: FormData): Promise<ResetState> {
  const result = await resetPassword(token, String(formData.get("password") ?? ""), String(formData.get("confirm") ?? ""));
  if (!result.ok) return { error: result.error };
  await createSession(result.userId);
  redirect("/dashboard");
}

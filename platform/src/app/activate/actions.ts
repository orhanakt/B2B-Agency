"use server";

import { redirect } from "next/navigation";
import { activateAccount } from "@/lib/accounts";
import { createSession } from "@/lib/auth/session";

export type ActivateState = { error: string | null };

/** FR-2: set the password through the emailed link, then sign the user in. */
export async function activateAction(token: string, _prev: ActivateState, formData: FormData): Promise<ActivateState> {
  const result = await activateAccount(token, String(formData.get("password") ?? ""), String(formData.get("confirm") ?? ""));
  if (!result.ok) return { error: result.error };
  await createSession(result.userId);
  redirect("/dashboard");
}

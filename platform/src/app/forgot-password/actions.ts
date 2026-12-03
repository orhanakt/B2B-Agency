"use server";

import { z } from "zod";
import { requestPasswordReset } from "@/lib/accounts";
import { tk } from "@/i18n/translate";

export type ForgotState = { sent: boolean; error: string | null; devLink?: string };

/** FR-4: always gives the same answer, so the form does not reveal which emails have accounts. */
export async function forgotPasswordAction(_prev: ForgotState, formData: FormData): Promise<ForgotState> {
  const email = z.string().trim().toLowerCase().pipe(z.email()).safeParse(formData.get("email"));
  if (!email.success) return { sent: false, error: tk("Enter a valid email address") };
  const { link } = await requestPasswordReset(email.data);
  return { sent: true, error: null, devLink: process.env.NODE_ENV === "production" ? undefined : (link ?? undefined) };
}

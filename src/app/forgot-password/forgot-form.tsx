"use client";

import { startTransition, useActionState } from "react";
import { DevLink, Field, inputClass, submitWithoutReset } from "@/components/form";
import { useT } from "@/i18n/client";
import { forgotPasswordAction, type ForgotState } from "./actions";

export function ForgotForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState<ForgotState, FormData>(forgotPasswordAction, { sent: false, error: null });

  if (state.sent) {
    return (
      <div role="status" className="text-sm text-emerald-800">
        {t("If an active account uses this address, a reset link is on its way. The link is valid for 60 minutes.")}
        <DevLink href={state.devLink} />
      </div>
    );
  }

  return (
    <form onSubmit={submitWithoutReset(action, startTransition)} className="flex flex-col gap-4">
      <Field label={t("Email")} error={state.error ?? undefined}>
        <input name="email" type="email" required autoComplete="email" aria-invalid={!!state.error} className={inputClass} />
      </Field>
      <button type="submit" disabled={pending} className="rounded-md bg-zinc-900 px-4 py-2 text-white disabled:opacity-60">
        {pending ? t("Sending…") : t("Send reset link")}
      </button>
    </form>
  );
}

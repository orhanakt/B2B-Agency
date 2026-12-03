"use client";

import { startTransition, useActionState } from "react";
import { useT } from "@/i18n/client";
import { Field, inputClass, submitWithoutReset } from "./form";

type State = { error: string | null };

/** New password + confirmation, shared by activation (FR-2) and reset (FR-4). */
export function PasswordForm({
  action: serverAction,
  submitLabel,
}: {
  action: (prev: State, fd: FormData) => Promise<State>;
  submitLabel: string;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState<State, FormData>(serverAction, { error: null });
  return (
    <form onSubmit={submitWithoutReset(action, startTransition)} className="flex flex-col gap-4">
      <Field label={t("New password")}>
        <input name="password" type="password" required minLength={10} autoComplete="new-password" className={inputClass} />
      </Field>
      <Field label={t("Repeat password")}>
        <input name="confirm" type="password" required minLength={10} autoComplete="new-password" className={inputClass} />
      </Field>
      {state.error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {t(state.error)}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn btn-primary mt-1 w-full">
        {pending ? t("Saving…") : submitLabel}
      </button>
    </form>
  );
}

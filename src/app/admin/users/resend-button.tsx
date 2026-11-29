"use client";

import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { DevLink } from "@/components/form";
import { resendActivationAction, type UserFormState } from "./actions";

export function ResendButton({ userId }: { userId: string }) {
  const { t } = useT();
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<UserFormState | null>(null);
  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => setState(await resendActivationAction(userId)))}
        className="rounded-md border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-100 disabled:opacity-60"
      >
        {pending ? t("Sending…") : t("Resend link")}
      </button>
      {state?.message && (
        <span role="status" className={`mt-1 text-xs ${state.ok ? "text-emerald-700" : "text-red-700"}`}>
          {t(state.message)}
        </span>
      )}
      <DevLink href={state?.devLink} />
    </div>
  );
}

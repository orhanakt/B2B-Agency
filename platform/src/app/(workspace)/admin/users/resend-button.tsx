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
        className="btn btn-secondary btn-sm"
      >
        {pending ? t("Sending…") : t("Resend link")}
      </button>
      {state?.message && (
        <span role="status" className={`mt-1 text-xs ${state.ok ? "text-success" : "text-danger"}`}>
          {t(state.message)}
        </span>
      )}
      <DevLink href={state?.devLink} />
    </div>
  );
}

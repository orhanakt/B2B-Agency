"use client";

import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { setActiveAction, type UserFormState } from "./actions";

/** FR-6: deactivate (or reactivate) an account after a confirmation. */
export function ActiveToggle({ userId, name, active }: { userId: string; name: string; active: boolean }) {
  const { t } = useT();
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<UserFormState | null>(null);

  const onClick = () => {
    if (active && !window.confirm(t("Deactivate {name}? They will be signed out and cannot log in. Their comments and approvals stay.", { name }))) return;
    startTransition(async () => setState(await setActiveAction(userId, !active)));
  };

  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        onClick={onClick}
className={`btn btn-sm ${active ? "btn-danger" : "btn-secondary"}`}
      >
        {pending ? "…" : active ? t("Deactivate") : t("Reactivate")}
      </button>
      {state?.message && !state.ok && (
        <span role="status" className="mt-1 text-xs text-danger">
          {t(state.message)}
        </span>
      )}
    </div>
  );
}

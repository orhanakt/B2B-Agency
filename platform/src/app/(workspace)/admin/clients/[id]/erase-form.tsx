"use client";

import { startTransition, useActionState } from "react";
import { Field, FormMessage, inputClass, submitWithoutReset } from "@/components/form";
import { useT } from "@/i18n/client";
import type { FormState } from "../actions";

/** NFR-9 (KVKK): erase the client's personal data after a written deletion request. */
export function EraseForm({
  action: serverAction,
  companyName,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  companyName: string;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(serverAction, { ok: false, message: null });
  const err = state.fieldErrors ?? {};

  return (
    <form onSubmit={submitWithoutReset(action, startTransition)} className="panel border-[#f1c4bf]">
      <h2 className="panel-head panel-title text-danger">{t("Erase personal data (KVKK)")}</h2>
      <div className="flex flex-col gap-4 p-5">
        <p className="max-w-[70ch] text-sm leading-relaxed text-ink-2">
          {t(
            "Use this only after the contract has ended and the client has asked in writing. Client user accounts and the contact person are anonymised and deactivated, reference files are deleted, and queued emails to them are removed. Delivered content, comments and approvals stay without names. This cannot be undone.",
          )}
        </p>
        <div className="max-w-sm">
          <Field label={t("Type {name} to confirm", { name: companyName })} error={err.confirmName}>
            <input name="confirmName" autoComplete="off" spellCheck={false} aria-invalid={!!err.confirmName} className={inputClass} />
          </Field>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-4">
        <button type="submit" disabled={pending} className="btn btn-danger">
          {pending ? t("Erasing…") : t("Erase personal data")}
        </button>
        <FormMessage ok={state.ok} message={state.message} />
      </div>
    </form>
  );
}

"use client";

import { startTransition, useActionState, useState } from "react";
import { DevLink, Field, FormMessage, inputClass, submitWithoutReset } from "@/components/form";
import { createUserAction, type UserFormState } from "./actions";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/translate";

export function NewUserForm({ clients }: { clients: { id: string; companyName: string }[] }) {
  const { t } = useT();
  const [state, action, pending] = useActionState<UserFormState, FormData>(createUserAction, { ok: false, message: null });
  const [role, setRole] = useState("CLIENT");
  const err = state.fieldErrors ?? {};

  return (
    <form onSubmit={submitWithoutReset(action, startTransition)} className="panel">
      <h2 className="panel-head panel-title">{t("New account")}</h2>
      <div className="grid gap-5 p-5 sm:grid-cols-2">
        <Field label="Full name" error={err.name}>
          <input name="name" required aria-invalid={!!err.name} className={inputClass} />
        </Field>
        <Field label="Email" error={err.email}>
          <input name="email" type="email" required aria-invalid={!!err.email} className={inputClass} />
        </Field>
        <Field label="Role" error={err.role}>
          <select name="role" value={role} onChange={(e) => setRole(e.target.value)} className={inputClass}>
            <option value="CLIENT">{t("Client representative")}</option>
            <option value="EDITOR">{t("Editor")}</option>
            <option value="ADMIN">{t("Administrator")}</option>
          </select>
        </Field>
        {role === "CLIENT" && (
          <Field label="Client organisation" error={err.clientId} hint={clients.length === 0 ? tk("Create a client first.") : undefined}>
            <select name="clientId" defaultValue="" aria-invalid={!!err.clientId} className={inputClass}>
              <option value="" disabled>
                {t("Choose…")}
              </option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-4">
        <button type="submit" disabled={pending} className="btn btn-primary">
          {pending ? t("Creating…") : t("Create and send activation link")}
        </button>
        <FormMessage ok={state.ok} message={state.message}>
          <DevLink href={state.devLink} />
        </FormMessage>
      </div>
    </form>
  );
}

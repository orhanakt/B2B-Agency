"use client";

import type { ReactNode } from "react";
import { useT } from "@/i18n/client";

/** Small shared form pieces so every form shows errors next to the field (SRS 6.1). */

export const inputClass =
  "rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm aria-[invalid=true]:border-red-500 disabled:bg-zinc-100";

export function Field({ label, error, children, hint }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  const { t } = useT();
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span>{t(label)}</span>
      {children}
      {hint && !error && <span className="text-xs text-zinc-500">{t(hint)}</span>}
      {error && <span className="text-sm text-red-700">{t(error)}</span>}
    </label>
  );
}

export function FormMessage({ ok, message, children }: { ok: boolean; message: string | null; children?: ReactNode }) {
  const { t } = useT();
  if (!message) return null;
  return (
    <div role="status" className={`text-sm ${ok ? "text-emerald-700" : "text-red-700"}`}>
      {t(message)}
      {children}
    </div>
  );
}

export function DevLink({ href }: { href?: string }) {
  const { t } = useT();
  if (!href) return null;
  return (
    <p className="mt-1 text-xs text-zinc-600">
      {t("Development only:")}{" "}
      <a href={href} className="break-all text-blue-700 underline">
        {href}
      </a>
    </p>
  );
}

/** Submits a form through a server action without React's automatic field reset, so input survives errors. */
export function submitWithoutReset(action: (fd: FormData) => void, startTransition: (fn: () => void) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => action(formData));
  };
}

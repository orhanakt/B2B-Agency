"use client";

import type { ReactNode } from "react";
import { useT } from "@/i18n/client";

/** Small shared form pieces so every form shows errors next to the field (SRS 6.1). */

/** Text inputs, selects and textareas. Styles live in globals.css (`.input`). */
export const inputClass = "input";

export function Field({ label, error, children, hint }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  const { t } = useT();
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium text-ink">{t(label)}</span>
      {children}
      {hint && !error && <span className="text-xs text-ink-3">{t(hint)}</span>}
      {error && <span className="text-[13px] text-danger">{t(error)}</span>}
    </label>
  );
}

export function FormMessage({ ok, message, children }: { ok: boolean; message: string | null; children?: ReactNode }) {
  const { t } = useT();
  if (!message) return null;
  return (
    <div role="status" className={`text-sm ${ok ? "text-success" : "text-danger"}`}>
      {t(message)}
      {children}
    </div>
  );
}

export function DevLink({ href }: { href?: string }) {
  const { t } = useT();
  if (!href) return null;
  return (
    <p className="mt-2 rounded-md border border-dashed border-line-strong bg-sunken px-2.5 py-1.5 text-xs text-ink-2">
      {t("Development only:")}{" "}
      <a href={href} className="link break-all">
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

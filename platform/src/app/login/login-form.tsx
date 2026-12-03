"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/translate";
import { Field, inputClass } from "@/components/form";

const MESSAGES: Record<string, string> = {
  INVALID: tk("Email or password is incorrect."),
  LOCKED: tk("Too many failed attempts. Try again in 15 minutes."),
};

export function LoginForm() {
  const { t } = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
    });
    setPending(false);
    if (res.ok) {
      router.push("/dashboard");
      router.refresh();
      return;
    }
    const body = await res.json().catch(() => ({}));
    setError(MESSAGES[body.error] ?? "Sign-in failed.");
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <Field label={t("Email")}>
        <input name="email" type="email" required autoComplete="email" spellCheck={false} className={inputClass} />
      </Field>
      <div className="flex flex-col gap-1.5">
        <Field label={t("Password")}>
          <input name="password" type="password" required autoComplete="current-password" className={inputClass} />
        </Field>
        <Link href="/forgot-password" className="link self-end text-[13px]">
          {t("Forgot your password?")}
        </Link>
      </div>
      {error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {t(error)}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn btn-primary w-full">
        {pending ? t("Signing in…") : t("Sign in")}
      </button>
    </form>
  );
}

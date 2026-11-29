"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/translate";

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
      <label className="flex flex-col gap-1 text-sm">
        {t("Email")}
        <input name="email" type="email" required autoComplete="email" className="rounded-md border border-zinc-300 px-3 py-2" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t("Password")}
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className="rounded-md border border-zinc-300 px-3 py-2"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {t(error)}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-zinc-900 px-4 py-2 text-white disabled:opacity-60"
      >
        {pending ? t("Signing in…") : t("Sign in")}
      </button>
      <Link href="/forgot-password" className="text-center text-sm text-blue-700 underline">
        {t("Forgot your password?")}
      </Link>
    </form>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";

export function SignOutButton() {
  const { t } = useT();
  const router = useRouter();
  return (
    <button
      type="button"
      className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        router.push("/login");
        router.refresh();
      }}
    >
      {t("Sign out")}
    </button>
  );
}

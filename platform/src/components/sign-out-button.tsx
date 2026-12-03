"use client";

import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import { LogOutIcon } from "./icons";

export function SignOutButton() {
  const { t } = useT();
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm w-full justify-start gap-2.5 px-2.5"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        router.push("/login");
        router.refresh();
      }}
    >
      <LogOutIcon size={17} />
      {t("Sign out")}
    </button>
  );
}

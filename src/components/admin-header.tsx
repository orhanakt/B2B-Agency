import Link from "next/link";
import type { ReactNode } from "react";
import { getT } from "@/i18n/server";

/** Page header with a back link, shared by the admin and brief pages. */
export async function PageHeader({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  const { t } = await getT();
  return (
    <header className="mb-6">
      <Link href="/dashboard" className="text-sm text-zinc-600 hover:underline">
        ← {t("Dashboard")}
      </Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-zinc-600">{subtitle}</p>}
        </div>
        {children}
      </div>
    </header>
  );
}

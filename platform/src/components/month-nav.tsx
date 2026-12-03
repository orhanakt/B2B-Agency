import Link from "next/link";
import { getT } from "@/i18n/server";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

/** Previous / today / next month links that keep the rest of the query. */
export async function MonthNav({ prev, next, today }: { prev: string; next?: string; today?: string }) {
  const { t } = await getT();
  return (
    <nav className="flex items-center gap-1" aria-label={t("Month")}>
      <Link href={prev} className="btn btn-secondary btn-sm pl-2">
        <ChevronLeftIcon size={16} />
        {t("Previous")}
      </Link>
      {today && (
        <Link href={today} className="btn btn-secondary btn-sm">
          {t("Today")}
        </Link>
      )}
      {next && (
        <Link href={next} className="btn btn-secondary btn-sm pr-2">
          {t("Next")}
          <ChevronRightIcon size={16} />
        </Link>
      )}
    </nav>
  );
}

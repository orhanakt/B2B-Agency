import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth/current-user";
import { getT } from "@/i18n/server";
import { ROLE_LABEL } from "@/domain/status-labels";
import { AppNav, type NavItem } from "@/components/app-nav";
import {
  BriefIcon,
  BuildingIcon,
  CalendarIcon,
  ChartIcon,
  HomeIcon,
  ReportIcon,
  SlidersIcon,
  UsersIcon,
} from "@/components/icons";

/** Frame for every signed-in page: role-based navigation (SRS 6.1) beside the page. */
export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const { t } = await getT();

  const groups: NavItem[][] = [
    [
      { href: "/dashboard", label: t("Dashboard"), icon: <HomeIcon /> },
      { href: "/calendar", label: t("Calendar"), icon: <CalendarIcon /> },
      ...(user.role === "CLIENT" && user.clientId
        ? [{ href: `/clients/${user.clientId}/brief`, label: t("Our brief"), icon: <BriefIcon /> }]
        : []),
    ],
    user.role === "ADMIN"
      ? [
          { href: "/admin/clients", label: t("Clients"), icon: <BuildingIcon /> },
          { href: "/admin/users", label: t("Accounts"), icon: <UsersIcon /> },
          { href: "/admin/summaries", label: t("Monthly summaries"), icon: <ReportIcon /> },
          { href: "/admin/ai-usage", label: t("AI usage"), icon: <ChartIcon /> },
          { href: "/admin/settings", label: t("AI settings"), icon: <SlidersIcon /> },
        ]
      : [],
  ];

  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-surface px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t("Skip to content")}
      </a>
      <AppNav groups={groups} user={{ name: user.name, role: t(ROLE_LABEL[user.role]) }} />
      <div className="flex flex-1 flex-col lg:pl-64">
        <main id="main" className="mx-auto w-full max-w-[76rem] flex-1 px-5 pt-8 pb-16 sm:px-8 lg:px-12 lg:pt-12">
          {children}
        </main>
      </div>
    </>
  );
}

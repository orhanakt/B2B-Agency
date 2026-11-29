import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { accountStatus } from "@/domain/accounts";
import { PageHeader } from "@/components/admin-header";
import { NewUserForm } from "./new-user-form";
import { ResendButton } from "./resend-button";
import { ActiveToggle } from "./active-toggle";
import { getT } from "@/i18n/server";
import { tk } from "@/i18n/translate";
import { ROLE_LABEL } from "@/domain/status-labels";

const STATUS = {
  ACTIVE: { label: tk("Active"), className: "bg-emerald-100 text-emerald-900" },
  PENDING_ACTIVATION: { label: tk("Waiting for activation"), className: "bg-amber-100 text-amber-900" },
  DEACTIVATED: { label: tk("Deactivated"), className: "bg-zinc-200 text-zinc-700" },
} as const;

/** FR-1 / FR-2 / FR-6: account administration. */
export default async function UsersPage() {
  const { t } = await getT();
  const admin = await requireUser(["ADMIN"]);
  const [users, clients] = await Promise.all([
    db.user.findMany({
      orderBy: [{ role: "asc" }, { name: "asc" }],
      select: { id: true, name: true, email: true, role: true, isActive: true, passwordHash: true, client: { select: { companyName: true } } },
    }),
    db.client.findMany({ orderBy: { companyName: "asc" }, select: { id: true, companyName: true } }),
  ]);

  return (
    <main className="mx-auto w-full max-w-5xl p-6">
      <PageHeader title={t("Accounts")} subtitle={t("{count} accounts", { count: users.length })} />
      <NewUserForm clients={clients} />

      <section className="mt-8 overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <table className="w-full text-sm">
          <thead className="text-left text-zinc-600">
            <tr>
              <th className="px-4 py-2 font-medium">{t("Name")}</th>
              <th className="px-4 py-2 font-medium">{t("Email")}</th>
              <th className="px-4 py-2 font-medium">{t("Role")}</th>
              <th className="px-4 py-2 font-medium">{t("Client")}</th>
              <th className="px-4 py-2 font-medium">{t("Status")}</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {users.map((u) => {
              const status = accountStatus(u);
              return (
                <tr key={u.id}>
                  <td className="px-4 py-2">{u.name}</td>
                  <td className="px-4 py-2">{u.email}</td>
                  <td className="px-4 py-2">{t(ROLE_LABEL[u.role])}</td>
                  <td className="px-4 py-2">{u.client?.companyName ?? "—"}</td>
                  <td className="px-4 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS[status].className}`}>{t(STATUS[status].label)}</span>
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex items-start justify-end gap-2">
                      {status === "PENDING_ACTIVATION" && <ResendButton userId={u.id} />}
                      {u.id !== admin.id && <ActiveToggle userId={u.id} name={u.name} active={u.isActive} />}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </main>
  );
}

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
  ACTIVE: { label: tk("Active"), className: "bg-success-soft text-success" },
  PENDING_ACTIVATION: { label: tk("Waiting for activation"), className: "bg-warn-soft text-warn" },
  DEACTIVATED: { label: tk("Deactivated"), className: "bg-sunken text-ink-2" },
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
    <>
      <PageHeader title={t("Accounts")} subtitle={t("{count} accounts", { count: users.length })} />
      <NewUserForm clients={clients} />

      <section className="panel mt-10 overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>{t("Name")}</th>
              <th>{t("Email")}</th>
              <th>{t("Role")}</th>
              <th>{t("Client")}</th>
              <th>{t("Status")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const status = accountStatus(u);
              return (
                <tr key={u.id}>
                  <td className="font-medium">{u.name}</td>
                  <td className="text-ink-2">{u.email}</td>
                  <td>{t(ROLE_LABEL[u.role])}</td>
                  <td>{u.client?.companyName ?? "—"}</td>
                  <td>
                    <span className={`badge ${STATUS[status].className}`}>{t(STATUS[status].label)}</span>
                  </td>
                  <td>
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
    </>
  );
}

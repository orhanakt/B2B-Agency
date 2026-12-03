import Link from "next/link";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/admin-header";
import { ClientForm } from "./client-form";
import { createClientAction } from "./actions";
import { getT } from "@/i18n/server";

/** FR-7: client organisations. */
export default async function ClientsPage() {
  const { t } = await getT();
  await requireUser(["ADMIN"]);
  const [clients, editors] = await Promise.all([
    db.client.findMany({
      orderBy: { companyName: "asc" },
      include: {
        assignedEditor: { select: { name: true } },
        packages: { orderBy: { createdAt: "desc" }, take: 1 },
        _count: { select: { users: true } },
      },
    }),
    db.user.findMany({ where: { role: "EDITOR", isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  return (
    <>
      <PageHeader title={t("Clients")} subtitle={t("{count} client organisations", { count: clients.length })} />

      <section className="panel mb-10 overflow-x-auto">
        {clients.length === 0 ? (
          <p className="px-5 py-8 text-ink-2">{t("No clients yet. Create the first one below.")}</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("Company")}</th>
                <th>{t("Sector")}</th>
                <th>{t("Editor")}</th>
                <th>{t("Monthly package")}</th>
                <th className="text-right">{t("Users")}</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => {
                const pkg = c.packages[0];
                return (
                  <tr key={c.id}>
                    <td>
                      <Link href={`/admin/clients/${c.id}`} className="link font-medium">
                        {c.companyName}
                      </Link>
                    </td>
                    <td className="text-ink-2">{c.sector}</td>
                    <td>{c.assignedEditor?.name ?? <span className="badge bg-warn-soft text-warn">{t("Unassigned")}</span>}</td>
                    <td>
                      {pkg ? t("{linkedin} LinkedIn + {blog} blog", { linkedin: pkg.linkedinPosts, blog: pkg.blogArticles }) : <span className="badge bg-warn-soft text-warn">{t("Not defined")}</span>}
                    </td>
                    <td className="num">{c._count.users}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <ClientForm action={createClientAction} editors={editors} title={t("New client")} submitLabel={t("Create client")} />
    </>
  );
}

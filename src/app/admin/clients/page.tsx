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
    <main className="mx-auto w-full max-w-5xl p-6">
      <PageHeader title={t("Clients")} subtitle={t("{count} client organisations", { count: clients.length })} />

      <section className="mb-8 overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        {clients.length === 0 ? (
          <p className="px-4 py-6 text-zinc-600">{t("No clients yet. Create the first one below.")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-zinc-600">
              <tr>
                <th className="px-4 py-2 font-medium">{t("Company")}</th>
                <th className="px-4 py-2 font-medium">{t("Sector")}</th>
                <th className="px-4 py-2 font-medium">{t("Editor")}</th>
                <th className="px-4 py-2 font-medium">{t("Monthly package")}</th>
                <th className="px-4 py-2 font-medium">{t("Users")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {clients.map((c) => {
                const pkg = c.packages[0];
                return (
                  <tr key={c.id}>
                    <td className="px-4 py-2">
                      <Link href={`/admin/clients/${c.id}`} className="font-medium text-blue-700 hover:underline">
                        {c.companyName}
                      </Link>
                    </td>
                    <td className="px-4 py-2">{c.sector}</td>
                    <td className="px-4 py-2">{c.assignedEditor?.name ?? <span className="text-amber-700">{t("Unassigned")}</span>}</td>
                    <td className="px-4 py-2">
                      {pkg ? t("{linkedin} LinkedIn + {blog} blog", { linkedin: pkg.linkedinPosts, blog: pkg.blogArticles }) : <span className="text-amber-700">{t("Not defined")}</span>}
                    </td>
                    <td className="px-4 py-2">{c._count.users}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <ClientForm action={createClientAction} editors={editors} title={t("New client")} submitLabel={t("Create client")} />
    </main>
  );
}

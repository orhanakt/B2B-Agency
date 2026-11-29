import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { canAccessClient } from "@/domain/access";
import { BRIEF_FIELD_LABELS, BRIEF_TEXT_FIELDS, toAiBriefPayload, type BriefTextField } from "@/domain/brief";
import { PageHeader } from "@/components/admin-header";
import { BriefForm } from "./brief-form";
import { getT } from "@/i18n/server";
import { formatDateTime, tk } from "@/i18n/translate";

const HINTS: Record<BriefTextField, string> = {
  businessDescription: tk("What the company does, its products or services and what makes it different."),
  targetAudience: tk("Who the content is for: sector, role, region, needs."),
  toneOfVoice: tk("How the texts should sound, e.g. warm and professional, little jargon."),
  topicsToCover: tk("Themes, campaigns or messages you want to see."),
  topicsToAvoid: tk("Optional: subjects, names or claims that must not appear."),
};

/** Client brief (UC-1): form with confidential markers and files (FR-8, FR-10) and version list (FR-9). */
export default async function BriefPage(props: PageProps<"/clients/[id]/brief">) {
  const { t, locale } = await getT();
  const user = await requireUser();
  const { id } = await props.params;

  const client = await db.client.findUnique({
    where: { id },
    select: { id: true, companyName: true, assignedEditorId: true },
  });
  // NFR-8: other clients' briefs look exactly like missing ones.
  if (!client || !canAccessClient(user, client)) notFound();

  const versions = await db.brief.findMany({
    where: { clientId: id },
    orderBy: { version: "desc" },
    include: { author: { select: { name: true } }, files: { orderBy: { createdAt: "asc" } } },
  });
  const latest = versions[0];

  return (
    <main className="mx-auto w-full max-w-3xl p-6">
      <PageHeader
        title={`${t("Brief")} · ${client.companyName}`}
        subtitle={
          latest
            ? `${t("Version {number}", { number: latest.version })} · ${latest.author.name} · ${formatDateTime(locale, latest.createdAt)}`
            : t("No brief yet. Fill in the form so the agency can start writing.")
        }
      />

      <BriefForm
        clientId={client.id}
        version={latest?.version ?? 0}
        language={latest?.language ?? "TR"}
        files={latest?.files.map((f) => ({ id: f.id, fileName: f.fileName, sizeBytes: f.sizeBytes })) ?? []}
        fields={BRIEF_TEXT_FIELDS.map((name) => ({
          name,
          label: t(BRIEF_FIELD_LABELS[name]),
          value: latest?.[name] ?? "",
          confidential: latest?.confidentialFields.includes(name) ?? false,
          required: name !== "topicsToAvoid",
          hint: t(HINTS[name]),
        }))}
      />

      {latest && (
        <>
          <section className="mt-8 rounded-xl border border-zinc-200 bg-white p-4">
            <h2 className="mb-1 font-medium">{t("Sent to the AI service")}</h2>
            <p className="mb-3 text-sm text-zinc-600">
              {t("Exactly what a new draft request contains from the saved brief. Confidential fields and files are never sent (FR-10).")}
            </p>
            <pre className="overflow-x-auto rounded-md bg-zinc-50 p-3 text-xs whitespace-pre-wrap">
              {JSON.stringify(toAiBriefPayload(latest), null, 2)}
            </pre>
          </section>

          <section className="mt-8">
            <h2 className="mb-2 font-medium">{t("Versions (FR-9)")}</h2>
            <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white text-sm">
              {versions.map((v) => (
                <li key={v.id} className="flex flex-wrap justify-between gap-2 px-4 py-2">
                  <span>
                    v{v.version} · {v.author.name}
                  </span>
                  <span className="text-zinc-600">
                    {v.confidentialFields.length > 0
                      ? `${t("Confidential:")} ${v.confidentialFields.map((f) => t(BRIEF_FIELD_LABELS[f as BriefTextField] ?? f)).join(", ")}`
                      : t("No confidential fields")}
                    {` · ${t("{count} file(s)", { count: v.files.length })}`}
                  </span>
                  <span className="text-zinc-500 tabular-nums">{v.createdAt.toLocaleString("tr-TR")}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}

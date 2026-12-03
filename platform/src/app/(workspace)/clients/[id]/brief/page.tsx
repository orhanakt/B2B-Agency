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
    <div className="max-w-3xl">
      <PageHeader
        title={`${t("Brief")} · ${client.companyName}`}
        subtitle={
          latest
            ? [t("Version {number}", { number: latest.version }), latest.author.name, formatDateTime(locale, latest.createdAt)]
            : t("No brief yet. Fill in the form so the agency can start writing.")
        }
        back={user.role === "ADMIN" ? { href: `/admin/clients/${client.id}`, label: client.companyName } : undefined}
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
          <section className="panel mt-12">
            <div className="panel-head block">
              <h2 className="panel-title">{t("Sent to the AI service")}</h2>
              <p className="mt-0.5 text-[13px] leading-relaxed text-ink-2">
                {t("Exactly what a new draft request contains from the saved brief. Confidential fields and files are never sent (FR-10).")}
              </p>
            </div>
            <pre className="overflow-x-auto rounded-b-xl bg-[#fafbfa] px-5 py-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-ink-2">
              {JSON.stringify(toAiBriefPayload(latest), null, 2)}
            </pre>
          </section>

          <section className="mt-12">
            <h2 className="mb-3 font-serif text-xl font-medium">{t("Versions (FR-9)")}</h2>
            <ol className="panel divide-y divide-line text-sm">
              {versions.map((v) => (
                <li key={v.id} className="grid gap-x-4 gap-y-0.5 px-5 py-3 sm:grid-cols-[3rem_1fr_auto]">
                  <span className="font-medium">v{v.version}</span>
                  <span className="min-w-0">
                    <span className="block">{v.author.name}</span>
                    <span className="block text-[13px] text-ink-2">
                      {v.confidentialFields.length > 0
                        ? `${t("Confidential:")} ${v.confidentialFields.map((f) => t(BRIEF_FIELD_LABELS[f as BriefTextField] ?? f)).join(", ")}`
                        : t("No confidential fields")}
                      {` · ${t("{count} file(s)", { count: v.files.length })}`}
                    </span>
                  </span>
                  <span className="text-[13px] text-ink-3">{formatDateTime(locale, v.createdAt)}</span>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}

import { requireUser } from "@/lib/auth/current-user";
import { getAiSettings, getAiSettingsUpdatedAt, PROMPT_PLACEHOLDERS } from "@/lib/settings";
import { PageHeader } from "@/components/admin-header";
import { AiSettingsForm } from "./ai-settings-form";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/translate";

/** Administration page for AI settings (SRS 6.1, FR-16, FR-18, NFR-17). */
export default async function AiSettingsPage() {
  await requireUser(["ADMIN"]);
  const { t, locale } = await getT();
  const [settings, updatedAt] = await Promise.all([getAiSettings(), getAiSettingsUpdatedAt()]);

  return (
    <main className="mx-auto w-full max-w-3xl p-6">
      <PageHeader
        title={t("AI settings")}
        subtitle={updatedAt ? t("Last changed {date}", { date: formatDateTime(locale, updatedAt) }) : t("Using the default settings")}
      />
      <AiSettingsForm
        initial={settings}
        placeholders={[...PROMPT_PLACEHOLDERS]}
        version={updatedAt?.toISOString() ?? "default"}
      />
    </main>
  );
}

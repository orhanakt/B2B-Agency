"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/current-user";
import { BriefError, saveBrief } from "@/lib/briefs";
import { briefSchema } from "@/domain/brief";
import { tk } from "@/i18n/translate";
import { getT } from "@/i18n/server";

export type BriefFormState = { ok: boolean; message: string | null; fieldErrors?: Record<string, string> };

/** FR-8 / FR-9 / FR-10: save the brief, its confidential markers and reference files as a new version. */
export async function saveBriefAction(clientId: string, _prev: BriefFormState, formData: FormData): Promise<BriefFormState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: tk("Please sign in again.") };

  const parsed = briefSchema.safeParse({
    businessDescription: formData.get("businessDescription") ?? "",
    targetAudience: formData.get("targetAudience") ?? "",
    toneOfVoice: formData.get("toneOfVoice") ?? "",
    topicsToCover: formData.get("topicsToCover") ?? "",
    topicsToAvoid: formData.get("topicsToAvoid") ?? "",
    language: formData.get("language"),
    confidentialFields: formData.getAll("confidential").map(String),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { ok: false, message: tk("Please fill in the highlighted fields."), fieldErrors };
  }

  try {
    const brief = await saveBrief(user, clientId, parsed.data, {
      newFiles: formData.getAll("files").filter((f): f is File => f instanceof File),
      removeFileIds: formData.getAll("removeFile").map(String),
    });
    refresh();
    const { t } = await getT();
    return { ok: true, message: t("Saved as brief version {version}.", { version: brief.version }) };
  } catch (e) {
    if (e instanceof BriefError) {
      const { t } = await getT();
      const text = e.fileName ? `${e.fileName}: ${t(e.reason)}` : t(e.reason);
      return {
        ok: false,
        message: e.code === "FORBIDDEN" ? tk("You cannot change this brief.") : text,
        fieldErrors: e.code === "FORBIDDEN" ? undefined : { files: text },
      };
    }
    throw e;
  }
}

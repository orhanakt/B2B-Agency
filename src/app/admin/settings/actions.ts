"use server";

import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth/current-user";
import { aiSettingsSchema, DEFAULT_AI_SETTINGS } from "@/lib/settings";
import { tk } from "@/i18n/translate";

export type SaveState = { ok: boolean; message: string | null; fieldErrors?: Record<string, string> };

const int = (v: FormDataEntryValue | null) => (v === null || v === "" ? NaN : Number(v));

/** FR-16 / NFR-17: the Administrator changes AI defaults without a redeploy. */
export async function saveAiSettings(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return { ok: false, message: tk("Only the Administrator can change AI settings.") };

  if (formData.get("intent") === "reset") {
    await db.$transaction(async (tx) => {
      await tx.setting.deleteMany({ where: { key: "ai" } });
      await audit(tx, { actorId: user.id, action: "settings.ai_reset", entityType: "Setting", entityId: "ai" });
    });
    refresh();
    return { ok: true, message: tk("Default settings restored.") };
  }

  const parsed = aiSettingsSchema.safeParse({
    model: formData.get("model"),
    generationLimit: int(formData.get("generationLimit")),
    targetLength: {
      LINKEDIN_POST: { min: int(formData.get("linkedinMin")), max: int(formData.get("linkedinMax")) },
      BLOG_ARTICLE: { min: int(formData.get("blogMin")), max: int(formData.get("blogMax")) },
    },
    promptTemplate: formData.get("promptTemplate"),
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = fieldKey(issue.path);
      fieldErrors[key] ??= issue.message;
    }
    return { ok: false, message: tk("Please fix the highlighted fields."), fieldErrors };
  }

  await db.$transaction(async (tx) => {
    const before = await tx.setting.findUnique({ where: { key: "ai" } });
    await tx.setting.upsert({
      where: { key: "ai" },
      update: { value: parsed.data },
      create: { key: "ai", value: parsed.data },
    });
    await audit(tx, {
      actorId: user.id,
      action: "settings.ai_updated",
      entityType: "Setting",
      entityId: "ai",
      data: { before: (before?.value ?? DEFAULT_AI_SETTINGS) as object, after: parsed.data },
    });
  });

  refresh();
  return { ok: true, message: tk("Settings saved. New AI requests use them right away.") };
}

/** Maps a zod issue path to the form field it belongs to. */
function fieldKey(path: PropertyKey[]): string {
  const [first, second] = path;
  if (first === "targetLength") return second === "LINKEDIN_POST" ? "linkedin" : "blog";
  return String(first);
}

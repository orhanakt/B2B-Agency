"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import type { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { ClientAdminError, createClient, erasePersonalData, generateMonthNow, savePackage, updateClient, updatePlanItem } from "@/lib/clients";
import { db } from "@/lib/db";
import { clientSchema, packageSchema, planItemSchema } from "@/domain/clients";
import { parseMonthParam } from "@/domain/ai-usage";
import { monthStart } from "@/domain/package-plan";
import { tk } from "@/i18n/translate";
import { getT } from "@/i18n/server";

export type FormState = { ok: boolean; message: string | null; fieldErrors?: Record<string, string> };

const ERRORS: Record<ClientAdminError["code"], string> = {
  NOT_FOUND: tk("Not found."),
  INVALID_EDITOR: tk("Choose an active editor."),
  LOCKED: tk("Approved, delivered or cancelled items can no longer be changed."),
  NO_PACKAGE: tk("Define a package first."),
  START_LOCKED: tk("The start month cannot change after items were created."),
};

async function requireAdmin() {
  const user = await getCurrentUser();
  return user?.role === "ADMIN" ? user : null;
}

function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0])] ??= issue.message;
  return out;
}

async function run(fn: () => Promise<FormState>): Promise<FormState> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ClientAdminError) return { ok: false, message: ERRORS[e.code] };
    throw e;
  }
}

const clientFields = (fd: FormData) => ({
  companyName: fd.get("companyName"),
  sector: fd.get("sector"),
  contactName: fd.get("contactName"),
  contactEmail: fd.get("contactEmail"),
  assignedEditorId: fd.get("assignedEditorId") ?? "",
});

/** FR-7: create a client, then open its page to define the package. */
export async function createClientAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, message: tk("Only the Administrator can do this.") };
  const parsed = clientSchema.safeParse(clientFields(formData));
  if (!parsed.success) return { ok: false, message: tk("Please fix the highlighted fields."), fieldErrors: fieldErrors(parsed.error) };

  let id: string | null = null;
  const result = await run(async () => {
    id = (await createClient(admin.id, parsed.data)).id;
    return { ok: true, message: null };
  });
  if (id) redirect(`/admin/clients/${id}`);
  return result;
}

export async function updateClientAction(clientId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, message: tk("Only the Administrator can do this.") };
  const parsed = clientSchema.safeParse(clientFields(formData));
  if (!parsed.success) return { ok: false, message: tk("Please fix the highlighted fields."), fieldErrors: fieldErrors(parsed.error) };
  return run(async () => {
    await updateClient(admin.id, clientId, parsed.data);
    refresh();
    return { ok: true, message: tk("Profile saved.") };
  });
}

/** FR-11 */
export async function savePackageAction(clientId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, message: tk("Only the Administrator can do this.") };
  const parsed = packageSchema.safeParse({
    linkedinPosts: formData.get("linkedinPosts"),
    blogArticles: formData.get("blogArticles"),
    startMonth: formData.get("startMonth"),
  });
  if (!parsed.success) return { ok: false, message: tk("Please fix the highlighted fields."), fieldErrors: fieldErrors(parsed.error) };
  return run(async () => {
    await savePackage(admin.id, clientId, parsed.data);
    refresh();
    return { ok: true, message: tk("Package saved. New quantities apply to months that are not created yet.") };
  });
}

/** FR-12: create the selected month's items now. */
export async function generateMonthAction(clientId: string, month: string): Promise<FormState> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, message: tk("Only the Administrator can do this.") };
  return run(async () => {
    const created = await generateMonthNow(admin.id, clientId, parseMonthParam(month, monthStart(new Date())));
    refresh();
    return created > 0
      ? { ok: true, message: (await getT()).t("{count} items created.", { count: created }) }
      : { ok: false, message: tk("Nothing created: the package is not active in this month or items already exist.") };
  });
}

/** FR-12 / FR-14: topic, planned date and editor of one item. */
export async function updatePlanItemAction(itemId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, message: tk("Only the Administrator can do this.") };
  const parsed = planItemSchema.safeParse({
    topic: formData.get("topic") ?? "",
    plannedDate: formData.get("plannedDate") ?? "",
    editorId: formData.get("editorId") ?? "",
  });
  if (!parsed.success) return { ok: false, message: Object.values(fieldErrors(parsed.error))[0] ?? "Invalid input" };
  return run(async () => {
    const { changed } = await updatePlanItem(admin.id, itemId, parsed.data);
    refresh();
    return { ok: true, message: changed ? "Saved" : "No changes" };
  });
}

/** NFR-9 (KVKK): erase the client's personal data. The Administrator confirms by typing the company name. */
export async function erasePersonalDataAction(clientId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, message: tk("Only the Administrator can do this.") };
  const client = await db.client.findUnique({ where: { id: clientId }, select: { companyName: true } });
  if (!client) return { ok: false, message: ERRORS.NOT_FOUND };
  const typed = String(formData.get("confirmName") ?? "").trim();
  if (typed !== client.companyName.trim()) {
    return { ok: false, message: null, fieldErrors: { confirmName: tk("Type the company name exactly to confirm.") } };
  }
  return run(async () => {
    await erasePersonalData(admin.id, clientId);
    refresh();
    return { ok: true, message: tk("Personal data erased.") };
  });
}

/**
 * Client profile, package and monthly plan input rules (FR-7, FR-11, FR-12, FR-14).
 */

import { z } from "zod";
import type { ContentStatus } from "./content-status";
import { validatePackage } from "./package-plan";
import { tk } from "../i18n/translate";

const optionalId = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : null));

export const clientSchema = z.object({
  companyName: z.string().trim().min(2, tk("Enter the company name")).max(150),
  sector: z.string().trim().min(2, tk("Enter the sector")).max(100),
  contactName: z.string().trim().min(2, tk("Enter the contact person")).max(100),
  contactEmail: z.string().trim().toLowerCase().pipe(z.email(tk("Enter a valid email address"))),
  assignedEditorId: optionalId,
});

export type ClientInput = z.output<typeof clientSchema>;

const monthPattern = /^(\d{4})-(0[1-9]|1[0-2])$/;

export const packageSchema = z
  .object({
    linkedinPosts: z.coerce.number().int(tk("Whole numbers only")).min(0).max(100),
    blogArticles: z.coerce.number().int(tk("Whole numbers only")).min(0).max(50),
    startMonth: z.string().regex(monthPattern, tk("Choose the start month")),
  })
  .superRefine((v, ctx) => {
    const problem = validatePackage(v);
    if (problem) ctx.addIssue({ code: "custom", path: ["linkedinPosts"], message: problem });
  })
  .transform((v) => {
    const [, y, m] = v.startMonth.match(monthPattern)!;
    return { ...v, startMonth: new Date(Date.UTC(Number(y), Number(m) - 1, 1)) };
  });

export type PackageInput = z.output<typeof packageSchema>;

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export const planItemSchema = z.object({
  topic: z
    .string()
    .trim()
    .max(200, tk("At most 200 characters"))
    .optional()
    .transform((v) => (v ? v : null)),
  plannedDate: z
    .string()
    .optional()
    .refine((v) => !v || (datePattern.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))), tk("Choose a valid date"))
    .transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null)),
  editorId: optionalId,
});

export type PlanItemInput = z.output<typeof planItemSchema>;

/** FR-14: date and editor can change until the item is approved. */
export function isPlanEditable(status: ContentStatus): boolean {
  return !["APPROVED", "DELIVERED", "CANCELLED"].includes(status);
}

/** Changed plan fields, for the audit log (FR-14 "shall log the change"). */
export function planChanges(
  before: { topic: string | null; plannedDate: Date | null; editorId: string | null },
  after: PlanItemInput,
): Record<string, { from: string | null; to: string | null }> {
  const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
  const changes: Record<string, { from: string | null; to: string | null }> = {};
  if (before.topic !== after.topic) changes.topic = { from: before.topic, to: after.topic };
  if (iso(before.plannedDate) !== iso(after.plannedDate)) changes.plannedDate = { from: iso(before.plannedDate), to: iso(after.plannedDate) };
  if (before.editorId !== after.editorId) changes.editorId = { from: before.editorId, to: after.editorId };
  return changes;
}

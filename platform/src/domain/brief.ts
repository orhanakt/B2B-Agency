/**
 * Brief handling for AI requests (FR-10, FR-15, FR-16).
 *
 * `toAiBriefPayload` is the only way brief data reaches the AI service. Confidential
 * fields are removed here, so the rule cannot be bypassed by a new caller.
 */

import { z } from "zod";
import { tk } from "../i18n/translate";

export const BRIEF_TEXT_FIELDS = [
  "businessDescription",
  "targetAudience",
  "toneOfVoice",
  "topicsToCover",
  "topicsToAvoid",
] as const;

export type BriefTextField = (typeof BRIEF_TEXT_FIELDS)[number];

/** Display names (FR-8). TODO(NFR-13): Turkish labels. */
export const BRIEF_FIELD_LABELS: Record<BriefTextField, string> = {
  businessDescription: tk("Business description"),
  targetAudience: tk("Target audience"),
  toneOfVoice: tk("Tone of voice"),
  topicsToCover: tk("Topics to cover"),
  topicsToAvoid: tk("Topics to avoid"),
};

export type BriefData = Record<BriefTextField, string> & {
  language: "TR" | "EN";
  confidentialFields: string[];
};

export type AiBriefPayload = Partial<Record<BriefTextField, string>> & {
  language: "TR" | "EN";
};

export function isBriefTextField(name: string): name is BriefTextField {
  return (BRIEF_TEXT_FIELDS as readonly string[]).includes(name);
}

export function toAiBriefPayload(brief: BriefData): AiBriefPayload {
  const confidential = new Set(brief.confidentialFields);
  const payload: AiBriefPayload = { language: brief.language };
  for (const field of BRIEF_TEXT_FIELDS) {
    const value = brief[field]?.trim();
    if (!confidential.has(field) && value) {
      payload[field] = value;
    }
  }
  return payload;
}

export type ContentType = "LINKEDIN_POST" | "BLOG_ARTICLE";

/** Default target lengths in words (FR-16). The Administrator can override them in Settings. */
export const DEFAULT_TARGET_LENGTH: Record<ContentType, { min: number; max: number }> = {
  LINKEDIN_POST: { min: 150, max: 300 },
  BLOG_ARTICLE: { min: 800, max: 1500 },
};

export const MAX_EDITOR_INSTRUCTIONS = 500;

/** Reference file rules (FR-8, UC-1 2a). */
export const ALLOWED_BRIEF_FILE_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
] as const;
export const MAX_BRIEF_FILE_BYTES = 10 * 1024 * 1024;

export const MAX_FILES_PER_SAVE = 5;
export const MAX_FILES_PER_BRIEF = 10;

export function validateBriefFile(file: { type: string; size: number }): string | null {
  if (!(ALLOWED_BRIEF_FILE_TYPES as readonly string[]).includes(file.type)) {
    return tk("Allowed formats: PDF, DOCX, JPG, PNG");
  }
  if (file.size > MAX_BRIEF_FILE_BYTES) {
    return tk("Files can be at most 10 MB");
  }
  return null;
}

export type BriefFileType = (typeof ALLOWED_BRIEF_FILE_TYPES)[number];

const EXTENSION: Record<BriefFileType, string> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "image/jpeg": "jpg",
  "image/png": "png",
};

export function extensionFor(type: BriefFileType): string {
  return EXTENSION[type];
}

/**
 * Detects the real file type from its first bytes, so a renamed executable cannot be
 * uploaded as a "PDF". Returns null for anything that is not an allowed type.
 */
export function detectBriefFileType(bytes: Uint8Array, fileName: string): BriefFileType | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0x25, 0x50, 0x44, 0x46)) return "application/pdf"; // %PDF
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  // DOCX is a ZIP archive; require the .docx name as well, since any ZIP starts the same way.
  if (starts(0x50, 0x4b, 0x03, 0x04) && fileName.toLowerCase().endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  return null;
}

/** Brief form input (FR-8). Required fields follow UC-1 4a. */
const text = (required = true) =>
  required
    ? z.string().trim().min(1, tk("This field is required")).max(5000, tk("At most 5000 characters"))
    : z.string().trim().max(5000, tk("At most 5000 characters"));

export const briefSchema = z.object({
  businessDescription: text(),
  targetAudience: text(),
  toneOfVoice: text(),
  topicsToCover: text(),
  topicsToAvoid: text(false),
  language: z.enum(["TR", "EN"], { message: tk("Choose the content language") }),
  confidentialFields: z.array(z.string()).transform((list) => BRIEF_TEXT_FIELDS.filter((f) => list.includes(f))),
});

export type BriefInput = z.output<typeof briefSchema>;

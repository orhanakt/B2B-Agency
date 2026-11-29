"use server";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { restoreVersion, VersionError } from "@/lib/content/version-service";
import { NotFoundOrForbidden } from "@/lib/content/items";
import { tk } from "@/i18n/translate";

const MESSAGES: Record<VersionError["code"], string> = {
  FORBIDDEN_ROLE: tk("Only agency staff can restore versions."),
  LOCKED: tk("Versions can only be restored while the item is in drafting."),
  UNCHANGED: tk("This version is the same as the current text."),
  CONFLICT: tk("Version not found."),
  EMPTY: tk("The text is empty."),
  TOO_LONG: tk("The text is too long."),
};

/** FR-22: restore an earlier version, then go back to the editor. */
export async function restoreVersionAction(itemId: string, versionId: string): Promise<{ error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: tk("Please sign in again.") };
  try {
    await restoreVersion(user, itemId, versionId);
  } catch (e) {
    if (e instanceof VersionError) return { error: MESSAGES[e.code] };
    if (e instanceof NotFoundOrForbidden) return { error: tk("Not found.") };
    throw e;
  }
  redirect(`/items/${itemId}`);
}

"use client";

import { useTransition } from "react";
import { useT } from "@/i18n/client";
import { grantExtraGenerationAction } from "./actions";

/** FR-18: the Administrator allows one more AI generation for this item. */
export function GrantGenerationButton({ itemId }: { itemId: string }) {
  const { t } = useT();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(async () => void (await grantExtraGenerationAction(itemId)))}
      className="btn btn-secondary btn-sm"
    >
      {pending ? "…" : t("Allow one more")}
    </button>
  );
}

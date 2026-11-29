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
      className="rounded-md border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-100 disabled:opacity-60"
    >
      {pending ? "…" : t("Allow one more")}
    </button>
  );
}

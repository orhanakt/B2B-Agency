"use client";

import { startTransition, useActionState, useState } from "react";
import { inputClass } from "@/components/form";
import { useT } from "@/i18n/client";
import { addCommentAction, type ActionResult } from "./actions";

export type CommentView = {
  id: string;
  author: string;
  agency: boolean;
  createdAt: string;
  body: string;
  internal: boolean;
  replies: CommentView[];
};

/** FR-28: comment thread with replies; agency staff can mark comments as internal. */
export function Comments({ itemId, thread, canMarkInternal }: { itemId: string; thread: CommentView[]; canMarkInternal: boolean }) {
  const { t } = useT();
  return (
    <section className="mt-8" aria-labelledby="comments-heading">
      <h2 id="comments-heading" className="mb-3 font-medium">
        {t("Comments")}
      </h2>
      {thread.length === 0 && <p className="mb-3 text-sm text-zinc-500">{t("No comments yet.")}</p>}
      <ul className="mb-4 flex flex-col gap-3">
        {thread.map((c) => (
          <CommentItem key={c.id} itemId={itemId} comment={c} canMarkInternal={canMarkInternal} />
        ))}
      </ul>
      <CommentForm itemId={itemId} canMarkInternal={canMarkInternal} />
    </section>
  );
}

function CommentItem({ itemId, comment, canMarkInternal }: { itemId: string; comment: CommentView; canMarkInternal: boolean }) {
  const { t } = useT();
  const [replying, setReplying] = useState(false);
  return (
    <li className={`rounded-lg border p-3 text-sm ${comment.internal ? "border-amber-200 bg-amber-50" : "border-zinc-200 bg-white"}`}>
      <p className="mb-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
        <span className="font-medium text-zinc-700">{comment.author}</span>
        <span>{comment.agency ? t("Agency") : t("Client")}</span>
        <span>· {comment.createdAt}</span>
        {comment.internal && <span className="rounded bg-amber-200 px-1 text-amber-900">{t("Internal: not visible to the client")}</span>}
      </p>
      <p className="whitespace-pre-wrap">{comment.body}</p>

      {comment.replies.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2 border-l-2 border-zinc-200 pl-3">
          {comment.replies.map((r) => (
            <CommentItem key={r.id} itemId={itemId} comment={r} canMarkInternal={canMarkInternal} />
          ))}
        </ul>
      )}

      {replying ? (
        <div className="mt-3">
          <CommentForm
            itemId={itemId}
            parentId={comment.id}
            parentInternal={comment.internal}
            canMarkInternal={canMarkInternal}
            onDone={() => setReplying(false)}
          />
        </div>
      ) : (
        <button type="button" onClick={() => setReplying(true)} className="mt-2 text-xs text-blue-700 hover:underline">
          {t("Reply")}
        </button>
      )}
    </li>
  );
}

function CommentForm({
  itemId,
  parentId,
  parentInternal = false,
  canMarkInternal,
  onDone,
}: {
  itemId: string;
  parentId?: string;
  parentInternal?: boolean;
  canMarkInternal: boolean;
  onDone?: () => void;
}) {
  const { t } = useT();
  const [text, setText] = useState("");
  const [internal, setInternal] = useState(false);
  const [state, action, pending] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const result = await addCommentAction(itemId, prev, fd);
    if (result.ok) {
      setText("");
      setInternal(false);
      onDone?.();
    }
    return result;
  }, { ok: false, message: null });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
      className="flex flex-col gap-2"
    >
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      <textarea
        name="body"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={parentId ? 2 : 3}
        maxLength={5000}
        required
        aria-label={parentId ? t("Reply") : t("New comment")}
        placeholder={parentId ? t("Write a reply…") : t("Write a comment…")}
        className={`${inputClass} w-full`}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending || !text.trim()} className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm text-white disabled:opacity-50">
          {pending ? t("Sending…") : parentId ? t("Reply") : t("Add comment")}
        </button>
        {canMarkInternal &&
          (parentInternal ? (
            <span className="text-xs text-amber-800">{t("Replies to an internal comment are internal.")}</span>
          ) : (
            <label className="flex items-center gap-1 text-xs text-zinc-700">
              <input type="checkbox" name="internal" checked={internal} onChange={(e) => setInternal(e.target.checked)} /> {t("Internal (agency only)")}
            </label>
          ))}
        {onDone && (
          <button type="button" onClick={onDone} className="text-xs text-zinc-600 hover:underline">
            {t("Cancel")}
          </button>
        )}
        {state.message && !state.ok && (
          <span role="alert" className="text-xs text-red-700">
            {t(state.message)}
          </span>
        )}
      </div>
    </form>
  );
}

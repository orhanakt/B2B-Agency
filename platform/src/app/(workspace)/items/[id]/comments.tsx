"use client";

import { startTransition, useActionState, useState } from "react";
import { inputClass } from "@/components/form";
import { useT } from "@/i18n/client";
import { addCommentAction, type ActionResult } from "./actions";
import { LockIcon } from "@/components/icons";
import { initials } from "@/components/ui";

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
    <section className="mt-4" aria-labelledby="comments-heading">
      <h2 id="comments-heading" className="mb-4 font-serif text-xl font-medium">
        {t("Comments")}
      </h2>
      {thread.length === 0 && <p className="mb-4 text-sm text-ink-2">{t("No comments yet.")}</p>}
      <ul className="mb-6 flex flex-col gap-3">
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
    <li
      className={`rounded-xl border p-4 text-sm ${
        comment.internal ? "border-[#f0dcae] bg-[#fffbf1]" : "border-line bg-surface"
      }`}
    >
      <div className="mb-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span
          aria-hidden="true"
          className={`grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${
            comment.agency ? "bg-accent-soft text-accent" : "bg-sunken text-ink-2"
          }`}
        >
          {initials(comment.author)}
        </span>
        <span className="font-medium">{comment.author}</span>
        <span className="text-xs text-ink-3">{comment.agency ? t("Agency") : t("Client")}</span>
        <span className="text-xs text-ink-3">{comment.createdAt}</span>
        {comment.internal && (
          <span className="badge bg-warn-soft text-warn">
            <LockIcon size={12} />
            {t("Internal: not visible to the client")}
          </span>
        )}
      </div>
      <p className="leading-relaxed whitespace-pre-wrap">{comment.body}</p>

      {comment.replies.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2 border-l-2 border-line pl-3 sm:pl-4">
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
        <button type="button" onClick={() => setReplying(true)} className="btn btn-ghost btn-sm mt-2 -ml-2 px-2 text-accent">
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
        className={inputClass}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending || !text.trim()} className={`btn ${parentId ? "btn-sm" : ""} btn-primary`}>
          {pending ? t("Sending…") : parentId ? t("Reply") : t("Add comment")}
        </button>
        {canMarkInternal &&
          (parentInternal ? (
            <span className="text-xs text-warn">{t("Replies to an internal comment are internal.")}</span>
          ) : (
            <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-ink-2">
              <input type="checkbox" name="internal" checked={internal} onChange={(e) => setInternal(e.target.checked)} /> {t("Internal (agency only)")}
            </label>
          ))}
        {onDone && (
          <button type="button" onClick={onDone} className="btn btn-ghost btn-sm">
            {t("Cancel")}
          </button>
        )}
        {state.message && !state.ok && (
          <span role="alert" className="text-xs text-danger">
            {t(state.message)}
          </span>
        )}
      </div>
    </form>
  );
}

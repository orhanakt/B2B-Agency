"use client";

import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Fragment } from "react";
import { useT } from "@/i18n/client";

/**
 * Rich-text editor limited to the formatting FR-21 allows: headings, bold, italic, lists, links.
 * The server sanitises again on save, so this is a convenience, not a security boundary.
 */
export function RichTextEditor({
  initialHtml,
  onChange,
  label,
}: {
  initialHtml: string;
  onChange: (html: string) => void;
  label: string;
}) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        underline: false,
        link: { openOnClick: false, autolink: true, protocols: ["http", "https", "mailto"] },
      }),
    ],
    content: initialHtml,
    // Required with server rendering: render on the client after hydration.
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "content-body min-h-80 px-6 py-5 sm:px-10 sm:py-8 focus:outline-none",
        "aria-label": label,
        role: "textbox",
        "aria-multiline": "true",
      },
    },
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  });

  return (
    <div className="panel transition-colors focus-within:border-line-strong">
      {editor && <Toolbar editor={editor} />}
      <EditorContent editor={editor} />
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const { t } = useT();
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      link: e.isActive("link"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const setLink = () => {
    const previous = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt(t("Link URL (https://…)"), previous ?? "https://");
    if (url === null) return;
    if (url.trim() === "" || url.trim() === "https://") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url.trim() }).run();
  };

  const buttons: { label: string; title: string; active?: boolean; disabled?: boolean; sep?: boolean; run: () => void }[] = [
    { label: "H2", title: t("Heading"), active: state.h2, run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: "H3", title: t("Subheading"), active: state.h3, run: () => editor.chain().focus().toggleHeading({ level: 3 }).run() },
    { label: "B", title: t("Bold"), sep: true, active: state.bold, run: () => editor.chain().focus().toggleBold().run() },
    { label: "I", title: t("Italic"), active: state.italic, run: () => editor.chain().focus().toggleItalic().run() },
    { label: `• ${t("List")}`, title: t("Bulleted list"), sep: true, active: state.bullet, run: () => editor.chain().focus().toggleBulletList().run() },
    { label: `1. ${t("List")}`, title: t("Numbered list"), active: state.ordered, run: () => editor.chain().focus().toggleOrderedList().run() },
    { label: t("Link"), title: t("Add or remove link"), sep: true, active: state.link, run: setLink },
    { label: t("Undo"), title: t("Undo"), sep: true, disabled: !state.canUndo, run: () => editor.chain().focus().undo().run() },
    { label: t("Redo"), title: t("Redo"), disabled: !state.canRedo, run: () => editor.chain().focus().redo().run() },
  ];

  return (
    <div role="toolbar" aria-label={t("Formatting")} className="sticky top-14 z-10 flex flex-wrap items-center gap-0.5 rounded-t-[0.75rem] border-b border-line bg-surface/95 px-2 py-1.5 backdrop-blur lg:top-0">
      {buttons.map((b) => (
        <Fragment key={b.label}>
        {b.sep && <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />}
        <button
          type="button"
          title={b.title}
          aria-label={b.title}
          aria-pressed={b.active}
          disabled={b.disabled}
          onClick={b.run}
          className={`min-h-8 min-w-8 rounded-md px-2 text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
            b.active ? "bg-accent-soft text-accent" : "cursor-pointer text-ink-2 hover:bg-sunken hover:text-ink"
          } ${b.label === "B" ? "font-bold" : "font-medium"} ${b.label === "I" ? "font-serif text-[15px] italic" : ""} `}
        >
          {b.label}
        </button>
        </Fragment>
      ))}
    </div>
  );
}

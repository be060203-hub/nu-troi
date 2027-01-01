"use client";

import React, { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Highlight from "@tiptap/extension-highlight";
import TextStyle from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Highlighter,
  List,
  ListOrdered,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Undo2,
  Redo2,
  Check,
  Eraser,
} from "lucide-react";
import { RICH_NOTE_PROSE_CLASS } from "@/lib/noteStyles";
import { normalizeNoteHtml } from "@/lib/noteImporter";
import { MathInlineExtension, MathBlockExtension } from "@/components/editorExtensions";

const HIGHLIGHT_SWATCHES = [
  { label: "Vàng", color: "#FEF08A" },
  { label: "Xanh lá", color: "#BBF7D0" },
  { label: "Xanh dương", color: "#BFDBFE" },
  { label: "Hồng", color: "#FBCFE8" },
  { label: "Đỏ nhạt", color: "#FECACA" },
  { label: "Cam", color: "#FED7AA" },
  { label: "Tím", color: "#E9D5FF" },
  { label: "Ngọc", color: "#99F6E4" },
  { label: "Xám", color: "#E2E8F0" },
];

interface InlineSplitNoteEditorProps {
  initialHtml: string;
  placeholder?: string;
  onSave: (nextHtml: string) => void;
}

export function InlineSplitNoteEditor({
  initialHtml,
  placeholder = "Bắt đầu soạn hoặc chỉnh sửa nội dung bài soạn...",
  onSave,
}: InlineSplitNoteEditorProps) {
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [hlOpen, setHlOpen] = useState(false);
  const [lastHighlight, setLastHighlight] = useState("#FEF08A");
  const hlMenuRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingHtmlRef = useRef<string | null>(null);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] },
      }),
      Underline,
      TextStyle,
      Color,
      Highlight.extend({ priority: 200 }).configure({ multicolor: true }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: {
          target: "_blank",
          rel: "noopener noreferrer",
        },
      }),
      Image.configure({
        inline: false,
        allowBase64: true,
      }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      TaskList,
      TaskItem.configure({ nested: true }),
      MathInlineExtension,
      MathBlockExtension,
      Placeholder.configure({ placeholder }),
    ],
    content: initialHtml ? normalizeNoteHtml(initialHtml) : "<p></p>",
    editorProps: {
      attributes: {
        class: `${RICH_NOTE_PROSE_CLASS} split-note-pane min-h-[260px] focus:outline-none`,
      },
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      pendingHtmlRef.current = html;
      setSaveState("saving");
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        if (pendingHtmlRef.current !== null) {
          const toSave = pendingHtmlRef.current;
          pendingHtmlRef.current = null;
          onSaveRef.current(toSave);
          setSaveState("saved");
        }
      }, 550);
    },
  });

  // Flush pending edits on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (pendingHtmlRef.current !== null) {
        onSaveRef.current(pendingHtmlRef.current);
        pendingHtmlRef.current = null;
      }
    };
  }, []);

  // Close highlight dropdown on outside click
  useEffect(() => {
    if (!hlOpen) return;
    const onDown = (e: MouseEvent) => {
      if (hlMenuRef.current && !hlMenuRef.current.contains(e.target as Node)) {
        setHlOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [hlOpen]);

  if (!editor) {
    return (
      <div className="py-6 text-center text-xs text-slate-400">
        Đang tải trình soạn thảo...
      </div>
    );
  }

  const btnCls = (active: boolean) =>
    `inline-flex h-7 w-7 items-center justify-center rounded-md text-xs transition ${
      active
        ? "bg-indigo-600 text-white shadow-2xs"
        : "text-slate-600 hover:bg-slate-200/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#223b63] dark:hover:text-white"
    }`;

  return (
    <div className="flex flex-col">
      {/* Compact Sticky Formatting Toolbar */}
      <div className="sticky top-0 z-10 -mx-3.5 -mt-3 mb-3 flex flex-wrap items-center justify-between gap-1 border-b border-slate-200 bg-slate-50/95 px-2.5 py-1.5 backdrop-blur-xs dark:border-sky-300/15 dark:bg-[#12223b]/95">
        <div className="flex flex-wrap items-center gap-0.5">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleBold().run()}
            title="In đậm (Ctrl+B)"
            className={btnCls(editor.isActive("bold"))}
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            title="In nghiêng (Ctrl+I)"
            className={btnCls(editor.isActive("italic"))}
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            title="Gạch chân (Ctrl+U)"
            className={btnCls(editor.isActive("underline"))}
          >
            <UnderlineIcon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleStrike().run()}
            title="Gạch ngang"
            className={btnCls(editor.isActive("strike"))}
          >
            <Strikethrough className="h-3.5 w-3.5" />
          </button>

          <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-sky-300/20" />

          {/* Highlight Quick Toggle + Color Picker */}
          <div ref={hlMenuRef} className="relative inline-flex items-center">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() =>
                editor.chain().focus().toggleHighlight({ color: lastHighlight }).run()
              }
              title="Highlight nhanh"
              className={btnCls(editor.isActive("highlight"))}
            >
              <Highlighter className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setHlOpen((v) => !v)}
              title="Chọn màu highlight"
              className="inline-flex h-7 items-center rounded-md px-1 text-[10px] text-slate-500 hover:bg-slate-200/80 dark:text-slate-300 dark:hover:bg-[#223b63]"
            >
              <span
                className="h-3 w-3 rounded-xs border border-slate-400/50"
                style={{ backgroundColor: lastHighlight }}
              />
            </button>
            {hlOpen && (
              <div className="absolute left-0 top-full z-30 mt-1.5 flex w-48 flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-sky-300/25 dark:bg-[#162844]">
                {HIGHLIGHT_SWATCHES.map((sw) => (
                  <button
                    key={sw.color}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setLastHighlight(sw.color);
                      editor.chain().focus().setHighlight({ color: sw.color }).run();
                      setHlOpen(false);
                    }}
                    title={sw.label}
                    className="h-6 w-6 rounded-md border border-slate-300/80 transition hover:scale-110"
                    style={{ backgroundColor: sw.color }}
                  />
                ))}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor.chain().focus().unsetHighlight().run();
                    setHlOpen(false);
                  }}
                  title="Bỏ highlight"
                  className="inline-flex h-6 items-center gap-1 rounded-md border border-slate-200 px-1.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 dark:border-sky-300/20 dark:text-slate-200 dark:hover:bg-[#223b63]"
                >
                  <Eraser className="h-3 w-3" />
                  Bỏ
                </button>
              </div>
            )}
          </div>

          <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-sky-300/20" />

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            title="Tiêu đề cấp 1 (H1)"
            className={btnCls(editor.isActive("heading", { level: 1 }))}
          >
            <Heading1 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            title="Tiêu đề cấp 2 (H2)"
            className={btnCls(editor.isActive("heading", { level: 2 }))}
          >
            <Heading2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            title="Tiêu đề cấp 3 (H3)"
            className={btnCls(editor.isActive("heading", { level: 3 }))}
          >
            <Heading3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}
            title="Tiêu đề cấp 4 (H4)"
            className={btnCls(editor.isActive("heading", { level: 4 }))}
          >
            <Heading4 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            title="Danh sách gạch đầu dòng"
            className={btnCls(editor.isActive("bulletList"))}
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            title="Danh sách đánh số"
            className={btnCls(editor.isActive("orderedList"))}
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </button>

          <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-sky-300/20" />

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            title="Hoàn tác (Ctrl+Z)"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-200/80 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-[#223b63]"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            title="Làm lại (Ctrl+Y)"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-200/80 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-[#223b63]"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="text-[10px] font-medium text-slate-400 dark:text-slate-400">
          {saveState === "saving" ? (
            <span className="text-amber-500">Đang lưu...</span>
          ) : saveState === "saved" ? (
            <span className="inline-flex items-center gap-0.5 text-emerald-500">
              <Check className="h-3 w-3" /> Đã lưu
            </span>
          ) : (
            <span>Tự động lưu</span>
          )}
        </div>
      </div>

      {/* Editable Content */}
      <EditorContent editor={editor} />
    </div>
  );
}

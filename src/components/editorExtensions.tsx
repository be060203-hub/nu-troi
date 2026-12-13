"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  InputRule,
  Node,
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  mergeAttributes,
  type NodeViewProps,
} from "@tiptap/react";
import Image from "@tiptap/extension-image";
import katex from "katex";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  ChevronDown,
  ChevronRight,
  Crop,
  ImageOff,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { uploadNoteImage } from "@/lib/supabaseSync";
import { Tooltip } from "@/components/Tooltip";
import { cn } from "@/lib/utils";

const ImageCropModal = dynamic(
  () => import("@/components/ImageCropModal").then((m) => m.ImageCropModal),
  { ssr: false }
);

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Không đọc được file ảnh."));
    reader.readAsDataURL(file);
  });
}

export async function resolveNoteImageUpload(file: File): Promise<string> {
  const client = getSupabaseClient();
  if (client) {
    try {
      return await uploadNoteImage(client, file);
    } catch {
      return fileToDataUrl(file);
    }
  }
  return fileToDataUrl(file);
}

/* -------------------------------------------------------------------------- */
/* Callout & Columns                                                          */
/* -------------------------------------------------------------------------- */

export const CalloutExtension = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      type: {
        default: "info",
        parseHTML: (el) => el.getAttribute("data-callout") || "info",
        renderHTML: (attrs) => ({ "data-callout": attrs.type }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-callout]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes), 0];
  },
});

export const ColumnItemExtension = Node.create({
  name: "columnItem",
  content: "block+",
  isolating: true,

  parseHTML() {
    return [{ tag: "div[data-column-item]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-column-item": "true" }),
      0,
    ];
  },
});

export const ColumnGroupExtension = Node.create({
  name: "columnGroup",
  group: "block",
  content: "columnItem+",
  defining: true,

  addAttributes() {
    return {
      columns: {
        default: 2,
        parseHTML: (el) => Number(el.getAttribute("data-columns")) || 2,
        renderHTML: (attrs) => ({ "data-columns": String(attrs.columns) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-columns]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes), 0];
  },
});

/* -------------------------------------------------------------------------- */
/* Nested Toggle Block (Notion-style collapsible sub-toggle inside sections)  */
/* -------------------------------------------------------------------------- */

export const ToggleSummaryExtension = Node.create({
  name: "toggleSummary",
  content: "inline*",
  defining: true,
  isolating: true,

  parseHTML() {
    return [{ tag: "summary" }];
  },

  renderHTML() {
    return ["summary", 0];
  },

  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { state } = editor;
        const { $from } = state.selection;
        if ($from.parent.type.name !== "toggleSummary") return false;
        const parentDepth = $from.depth - 1;
        if (parentDepth < 0) return false;
        const toggleNode = $from.node(parentDepth);
        if (toggleNode.type.name !== "toggleBlock") return false;
        const afterSummaryPos = $from.after($from.depth);
        // Move cursor into toggleContent's first block
        editor
          .chain()
          .focus()
          .setTextSelection(Math.min(afterSummaryPos + 2, state.doc.content.size))
          .run();
        return true;
      },
    };
  },
});

export const ToggleContentExtension = Node.create({
  name: "toggleContent",
  content: "block+",
  defining: true,
  isolating: true,

  parseHTML() {
    return [{ tag: "div[data-toggle-content]" }];
  },

  renderHTML() {
    return ["div", { "data-toggle-content": "true" }, 0];
  },
});

function ToggleBlockNodeView({ node, updateAttributes }: NodeViewProps) {
  const isOpen = Boolean(node.attrs.open);

  return (
    <NodeViewWrapper
      className="notion-toggle-editor group/toggle relative my-2.5 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 py-2 dark:border-slate-700/80 dark:bg-slate-900/50"
      data-open={isOpen ? "true" : "false"}
    >
      <div className="flex items-start gap-1.5">
        <button
          type="button"
          contentEditable={false}
          onClick={() => updateAttributes({ open: !isOpen })}
          className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          title={isOpen ? "Thu gọn mục này" : "Mở rộng mục này"}
        >
          {isOpen ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </button>
        <NodeViewContent className="notion-toggle-inner min-w-0 flex-1" />
      </div>
    </NodeViewWrapper>
  );
}

export const ToggleBlockExtension = Node.create({
  name: "toggleBlock",
  group: "block",
  content: "toggleSummary toggleContent",
  defining: true,

  addAttributes() {
    return {
      open: {
        default: true,
        parseHTML: (el) => el.getAttribute("open") !== "false",
        renderHTML: (attrs) =>
          attrs.open ? { open: "true" } : { open: "false" },
      },
    };
  },

  parseHTML() {
    return [{ tag: "details" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "details",
      mergeAttributes(HTMLAttributes, { "data-toggle": "true" }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ToggleBlockNodeView);
  },
});

/* -------------------------------------------------------------------------- */
/* LaTeX Math Extensions (Inline & Block)                                     */
/* -------------------------------------------------------------------------- */

function renderKatexSafe(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex || "\\text{...}", {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return latex;
  }
}

function MathNodeView({
  node,
  updateAttributes,
  deleteNode,
  selected,
}: NodeViewProps) {
  const isBlock = node.type.name === "mathBlock";
  const latex = String(node.attrs.latex || "");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(latex);

  useEffect(() => {
    setDraft(latex);
  }, [latex]);

  const rendered = renderKatexSafe(latex, isBlock);
  const preview = renderKatexSafe(draft, isBlock);

  const saveEdit = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      deleteNode();
      return;
    }
    updateAttributes({ latex: trimmed });
    setEditing(false);
  };

  if (isBlock) {
    return (
      <NodeViewWrapper className="relative my-2.5">
        {!editing ? (
          <div
            contentEditable={false}
            onClick={() => setEditing(true)}
            title="Bấm để sửa công thức LaTeX"
            className={cn(
              "cursor-pointer rounded-xl border px-3 py-2 text-center transition",
              selected
                ? "border-surgical-500 bg-surgical-50/50 ring-2 ring-surgical-400/30 dark:bg-surgical-950/30"
                : "border-transparent hover:border-slate-200 hover:bg-slate-50/80 dark:hover:border-slate-700 dark:hover:bg-slate-800/50"
            )}
            dangerouslySetInnerHTML={{ __html: rendered }}
          />
        ) : (
          <div
            contentEditable={false}
            className="rounded-xl border border-surgical-300 bg-white p-3 shadow-md dark:border-surgical-700 dark:bg-slate-900"
          >
            <textarea
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              autoFocus
              placeholder="Nhập công thức LaTeX..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 font-mono text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-950"
            />
            <div
              className="mt-2 min-h-[32px] overflow-x-auto rounded-lg bg-slate-50/70 p-2 text-center dark:bg-slate-950/70"
              dangerouslySetInnerHTML={{ __html: preview }}
            />
            <div className="mt-2 flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => deleteNode()}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-3 w-3" /> Xóa
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={saveEdit}
                className="inline-flex items-center gap-1 rounded-lg bg-surgical-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-surgical-700"
              >
                <Check className="h-3 w-3" /> Lưu
              </button>
            </div>
          </div>
        )}
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper as="span" className="relative inline-block align-baseline">
      <span
        contentEditable={false}
        onClick={() => setEditing((v) => !v)}
        title="Bấm để sửa công thức LaTeX"
        className={cn(
          "inline-block cursor-pointer rounded px-1 py-0.5 transition",
          selected
            ? "bg-surgical-100 ring-1 ring-surgical-500 dark:bg-surgical-900/50"
            : "hover:bg-slate-100 dark:hover:bg-slate-800"
        )}
        dangerouslySetInnerHTML={{ __html: rendered }}
      />
      {editing && (
        <span
          contentEditable={false}
          className="absolute left-0 top-full z-40 mt-1 block w-72 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                saveEdit();
              } else if (e.key === "Escape") {
                setEditing(false);
              }
            }}
            autoFocus
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <span
            className="mt-1.5 block overflow-x-auto rounded bg-slate-50 px-2 py-1 text-center dark:bg-slate-950"
            dangerouslySetInnerHTML={{ __html: preview }}
          />
          <span className="mt-2 flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => deleteNode()}
              className="rounded px-1.5 py-0.5 text-[11px] text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              Xóa
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded px-1.5 py-0.5 text-[11px] text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={saveEdit}
              className="rounded bg-surgical-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-surgical-700"
            >
              Lưu
            </button>
          </span>
        </span>
      )}
    </NodeViewWrapper>
  );
}

export const MathInlineExtension = Node.create({
  name: "mathInline",
  group: "inline",
  inline: true,
  atom: true,

  addAttributes() {
    return {
      latex: {
        default: "",
        parseHTML: (el) =>
          el.getAttribute("data-latex") || el.textContent || "",
        renderHTML: (attrs) => ({
          "data-math-inline": "true",
          "data-latex": attrs.latex,
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-math-inline]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), node.attrs.latex || ""];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathNodeView);
  },

  addInputRules() {
    return [
      new InputRule({
        find: /(?:^|[^$\\])(\$([^$\n]+)\$)$/,
        handler: ({ state, range, match }) => {
          const full = match[0];
          const dollarExpr = match[1];
          const latex = (match[2] || "").trim();
          if (!latex) return;
          const prefixLen = full.length - dollarExpr.length;
          const start = range.from + prefixLen;
          const end = range.to;
          state.tr.replaceWith(start, end, this.type.create({ latex }));
        },
      }),
    ];
  },
});

export const MathBlockExtension = Node.create({
  name: "mathBlock",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      latex: {
        default: "",
        parseHTML: (el) =>
          el.getAttribute("data-latex") || el.textContent || "",
        renderHTML: (attrs) => ({
          "data-math-block": "true",
          "data-latex": attrs.latex,
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-math-block]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes), node.attrs.latex || ""];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathNodeView);
  },

  addInputRules() {
    return [
      new InputRule({
        find: /^\$\$([^$\n]+)\$\$$/,
        handler: ({ state, range, match }) => {
          const latex = (match[1] || "").trim();
          if (!latex) return;
          state.tr.replaceWith(range.from, range.to, this.type.create({ latex }));
        },
      }),
    ];
  },
});

/* -------------------------------------------------------------------------- */
/* Resilient Notion Image Extension                                           */
/* -------------------------------------------------------------------------- */

function NotionImageNodeView({
  node,
  updateAttributes,
  deleteNode,
  selected,
}: NodeViewProps) {
  const src = String(node.attrs.src || "");
  const alt = String(node.attrs.alt || "");
  const filename = String(node.attrs.dataFilename || "");
  const align = (String(node.attrs.align || "center") as
    | "left"
    | "center"
    | "right");
  const widthAttr = node.attrs.width ? String(node.attrs.width) : null;

  const isAttachment =
    Boolean(node.attrs.dataNotionAttachment) ||
    src.startsWith("attachment:") ||
    src.startsWith("notion-file-block://") ||
    src.startsWith("blob:");

  const [imgError, setImgError] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [editingCaption, setEditingCaption] = useState(false);
  const [captionDraft, setCaptionDraft] = useState(alt);
  const [draggingPct, setDraggingPct] = useState<number | null>(null);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  useEffect(() => {
    setCaptionDraft(alt);
  }, [alt]);

  const handleUploadFile = async (file: File) => {
    setUploading(true);
    try {
      const url = await resolveNoteImageUpload(file);
      if (url) {
        updateAttributes({
          src: url,
          dataNotionAttachment: null,
          dataFilename: file.name,
        });
        setImgError(false);
      }
    } finally {
      setUploading(false);
    }
  };

  const handlePasteInsideCard = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const files = e.clipboardData?.files;
    if (files && files.length > 0) {
      const imgFile = Array.from(files).find((f) =>
        f.type.startsWith("image/")
      );
      if (imgFile) {
        e.preventDefault();
        e.stopPropagation();
        void handleUploadFile(imgFile);
      }
    }
  };

  const startResize = (
    side: "left" | "right",
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const container = wrapperRef.current;
    const parent = container?.parentElement;
    if (!container || !parent) return;

    const parentWidth = Math.max(200, parent.getBoundingClientRect().width);
    const startRect = container.getBoundingClientRect();
    const startWidth = startRect.width;
    const startX = e.clientX;

    const onMove = (ev: PointerEvent) => {
      const delta = side === "right" ? ev.clientX - startX : startX - ev.clientX;
      const multiplier = align === "center" ? 2 : 1;
      const nextPx = Math.max(
        160,
        Math.min(parentWidth, startWidth + delta * multiplier)
      );
      const pct = Math.max(
        20,
        Math.min(100, Math.round((nextPx / parentWidth) * 100))
      );
      setDraggingPct(pct);
      updateAttributes({ width: `${pct}%` });
    };

    const onUp = () => {
      setDraggingPct(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const saveCaption = () => {
    updateAttributes({ alt: captionDraft.trim() });
    setEditingCaption(false);
  };

  const showRecovery = !src || isAttachment || imgError;

  const alignClass =
    align === "left"
      ? "justify-start"
      : align === "right"
      ? "justify-end"
      : "justify-center";

  return (
    <NodeViewWrapper className="my-3">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadFile(f);
          if (fileRef.current) fileRef.current.value = "";
        }}
      />

      {showRecovery ? (
        <div
          contentEditable={false}
          tabIndex={0}
          onPaste={handlePasteInsideCard}
          className="rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/70 p-3.5 text-xs outline-none focus:border-surgical-500 dark:border-amber-700/70 dark:bg-amber-950/30"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <ImageOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="space-y-0.5">
                <p className="font-semibold text-amber-950 dark:text-amber-100">
                  Ảnh nội bộ từ Notion: {filename || "Chưa có URL công khai"}
                </p>
                {alt && (
                  <p className="text-[11px] italic text-amber-800/90 dark:text-amber-200/80">
                    Chú thích: {alt}
                  </p>
                )}
                <p className="text-[11px] text-amber-800/80 dark:text-amber-200/70">
                  Notion chặn copy trực tiếp ảnh riêng tư. Bạn có thể bấm{" "}
                  <strong>Chọn ảnh</strong>, hoặc click vào khung này rồi nhấn{" "}
                  <strong>Ctrl+V</strong> để dán ảnh lên Cloud.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg bg-surgical-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-surgical-700 disabled:opacity-60"
              >
                <Upload className="h-3 w-3" />
                {uploading ? "Đang tải..." : "Chọn ảnh"}
              </button>
              <Tooltip label="Xóa khung ảnh">
                <button
                  type="button"
                  onClick={() => deleteNode()}
                  className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-900 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
            </div>
          </div>
        </div>
      ) : (
        <div
          contentEditable={false}
          className={cn("flex w-full", alignClass)}
        >
          <div
            ref={wrapperRef}
            style={{
              width: widthAttr || undefined,
              minWidth: "160px",
              maxWidth: "100%",
            }}
            className={cn(
              "group/img relative inline-flex flex-col items-center rounded-xl transition",
              selected && "ring-2 ring-surgical-500/70 ring-offset-2 dark:ring-offset-slate-900"
            )}
          >
            {/* Floating Image Toolbar */}
            <div
              className={cn(
                "absolute -top-10 left-1/2 z-30 flex -translate-x-1/2 items-center gap-0.5 rounded-xl border border-slate-200 bg-white/95 px-1.5 py-1 text-slate-700 shadow-lg backdrop-blur-md transition-opacity dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200",
                selected
                  ? "opacity-100"
                  : "pointer-events-none opacity-0 group-hover/img:pointer-events-auto group-hover/img:opacity-100"
              )}
            >
              <Tooltip label="Căn trái">
                <button
                  type="button"
                  onClick={() => updateAttributes({ align: "left" })}
                  className={cn(
                    "rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800",
                    align === "left" && "bg-surgical-50 text-surgical-700 dark:bg-surgical-900/50 dark:text-surgical-300"
                  )}
                >
                  <AlignLeft className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
              <Tooltip label="Căn giữa">
                <button
                  type="button"
                  onClick={() => updateAttributes({ align: "center" })}
                  className={cn(
                    "rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800",
                    align === "center" && "bg-surgical-50 text-surgical-700 dark:bg-surgical-900/50 dark:text-surgical-300"
                  )}
                >
                  <AlignCenter className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
              <Tooltip label="Căn phải">
                <button
                  type="button"
                  onClick={() => updateAttributes({ align: "right" })}
                  className={cn(
                    "rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800",
                    align === "right" && "bg-surgical-50 text-surgical-700 dark:bg-surgical-900/50 dark:text-surgical-300"
                  )}
                >
                  <AlignRight className="h-3.5 w-3.5" />
                </button>
              </Tooltip>

              <span className="mx-0.5 h-3.5 w-px bg-slate-200 dark:bg-slate-700" />

              {["25%", "50%", "75%", "100%"].map((preset) => (
                <Tooltip key={preset} label={`Rộng ${preset}`}>
                  <button
                    type="button"
                    onClick={() => updateAttributes({ width: preset })}
                    className={cn(
                      "rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800",
                      widthAttr === preset &&
                        "bg-surgical-50 text-surgical-700 dark:bg-surgical-900/50 dark:text-surgical-300"
                    )}
                  >
                    {preset}
                  </button>
                </Tooltip>
              ))}

              <span className="mx-0.5 h-3.5 w-px bg-slate-200 dark:bg-slate-700" />

              <Tooltip label="Cắt ảnh">
                <button
                  type="button"
                  onClick={() => setCropOpen(true)}
                  className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Crop className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
              <Tooltip label="Thay ảnh">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                  className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
              <Tooltip label="Xóa ảnh">
                <button
                  type="button"
                  onClick={() => deleteNode()}
                  className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
            </div>

            {/* Image + Left/Right Notion Resize Pill Handles */}
            <div className="relative w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={alt}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="my-0 block w-full rounded-xl border border-slate-200 shadow-sm dark:border-slate-700"
              />

              <button
                type="button"
                aria-label="Kéo thay đổi chiều rộng bên trái"
                onPointerDown={(e) => startResize("left", e)}
                className="absolute left-1.5 top-1/2 h-10 w-2 -translate-y-1/2 cursor-ew-resize rounded-full border border-white/80 bg-slate-900/65 opacity-0 shadow transition-opacity group-hover/img:opacity-100"
              />
              <button
                type="button"
                aria-label="Kéo thay đổi chiều rộng bên phải"
                onPointerDown={(e) => startResize("right", e)}
                className="absolute right-1.5 top-1/2 h-10 w-2 -translate-y-1/2 cursor-ew-resize rounded-full border border-white/80 bg-slate-900/65 opacity-0 shadow transition-opacity group-hover/img:opacity-100"
              />

              {draggingPct !== null && (
                <span className="absolute bottom-2 right-2 rounded-md bg-slate-900/85 px-2 py-0.5 font-mono text-[11px] font-semibold text-white shadow">
                  {draggingPct}%
                </span>
              )}
            </div>

            {/* Inline Editable Caption */}
            {editingCaption ? (
              <input
                autoFocus
                value={captionDraft}
                onChange={(e) => setCaptionDraft(e.target.value)}
                onBlur={saveCaption}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    saveCaption();
                  } else if (e.key === "Escape") {
                    setCaptionDraft(alt);
                    setEditingCaption(false);
                  }
                }}
                placeholder="Nhập chú thích ảnh..."
                className="mt-1.5 w-full rounded-lg border border-surgical-400 bg-white px-2.5 py-1 text-center text-[11px] text-slate-700 focus:outline-none dark:bg-slate-800 dark:text-slate-200"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingCaption(true)}
                className={cn(
                  "mt-1 text-center text-[11px] italic transition hover:text-surgical-600",
                  alt
                    ? "text-slate-500 dark:text-slate-400"
                    : "text-slate-400/80 opacity-0 group-hover/img:opacity-100"
                )}
              >
                {alt || "Thêm chú thích ảnh..."}
              </button>
            )}
          </div>
        </div>
      )}

      {cropOpen && (
        <ImageCropModal
          src={src}
          onCancel={() => setCropOpen(false)}
          onConfirm={async (croppedFile) => {
            const url = await resolveNoteImageUpload(croppedFile);
            if (url) {
              updateAttributes({
                src: url,
                dataNotionAttachment: null,
                dataFilename: croppedFile.name,
              });
              setImgError(false);
            }
            setCropOpen(false);
          }}
        />
      )}
    </NodeViewWrapper>
  );
}

export const NotionImageExtension = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: {
        default: "center",
        parseHTML: (el) => el.getAttribute("data-align") || "center",
        renderHTML: (attrs) => ({ "data-align": attrs.align || "center" }),
      },
      width: {
        default: null,
        parseHTML: (el) =>
          el.getAttribute("data-width") || el.style?.width || null,
        renderHTML: (attrs) =>
          attrs.width
            ? { "data-width": attrs.width, style: `width: ${attrs.width};` }
            : {},
      },
      dataNotionAttachment: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-notion-attachment"),
        renderHTML: (attrs) =>
          attrs.dataNotionAttachment
            ? { "data-notion-attachment": attrs.dataNotionAttachment }
            : {},
      },
      dataFilename: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-filename"),
        renderHTML: (attrs) =>
          attrs.dataFilename ? { "data-filename": attrs.dataFilename } : {},
      },
      referrerPolicy: {
        default: "no-referrer",
        parseHTML: () => "no-referrer",
        renderHTML: () => ({ referrerpolicy: "no-referrer" }),
      },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(NotionImageNodeView);
  },
});

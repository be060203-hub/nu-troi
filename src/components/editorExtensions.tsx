"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Extension,
  InputRule,
  Mark,
  Node,
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  mergeAttributes,
  type NodeViewProps,
} from "@tiptap/react";
import Image from "@tiptap/extension-image";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import katex from "katex";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlertTriangle,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Crop,
  ExternalLink,
  FileText,
  Highlighter,
  ImageOff,
  Info,
  Lightbulb,
  Link2,
  MessageSquareText,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
  Video,
  X,
  ZoomIn,
} from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { uploadNoteImage } from "@/lib/supabaseSync";
import { Tooltip } from "@/components/Tooltip";
import { HtmlDiagramBlock } from "@/components/HtmlDiagramBlock";
import {
  ImageAnnotationsOverlay,
  ImageLightboxModal,
  parseImageAnnotations,
  type ImageAnnotationTool,
} from "@/components/ImageLightboxModal";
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
/* Text Align Extension & Table Cell Background                               */
/* -------------------------------------------------------------------------- */

export const TextAlignExtension = Extension.create({
  name: "textAlign",

  addGlobalAttributes() {
    return [
      {
        types: ["heading", "paragraph"],
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (element) => element.style.textAlign || null,
            renderHTML: (attributes) => {
              if (!attributes.textAlign || attributes.textAlign === "left") {
                return {};
              }
              return { style: `text-align: ${attributes.textAlign}` };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setTextAlign:
        (alignment: "left" | "center" | "right" | "justify") =>
        ({ commands }: { commands: { updateAttributes: (type: string, attrs: Record<string, unknown>) => boolean } }) => {
          const val = alignment === "left" ? null : alignment;
          const h = commands.updateAttributes("heading", { textAlign: val });
          const p = commands.updateAttributes("paragraph", { textAlign: val });
          return h || p;
        },
    } as Record<string, unknown>;
  },
});

export const BlockEnterBehaviorExtension = Extension.create({
  name: "blockEnterBehavior",
  priority: 1000,

  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element) => {
              const raw = element.getAttribute("data-indent");
              const n = raw ? parseInt(raw, 10) : 0;
              return Number.isFinite(n) && n > 0 ? Math.min(6, n) : 0;
            },
            renderHTML: (attributes) => {
              const level = Number(attributes.indent) || 0;
              if (level <= 0) return {};
              return { "data-indent": String(Math.min(6, level)) };
            },
          },
        },
      },
    ];
  },

  addKeyboardShortcuts() {
    return {
      "Shift-Enter": ({ editor }) => {
        if (editor.isActive("codeBlock")) return false;
        return editor.commands.setHardBreak();
      },
      Backspace: ({ editor }) => {
        const { state } = editor;
        const { selection } = state;
        if (!selection.empty) return false;
        const { $from } = selection;
        if ($from.parentOffset !== 0) return false;

        const TextSel = selection.constructor as unknown as {
          near: (pos: ReturnType<typeof state.tr.doc.resolve>) => typeof selection;
        };

        // Case A: Paragraph with explicit indent > 0 -> step back 1 indent level
        if (
          $from.parent.type.name === "paragraph" &&
          (Number($from.parent.attrs?.indent) || 0) > 0
        ) {
          const curIndent = Number($from.parent.attrs?.indent) || 0;
          const paraPos = $from.before($from.depth);
          const tr = state.tr.setNodeMarkup(paraPos, undefined, {
            ...$from.parent.attrs,
            indent: Math.max(0, curIndent - 1),
          });
          tr.setSelection(
            TextSel.near(tr.doc.resolve(Math.min(paraPos + 1, tr.doc.content.size)))
          );
          editor.view.dispatch(tr.scrollIntoView());
          return true;
        }

        // Inspect enclosing listItem / taskItem (stopping at isolating containers)
        for (let d = $from.depth - 1; d >= 1; d--) {
          const node = $from.node(d);
          const name = node.type.name;
          if (name === "listItem" || name === "taskItem") {
            if (d !== $from.depth - 1) return false;
            const listDepth = d - 1;
            if (listDepth < 1) return false;
            const listNode = $from.node(listDepth);
            const listName = listNode.type.name;
            if (
              listName !== "bulletList" &&
              listName !== "orderedList" &&
              listName !== "taskList"
            ) {
              return false;
            }

            const childIndexInItem = $from.index(d);
            const itemIndex = $from.index(listDepth);
            const listStart = $from.before(listDepth);
            const listEnd = $from.after(listDepth);

            // Case B: First block of a bullet/numbered/task item (empty OR non-empty):
            // Remove ONLY the bullet/number marker while preserving the exact indentation
            // (indent: 1). Never insert into an outer orderedList or disrupt numbering.
            if (childIndexInItem === 0) {
              const beforeItems: typeof node[] = [];
              const afterItems: typeof node[] = [];
              for (let i = 0; i < listNode.childCount; i += 1) {
                if (i < itemIndex) beforeItems.push(listNode.child(i));
                else if (i > itemIndex) afterItems.push(listNode.child(i));
              }
              const replacement: typeof node[] = [];
              let cursorOffset = 1;
              if (beforeItems.length > 0) {
                const beforeList = listNode.type.create(listNode.attrs, beforeItems);
                replacement.push(beforeList);
                cursorOffset += beforeList.nodeSize;
              }
              node.forEach((child, _offset, idx) => {
                if (idx === 0 && child.type.name === "paragraph") {
                  replacement.push(
                    child.type.create(
                      { ...child.attrs, indent: 1 },
                      child.content,
                      child.marks
                    )
                  );
                } else {
                  replacement.push(child);
                }
              });
              if (afterItems.length > 0) {
                const afterAttrs =
                  listName === "orderedList"
                    ? {
                        ...listNode.attrs,
                        start: (Number(listNode.attrs?.start) || 1) + beforeItems.length,
                      }
                    : listNode.attrs;
                const afterList = listNode.type.create(afterAttrs, afterItems);
                replacement.push(afterList);
              }
              const tr = state.tr.replaceWith(listStart, listEnd, replacement);
              tr.setSelection(
                TextSel.near(
                  tr.doc.resolve(Math.min(listStart + cursorOffset, tr.doc.content.size))
                )
              );
              tr.setStoredMarks([]);
              editor.view.dispatch(tr.scrollIntoView());
              return true;
            }

            // Case C: Continuation paragraph inside a listItem with indent === 0:
            // Step out 1 more indentation level (without turning into a bullet/number).
            if ($from.parent.type.name === "paragraph" && childIndexInItem > 0) {
              const curPara = $from.parent;
              const isLastChildOfItem = childIndexInItem === node.childCount - 1;

              if (isLastChildOfItem) {
                const keptChildren: typeof node[] = [];
                for (let i = 0; i < node.childCount - 1; i += 1) {
                  keptChildren.push(node.child(i));
                }
                const updatedItem = node.type.create(node.attrs, keptChildren, node.marks);
                const beforeItems: typeof node[] = [];
                const afterItems: typeof node[] = [];
                for (let i = 0; i < listNode.childCount; i += 1) {
                  if (i < itemIndex) beforeItems.push(listNode.child(i));
                  else if (i === itemIndex) beforeItems.push(updatedItem);
                  else afterItems.push(listNode.child(i));
                }
                const replacement: typeof node[] = [];
                const beforeList = listNode.type.create(listNode.attrs, beforeItems);
                replacement.push(beforeList);
                const liftedPara = curPara.type.create(
                  { ...curPara.attrs, indent: 0 },
                  curPara.content,
                  curPara.marks
                );
                replacement.push(liftedPara);
                if (afterItems.length > 0) {
                  const afterAttrs =
                    listName === "orderedList"
                      ? {
                          ...listNode.attrs,
                          start: (Number(listNode.attrs?.start) || 1) + beforeItems.length,
                        }
                      : listNode.attrs;
                  replacement.push(listNode.type.create(afterAttrs, afterItems));
                }
                const tr = state.tr.replaceWith(listStart, listEnd, replacement);
                const cursorPos = listStart + beforeList.nodeSize + 1;
                tr.setSelection(
                  TextSel.near(tr.doc.resolve(Math.min(cursorPos, tr.doc.content.size)))
                );
                editor.view.dispatch(tr.scrollIntoView());
                return true;
              }

              // If there are following siblings inside this listItem, merge up into
              // the previous sibling inside the same listItem so nothing below jumps.
              const prevChild = node.child(childIndexInItem - 1);
              const curFrom = $from.before($from.depth);
              const curTo = $from.after($from.depth);
              let walkNode: typeof prevChild | null = prevChild;
              let walkPos = curFrom - prevChild.nodeSize;
              while (walkNode && !walkNode.isTextblock && walkNode.childCount > 0) {
                let offset = 1;
                for (let i = 0; i < walkNode.childCount - 1; i += 1) {
                  offset += walkNode.child(i).nodeSize;
                }
                walkPos += offset;
                walkNode = walkNode.lastChild;
              }
              if (walkNode && walkNode.isTextblock) {
                const targetEndPos = walkPos + 1 + walkNode.content.size;
                const tr = state.tr.delete(curFrom, curTo);
                if (curPara.content.size > 0) {
                  tr.insert(targetEndPos, curPara.content);
                }
                tr.setSelection(
                  TextSel.near(
                    tr.doc.resolve(Math.min(targetEndPos, tr.doc.content.size))
                  )
                );
                editor.view.dispatch(tr.scrollIntoView());
                return true;
              }
            }
            return false;
          }
          if (
            name === "tableCell" ||
            name === "tableHeader" ||
            name === "callout" ||
            name === "toggleContent" ||
            name === "blockquote"
          ) {
            break;
          }
        }

        // Case D: Completely outdented plain paragraph (indent === 0) outside lists:
        // Pressing Backspace at offset 0 jumps/merges up into the last line above
        // (and rejoins split lists of the same type cleanly).
        if ($from.parent.type.name === "paragraph" && $from.depth >= 1) {
          const parentDepth = $from.depth - 1;
          const parent = $from.node(parentDepth);
          const indexInParent = $from.index(parentDepth);
          if (indexInParent > 0) {
            const prevSibling = parent.child(indexInParent - 1);
            const nextSibling =
              indexInParent + 1 < parent.childCount
                ? parent.child(indexInParent + 1)
                : null;
            if (
              prevSibling.type.name === "bulletList" ||
              prevSibling.type.name === "orderedList" ||
              prevSibling.type.name === "taskList"
            ) {
              const curFrom = $from.before($from.depth);
              const curTo = $from.after($from.depth);
              const prevPos = curFrom - prevSibling.nodeSize;
              let walkNode: typeof prevSibling | null = prevSibling;
              let walkPos = prevPos;
              while (walkNode && !walkNode.isTextblock && walkNode.childCount > 0) {
                let offset = 1;
                for (let i = 0; i < walkNode.childCount - 1; i += 1) {
                  offset += walkNode.child(i).nodeSize;
                }
                walkPos += offset;
                walkNode = walkNode.lastChild;
              }
              if (walkNode && walkNode.isTextblock) {
                const targetEndPos = walkPos + 1 + walkNode.content.size;
                const curContent = $from.parent.content;
                const tr = state.tr.delete(curFrom, curTo);
                if (curContent.size > 0) {
                  tr.insert(targetEndPos, curContent);
                }
                if (nextSibling && nextSibling.type.name === prevSibling.type.name) {
                  const joinPos = tr.mapping.map(curTo);
                  if (joinPos > 0 && joinPos < tr.doc.content.size) {
                    try {
                      tr.join(joinPos);
                    } catch {
                      // ignore if nodes cannot be joined
                    }
                  }
                }
                tr.setSelection(
                  TextSel.near(
                    tr.doc.resolve(Math.min(targetEndPos, tr.doc.content.size))
                  )
                );
                editor.view.dispatch(tr.scrollIntoView());
                return true;
              }
            }
          }
        }
        return false;
      },
      Enter: ({ editor }) => {
        const { state } = editor;
        const { selection } = state;
        if (!selection.empty) return false;
        const { $from } = selection;
        if ($from.parent.type.name === "codeBlock") return false;
        if ($from.parent.type.name === "toggleSummary") return false;

        // Inside an empty bullet / numbered / task item: pressing Enter continues
        // the same bullet/list item below rather than auto-exiting the list.
        if (
          $from.parent.type.name === "paragraph" &&
          $from.parent.content.size === 0 &&
          $from.depth >= 2
        ) {
          const itemDepth = $from.depth - 1;
          const itemNode = $from.node(itemDepth);
          const itemName = itemNode.type.name;
          if (
            (itemName === "listItem" || itemName === "taskItem") &&
            $from.index(itemDepth) === 0
          ) {
            const afterItemPos = $from.after(itemDepth);
            const newItemType = state.schema.nodes[itemName];
            const paraType = state.schema.nodes.paragraph;
            if (newItemType && paraType) {
              const newItem = newItemType.create(
                itemName === "taskItem" ? { checked: false } : null,
                [paraType.create()]
              );
              const tr = state.tr.insert(afterItemPos, newItem);
              const TextSel = selection.constructor as unknown as {
                near: (pos: ReturnType<typeof tr.doc.resolve>) => typeof selection;
              };
              const nextSelPos = Math.min(afterItemPos + 2, tr.doc.content.size);
              tr.setSelection(TextSel.near(tr.doc.resolve(nextSelPos)));
              tr.setStoredMarks([]);
              editor.view.dispatch(tr.scrollIntoView());
              return true;
            }
          }
        }

        // Exit callout or blockquote to a brand-new clean paragraph when pressing Enter
        // at the end of its last block (Shift+Enter stays inside the same block).
        for (let d = $from.depth - 1; d >= 1; d--) {
          const ancestor = $from.node(d);
          if (
            ancestor.type.name === "callout" ||
            ancestor.type.name === "blockquote"
          ) {
            if (d !== $from.depth - 1) return false;
            const childIndex = $from.index(d);
            const isLastChild = childIndex === ancestor.childCount - 1;
            const atEndOfBlock = $from.parentOffset === $from.parent.content.size;
            const isEmptyPara =
              $from.parent.type.name === "paragraph" &&
              $from.parent.content.size === 0;

            if (isLastChild && (isEmptyPara || atEndOfBlock)) {
              const afterContainer = $from.after(d);
              const tr = state.tr;
              if (isEmptyPara && ancestor.childCount > 1) {
                tr.delete($from.before($from.depth), $from.after($from.depth));
              }
              const mappedAfter = tr.mapping.map(afterContainer);
              const pNode = state.schema.nodes.paragraph.create();
              tr.insert(mappedAfter, pNode);
              const TextSel = selection.constructor as unknown as {
                near: (pos: ReturnType<typeof tr.doc.resolve>) => typeof selection;
              };
              const nextSelPos = Math.min(mappedAfter + 1, tr.doc.content.size);
              tr.setSelection(TextSel.near(tr.doc.resolve(nextSelPos)));
              tr.setStoredMarks([]);
              editor.view.dispatch(tr.scrollIntoView());
              return true;
            }
            return false;
          }
        }
        return false;
      },
    };
  },
});

/* -------------------------------------------------------------------------- */
/* Medical & Math Auto-Replace Symbols Extension (>= -> ≥, -> -> →, etc.)     */
/* -------------------------------------------------------------------------- */

const MEDICAL_SYMBOL_RULES: Array<[RegExp, string]> = [
  [/<->$/, "↔"],
  [/<=>$/, "⇔"],
  [/->$/, "→"],
  [/<-$/, "←"],
  [/=>$/, "⇒"],
  [/>=$/, "≥"],
  [/<=$/, "≤"],
  [/!=$/, "≠"],
  [/~=$/, "≈"],
  [/\+-$/, "±"],
  [/\.\.\.$/, "…"],
  [/oC $/, "°C "],
  [/\\up $/, "↑ "],
  [/\\down $/, "↓ "],
  [/\\alpha $/, "α "],
  [/\\beta $/, "β "],
  [/\\gamma $/, "γ "],
  [/\\delta $/, "Δ "],
  [/\\mu $/, "μ "],
];

export const MedicalSymbolsExtension = Extension.create({
  name: "medicalSymbols",

  addInputRules() {
    return MEDICAL_SYMBOL_RULES.map(
      ([find, replacement]) =>
        new InputRule({
          find,
          handler: ({ state, range }) => {
            state.tr.insertText(replacement, range.from, range.to);
          },
        })
    );
  },
});

export const CustomTableCell = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      backgroundColor: {
        default: null,
        parseHTML: (el) =>
          el.getAttribute("data-bg") || el.style?.backgroundColor || null,
        renderHTML: (attrs) =>
          attrs.backgroundColor
            ? {
                "data-bg": attrs.backgroundColor,
                style: `background-color: ${attrs.backgroundColor}`,
              }
            : {},
      },
    };
  },
});

export const CustomTableHeader = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      backgroundColor: {
        default: null,
        parseHTML: (el) =>
          el.getAttribute("data-bg") || el.style?.backgroundColor || null,
        renderHTML: (attrs) =>
          attrs.backgroundColor
            ? {
                "data-bg": attrs.backgroundColor,
                style: `background-color: ${attrs.backgroundColor}`,
              }
            : {},
      },
    };
  },
});

/* -------------------------------------------------------------------------- */
/* Callout & Columns                                                          */
/* -------------------------------------------------------------------------- */

const CALLOUT_TYPES: Array<{
  type: "info" | "tip" | "warning" | "danger";
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
}> = [
  { type: "info", label: "Ghi chú (Info)", icon: Info, iconClass: "text-sky-600 dark:text-sky-400" },
  { type: "tip", label: "Mẹo nhớ (Tip)", icon: Lightbulb, iconClass: "text-emerald-600 dark:text-emerald-400" },
  { type: "warning", label: "Lưu ý (Warning)", icon: AlertTriangle, iconClass: "text-amber-600 dark:text-amber-400" },
  { type: "danger", label: "Bẫy đề (Danger)", icon: ShieldAlert, iconClass: "text-rose-600 dark:text-rose-400" },
];

const CALLOUT_EMOJIS = ["", "💡", "📌", "⚠️", "🚨", "🩺", "💊", "📖", "✅", "❌"];

function CalloutNodeView({
  node,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const kind = (String(node.attrs.type || "info") as
    | "info"
    | "tip"
    | "warning"
    | "danger");
  const emoji = String(node.attrs.emoji || "");
  const [menuOpen, setMenuOpen] = useState(false);

  const meta =
    CALLOUT_TYPES.find((c) => c.type === kind) || CALLOUT_TYPES[0];
  const Icon = meta.icon;

  return (
    <NodeViewWrapper
      data-callout={kind}
      data-callout-emoji={emoji || undefined}
      className="relative flex items-start gap-2.5"
    >
      <div className="relative shrink-0 pt-0.5" contentEditable={false}>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          title="Bấm để đổi loại hoặc biểu tượng Callout"
          className="flex h-6 w-6 items-center justify-center rounded-md transition hover:bg-black/5 dark:hover:bg-white/10"
        >
          {emoji ? (
            <span className="text-base leading-none">{emoji}</span>
          ) : (
            <Icon className={cn("h-4 w-4", meta.iconClass)} />
          )}
        </button>

        {menuOpen && (
          <div className="absolute left-0 top-full z-50 mt-1 w-52 rounded-xl border border-slate-200 bg-white p-2 text-xs shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <p className="px-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Loại hộp Callout
            </p>
            <div className="space-y-0.5">
              {CALLOUT_TYPES.map((opt) => {
                const OptIcon = opt.icon;
                return (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() => {
                      updateAttributes({ type: opt.type });
                      setMenuOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-[11px] font-medium transition",
                      kind === opt.type
                        ? "bg-surgical-50 text-surgical-700 dark:bg-surgical-950/60 dark:text-sky-300"
                        : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    )}
                  >
                    <OptIcon className={cn("h-3.5 w-3.5", opt.iconClass)} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />
            <p className="px-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Biểu tượng
            </p>
            <div className="flex flex-wrap gap-1 px-1">
              {CALLOUT_EMOJIS.map((em) => (
                <button
                  key={em || "default"}
                  type="button"
                  onClick={() => {
                    updateAttributes({ emoji: em || null });
                    setMenuOpen(false);
                  }}
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-md border text-xs transition hover:scale-105",
                    emoji === em
                      ? "border-surgical-500 bg-surgical-50 dark:bg-surgical-950/50"
                      : "border-slate-200 dark:border-slate-700"
                  )}
                  title={em ? `Chọn ${em}` : "Biểu tượng mặc định"}
                >
                  {em || <Icon className={cn("h-3 w-3", meta.iconClass)} />}
                </button>
              ))}
            </div>
            <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                deleteNode();
              }}
              className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="h-3 w-3" /> Xóa Callout
            </button>
          </div>
        )}
      </div>

      <NodeViewContent className="min-w-0 flex-1 [&>p:first-child]:mt-0 [&>p:last-child]:mb-0" />
    </NodeViewWrapper>
  );
}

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
      emoji: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-callout-emoji") || null,
        renderHTML: (attrs) =>
          attrs.emoji ? { "data-callout-emoji": attrs.emoji } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-callout]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView);
  },

  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { state } = editor;
        const { selection } = state;
        if (!selection.empty) return false;
        const { $from } = selection;
        if ($from.parent.type.name !== "paragraph" || $from.parent.content.size > 0) {
          return false;
        }
        // Find enclosing callout
        for (let d = $from.depth - 1; d >= 1; d--) {
          const ancestor = $from.node(d);
          if (ancestor.type.name === "callout") {
            const isDirectChild = d === $from.depth - 1;
            if (!isDirectChild) return false;
            const childIndex = $from.index(d);
            if (childIndex === ancestor.childCount - 1 && ancestor.childCount > 1) {
              const emptyParaFrom = $from.before($from.depth);
              const emptyParaTo = $from.after($from.depth);
              const afterCallout = $from.after(d);
              const tr = state.tr.delete(emptyParaFrom, emptyParaTo);
              const mappedAfter = tr.mapping.map(afterCallout);
              const pNode = state.schema.nodes.paragraph.create();
              tr.insert(mappedAfter, pNode);
              const nextSelPos = Math.min(mappedAfter + 1, tr.doc.content.size);
              const TextSel = selection.constructor as unknown as {
                near: (pos: ReturnType<typeof tr.doc.resolve>) => typeof selection;
              };
              tr.setSelection(TextSel.near(tr.doc.resolve(nextSelPos)));
              editor.view.dispatch(tr.scrollIntoView());
              return true;
            }
            return false;
          }
        }
        return false;
      },
      Backspace: ({ editor }) => {
        const { state } = editor;
        const { selection } = state;
        if (!selection.empty) return false;
        const { $from } = selection;
        if ($from.parentOffset !== 0) return false;
        const calloutDepth = $from.depth - 1;
        if (calloutDepth < 1) return false;
        const ancestor = $from.node(calloutDepth);
        if (ancestor.type.name !== "callout") return false;
        if ($from.index(calloutDepth) !== 0) return false;
        // Unwrap callout when pressing Backspace at the very start of its first block
        const calloutPos = $from.before(calloutDepth);
        const calloutEnd = $from.after(calloutDepth);
        const tr = state.tr.replaceWith(calloutPos, calloutEnd, ancestor.content);
        const TextSel = selection.constructor as unknown as {
          near: (pos: ReturnType<typeof tr.doc.resolve>) => typeof selection;
        };
        tr.setSelection(TextSel.near(tr.doc.resolve(Math.min(calloutPos + 1, tr.doc.content.size))));
        editor.view.dispatch(tr.scrollIntoView());
        return true;
      },
    };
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
        if (!toggleNode.attrs.open) {
          const afterTogglePos = $from.after(parentDepth);
          editor
            .chain()
            .focus()
            .insertContentAt(afterTogglePos, { type: "paragraph" })
            .setTextSelection(afterTogglePos + 1)
            .run();
          return true;
        }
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

  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { state } = editor;
        const { selection } = state;
        if (!selection.empty) return false;
        const { $from } = selection;
        if ($from.parent.type.name !== "paragraph" || $from.parent.content.size > 0) {
          return false;
        }
        const contentDepth = $from.depth - 1;
        if (contentDepth < 2) return false;
        const toggleContent = $from.node(contentDepth);
        const toggleBlock = $from.node(contentDepth - 1);
        if (
          toggleContent.type.name !== "toggleContent" ||
          toggleBlock.type.name !== "toggleBlock"
        ) {
          return false;
        }
        const childIndex = $from.index(contentDepth);
        if (childIndex === toggleContent.childCount - 1 && toggleContent.childCount > 1) {
          const emptyParaFrom = $from.before($from.depth);
          const emptyParaTo = $from.after($from.depth);
          const afterToggle = $from.after(contentDepth - 1);
          const tr = state.tr.delete(emptyParaFrom, emptyParaTo);
          const mappedAfter = tr.mapping.map(afterToggle);
          const pNode = state.schema.nodes.paragraph.create();
          tr.insert(mappedAfter, pNode);
          const TextSel = selection.constructor as unknown as {
            near: (pos: ReturnType<typeof tr.doc.resolve>) => typeof selection;
          };
          tr.setSelection(TextSel.near(tr.doc.resolve(Math.min(mappedAfter + 1, tr.doc.content.size))));
          editor.view.dispatch(tr.scrollIntoView());
          return true;
        }
        return false;
      },
    };
  },
});

function ToggleBlockNodeView({ node, updateAttributes }: NodeViewProps) {
  const isOpen = Boolean(node.attrs.open);
  const headingLevel = node.attrs.headingLevel
    ? Number(node.attrs.headingLevel)
    : null;

  return (
    <NodeViewWrapper
      className={cn(
        "notion-toggle-editor group/toggle relative my-2.5 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 py-2 dark:border-slate-700/80 dark:bg-slate-900/50",
        headingLevel === 2 && "notion-toggle-h2",
        headingLevel === 3 && "notion-toggle-h3"
      )}
      data-open={isOpen ? "true" : "false"}
      data-heading-level={headingLevel ? String(headingLevel) : undefined}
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
      headingLevel: {
        default: null,
        parseHTML: (el) => {
          const v = el.getAttribute("data-heading-level");
          return v === "2" || v === "3" ? Number(v) : null;
        },
        renderHTML: (attrs) =>
          attrs.headingLevel
            ? { "data-heading-level": String(attrs.headingLevel) }
            : {},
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
  const annotations = parseImageAnnotations(
    node.attrs.annotations ? String(node.attrs.annotations) : null
  );

  const isAttachment =
    Boolean(node.attrs.dataNotionAttachment) ||
    src.startsWith("attachment:") ||
    src.startsWith("notion-file-block://") ||
    src.startsWith("blob:");

  const [imgError, setImgError] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [lightboxTool, setLightboxTool] = useState<ImageAnnotationTool | null>(null);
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

              <Tooltip label="Xem rõ hơn & Zoom">
                <button
                  type="button"
                  onClick={() => setLightboxTool("view")}
                  className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
              <Tooltip label="Highlight vùng & Ghi chú trên ảnh">
                <button
                  type="button"
                  onClick={() => setLightboxTool("highlight")}
                  className={cn(
                    "rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800",
                    annotations.length > 0 && "text-amber-600 dark:text-amber-400"
                  )}
                >
                  <Highlighter className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
              <Tooltip label={alt ? "Sửa chú thích ảnh" : "Thêm chú thích ảnh"}>
                <button
                  type="button"
                  onClick={() => setEditingCaption(true)}
                  className={cn(
                    "rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800",
                    alt && "text-sky-600 dark:text-sky-400"
                  )}
                >
                  <MessageSquareText className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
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
                draggable={false}
                referrerPolicy="no-referrer"
                title="Bấm vào ảnh để xem rõ hơn, zoom & ghi chú"
                onClick={() => setLightboxTool("view")}
                onError={() => setImgError(true)}
                className="my-0 block w-full cursor-zoom-in rounded-xl border border-slate-200 shadow-sm dark:border-slate-700"
              />
              <ImageAnnotationsOverlay annotations={annotations} />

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

            {/* Inline Editable Caption (only shown when editing or caption exists) */}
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
            ) : alt.trim() ? (
              <button
                type="button"
                onClick={() => setEditingCaption(true)}
                title="Bấm để sửa chú thích"
                className="mt-1 text-center text-[11px] italic text-slate-500 transition hover:text-surgical-600 dark:text-slate-400"
              >
                {alt}
              </button>
            ) : null}
          </div>
        </div>
      )}

      {lightboxTool !== null && (
        <ImageLightboxModal
          src={src}
          alt={alt}
          align={align}
          width={widthAttr}
          annotations={annotations}
          initialTool={lightboxTool}
          editable={true}
          onUpdateAlign={(nextAlign) => updateAttributes({ align: nextAlign })}
          onUpdateWidth={(nextWidth) => updateAttributes({ width: nextWidth })}
          onUpdateAlt={(nextAlt) => updateAttributes({ alt: nextAlt })}
          onUpdateAnnotations={(nextAnns) =>
            updateAttributes({
              annotations: nextAnns.length > 0 ? JSON.stringify(nextAnns) : null,
            })
          }
          onClose={() => setLightboxTool(null)}
        />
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
      annotations: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-annotations") || null,
        renderHTML: (attrs) =>
          attrs.annotations
            ? { "data-annotations": String(attrs.annotations) }
            : {},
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

/* -------------------------------------------------------------------------- */
/* Web Bookmark & Embed Block (PDF / Google Drive / YouTube)                  */
/* -------------------------------------------------------------------------- */

export type EmbedKind = "bookmark" | "pdf" | "drive" | "youtube";

export function detectEmbedInfo(
  rawUrl: string,
  preferredKind?: EmbedKind
): { kind: EmbedKind; embedUrl: string; domain: string } {
  const trimmed = rawUrl.trim();
  const normalized = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let domain = normalized;
  try {
    domain = new URL(normalized).hostname.replace(/^www\./, "");
  } catch {
    // keep raw
  }

  // YouTube
  const ytMatch = normalized.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/i
  );
  if (ytMatch && preferredKind !== "bookmark") {
    return {
      kind: "youtube",
      embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}`,
      domain,
    };
  }

  // Google Drive file
  const driveMatch = normalized.match(
    /drive\.google\.com\/file\/d\/([^/?#]+)/i
  );
  if (driveMatch && preferredKind !== "bookmark") {
    return {
      kind: "drive",
      embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview`,
      domain,
    };
  }

  // PDF URL
  if (/\.pdf(?:[?#]|$)/i.test(normalized) && preferredKind !== "bookmark") {
    return { kind: "pdf", embedUrl: normalized, domain };
  }

  return {
    kind: preferredKind === "bookmark" ? "bookmark" : preferredKind || "bookmark",
    embedUrl: normalized,
    domain,
  };
}

function EmbedBlockNodeView({
  node,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const url = String(node.attrs.url || "");
  const kind = (String(node.attrs.kind || "bookmark") as EmbedKind);
  const title = String(node.attrs.title || "");
  const description = String(node.attrs.description || "");

  const [editing, setEditing] = useState(!url);
  const [urlDraft, setUrlDraft] = useState(url);
  const [titleDraft, setTitleDraft] = useState(title);
  const [descDraft, setDescDraft] = useState(description);
  const [modeDraft, setModeDraft] = useState<"auto" | "bookmark">(
    kind === "bookmark" && url ? "bookmark" : "auto"
  );

  useEffect(() => {
    if (!url) setEditing(true);
  }, [url]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = urlDraft.trim();
    if (!raw) return;
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const detected = detectEmbedInfo(
      normalized,
      modeDraft === "bookmark" ? "bookmark" : undefined
    );
    updateAttributes({
      url: normalized,
      kind: detected.kind,
      title: titleDraft.trim() || detected.domain,
      description: descDraft.trim(),
    });
    setEditing(false);
  };

  if (editing || !url) {
    return (
      <NodeViewWrapper className="my-2.5">
        <form
          contentEditable={false}
          onSubmit={handleSave}
          className="rounded-xl border border-slate-200 bg-slate-50/90 p-3 text-xs shadow-sm dark:border-slate-700 dark:bg-slate-900/90"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
              <Bookmark className="h-3.5 w-3.5 text-surgical-600" />
              {kind === "bookmark"
                ? "Chèn Web Bookmark"
                : "Nhúng PDF / Google Drive / YouTube"}
            </span>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[10px] dark:border-slate-700 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => setModeDraft("auto")}
                className={cn(
                  "rounded-md px-2 py-0.5 font-semibold",
                  modeDraft === "auto"
                    ? "bg-surgical-600 text-white"
                    : "text-slate-500"
                )}
              >
                Nhúng trực tiếp
              </button>
              <button
                type="button"
                onClick={() => setModeDraft("bookmark")}
                className={cn(
                  "rounded-md px-2 py-0.5 font-semibold",
                  modeDraft === "bookmark"
                    ? "bg-surgical-600 text-white"
                    : "text-slate-500"
                )}
              >
                Thẻ Bookmark
              </button>
            </div>
          </div>
          <div className="space-y-1.5">
            <input
              type="text"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="Dán link web, PubMed, Google Drive, PDF hoặc YouTube..."
              autoFocus
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                placeholder="Tiêu đề hiển thị (tùy chọn)..."
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                type="text"
                value={descDraft}
                onChange={(e) => setDescDraft(e.target.value)}
                placeholder="Ghi chú ngắn (tùy chọn)..."
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="mt-2 flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => deleteNode()}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="h-3 w-3" /> Xóa
            </button>
            {url && (
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
              >
                Hủy
              </button>
            )}
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-surgical-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-surgical-700"
            >
              <Check className="h-3 w-3" /> Áp dụng
            </button>
          </div>
        </form>
      </NodeViewWrapper>
    );
  }

  const info = detectEmbedInfo(url, kind);
  const isIframe =
    info.kind === "youtube" || info.kind === "drive" || info.kind === "pdf";

  return (
    <NodeViewWrapper className="my-2.5">
      <div
        contentEditable={false}
        className="group/embed overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/50">
          <div className="flex min-w-0 items-center gap-2">
            {info.kind === "youtube" ? (
              <Video className="h-4 w-4 shrink-0 text-rose-500" />
            ) : info.kind === "drive" || info.kind === "pdf" ? (
              <FileText className="h-4 w-4 shrink-0 text-surgical-600" />
            ) : (
              <Link2 className="h-4 w-4 shrink-0 text-surgical-600" />
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                {title || info.domain}
              </p>
              {description && (
                <p className="truncate text-[11px] text-slate-500">
                  {description}
                </p>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              Mở <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={() => {
                setUrlDraft(url);
                setTitleDraft(title);
                setDescDraft(description);
                setEditing(true);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              Sửa
            </button>
            <button
              type="button"
              onClick={() => deleteNode()}
              className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              title="Xóa khối"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {isIframe ? (
          <iframe
            src={info.embedUrl}
            title={title || "Embedded content"}
            className="h-[340px] w-full border-0 bg-slate-100 dark:bg-slate-950"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 px-3 py-2 text-[11px] text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800/50"
          >
            <span className="truncate font-mono">{url}</span>
            <span className="shrink-0 font-semibold text-surgical-600 dark:text-sky-400">
              {info.domain}
            </span>
          </a>
        )}
      </div>
    </NodeViewWrapper>
  );
}

export const EmbedBlockExtension = Node.create({
  name: "embedBlock",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      kind: {
        default: "bookmark",
        parseHTML: (el) => el.getAttribute("data-embed-kind") || "bookmark",
        renderHTML: (attrs) => ({ "data-embed-kind": attrs.kind || "bookmark" }),
      },
      url: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-embed-url") || "",
        renderHTML: (attrs) => ({ "data-embed-url": attrs.url || "" }),
      },
      title: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-embed-title") || "",
        renderHTML: (attrs) =>
          attrs.title ? { "data-embed-title": attrs.title } : {},
      },
      description: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-embed-desc") || "",
        renderHTML: (attrs) =>
          attrs.description ? { "data-embed-desc": attrs.description } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-embed-block]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-embed-block": "true" }),
      HTMLAttributes["data-embed-title"] || HTMLAttributes["data-embed-url"] || "",
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(EmbedBlockNodeView);
  },
});

/* -------------------------------------------------------------------------- */
/* Interactive HTML Diagram Block (Upload .html + Direct Visual No-Code Edit) */
/* -------------------------------------------------------------------------- */

function HtmlDiagramNodeView({
  node,
  updateAttributes,
  deleteNode,
  selected,
}: NodeViewProps) {
  return (
    <NodeViewWrapper>
      <HtmlDiagramBlock
        title={String(node.attrs.title || "Sơ đồ HTML")}
        height={Number(node.attrs.height) || 540}
        encodedHtml={String(node.attrs.encodedHtml || "")}
        selected={selected}
        onUpdate={(attrs) => updateAttributes(attrs)}
        onDelete={() => deleteNode()}
      />
    </NodeViewWrapper>
  );
}

export const HtmlDiagramExtension = Node.create({
  name: "htmlDiagram",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      title: {
        default: "Sơ đồ HTML",
        parseHTML: (el) => el.getAttribute("data-diagram-title") || "Sơ đồ HTML",
        renderHTML: (attrs) => ({
          "data-diagram-title": attrs.title || "Sơ đồ HTML",
        }),
      },
      height: {
        default: 540,
        parseHTML: (el) => Number(el.getAttribute("data-diagram-height")) || 540,
        renderHTML: (attrs) => ({
          "data-diagram-height": String(attrs.height || 540),
        }),
      },
      encodedHtml: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-diagram-html") || "",
        renderHTML: (attrs) => ({
          "data-diagram-html": attrs.encodedHtml || "",
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-html-diagram]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-html-diagram": "true" }),
      HTMLAttributes["data-diagram-title"] || "Sơ đồ HTML",
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(HtmlDiagramNodeView);
  },
});

/* -------------------------------------------------------------------------- */
/* Inline Comment Mark Extension (persisted cleanly inside contentHtml)       */
/* -------------------------------------------------------------------------- */

export interface CommentEntry {
  id: string;
  authorId: string;
  authorName: string;
  authorColor: string;
  text: string;
  createdAt: string;
}

export function parseCommentEntries(raw: string | null | undefined): CommentEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is CommentEntry =>
          Boolean(
            item &&
              typeof item === "object" &&
              typeof (item as CommentEntry).text === "string"
          )
      );
    }
  } catch {
    // ignore malformed json
  }
  return [];
}

export const CommentMarkExtension = Mark.create({
  name: "comment",
  inclusive: false,
  excludes: "",

  addAttributes() {
    return {
      commentId: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-comment-id") || null,
        renderHTML: (attrs) =>
          attrs.commentId ? { "data-comment-id": String(attrs.commentId) } : {},
      },
      comments: {
        default: "[]",
        parseHTML: (el) => el.getAttribute("data-comments") || "[]",
        renderHTML: (attrs) =>
          attrs.comments ? { "data-comments": String(attrs.comments) } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-comment-id]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, { class: "notion-comment-mark" }),
      0,
    ];
  },
});


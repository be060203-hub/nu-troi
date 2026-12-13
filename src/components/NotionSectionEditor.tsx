"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextStyle from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import Link from "@tiptap/extension-link";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import Placeholder from "@tiptap/extension-placeholder";
import katex from "katex";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bold,
  Bookmark,
  FileCode2,
  CheckSquare,
  ChevronDown,
  Code,
  Columns2,
  Columns3,
  Copy,
  CornerDownRight,
  GripVertical,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListCollapse,
  ListOrdered,
  Loader2,
  Palette,
  Plus,
  Redo2,
  Replace,
  Search,
  Sigma,
  Strikethrough,
  Table2,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
  Unlink,
  Upload,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getSupabaseClient } from "@/lib/supabase";
import {
  HIGHLIGHT_PALETTE,
  markdownToHtml,
  mirrorAndUploadImagesInHtml,
  sanitizePastedHtml,
} from "@/lib/noteImporter";
import {
  CalloutExtension,
  ColumnGroupExtension,
  ColumnItemExtension,
  CustomTableCell,
  CustomTableHeader,
  EmbedBlockExtension,
  MathBlockExtension,
  MathInlineExtension,
  NotionImageExtension,
  TextAlignExtension,
  ToggleBlockExtension,
  ToggleContentExtension,
  ToggleSummaryExtension,
  resolveNoteImageUpload,
  HtmlDiagramExtension,
} from "@/components/editorExtensions";
import {
  SlashCommandMenu,
  filterSlashCommands,
  type SlashCommandHelpers,
  type SlashCommandItem,
} from "@/components/SlashCommandMenu";
import { Tooltip } from "@/components/Tooltip";
import { RICH_NOTE_PROSE_CLASS } from "@/lib/noteStyles";

export { RICH_NOTE_PROSE_CLASS };

const CLINICAL_TEXT_COLORS = [
  { label: "Mặc định", value: "" },
  { label: "Đỏ lâm sàng", value: "#DC2626" },
  { label: "Xanh dương", value: "#2563EB" },
  { label: "Xanh lá", value: "#16A34A" },
  { label: "Xanh ngọc", value: "#0D9488" },
  { label: "Tím", value: "#7C3AED" },
  { label: "Cam", value: "#D97706" },
  { label: "Hồng", value: "#DB2777" },
  { label: "Xám", value: "#64748B" },
];

const QUICK_MATH_SNIPPETS = [
  { label: "≥", tex: "\\ge " },
  { label: "≤", tex: "\\le " },
  { label: "→", tex: "\\rightarrow " },
  { label: "±", tex: "\\pm " },
  { label: "Phân số", tex: "\\frac{a}{b}" },
  { label: "eGFR", tex: "\\text{mL/phút/1,73 m}^2" },
];

const TABLE_CELL_BG_COLORS = [
  { label: "Mặc định", value: "" },
  { label: "Xám nhạt", value: "#f1f5f9" },
  { label: "Xanh dương nhạt", value: "#eff6ff" },
  { label: "Xanh lá nhạt", value: "#f0fdf4" },
  { label: "Vàng nhạt", value: "#fefce8" },
  { label: "Hồng nhạt", value: "#fff1f2" },
];

type DropTarget =
  | {
      mode: "reorder";
      insertIndex: number;
      lineTop: number;
    }
  | {
      mode: "into";
      targetIndex: number;
      containerKind: "toggle" | "callout";
      rect: { top: number; left: number; width: number; height: number };
    }
  | {
      mode: "left" | "right";
      targetIndex: number;
      rect: { top: number; left: number; height: number };
      label: string;
    };

interface NotionSectionEditorProps {
  initialHtml: string;
  onChange: (html: string) => void;
  onSaveShortcut?: () => void;
  placeholder?: string;
}

export function NotionSectionEditor({
  initialHtml,
  onChange,
  onSaveShortcut,
  placeholder = "Gõ / để chèn nhanh khối, hoặc dán từ Notion / Google Docs / ảnh...",
}: NotionSectionEditorProps) {
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [highlightMenuOpen, setHighlightMenuOpen] = useState(false);
  const [calloutMenuOpen, setCalloutMenuOpen] = useState(false);
  const [imageMenuOpen, setImageMenuOpen] = useState(false);
  const [mathMenuOpen, setMathMenuOpen] = useState(false);
  const [linkMenuOpen, setLinkMenuOpen] = useState(false);
  const [cellBgMenuOpen, setCellBgMenuOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState("");
  const [mathMode, setMathMode] = useState<"inline" | "block">("inline");
  const [mathLatexInput, setMathLatexInput] = useState("");
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [uploadingImg, setUploadingImg] = useState(false);
  const [mirroringNotice, setMirroringNotice] = useState<string | null>(null);
  const [attachmentNotice, setAttachmentNotice] = useState<string | null>(null);

  // Slash Command Menu state
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashQuery, setSlashQuery] = useState("");
  const [slashPos, setSlashPos] = useState<{
    top: number;
    left: number;
    caretTop?: number;
  }>({ top: 120, left: 40 });
  const [slashSelectedIndex, setSlashSelectedIndex] = useState(0);
  const slashRangeRef = useRef<{ from: number; to: number } | null>(null);
  const slashOpenRef = useRef(false);
  slashOpenRef.current = slashOpen;

  // Floating Selection Toolbar state
  const [bubbleOpen, setBubbleOpen] = useState(false);
  const [bubblePos, setBubblePos] = useState({ top: 0, left: 0 });
  const [bubbleTurnOpen, setBubbleTurnOpen] = useState(false);
  const [bubbleColorOpen, setBubbleColorOpen] = useState(false);
  const [bubbleHighlightOpen, setBubbleHighlightOpen] = useState(false);
  const [bubbleLinkOpen, setBubbleLinkOpen] = useState(false);
  const [bubbleLinkUrl, setBubbleLinkUrl] = useState("");

  // Block Action Handle (+ and ⋮⋮) & Drag-Drop state
  const [blockHandle, setBlockHandle] = useState<{
    top: number;
    blockPos: number;
    blockIndex: number;
  } | null>(null);
  const [blockMenuOpen, setBlockMenuOpen] = useState(false);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const [draggingBlockIdx, setDraggingBlockIdx] = useState<number | null>(null);
  const dragBlockRef = useRef<{ blockIndex: number; blockPos: number } | null>(
    null
  );
  const dropTargetRef = useRef<DropTarget | null>(null);

  // Find & Replace state (Ctrl+F / Ctrl+H)
  const [findOpen, setFindOpen] = useState(false);
  const [showReplace, setShowReplace] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [replaceQuery, setReplaceQuery] = useState("");
  const [findCaseSensitive, setFindCaseSensitive] = useState(false);
  const [findMatchIdx, setFindMatchIdx] = useState(0);
  const [findMatches, setFindMatches] = useState<
    Array<{ from: number; to: number }>
  >([]);
  const findInputRef = useRef<HTMLInputElement | null>(null);

  const onSaveShortcutRef = useRef(onSaveShortcut);
  onSaveShortcutRef.current = onSaveShortcut;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const editorContainerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);
  const lastBlockHandleRef = useRef<{
    blockIndex: number;
    blockPos: number;
    top: number;
  } | null>(null);
  const mouseRafRef = useRef<number | null>(null);
  const bubbleOpenRef = useRef(false);
  bubbleOpenRef.current = bubbleOpen;
  const lastBubblePosRef = useRef({ top: 0, left: 0 });
  const lastSlashPosRef = useRef<{ top: number; left: number; caretTop?: number }>({
    top: 120,
    left: 40,
  });

  const closeAllMenus = useCallback(() => {
    setColorMenuOpen(false);
    setHighlightMenuOpen(false);
    setCalloutMenuOpen(false);
    setImageMenuOpen(false);
    setMathMenuOpen(false);
    setLinkMenuOpen(false);
    setCellBgMenuOpen(false);
    setBlockMenuOpen(false);
  }, []);

  const slashHelpers: SlashCommandHelpers = useMemo(
    () => ({
      openImagePicker: () => {
        closeAllMenus();
        setImageMenuOpen(true);
      },
      openMathModal: (mode) => {
        closeAllMenus();
        setMathMode(mode);
        setMathMenuOpen(true);
      },
    }),
    [closeAllMenus]
  );

  const filteredSlashItems = useMemo(
    () => filterSlashCommands(slashQuery),
    [slashQuery]
  );
  const filteredSlashItemsRef = useRef<SlashCommandItem[]>(filteredSlashItems);
  filteredSlashItemsRef.current = filteredSlashItems;
  const slashSelectedIndexRef = useRef(slashSelectedIndex);
  slashSelectedIndexRef.current = slashSelectedIndex;

  const executeSlashItem = useCallback(
    (item: SlashCommandItem) => {
      const ed = editorRef.current;
      if (!ed) return;
      const range = slashRangeRef.current;
      if (range) {
        ed.chain().focus().deleteRange(range).run();
      }
      item.run(ed, slashHelpers);
      setSlashOpen(false);
      setSlashQuery("");
      slashRangeRef.current = null;
    },
    [slashHelpers]
  );

  const updateSlashAndBubble = useCallback(() => {
    const ed = editorRef.current;
    if (!ed) return;
    const { state, view } = ed;
    const { selection } = state;
    const { from, to, empty, $from } = selection;

    // 1. Slash trigger check
    if (empty && $from.parent.isTextblock) {
      const textBefore = $from.parent.textBetween(
        0,
        $from.parentOffset,
        undefined,
        "\ufffc"
      );
      const match = textBefore.match(/(?:^|\s)\/([^\s/]*)$/);
      if (match) {
        const query = match[1] ?? "";
        const slashLen = 1 + query.length;
        slashRangeRef.current = { from: from - slashLen, to: from };
        const coords = view.coordsAtPos(from);
        const nextSlash = {
          top: coords.bottom + 8,
          left: coords.left,
          caretTop: coords.top,
        };
        if (
          Math.abs(nextSlash.top - lastSlashPosRef.current.top) >= 2 ||
          Math.abs(nextSlash.left - lastSlashPosRef.current.left) >= 2
        ) {
          lastSlashPosRef.current = nextSlash;
          setSlashPos(nextSlash);
        }
        setSlashQuery((prev) => {
          if (prev !== query) setSlashSelectedIndex(0);
          return query;
        });
        setSlashOpen(true);
      } else if (slashOpenRef.current) {
        setSlashOpen(false);
        slashRangeRef.current = null;
      }
    } else if (slashOpenRef.current) {
      setSlashOpen(false);
      slashRangeRef.current = null;
    }

    // 2. Floating selection toolbar check
    if (
      !empty &&
      !ed.isActive("image") &&
      !ed.isActive("mathInline") &&
      !ed.isActive("mathBlock")
    ) {
      try {
        const start = view.coordsAtPos(from);
        const end = view.coordsAtPos(to);
        const midX = (start.left + end.left) / 2;
        const topY = Math.min(start.top, end.top);
        const clampedLeft = Math.min(
          window.innerWidth - 370,
          Math.max(12, midX - 180)
        );
        const clampedTop = Math.max(8, topY - 48);
        if (
          Math.abs(clampedTop - lastBubblePosRef.current.top) >= 2 ||
          Math.abs(clampedLeft - lastBubblePosRef.current.left) >= 2
        ) {
          lastBubblePosRef.current = { top: clampedTop, left: clampedLeft };
          setBubblePos({ top: clampedTop, left: clampedLeft });
        }
        if (!bubbleOpenRef.current) setBubbleOpen(true);
      } catch {
        if (bubbleOpenRef.current) setBubbleOpen(false);
      }
    } else if (bubbleOpenRef.current) {
      setBubbleOpen(false);
      setBubbleTurnOpen(false);
      setBubbleColorOpen(false);
      setBubbleHighlightOpen(false);
      setBubbleLinkOpen(false);
    }
  }, []);

  const openFindBar = useCallback((withReplace: boolean) => {
    const ed = editorRef.current;
    if (ed) {
      const { from, to, empty } = ed.state.selection;
      if (!empty && to - from <= 80) {
        const selectedText = ed.state.doc.textBetween(from, to, " ").trim();
        if (selectedText && !selectedText.includes("\n")) {
          setFindQuery(selectedText);
        }
      }
    }
    setFindOpen(true);
    if (withReplace) setShowReplace(true);
    requestAnimationFrame(() => {
      findInputRef.current?.focus();
      findInputRef.current?.select();
    });
  }, []);

  const moveBlockBetween = useCallback(
    (fromIndex: number, toInsertIndex: number) => {
      const ed = editorRef.current;
      if (!ed) return;
      const { doc, tr } = ed.state;
      if (fromIndex < 0 || fromIndex >= doc.childCount) return;
      const clampedTarget = Math.max(0, Math.min(doc.childCount, toInsertIndex));
      if (clampedTarget === fromIndex || clampedTarget === fromIndex + 1) return;

      const posAt = (idx: number) => {
        let pos = 0;
        for (let i = 0; i < idx; i += 1) {
          pos += doc.child(i).nodeSize;
        }
        return pos;
      };

      const node = doc.child(fromIndex);
      const fromPos = posAt(fromIndex);
      const insertPos = posAt(clampedTarget);

      if (clampedTarget > fromIndex) {
        tr.insert(insertPos, node);
        tr.delete(fromPos, fromPos + node.nodeSize);
      } else {
        tr.delete(fromPos, fromPos + node.nodeSize);
        tr.insert(insertPos, node);
      }
      ed.view.dispatch(tr.scrollIntoView());
    },
    []
  );

  const executeDropAction = useCallback(
    (fromIndex: number, target: DropTarget) => {
      const ed = editorRef.current;
      if (!ed) return;
      const { doc, tr, schema } = ed.state;
      if (fromIndex < 0 || fromIndex >= doc.childCount) return;

      if (target.mode === "reorder") {
        moveBlockBetween(fromIndex, target.insertIndex);
        return;
      }

      if (target.targetIndex === fromIndex) return;
      if (target.targetIndex < 0 || target.targetIndex >= doc.childCount) return;

      const posAt = (idx: number) => {
        let pos = 0;
        for (let i = 0; i < idx; i += 1) {
          pos += doc.child(i).nodeSize;
        }
        return pos;
      };

      const movedNode = doc.child(fromIndex);
      const fromPos = posAt(fromIndex);
      const rawTargetPos = posAt(target.targetIndex);

      if (target.mode === "into") {
        tr.delete(fromPos, fromPos + movedNode.nodeSize);
        const mappedTargetPos = tr.mapping.map(rawTargetPos);
        const targetNode = tr.doc.nodeAt(mappedTargetPos);
        if (!targetNode) return;

        if (
          targetNode.type.name === "toggleBlock" &&
          targetNode.childCount >= 2
        ) {
          const summaryNode = targetNode.child(0);
          const contentNode = targetNode.child(1);
          const contentPos = mappedTargetPos + 1 + summaryNode.nodeSize;
          const contentInnerStart = contentPos + 1;
          const contentInnerEnd = contentPos + contentNode.nodeSize - 1;
          const isEmptyPlaceholder =
            contentNode.childCount === 1 &&
            contentNode.child(0).type.name === "paragraph" &&
            contentNode.child(0).content.size === 0;

          if (isEmptyPlaceholder) {
            tr.replaceWith(contentInnerStart, contentInnerEnd, movedNode);
          } else {
            tr.insert(contentInnerEnd, movedNode);
          }
          // Auto-expand toggle so user immediately sees the dropped block inside
          tr.setNodeMarkup(mappedTargetPos, undefined, {
            ...targetNode.attrs,
            open: true,
          });
          ed.view.dispatch(tr.scrollIntoView());
          return;
        }

        if (targetNode.type.name === "callout") {
          const innerStart = mappedTargetPos + 1;
          const innerEnd = mappedTargetPos + targetNode.nodeSize - 1;
          const isEmptyPlaceholder =
            targetNode.childCount === 1 &&
            targetNode.child(0).type.name === "paragraph" &&
            targetNode.child(0).content.size === 0;

          if (isEmptyPlaceholder) {
            tr.replaceWith(innerStart, innerEnd, movedNode);
          } else {
            tr.insert(innerEnd, movedNode);
          }
          ed.view.dispatch(tr.scrollIntoView());
          return;
        }
        return;
      }

      if (target.mode === "left" || target.mode === "right") {
        if (movedNode.type.name === "columnGroup") return;
        const { columnGroup, columnItem } = schema.nodes;
        if (!columnGroup || !columnItem) return;

        tr.delete(fromPos, fromPos + movedNode.nodeSize);
        const mappedTargetPos = tr.mapping.map(rawTargetPos);
        const targetNode = tr.doc.nodeAt(mappedTargetPos);
        if (!targetNode) return;

        if (targetNode.type.name === "columnGroup") {
          if (targetNode.childCount >= 3) return;
          const existingItems = [];
          for (let c = 0; c < targetNode.childCount; c += 1) {
            existingItems.push(targetNode.child(c));
          }
          const newCol = columnItem.create(null, [movedNode]);
          const nextItems =
            target.mode === "left"
              ? [newCol, ...existingItems]
              : [...existingItems, newCol];
          const updatedGroup = columnGroup.create(
            { columns: nextItems.length },
            nextItems
          );
          tr.replaceWith(
            mappedTargetPos,
            mappedTargetPos + targetNode.nodeSize,
            updatedGroup
          );
          ed.view.dispatch(tr.scrollIntoView());
          return;
        }

        const leftNode = target.mode === "left" ? movedNode : targetNode;
        const rightNode = target.mode === "left" ? targetNode : movedNode;
        const groupNode = columnGroup.create({ columns: 2 }, [
          columnItem.create(null, [leftNode]),
          columnItem.create(null, [rightNode]),
        ]);
        tr.replaceWith(
          mappedTargetPos,
          mappedTargetPos + targetNode.nodeSize,
          groupNode
        );
        ed.view.dispatch(tr.scrollIntoView());
      }
    },
    [moveBlockBetween]
  );

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] },
      }),
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { target: "_blank", rel: "noopener noreferrer" },
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      NotionImageExtension.configure({ inline: false, allowBase64: true }),
      Table.configure({ resizable: true }),
      TableRow,
      CustomTableHeader,
      CustomTableCell,
      TextAlignExtension,
      Placeholder.configure({ placeholder }),
      CalloutExtension,
      ColumnItemExtension,
      ColumnGroupExtension,
      ToggleSummaryExtension,
      ToggleContentExtension,
      ToggleBlockExtension,
      MathInlineExtension,
      MathBlockExtension,
      EmbedBlockExtension,
      HtmlDiagramExtension,
    ],
    content: initialHtml || "",
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
      updateSlashAndBubble();
    },
    onSelectionUpdate: () => {
      updateSlashAndBubble();
    },
    editorProps: {
      attributes: {
        class: cn(
          "min-h-[180px] pr-3.5 py-3 focus:outline-none",
          RICH_NOTE_PROSE_CLASS
        ),
      },
      handleKeyDown: (_view, event) => {
        const isMod = event.ctrlKey || event.metaKey;
        const lowerKey = event.key.toLowerCase();

        // Productivity shortcuts (Notion / AppFlowy style)
        if (isMod && !event.altKey && !event.shiftKey && lowerKey === "s") {
          if (onSaveShortcutRef.current) {
            event.preventDefault();
            onSaveShortcutRef.current();
            return true;
          }
        }
        if (isMod && !event.altKey && !event.shiftKey && lowerKey === "f") {
          event.preventDefault();
          openFindBar(false);
          return true;
        }
        if (isMod && !event.altKey && !event.shiftKey && lowerKey === "h") {
          event.preventDefault();
          openFindBar(true);
          return true;
        }
        if (isMod && !event.altKey && !event.shiftKey && lowerKey === "d") {
          const ed = editorRef.current;
          if (ed) {
            const { $from } = ed.state.selection;
            if ($from.depth >= 1) {
              event.preventDefault();
              const blockPos = $from.before(1);
              const node = ed.state.doc.nodeAt(blockPos);
              if (node) {
                ed.chain()
                  .focus()
                  .insertContentAt(blockPos + node.nodeSize, node.toJSON())
                  .run();
              }
              return true;
            }
          }
        }
        if (
          event.altKey &&
          !isMod &&
          (event.key === "ArrowUp" || event.key === "ArrowDown")
        ) {
          const ed = editorRef.current;
          if (ed) {
            const { $from } = ed.state.selection;
            if ($from.depth >= 1) {
              event.preventDefault();
              const idx = $from.index(0);
              const dir = event.key === "ArrowUp" ? "up" : "down";
              moveBlockBetween(idx, dir === "up" ? idx - 1 : idx + 2);
              return true;
            }
          }
        }
        if (
          isMod &&
          event.shiftKey &&
          (event.key === "1" || event.key === "2" || event.key === "3")
        ) {
          const ed = editorRef.current;
          if (ed) {
            event.preventDefault();
            const level = Number(event.key) as 1 | 2 | 3;
            ed.chain().focus().toggleHeading({ level }).run();
            return true;
          }
        }

        if (!slashOpenRef.current) return false;
        const items = filteredSlashItemsRef.current;

        if (event.key === "Escape") {
          event.preventDefault();
          setSlashOpen(false);
          slashRangeRef.current = null;
          return true;
        }
        if (items.length === 0) return false;

        if (event.key === "ArrowDown") {
          event.preventDefault();
          setSlashSelectedIndex((i) => (i + 1) % items.length);
          return true;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          setSlashSelectedIndex((i) => (i - 1 + items.length) % items.length);
          return true;
        }
        if (event.key === "Enter") {
          event.preventDefault();
          const chosen = items[slashSelectedIndexRef.current] || items[0];
          if (chosen) executeSlashItem(chosen);
          return true;
        }
        return false;
      },
      handlePaste: (_view, event) => {
        const html = event.clipboardData?.getData("text/html") || "";
        const plain = event.clipboardData?.getData("text/plain") || "";
        const files = event.clipboardData?.files;
        const ed = editorRef.current;

        // 1. Direct image paste (no HTML wrapper)
        if (files && files.length > 0 && !html.trim()) {
          const imgFiles = Array.from(files).filter((f) =>
            f.type.startsWith("image/")
          );
          if (imgFiles.length > 0) {
            event.preventDefault();
            setUploadingImg(true);
            Promise.all(imgFiles.map((f) => resolveNoteImageUpload(f)))
              .then((urls) => {
                if (!ed) return;
                for (const url of urls) {
                  if (url) ed.chain().focus().setImage({ src: url }).run();
                }
              })
              .finally(() => setUploadingImg(false));
            return true;
          }
        }

        // 2. Rich HTML paste from Notion / Google Docs
        if (html.trim() && ed) {
          event.preventDefault();
          const cleaned = sanitizePastedHtml(html);
          ed.chain().focus().insertContent(cleaned).run();

          if (/<img\b/i.test(cleaned)) {
            setMirroringNotice("Đang đồng bộ ảnh từ Notion lên Cloud...");
            mirrorAndUploadImagesInHtml(cleaned, getSupabaseClient())
              .then((res) => {
                if (res.replacements.length > 0 && editorRef.current) {
                  const repMap = new Map(
                    res.replacements.map((r) => [r.oldSrc, r.newSrc])
                  );
                  const { state, dispatch } = editorRef.current.view;
                  const tr = state.tr;
                  let updated = false;
                  state.doc.descendants((node, pos) => {
                    if (node.type.name === "image") {
                      const nextSrc = repMap.get(String(node.attrs.src || ""));
                      if (nextSrc) {
                        tr.setNodeMarkup(pos, undefined, {
                          ...node.attrs,
                          src: nextSrc,
                          dataNotionAttachment: null,
                        });
                        updated = true;
                      }
                    }
                  });
                  if (updated) dispatch(tr);
                }
                if (res.attachmentCount > 0 || res.failedCount > 0) {
                  setAttachmentNotice(
                    `Có ${res.attachmentCount + res.failedCount} ảnh riêng tư từ Notion chưa copy trực tiếp được — bấm vào khung ảnh bên dưới để Chọn ảnh / Ctrl+V dán ảnh, hoặc dùng Import → Notion Export (.zip).`
                  );
                }
              })
              .finally(() => setMirroringNotice(null));
          }
          return true;
        }

        // 3. Plain text containing LaTeX, <aside>/<callout>, or Markdown
        if (
          plain.trim() &&
          ed &&
          (/(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\(.+?\\\)|(?<!\\)\$[^\s$][^$\n]*?\$|<(?:aside|callout|details)\b|^#{1,4}\s+|^\|.+\||^-\s+\[[ xX]\])/m.test(
            plain
          ))
        ) {
          event.preventDefault();
          const converted = sanitizePastedHtml(markdownToHtml(plain));
          ed.chain().focus().insertContent(converted).run();
          return true;
        }

        return false;
      },
      handleDrop: (_view, event) => {
        if (dragBlockRef.current) {
          event.preventDefault();
          return true;
        }
        const files = event.dataTransfer?.files;
        if (files && files.length > 0) {
          const imgFile = Array.from(files).find((f) =>
            f.type.startsWith("image/")
          );
          if (imgFile) {
            event.preventDefault();
            setUploadingImg(true);
            resolveNoteImageUpload(imgFile)
              .then((url) => {
                if (url && editorRef.current) {
                  editorRef.current.chain().focus().setImage({ src: url }).run();
                }
              })
              .finally(() => setUploadingImg(false));
            return true;
          }
        }
        return false;
      },
    },
  });

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    if (editor.getHTML() !== (initialHtml || "") && !editor.isFocused) {
      editor.commands.setContent(initialHtml || "", false);
    }
  }, [initialHtml, editor]);

  // Keep floating SlashMenu & Selection BubbleMenu aligned on scroll/resize
  useEffect(() => {
    if (!slashOpen && !bubbleOpen) return;
    const handleReposition = () => {
      updateSlashAndBubble();
    };
    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("resize", handleReposition);
    return () => {
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("resize", handleReposition);
    };
  }, [slashOpen, bubbleOpen, updateSlashAndBubble]);

  // Close toolbar dropdowns and block menu when clicking outside
  useEffect(() => {
    const handleDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        toolbarRef.current &&
        !toolbarRef.current.contains(target) &&
        editorContainerRef.current &&
        !editorContainerRef.current.contains(target)
      ) {
        closeAllMenus();
      } else if (
        toolbarRef.current &&
        !toolbarRef.current.contains(target)
      ) {
        setColorMenuOpen(false);
        setHighlightMenuOpen(false);
        setCalloutMenuOpen(false);
        setImageMenuOpen(false);
        setMathMenuOpen(false);
        setLinkMenuOpen(false);
        setCellBgMenuOpen(false);
      }
      if (
        editorContainerRef.current &&
        !editorContainerRef.current.contains(target)
      ) {
        setBlockMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleDocMouseDown);
    return () => document.removeEventListener("mousedown", handleDocMouseDown);
  }, [closeAllMenus]);

  // Track hovered top-level block for AppFlowy `+` & `⋮⋮` gutter handles (RAF-throttled)
  useEffect(() => {
    return () => {
      if (mouseRafRef.current !== null) {
        cancelAnimationFrame(mouseRafRef.current);
      }
    };
  }, []);

  const handleEditorMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!editor || blockMenuOpen) return;
      const mouseY = e.clientY;
      if (mouseRafRef.current !== null) return;

      mouseRafRef.current = requestAnimationFrame(() => {
        mouseRafRef.current = null;
        const container = editorContainerRef.current;
        if (!container) return;
        const prose = container.querySelector(".ProseMirror");
        if (!prose) return;

        const children = Array.from(prose.children) as HTMLElement[];
        const containerRect = container.getBoundingClientRect();

        let matchedIndex = -1;
        let matchedEl: HTMLElement | null = null;
        for (let i = 0; i < children.length; i += 1) {
          const rect = children[i].getBoundingClientRect();
          if (mouseY >= rect.top - 4 && mouseY <= rect.bottom + 4) {
            matchedIndex = i;
            matchedEl = children[i];
            break;
          }
        }

        if (!matchedEl || matchedIndex < 0) return;

        let blockPos = 0;
        const { doc } = editor.state;
        if (matchedIndex < doc.childCount) {
          for (let i = 0; i < matchedIndex; i += 1) {
            blockPos += doc.child(i).nodeSize;
          }
          const rect = matchedEl.getBoundingClientRect();
          const nextTop = Math.round(Math.max(6, rect.top - containerRect.top + 3));
          const prev = lastBlockHandleRef.current;
          if (
            prev &&
            prev.blockIndex === matchedIndex &&
            prev.blockPos === blockPos &&
            Math.abs(prev.top - nextTop) < 2
          ) {
            return;
          }
          const next = {
            top: nextTop,
            blockPos,
            blockIndex: matchedIndex,
          };
          lastBlockHandleRef.current = next;
          setBlockHandle(next);
        }
      });
    },
    [editor, blockMenuOpen]
  );

  // Compute Find & Replace matches inside the current Tiptap document
  const computeMatches = useCallback(
    (query: string, caseSensitive: boolean) => {
      const ed = editorRef.current;
      if (!ed || !query) return [] as Array<{ from: number; to: number }>;
      const needle = caseSensitive ? query : query.toLowerCase();
      const found: Array<{ from: number; to: number }> = [];
      ed.state.doc.descendants((node, pos) => {
        if (!node.isText || !node.text) return;
        const hay = caseSensitive ? node.text : node.text.toLowerCase();
        let idx = 0;
        while (idx <= hay.length - needle.length) {
          const hit = hay.indexOf(needle, idx);
          if (hit === -1) break;
          found.push({ from: pos + hit, to: pos + hit + needle.length });
          idx = hit + Math.max(1, needle.length);
        }
      });
      return found;
    },
    []
  );

  useEffect(() => {
    if (!findOpen || !editor) {
      setFindMatches([]);
      setFindMatchIdx(0);
      return;
    }
    const hits = computeMatches(findQuery, findCaseSensitive);
    setFindMatches(hits);
    setFindMatchIdx((prev) =>
      hits.length === 0 ? 0 : Math.min(prev, hits.length - 1)
    );
  }, [findOpen, findQuery, findCaseSensitive, editor, computeMatches]);

  const jumpToMatch = useCallback(
    (index: number, matchesOverride?: Array<{ from: number; to: number }>) => {
      const ed = editorRef.current;
      const list = matchesOverride ?? findMatches;
      if (!ed || list.length === 0) return;
      const safeIdx = ((index % list.length) + list.length) % list.length;
      const target = list[safeIdx];
      setFindMatchIdx(safeIdx);
      ed.chain()
        .setTextSelection({ from: target.from, to: target.to })
        .scrollIntoView()
        .run();
    },
    [findMatches]
  );

  const handleReplaceOne = useCallback(() => {
    const ed = editorRef.current;
    if (!ed || findMatches.length === 0) return;
    const target = findMatches[findMatchIdx] || findMatches[0];
    if (!target) return;
    const tr = ed.state.tr.insertText(replaceQuery, target.from, target.to);
    ed.view.dispatch(tr);
    requestAnimationFrame(() => {
      const nextHits = computeMatches(findQuery, findCaseSensitive);
      setFindMatches(nextHits);
      if (nextHits.length > 0) {
        const nextIdx = findMatchIdx % nextHits.length;
        setFindMatchIdx(nextIdx);
        const m = nextHits[nextIdx];
        ed.chain().setTextSelection({ from: m.from, to: m.to }).scrollIntoView().run();
      } else {
        setFindMatchIdx(0);
      }
    });
  }, [findMatches, findMatchIdx, replaceQuery, computeMatches, findQuery, findCaseSensitive]);

  const handleReplaceAll = useCallback(() => {
    const ed = editorRef.current;
    if (!ed || !findQuery) return;
    const hits = computeMatches(findQuery, findCaseSensitive);
    if (hits.length === 0) return;
    const tr = ed.state.tr;
    // Replace from end to start so earlier positions remain valid
    for (let i = hits.length - 1; i >= 0; i -= 1) {
      const { from, to } = hits[i];
      tr.insertText(replaceQuery, from, to);
    }
    ed.view.dispatch(tr);
    setFindMatches([]);
    setFindMatchIdx(0);
  }, [findQuery, findCaseSensitive, replaceQuery, computeMatches]);

  // Dim source block visually while dragging
  useEffect(() => {
    const container = editorContainerRef.current;
    if (!container) return;
    const prose = container.querySelector(".ProseMirror");
    if (!prose) return;
    const children = Array.from(prose.children) as HTMLElement[];
    children.forEach((el, idx) => {
      if (draggingBlockIdx === idx) {
        el.style.opacity = "0.38";
        el.style.transition = "opacity 120ms ease";
      } else if (el.style.opacity) {
        el.style.opacity = "";
      }
    });
    return () => {
      children.forEach((el) => {
        if (el.style.opacity) el.style.opacity = "";
      });
    };
  }, [draggingBlockIdx]);

  // Drag-and-drop handlers for block gutter handle (⋮⋮)
  // Supports: 1) Reorder top/bottom, 2) Drop INTO Toggle / Callout, 3) Side-drop Left/Right to create 2–3 columns
  const handleEditorDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (!dragBlockRef.current || !editorRef.current) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";

      // Smooth viewport auto-scroll when dragging near top/bottom edges
      if (e.clientY < 80) {
        window.scrollBy({ top: -14 });
      } else if (e.clientY > window.innerHeight - 80) {
        window.scrollBy({ top: 14 });
      }

      const container = editorContainerRef.current;
      if (!container) return;
      const prose = container.querySelector(".ProseMirror");
      if (!prose) return;
      const children = Array.from(prose.children) as HTMLElement[];
      if (children.length === 0) return;

      const { doc } = editorRef.current.state;
      const fromIdx = dragBlockRef.current.blockIndex;
      if (fromIdx < 0 || fromIdx >= doc.childCount) return;
      const fromNode = doc.child(fromIdx);

      const containerRect = container.getBoundingClientRect();
      const mouseX = e.clientX;
      const mouseY = e.clientY;

      let nextTarget: DropTarget | null = null;

      // 1. Check if hovering directly over a target block for Side-Column or Drop-Into-Container
      for (let i = 0; i < children.length && i < doc.childCount; i += 1) {
        if (i === fromIdx) continue;
        const rect = children[i].getBoundingClientRect();
        if (mouseY < rect.top - 4 || mouseY > rect.bottom + 4) continue;

        const targetNode = doc.child(i);
        const targetType = targetNode.type.name;

        // Zone A: Left / Right edge → Create 2 columns (or add 3rd column)
        const canSideColumn =
          fromNode.type.name !== "columnGroup" &&
          (targetType !== "columnGroup" || targetNode.childCount < 3);

        if (canSideColumn) {
          const sideZone = Math.min(88, Math.max(40, rect.width * 0.18));
          const verticalOk =
            rect.height < 24 ||
            (mouseY >= rect.top + 8 && mouseY <= rect.bottom - 8);

          if (verticalOk && mouseX <= rect.left + sideZone) {
            nextTarget = {
              mode: "left",
              targetIndex: i,
              rect: {
                top: Math.round(rect.top - containerRect.top),
                left: Math.round(rect.left - containerRect.left - 4),
                height: Math.round(Math.max(26, rect.height)),
              },
              label:
                targetType === "columnGroup" ? "+ Cột thứ 3" : "Tạo 2 cột",
            };
            break;
          }
          if (verticalOk && mouseX >= rect.right - sideZone) {
            nextTarget = {
              mode: "right",
              targetIndex: i,
              rect: {
                top: Math.round(rect.top - containerRect.top),
                left: Math.round(rect.right - containerRect.left + 2),
                height: Math.round(Math.max(26, rect.height)),
              },
              label:
                targetType === "columnGroup" ? "+ Cột thứ 3" : "Tạo 2 cột",
            };
            break;
          }
        }

        // Zone B: Middle band of Toggle or Callout → Drop INSIDE container
        if (targetType === "toggleBlock" || targetType === "callout") {
          const edgePad = Math.min(12, Math.max(6, rect.height * 0.16));
          if (mouseY >= rect.top + edgePad && mouseY <= rect.bottom - edgePad) {
            nextTarget = {
              mode: "into",
              targetIndex: i,
              containerKind: targetType === "toggleBlock" ? "toggle" : "callout",
              rect: {
                top: Math.round(rect.top - containerRect.top),
                left: Math.round(rect.left - containerRect.left),
                width: Math.round(rect.width),
                height: Math.round(rect.height),
              },
            };
            break;
          }
        }

        break;
      }

      // 2. Fallback: Reorder before / after top-level blocks
      if (!nextTarget) {
        let insertIndex = children.length;
        let lineY = children[children.length - 1].getBoundingClientRect().bottom;

        for (let i = 0; i < children.length; i += 1) {
          const rect = children[i].getBoundingClientRect();
          const mid = (rect.top + rect.bottom) / 2;
          if (mouseY < mid) {
            insertIndex = i;
            lineY = rect.top - 2;
            break;
          }
        }

        nextTarget = {
          mode: "reorder",
          insertIndex,
          lineTop: Math.round(lineY - containerRect.top),
        };
      }

      dropTargetRef.current = nextTarget;
      setDropTarget(nextTarget);
    },
    []
  );

  const handleEditorDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (!dragBlockRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      const fromIdx = dragBlockRef.current.blockIndex;
      const target = dropTargetRef.current;
      dragBlockRef.current = null;
      dropTargetRef.current = null;
      setDraggingBlockIdx(null);
      setDropTarget(null);
      if (target) {
        executeDropAction(fromIdx, target);
      }
    },
    [executeDropAction]
  );

  if (!editor) {
    return (
      <div className="min-h-[180px] rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-400 dark:border-slate-700 dark:bg-slate-900/50">
        Đang khởi tạo trình soạn thảo...
      </div>
    );
  }

  const toggleTaskListSafe = () => {
    (
      editor.chain().focus() as unknown as {
        toggleTaskList: () => { run: () => boolean };
      }
    )
      .toggleTaskList()
      .run();
  };

  const setTextAlignSafe = (align: "left" | "center" | "right" | "justify") => {
    (
      editor.chain().focus() as unknown as {
        setTextAlign: (a: "left" | "center" | "right" | "justify") => {
          run: () => boolean;
        };
      }
    )
      .setTextAlign(align)
      .run();
  };

  const isTextAlignActive = (align: "left" | "center" | "right" | "justify") => {
    const pAlign = editor.getAttributes("paragraph").textAlign;
    const hAlign = editor.getAttributes("heading").textAlign;
    const cur = pAlign || hAlign || "left";
    return cur === align;
  };

  const applyLink = (url: string) => {
    const trimmed = url.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
    } else {
      const normalized = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;
      editor.chain().focus().extendMarkRange("link").setLink({ href: normalized }).run();
    }
    setLinkUrlInput("");
    setLinkMenuOpen(false);
    setBubbleLinkUrl("");
    setBubbleLinkOpen(false);
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const url = await resolveNoteImageUpload(file);
      if (url) {
        editor.chain().focus().setImage({ src: url }).run();
      }
      setImageMenuOpen(false);
    } finally {
      setUploadingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleInsertImageUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    editor.chain().focus().setImage({ src: trimmed }).run();
    setImageUrlInput("");
    setImageMenuOpen(false);
  };

  const handleInsertMath = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = mathLatexInput.trim();
    if (!trimmed) return;
    if (mathMode === "block") {
      editor
        .chain()
        .focus()
        .insertContent({ type: "mathBlock", attrs: { latex: trimmed } })
        .run();
    } else {
      editor
        .chain()
        .focus()
        .insertContent({ type: "mathInline", attrs: { latex: trimmed } })
        .run();
    }
    setMathLatexInput("");
    setMathMenuOpen(false);
  };

  const insertToggleBlock = () => {
    editor
      .chain()
      .focus()
      .insertContent({
        type: "toggleBlock",
        attrs: { open: true },
        content: [
          {
            type: "toggleSummary",
            content: [{ type: "text", text: "Tiêu đề mục thu gọn..." }],
          },
          {
            type: "toggleContent",
            content: [{ type: "paragraph" }],
          },
        ],
      })
      .run();
  };

  const insertColumns = (count: 2 | 3) => {
    editor
      .chain()
      .focus()
      .insertContent({
        type: "columnGroup",
        attrs: { columns: count },
        content: Array.from({ length: count }, () => ({
          type: "columnItem",
          content: [{ type: "paragraph" }],
        })),
      })
      .run();
  };

  const insertCallout = (kind: "info" | "warning" | "danger" | "tip") => {
    editor
      .chain()
      .focus()
      .insertContent({
        type: "callout",
        attrs: { type: kind },
        content: [{ type: "paragraph" }],
      })
      .run();
    setCalloutMenuOpen(false);
  };

  // Block gutter actions
  const handleGutterPlus = () => {
    if (!blockHandle) return;
    const { doc } = editor.state;
    const node = doc.nodeAt(blockHandle.blockPos);
    if (!node) return;
    const insertPos = blockHandle.blockPos + node.nodeSize;
    editor
      .chain()
      .focus()
      .insertContentAt(insertPos, {
        type: "paragraph",
        content: [{ type: "text", text: "/" }],
      })
      .setTextSelection(insertPos + 2)
      .run();
  };

  const handleDuplicateBlock = () => {
    if (!blockHandle) return;
    const node = editor.state.doc.nodeAt(blockHandle.blockPos);
    if (!node) return;
    const insertPos = blockHandle.blockPos + node.nodeSize;
    editor.chain().focus().insertContentAt(insertPos, node.toJSON()).run();
    setBlockMenuOpen(false);
  };

  const handleDeleteBlock = () => {
    if (!blockHandle) return;
    const node = editor.state.doc.nodeAt(blockHandle.blockPos);
    if (!node) return;
    editor
      .chain()
      .focus()
      .deleteRange({
        from: blockHandle.blockPos,
        to: blockHandle.blockPos + node.nodeSize,
      })
      .run();
    setBlockMenuOpen(false);
    setBlockHandle(null);
  };

  const handleMoveBlock = (dir: "up" | "down") => {
    if (!blockHandle) return;
    const { doc, tr } = editor.state;
    const idx = blockHandle.blockIndex;
    if (dir === "up" && idx <= 0) return;
    if (dir === "down" && idx >= doc.childCount - 1) return;

    const currentNode = doc.child(idx);
    const currentPos = blockHandle.blockPos;

    if (dir === "up") {
      const prevNode = doc.child(idx - 1);
      const prevPos = currentPos - prevNode.nodeSize;
      tr.delete(currentPos, currentPos + currentNode.nodeSize);
      tr.insert(prevPos, currentNode);
      editor.view.dispatch(tr);
    } else {
      const nextNode = doc.child(idx + 1);
      const nextPos = currentPos + currentNode.nodeSize;
      tr.delete(nextPos, nextPos + nextNode.nodeSize);
      tr.insert(currentPos, nextNode);
      editor.view.dispatch(tr);
    }
    setBlockMenuOpen(false);
  };

  const handleTransformBlock = (
    target: "paragraph" | "h2" | "h3" | "taskList" | "toggle" | "callout"
  ) => {
    if (!blockHandle) return;
    const node = editor.state.doc.nodeAt(blockHandle.blockPos);
    if (!node) return;
    const innerPos = blockHandle.blockPos + 1;
    editor.chain().focus().setTextSelection(innerPos).run();

    if (target === "paragraph") {
      editor.chain().focus().setParagraph().run();
    } else if (target === "h2") {
      editor.chain().focus().setHeading({ level: 2 }).run();
    } else if (target === "h3") {
      editor.chain().focus().setHeading({ level: 3 }).run();
    } else if (target === "taskList") {
      toggleTaskListSafe();
    } else if (target === "toggle") {
      const text = node.textContent || "Mục thu gọn...";
      editor
        .chain()
        .focus()
        .deleteRange({
          from: blockHandle.blockPos,
          to: blockHandle.blockPos + node.nodeSize,
        })
        .insertContentAt(blockHandle.blockPos, {
          type: "toggleBlock",
          attrs: { open: true },
          content: [
            {
              type: "toggleSummary",
              content: [{ type: "text", text }],
            },
            {
              type: "toggleContent",
              content: [{ type: "paragraph" }],
            },
          ],
        })
        .run();
    } else if (target === "callout") {
      const text = node.textContent || "";
      editor
        .chain()
        .focus()
        .deleteRange({
          from: blockHandle.blockPos,
          to: blockHandle.blockPos + node.nodeSize,
        })
        .insertContentAt(blockHandle.blockPos, {
          type: "callout",
          attrs: { type: "info" },
          content: [
            {
              type: "paragraph",
              content: text ? [{ type: "text", text }] : [],
            },
          ],
        })
        .run();
    }
    setBlockMenuOpen(false);
  };

  const btnClass = (active?: boolean) =>
    cn(
      "inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors",
      active
        ? "bg-surgical-600 text-white shadow-sm"
        : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
    );

  const mathPreviewHtml = (() => {
    try {
      return katex.renderToString(mathLatexInput.trim() || "\\text{x = ...}", {
        displayMode: mathMode === "block",
        throwOnError: false,
        strict: false,
      });
    } catch {
      return mathLatexInput;
    }
  })();

  return (
    <div className="overflow-visible rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-950/70">
      {/* Top Toolbar */}
      <div
        ref={toolbarRef}
        className="relative z-30 flex flex-wrap items-center gap-1 overflow-visible rounded-t-xl border-b border-slate-200 bg-slate-50/90 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/90"
      >
        <Tooltip label="Tiêu đề lớn (H2)">
          <button
            type="button"
            onClick={() =>
              editor.chain().focus().toggleHeading({ level: 2 }).run()
            }
            className={btnClass(editor.isActive("heading", { level: 2 }))}
          >
            <Heading2 className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
        <Tooltip label="Tiêu đề nhỏ (H3)">
          <button
            type="button"
            onClick={() =>
              editor.chain().focus().toggleHeading({ level: 3 }).run()
            }
            className={btnClass(editor.isActive("heading", { level: 3 }))}
          >
            <Heading3 className="h-3.5 w-3.5" />
          </button>
        </Tooltip>

        <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

        <Tooltip label="In đậm" shortcut="Ctrl+B">
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={btnClass(editor.isActive("bold"))}
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
        <Tooltip label="In nghiêng" shortcut="Ctrl+I">
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={btnClass(editor.isActive("italic"))}
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
        <Tooltip label="Gạch chân" shortcut="Ctrl+U">
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            className={btnClass(editor.isActive("underline"))}
          >
            <UnderlineIcon className="h-3.5 w-3.5" />
          </button>
        </Tooltip>

        {/* Link */}
        <div className="relative">
          <Tooltip label="Chèn / sửa liên kết">
            <button
              type="button"
              onClick={() => {
                const next = !linkMenuOpen;
                closeAllMenus();
                setLinkUrlInput(
                  String(editor.getAttributes("link").href || "")
                );
                setLinkMenuOpen(next);
              }}
              className={btnClass(editor.isActive("link") || linkMenuOpen)}
            >
              <Link2 className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          {linkMenuOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                applyLink(linkUrlInput);
              }}
              className="absolute left-0 top-full z-40 mt-1.5 flex w-64 items-center gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900"
            >
              <input
                type="text"
                value={linkUrlInput}
                onChange={(e) => setLinkUrlInput(e.target.value)}
                placeholder="https://..."
                autoFocus
                className="flex-1 rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="submit"
                className="rounded-lg bg-surgical-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-surgical-700"
              >
                Lưu
              </button>
              {editor.isActive("link") && (
                <button
                  type="button"
                  onClick={() => applyLink("")}
                  className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  title="Gỡ liên kết"
                >
                  <Unlink className="h-3.5 w-3.5" />
                </button>
              )}
            </form>
          )}
        </div>

        {/* Text Color */}
        <div className="relative">
          <Tooltip label="Đổi màu chữ">
            <button
              type="button"
              onClick={() => {
                const next = !colorMenuOpen;
                closeAllMenus();
                setColorMenuOpen(next);
              }}
              className={btnClass(colorMenuOpen)}
            >
              <Palette className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          {colorMenuOpen && (
            <div className="absolute left-0 top-full z-40 mt-1.5 flex w-48 flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              {CLINICAL_TEXT_COLORS.map((c) => (
                <Tooltip key={c.label} label={c.label} side="bottom">
                  <button
                    type="button"
                    onClick={() => {
                      if (!c.value) {
                        editor.chain().focus().unsetColor().run();
                      } else {
                        editor.chain().focus().setColor(c.value).run();
                      }
                      setColorMenuOpen(false);
                    }}
                    className="h-5 w-5 rounded-full border border-slate-300 transition hover:scale-110 dark:border-slate-600"
                    style={{ backgroundColor: c.value || "#1e293b" }}
                  />
                </Tooltip>
              ))}
            </div>
          )}
        </div>

        {/* Highlight */}
        <div className="relative">
          <Tooltip label="Tô sáng (Highlight)">
            <button
              type="button"
              onClick={() => {
                const next = !highlightMenuOpen;
                closeAllMenus();
                setHighlightMenuOpen(next);
              }}
              className={btnClass(editor.isActive("highlight"))}
            >
              <Highlighter className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          {highlightMenuOpen && (
            <div className="absolute left-0 top-full z-40 mt-1.5 w-52 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <div className="grid grid-cols-5 gap-1.5">
                {HIGHLIGHT_PALETTE.map((c) => (
                  <Tooltip key={c.value} label={c.label} side="bottom">
                    <button
                      type="button"
                      onClick={() => {
                        editor
                          .chain()
                          .focus()
                          .toggleHighlight({ color: c.value })
                          .run();
                        setHighlightMenuOpen(false);
                      }}
                      className="flex h-6 w-7 items-center justify-center rounded-md border border-slate-300 text-[10px] font-bold text-slate-900 transition hover:scale-105"
                      style={{ backgroundColor: c.value }}
                    >
                      A
                    </button>
                  </Tooltip>
                ))}
                <Tooltip label="Bỏ highlight" side="bottom">
                  <button
                    type="button"
                    onClick={() => {
                      editor.chain().focus().unsetHighlight().run();
                      setHighlightMenuOpen(false);
                    }}
                    className="flex h-6 w-7 items-center justify-center rounded-md border border-slate-200 text-[10px] font-semibold text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Tooltip>
              </div>
            </div>
          )}
        </div>

        <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

        {/* Text Alignment */}
        <Tooltip label="Căn trái">
          <button
            type="button"
            onClick={() => setTextAlignSafe("left")}
            className={btnClass(isTextAlignActive("left"))}
          >
            <AlignLeft className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
        <Tooltip label="Căn giữa">
          <button
            type="button"
            onClick={() => setTextAlignSafe("center")}
            className={btnClass(isTextAlignActive("center"))}
          >
            <AlignCenter className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
        <Tooltip label="Căn phải">
          <button
            type="button"
            onClick={() => setTextAlignSafe("right")}
            className={btnClass(isTextAlignActive("right"))}
          >
            <AlignRight className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
        <Tooltip label="Căn đều">
          <button
            type="button"
            onClick={() => setTextAlignSafe("justify")}
            className={btnClass(isTextAlignActive("justify"))}
          >
            <AlignJustify className="h-3.5 w-3.5" />
          </button>
        </Tooltip>

        <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

        <Tooltip label="Danh sách gạch đầu dòng">
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={btnClass(editor.isActive("bulletList"))}
          >
            <List className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
        <Tooltip label="Danh sách đánh số">
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={btnClass(editor.isActive("orderedList"))}
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
        <Tooltip label="Checklist / To-do">
          <button
            type="button"
            onClick={toggleTaskListSafe}
            className={btnClass(editor.isActive("taskList"))}
          >
            <CheckSquare className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
        <Tooltip label="Thêm mục Toggle thu gọn">
          <button
            type="button"
            onClick={insertToggleBlock}
            className={btnClass(editor.isActive("toggleBlock"))}
          >
            <ListCollapse className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Toggle</span>
          </button>
        </Tooltip>

        {/* LaTeX / Formula */}
        <div className="relative">
          <Tooltip label="Chèn công thức toán / LaTeX">
            <button
              type="button"
              onClick={() => {
                const next = !mathMenuOpen;
                closeAllMenus();
                setMathMenuOpen(next);
              }}
              className={btnClass(mathMenuOpen)}
            >
              <Sigma className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">LaTeX</span>
            </button>
          </Tooltip>
          {mathMenuOpen && (
            <form
              onSubmit={handleInsertMath}
              className="absolute left-0 top-full z-40 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Chèn công thức LaTeX
                </span>
                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-[10px] dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setMathMode("inline")}
                    className={cn(
                      "rounded-md px-2 py-0.5 font-semibold",
                      mathMode === "inline"
                        ? "bg-surgical-600 text-white"
                        : "text-slate-500"
                    )}
                  >
                    Trong dòng
                  </button>
                  <button
                    type="button"
                    onClick={() => setMathMode("block")}
                    className={cn(
                      "rounded-md px-2 py-0.5 font-semibold",
                      mathMode === "block"
                        ? "bg-surgical-600 text-white"
                        : "text-slate-500"
                    )}
                  >
                    Khối riêng
                  </button>
                </div>
              </div>
              <input
                type="text"
                value={mathLatexInput}
                onChange={(e) => setMathLatexInput(e.target.value)}
                placeholder="VD: \text{HbA1c} \ge 6.5\%"
                autoFocus
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {QUICK_MATH_SNIPPETS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setMathLatexInput((v) => v + s.tex)}
                    className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <div
                className="mt-2 min-h-[28px] overflow-x-auto rounded-lg bg-slate-50 px-2 py-1.5 text-center text-xs dark:bg-slate-950"
                dangerouslySetInnerHTML={{ __html: mathPreviewHtml }}
              />
              <div className="mt-2 flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setMathMenuOpen(false)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] text-slate-500 hover:bg-slate-50 dark:border-slate-700"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-surgical-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-surgical-700"
                >
                  Chèn
                </button>
              </div>
            </form>
          )}
        </div>

        <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

        {/* Table controls */}
        <Tooltip label="Chèn bảng 3×3">
          <button
            type="button"
            onClick={() =>
              editor
                .chain()
                .focus()
                .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                .run()
            }
            className={btnClass(editor.isActive("table"))}
          >
            <Table2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Bảng</span>
          </button>
        </Tooltip>
        {editor.isActive("table") && (
          <div className="flex flex-wrap items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-1 py-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800">
            <Tooltip label="Thêm dòng bên trên">
              <button
                type="button"
                onClick={() => editor.chain().focus().addRowBefore().run()}
                className="rounded px-1.5 py-0.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                +Dòng trên
              </button>
            </Tooltip>
            <Tooltip label="Thêm dòng bên dưới">
              <button
                type="button"
                onClick={() => editor.chain().focus().addRowAfter().run()}
                className="rounded px-1.5 py-0.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                +Dòng dưới
              </button>
            </Tooltip>
            <Tooltip label="Thêm cột bên trái">
              <button
                type="button"
                onClick={() => editor.chain().focus().addColumnBefore().run()}
                className="rounded px-1.5 py-0.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                +Cột trái
              </button>
            </Tooltip>
            <Tooltip label="Thêm cột bên phải">
              <button
                type="button"
                onClick={() => editor.chain().focus().addColumnAfter().run()}
                className="rounded px-1.5 py-0.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                +Cột phải
              </button>
            </Tooltip>
            <Tooltip label="Gộp các ô đang chọn">
              <button
                type="button"
                disabled={!editor.can().mergeCells()}
                onClick={() => editor.chain().focus().mergeCells().run()}
                className="rounded px-1.5 py-0.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                Gộp ô
              </button>
            </Tooltip>
            <Tooltip label="Tách ô đã gộp">
              <button
                type="button"
                disabled={!editor.can().splitCell()}
                onClick={() => editor.chain().focus().splitCell().run()}
                className="rounded px-1.5 py-0.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                Tách ô
              </button>
            </Tooltip>
            <div className="relative">
              <Tooltip label="Màu nền ô bảng">
                <button
                  type="button"
                  onClick={() => {
                    const next = !cellBgMenuOpen;
                    closeAllMenus();
                    setCellBgMenuOpen(next);
                  }}
                  className="rounded px-1.5 py-0.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  Màu ô
                </button>
              </Tooltip>
              {cellBgMenuOpen && (
                <div className="absolute left-0 top-full z-40 mt-1 flex w-44 flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  {TABLE_CELL_BG_COLORS.map((c) => (
                    <button
                      key={c.label}
                      type="button"
                      title={c.label}
                      onClick={() => {
                        editor
                          .chain()
                          .focus()
                          .setCellAttribute("backgroundColor", c.value || null)
                          .run();
                        setCellBgMenuOpen(false);
                      }}
                      className="flex h-5 w-5 items-center justify-center rounded-md border border-slate-300 text-[9px] font-bold text-slate-500 transition hover:scale-110 dark:border-slate-600"
                      style={{ backgroundColor: c.value || "transparent" }}
                    >
                      {!c.value && <X className="h-3 w-3" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Tooltip label="Xóa dòng hiện tại">
              <button
                type="button"
                onClick={() => editor.chain().focus().deleteRow().run()}
                className="rounded px-1.5 py-0.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                -Dòng
              </button>
            </Tooltip>
            <Tooltip label="Xóa cột hiện tại">
              <button
                type="button"
                onClick={() => editor.chain().focus().deleteColumn().run()}
                className="rounded px-1.5 py-0.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                -Cột
              </button>
            </Tooltip>
            <Tooltip label="Xóa toàn bộ bảng">
              <button
                type="button"
                onClick={() => editor.chain().focus().deleteTable().run()}
                className="rounded p-0.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </Tooltip>
          </div>
        )}

        {/* Callout */}
        <div className="relative">
          <Tooltip label="Chèn hộp ghi chú (Callout)">
            <button
              type="button"
              onClick={() => {
                const next = !calloutMenuOpen;
                closeAllMenus();
                setCalloutMenuOpen(next);
              }}
              className={btnClass(editor.isActive("callout"))}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Callout</span>
            </button>
          </Tooltip>
          {calloutMenuOpen && (
            <div className="absolute left-0 top-full z-40 mt-1.5 w-40 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => insertCallout("info")}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-sky-700 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950/50"
              >
                Ghi chú (Info)
              </button>
              <button
                type="button"
                onClick={() => insertCallout("tip")}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
              >
                Mẹo nhớ (Tip)
              </button>
              <button
                type="button"
                onClick={() => insertCallout("warning")}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/50"
              >
                Lưu ý (Warning)
              </button>
              <button
                type="button"
                onClick={() => insertCallout("danger")}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/50"
              >
                Bẫy đề (Danger)
              </button>
            </div>
          )}
        </div>

        {/* Columns */}
        <Tooltip label="Chia 2 cột">
          <button
            type="button"
            onClick={() => insertColumns(2)}
            className={btnClass(false)}
          >
            <Columns2 className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
        <Tooltip label="Chia 3 cột">
          <button
            type="button"
            onClick={() => insertColumns(3)}
            className={btnClass(false)}
          >
            <Columns3 className="h-3.5 w-3.5" />
          </button>
        </Tooltip>

        <Tooltip label="Tải lên & Sửa trực tiếp sơ đồ .html (không cần code)">
            <button
              type="button"
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .insertContent({
                    type: "htmlDiagram",
                    attrs: {
                      title: "Sơ đồ HTML",
                      height: 540,
                      encodedHtml: "",
                    },
                  })
                  .run()
              }
              className={btnClass(editor.isActive("htmlDiagram"))}
            >
              <FileCode2 className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          <Tooltip label="Chèn Bookmark / Nhúng PDF, Drive, YouTube">
          <button
            type="button"
            onClick={() =>
              editor
                .chain()
                .focus()
                .insertContent({
                  type: "embedBlock",
                  attrs: { kind: "bookmark", url: "" },
                })
                .run()
            }
            className={btnClass(editor.isActive("embedBlock"))}
          >
            <Bookmark className="h-3.5 w-3.5" />
          </button>
        </Tooltip>

        {/* Image */}
        <div className="relative">
          <Tooltip label="Chèn hình ảnh">
            <button
              type="button"
              onClick={() => {
                const next = !imageMenuOpen;
                closeAllMenus();
                setImageMenuOpen(next);
              }}
              className={btnClass(imageMenuOpen)}
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {uploadingImg ? "Đang tải..." : "Ảnh"}
              </span>
            </button>
          </Tooltip>
          {imageMenuOpen && (
            <div className="absolute right-0 top-full z-40 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingImg}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-surgical-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-surgical-700 disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploadingImg ? "Đang tải ảnh lên..." : "Tải ảnh từ máy"}
              </button>
              <form onSubmit={handleInsertImageUrl} className="mt-2 flex gap-1">
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="Hoặc dán URL ảnh..."
                  className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          )}
        </div>

        <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

        <Tooltip label="Hoàn tác" shortcut="Ctrl+Z">
          <button
            type="button"
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            className={cn(btnClass(false), "disabled:opacity-40")}
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
        <Tooltip label="Làm lại" shortcut="Ctrl+Y">
          <button
            type="button"
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            className={cn(btnClass(false), "disabled:opacity-40")}
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </Tooltip>

        <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

        <Tooltip label="Tìm kiếm & Thay thế" shortcut="Ctrl+F">
          <button
            type="button"
            onClick={() => {
              if (findOpen) {
                setFindOpen(false);
                editor.chain().focus().run();
              } else {
                openFindBar(false);
              }
            }}
            className={btnClass(findOpen)}
          >
            <Search className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
      </div>

      {/* Find & Replace Bar (Ctrl+F / Ctrl+H) */}
      {findOpen && (
        <div className="border-b border-slate-200 bg-slate-50/95 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative flex flex-1 min-w-[180px] items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                ref={findInputRef}
                type="text"
                value={findQuery}
                onChange={(e) => setFindQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    jumpToMatch(e.shiftKey ? findMatchIdx - 1 : findMatchIdx + 1);
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setFindOpen(false);
                    editor.chain().focus().run();
                  }
                }}
                placeholder="Tìm trong mục đang soạn..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1 pl-8 pr-16 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <span className="pointer-events-none absolute right-2 font-mono text-[10px] text-slate-400">
                {findMatches.length > 0
                  ? `${findMatchIdx + 1}/${findMatches.length}`
                  : "0/0"}
              </span>
            </div>

            <Tooltip label="Phân biệt hoa/thường">
              <button
                type="button"
                onClick={() => setFindCaseSensitive((v) => !v)}
                className={cn(
                  "rounded-lg border px-2 py-1 font-mono text-[11px] font-bold transition",
                  findCaseSensitive
                    ? "border-surgical-500 bg-surgical-50 text-surgical-700 dark:bg-surgical-950/60 dark:text-sky-300"
                    : "border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400"
                )}
              >
                Aa
              </button>
            </Tooltip>

            <Tooltip label="Kết quả trước (Shift+Enter)">
              <button
                type="button"
                disabled={findMatches.length === 0}
                onClick={() => jumpToMatch(findMatchIdx - 1)}
                className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
            <Tooltip label="Kết quả tiếp theo (Enter)">
              <button
                type="button"
                disabled={findMatches.length === 0}
                onClick={() => jumpToMatch(findMatchIdx + 1)}
                className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </Tooltip>

            <button
              type="button"
              onClick={() => setShowReplace((v) => !v)}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition",
                showReplace
                  ? "border-surgical-300 bg-surgical-50 text-surgical-700 dark:border-surgical-700 dark:bg-surgical-950/50 dark:text-sky-300"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
              )}
            >
              <Replace className="h-3 w-3" />
              Thay thế
            </button>

            <button
              type="button"
              onClick={() => {
                setFindOpen(false);
                editor.chain().focus().run();
              }}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800"
              title="Đóng (Esc)"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {showReplace && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <input
                type="text"
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleReplaceOne();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setFindOpen(false);
                    editor.chain().focus().run();
                  }
                }}
                placeholder="Thay thế bằng..."
                className="flex-1 min-w-[180px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={findMatches.length === 0}
                onClick={handleReplaceOne}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                Thay 1
              </button>
              <button
                type="button"
                disabled={findMatches.length === 0}
                onClick={handleReplaceAll}
                className="rounded-lg bg-surgical-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-surgical-700 disabled:opacity-40"
              >
                Thay tất cả ({findMatches.length})
              </button>
            </div>
          )}
        </div>
      )}

      {/* Sync / Attachment Helper Notices */}
      {mirroringNotice && (
        <div className="flex items-center gap-2 border-b border-sky-200 bg-sky-50/80 px-3 py-1.5 text-[11px] font-medium text-sky-800 dark:border-sky-800/70 dark:bg-sky-950/40 dark:text-sky-200">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          {mirroringNotice}
        </div>
      )}
      {attachmentNotice && (
        <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/80 px-3 py-1.5 text-[11px] text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
          <span>{attachmentNotice}</span>
          <button
            type="button"
            onClick={() => setAttachmentNotice(null)}
            className="shrink-0 rounded p-0.5 hover:bg-amber-200/60 dark:hover:bg-amber-900/50"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Editor Surface with AppFlowy Block Gutter Handle (+ & ⋮⋮ Drag-Drop) */}
      <div
        ref={editorContainerRef}
        onMouseMove={handleEditorMouseMove}
        onMouseLeave={() => {
          if (!blockMenuOpen) setBlockHandle(null);
        }}
        onDragOver={handleEditorDragOver}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setDropTarget(null);
          }
        }}
        onDropCapture={handleEditorDrop}
        className="relative z-10 pl-9 sm:pl-10"
      >
        {/* 1. Horizontal Reorder Indicator */}
        {dropTarget?.mode === "reorder" && (
          <div
            style={{ top: dropTarget.lineTop }}
            className="pointer-events-none absolute left-9 right-3 z-30 flex items-center"
          >
            <span className="-ml-1 h-2.5 w-2.5 rounded-full bg-surgical-500 shadow-sm ring-2 ring-white dark:ring-slate-950" />
            <div className="h-0.5 flex-1 rounded-full bg-surgical-500 shadow-sm" />
          </div>
        )}

        {/* 2. Drop INTO Toggle / Callout Highlight Box */}
        {dropTarget?.mode === "into" && (
          <div
            style={{
              top: dropTarget.rect.top,
              left: dropTarget.rect.left,
              width: dropTarget.rect.width,
              height: dropTarget.rect.height,
            }}
            className="pointer-events-none absolute z-30 rounded-xl border-2 border-dashed border-surgical-500 bg-surgical-500/10 transition-all duration-100"
          >
            <span className="absolute -top-2.5 right-3 inline-flex items-center gap-1 rounded-full bg-surgical-600 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-md">
              <CornerDownRight className="h-3 w-3" />
              {dropTarget.containerKind === "toggle"
                ? "Thả vào trong Toggle"
                : "Thả vào trong Callout"}
            </span>
          </div>
        )}

        {/* 3. Side-Drop Left / Right Vertical Bar (Create 2–3 Columns) */}
        {(dropTarget?.mode === "left" || dropTarget?.mode === "right") && (
          <div
            style={{
              top: dropTarget.rect.top,
              left: dropTarget.rect.left,
              height: dropTarget.rect.height,
            }}
            className="pointer-events-none absolute z-30 flex flex-col items-center"
          >
            <span className="h-2.5 w-2.5 -mt-1 rounded-full bg-surgical-500 shadow-sm ring-2 ring-white dark:ring-slate-950" />
            <div className="w-1 flex-1 rounded-full bg-surgical-500 shadow-sm" />
            <span
              className={cn(
                "absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-surgical-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-md",
                dropTarget.mode === "left" ? "left-2.5" : "right-2.5"
              )}
            >
              {dropTarget.label}
            </span>
          </div>
        )}
        {blockHandle && (
          <div
            style={{ top: blockHandle.top }}
            className="appflowy-block-handle absolute left-1 z-20 flex items-center gap-0.5"
          >
            <Tooltip label="Chèn khối bên dưới" side="top">
              <button
                type="button"
                onClick={handleGutterPlus}
                className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-surgical-600 dark:hover:bg-slate-800 dark:hover:text-sky-400"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
            <div className="relative">
              <Tooltip
                label="Kéo để sắp xếp · Thả vào Toggle · Kéo sang trái/phải tạo 2 cột"
                side="top"
              >
                <button
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    dragBlockRef.current = {
                      blockIndex: blockHandle.blockIndex,
                      blockPos: blockHandle.blockPos,
                    };
                    setDraggingBlockIdx(blockHandle.blockIndex);
                    setBlockMenuOpen(false);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData(
                      "application/x-nutroi-block",
                      String(blockHandle.blockIndex)
                    );
                    const prose =
                      editorContainerRef.current?.querySelector(".ProseMirror");
                    const blockEl = prose?.children[blockHandle.blockIndex] as
                      | HTMLElement
                      | undefined;
                    if (blockEl && e.dataTransfer.setDragImage) {
                      e.dataTransfer.setDragImage(blockEl, 12, 12);
                    }
                  }}
                  onDragEnd={() => {
                    dragBlockRef.current = null;
                    dropTargetRef.current = null;
                    setDraggingBlockIdx(null);
                    setDropTarget(null);
                  }}
                  onClick={() => setBlockMenuOpen((v) => !v)}
                  className={cn(
                    "flex h-5 w-4 cursor-grab items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing dark:hover:bg-slate-800 dark:hover:text-slate-200",
                    draggingBlockIdx === blockHandle.blockIndex &&
                      "bg-surgical-100 text-surgical-700 dark:bg-surgical-900/60"
                  )}
                >
                  <GripVertical className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
              {blockMenuOpen && (() => {
                const { doc } = editor.state;
                const idx = blockHandle.blockIndex;
                const curNode = idx < doc.childCount ? doc.child(idx) : null;
                const prevNode = idx > 0 ? doc.child(idx - 1) : null;
                const nextNode =
                  idx + 1 < doc.childCount ? doc.child(idx + 1) : null;
                const canNestIntoPrevToggle =
                  prevNode?.type.name === "toggleBlock";
                const canPairTwoCols =
                  curNode &&
                  nextNode &&
                  curNode.type.name !== "columnGroup" &&
                  nextNode.type.name !== "columnGroup";

                return (
                  <div className="absolute left-0 top-full z-40 mt-1 w-52 rounded-xl border border-slate-200 bg-white p-1.5 text-xs shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Chuyển đổi khối
                    </p>
                    <div className="grid grid-cols-2 gap-0.5 pb-1">
                      {(
                        [
                          ["paragraph", "Văn bản"],
                          ["h2", "Tiêu đề H2"],
                          ["h3", "Tiêu đề H3"],
                          ["taskList", "Checklist"],
                          ["toggle", "Toggle"],
                          ["callout", "Callout"],
                        ] as const
                      ).map(([kind, label]) => (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => handleTransformBlock(kind)}
                          className="rounded-lg px-2 py-1 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {(canNestIntoPrevToggle || canPairTwoCols) && (
                      <>
                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                        {canNestIntoPrevToggle && (
                          <button
                            type="button"
                            onClick={() => {
                              executeDropAction(idx, {
                                mode: "into",
                                targetIndex: idx - 1,
                                containerKind: "toggle",
                                rect: { top: 0, left: 0, width: 0, height: 0 },
                              });
                              setBlockMenuOpen(false);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold text-surgical-700 hover:bg-surgical-50 dark:text-sky-300 dark:hover:bg-surgical-950/50"
                          >
                            <CornerDownRight className="h-3.5 w-3.5" /> Đưa vào Toggle phía trên
                          </button>
                        )}
                        {canPairTwoCols && (
                          <button
                            type="button"
                            onClick={() => {
                              executeDropAction(idx, {
                                mode: "left",
                                targetIndex: idx + 1,
                                rect: { top: 0, left: 0, height: 0 },
                                label: "Tạo 2 cột",
                              });
                              setBlockMenuOpen(false);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Columns2 className="h-3.5 w-3.5" /> Ghép 2 cột với khối dưới
                          </button>
                        )}
                      </>
                    )}
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    <button
                      type="button"
                      onClick={handleDuplicateBlock}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Copy className="h-3.5 w-3.5" /> Nhân đôi khối
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveBlock("up")}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <ArrowUp className="h-3.5 w-3.5" /> Di chuyển lên
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveBlock("down")}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <ArrowDown className="h-3.5 w-3.5" /> Di chuyển xuống
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteBlock}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Xóa khối
                    </button>
                  </div>
                );
              })()}
            </div>
          </div>
        )}
        <EditorContent editor={editor} />
      </div>

      {/* AppFlowy Floating Selection Toolbar (Portaled to body) */}
      {bubbleOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            style={{ top: bubblePos.top, left: bubblePos.left }}
            onMouseDown={(e) => e.preventDefault()}
            className="fixed z-[115] flex flex-wrap items-center gap-0.5 rounded-xl border border-slate-200/90 bg-white/95 px-1.5 py-1 shadow-2xl backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95"
          >
          {/* Turn Into Dropdown */}
          <div className="relative">
            <Tooltip label="Đổi loại khối">
              <button
                type="button"
                onClick={() => {
                  setBubbleTurnOpen((v) => !v);
                  setBubbleColorOpen(false);
                  setBubbleHighlightOpen(false);
                  setBubbleLinkOpen(false);
                }}
                className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>Khối</span>
                <ChevronDown className="h-3 w-3" />
              </button>
            </Tooltip>
            {bubbleTurnOpen && (
              <div className="absolute left-0 top-full z-50 mt-1 w-36 rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => {
                    editor.chain().focus().setParagraph().run();
                    setBubbleTurnOpen(false);
                  }}
                  className="block w-full rounded-lg px-2.5 py-1 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Văn bản
                </button>
                <button
                  type="button"
                  onClick={() => {
                    editor.chain().focus().toggleHeading({ level: 2 }).run();
                    setBubbleTurnOpen(false);
                  }}
                  className="block w-full rounded-lg px-2.5 py-1 text-left text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Tiêu đề H2
                </button>
                <button
                  type="button"
                  onClick={() => {
                    editor.chain().focus().toggleHeading({ level: 3 }).run();
                    setBubbleTurnOpen(false);
                  }}
                  className="block w-full rounded-lg px-2.5 py-1 text-left text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Tiêu đề H3
                </button>
                <button
                  type="button"
                  onClick={() => {
                    editor.chain().focus().toggleBulletList().run();
                    setBubbleTurnOpen(false);
                  }}
                  className="block w-full rounded-lg px-2.5 py-1 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Danh sách
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleTaskListSafe();
                    setBubbleTurnOpen(false);
                  }}
                  className="block w-full rounded-lg px-2.5 py-1 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Checklist
                </button>
                <button
                  type="button"
                  onClick={() => {
                    editor.chain().focus().toggleBlockquote().run();
                    setBubbleTurnOpen(false);
                  }}
                  className="block w-full rounded-lg px-2.5 py-1 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Trích dẫn
                </button>
              </div>
            )}
          </div>

          <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

          <Tooltip label="In đậm">
            <button
              type="button"
              onClick={() => editor.chain().focus().toggleBold().run()}
              className={btnClass(editor.isActive("bold"))}
            >
              <Bold className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          <Tooltip label="In nghiêng">
            <button
              type="button"
              onClick={() => editor.chain().focus().toggleItalic().run()}
              className={btnClass(editor.isActive("italic"))}
            >
              <Italic className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          <Tooltip label="Gạch chân">
            <button
              type="button"
              onClick={() => editor.chain().focus().toggleUnderline().run()}
              className={btnClass(editor.isActive("underline"))}
            >
              <UnderlineIcon className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          <Tooltip label="Gạch ngang">
            <button
              type="button"
              onClick={() => editor.chain().focus().toggleStrike().run()}
              className={btnClass(editor.isActive("strike"))}
            >
              <Strikethrough className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          <Tooltip label="Mã nội tuyến">
            <button
              type="button"
              onClick={() => editor.chain().focus().toggleCode().run()}
              className={btnClass(editor.isActive("code"))}
            >
              <Code className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

          <Tooltip label="Căn trái">
            <button
              type="button"
              onClick={() => setTextAlignSafe("left")}
              className={btnClass(isTextAlignActive("left"))}
            >
              <AlignLeft className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          <Tooltip label="Căn giữa">
            <button
              type="button"
              onClick={() => setTextAlignSafe("center")}
              className={btnClass(isTextAlignActive("center"))}
            >
              <AlignCenter className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          <Tooltip label="Căn phải">
            <button
              type="button"
              onClick={() => setTextAlignSafe("right")}
              className={btnClass(isTextAlignActive("right"))}
            >
              <AlignRight className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          {/* Bubble Link */}
          <div className="relative">
            <Tooltip label="Gắn liên kết">
              <button
                type="button"
                onClick={() => {
                  setBubbleLinkUrl(
                    String(editor.getAttributes("link").href || "")
                  );
                  setBubbleLinkOpen((v) => !v);
                  setBubbleTurnOpen(false);
                  setBubbleColorOpen(false);
                  setBubbleHighlightOpen(false);
                }}
                className={btnClass(editor.isActive("link") || bubbleLinkOpen)}
              >
                <Link2 className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
            {bubbleLinkOpen && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  applyLink(bubbleLinkUrl);
                }}
                onMouseDown={(e) => e.stopPropagation()}
                className="absolute left-0 top-full z-50 mt-1 flex w-60 items-center gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900"
              >
                <input
                  type="text"
                  value={bubbleLinkUrl}
                  onChange={(e) => setBubbleLinkUrl(e.target.value)}
                  placeholder="https://..."
                  autoFocus
                  className="flex-1 rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-surgical-600 px-2 py-1 text-[11px] font-semibold text-white"
                >
                  Lưu
                </button>
              </form>
            )}
          </div>

          {/* Bubble Text Color */}
          <div className="relative">
            <Tooltip label="Màu chữ">
              <button
                type="button"
                onClick={() => {
                  setBubbleColorOpen((v) => !v);
                  setBubbleTurnOpen(false);
                  setBubbleHighlightOpen(false);
                  setBubbleLinkOpen(false);
                }}
                className={btnClass(bubbleColorOpen)}
              >
                <Palette className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
            {bubbleColorOpen && (
              <div className="absolute right-0 top-full z-50 mt-1 flex w-44 flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                {CLINICAL_TEXT_COLORS.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    title={c.label}
                    onClick={() => {
                      if (!c.value) editor.chain().focus().unsetColor().run();
                      else editor.chain().focus().setColor(c.value).run();
                      setBubbleColorOpen(false);
                    }}
                    className="h-5 w-5 rounded-full border border-slate-300 dark:border-slate-600"
                    style={{ backgroundColor: c.value || "#1e293b" }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Bubble 9-Color Highlight */}
          <div className="relative">
            <Tooltip label="Tô sáng">
              <button
                type="button"
                onClick={() => {
                  setBubbleHighlightOpen((v) => !v);
                  setBubbleTurnOpen(false);
                  setBubbleColorOpen(false);
                  setBubbleLinkOpen(false);
                }}
                className={btnClass(
                  editor.isActive("highlight") || bubbleHighlightOpen
                )}
              >
                <Highlighter className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
            {bubbleHighlightOpen && (
              <div className="absolute right-0 top-full z-50 mt-1 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <div className="grid grid-cols-5 gap-1.5">
                  {HIGHLIGHT_PALETTE.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      title={c.label}
                      onClick={() => {
                        editor
                          .chain()
                          .focus()
                          .toggleHighlight({ color: c.value })
                          .run();
                        setBubbleHighlightOpen(false);
                      }}
                      className="flex h-6 w-7 items-center justify-center rounded-md border border-slate-300 text-[10px] font-bold text-slate-900"
                      style={{ backgroundColor: c.value }}
                    >
                      A
                    </button>
                  ))}
                  <button
                    type="button"
                    title="Bỏ highlight"
                    onClick={() => {
                      editor.chain().focus().unsetHighlight().run();
                      setBubbleHighlightOpen(false);
                    }}
                    className="flex h-6 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>,
          document.body
        )}

      {/* Slash Command Menu */}
      <SlashCommandMenu
        open={slashOpen}
        items={filteredSlashItems}
        position={slashPos}
        selectedIndex={slashSelectedIndex}
        onSelectIndex={setSlashSelectedIndex}
        onSelect={executeSlashItem}
        onClose={() => {
          setSlashOpen(false);
          slashRangeRef.current = null;
        }}
      />
    </div>
  );
}

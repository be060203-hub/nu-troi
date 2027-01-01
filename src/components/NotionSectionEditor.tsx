"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Extension } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import { DOMSerializer, Fragment } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

const findHighlightKey = new PluginKey<{
  matches: Array<{ from: number; to: number }>;
  activeIndex: number;
}>("findHighlight");

const FindHighlightExtension = Extension.create({
  name: "findHighlight",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: findHighlightKey,
        state: {
          init: () => ({ matches: [] as Array<{ from: number; to: number }>, activeIndex: -1 }),
          apply(tr, prev) {
            const meta = tr.getMeta(findHighlightKey) as
              | { matches: Array<{ from: number; to: number }>; activeIndex: number }
              | undefined;
            if (meta) return meta;
            if (tr.docChanged && prev.matches.length > 0) {
              return { matches: [], activeIndex: -1 };
            }
            return prev;
          },
        },
        props: {
          decorations(state) {
            const pluginState = findHighlightKey.getState(state);
            if (!pluginState || pluginState.matches.length === 0) {
              return DecorationSet.empty;
            }
            const docSize = state.doc.content.size;
            const decos: Decoration[] = [];
            pluginState.matches.forEach((m, idx) => {
              if (m.from < 0 || m.to > docSize || m.from >= m.to) return;
              const isActive = idx === pluginState.activeIndex;
              decos.push(
                Decoration.inline(m.from, m.to, {
                  style: isActive
                    ? "background-color: rgba(249, 115, 22, 0.78); color: #ffffff; border-radius: 3px; box-shadow: 0 0 0 2px rgba(249, 115, 22, 0.45);"
                    : "background-color: rgba(250, 204, 21, 0.35); border-radius: 2px;",
                })
              );
            });
            return DecorationSet.create(state.doc, decos);
          },
        },
      }),
    ];
  },
});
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
  CheckCircle2,
  ClipboardCopy,
  ClipboardPaste,
  FileCode2,
  CheckSquare,
  ChevronDown,
  Code,
  Columns2,
  Columns3,
  Copy,
  CornerDownRight,
  CornerUpLeft,
  GripVertical,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListCollapse,
  ListOrdered,
  Loader2,
  MessageSquare,
  MessageSquarePlus,
  Palette,
  Plus,
  Redo2,
  Replace,
  Search,
  Send,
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
  normalizeNoteHtml,
  sanitizePastedHtml,
} from "@/lib/noteImporter";
import {
  BlockEnterBehaviorExtension,
  CalloutExtension,
  ColumnGroupExtension,
  ColumnItemExtension,
  CommentMarkExtension,
  CustomTableCell,
  CustomTableHeader,
  EmbedBlockExtension,
  MathBlockExtension,
  MathInlineExtension,
  MedicalSymbolsExtension,
  NotionImageExtension,
  TextAlignExtension,
  ToggleBlockExtension,
  ToggleContentExtension,
  ToggleSummaryExtension,
  parseCommentEntries,
  resolveNoteImageUpload,
  HtmlDiagramExtension,
  type CommentEntry,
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

type TextCaseMode = "sentence" | "lower" | "upper" | "title" | "toggle";

const CASE_OPTIONS: Array<{
  mode: TextCaseMode;
  lead: string;
  rest: string;
  desc: string;
}> = [
  { mode: "sentence", lead: "S", rest: "entence case.", desc: "Viết hoa đầu câu" },
  { mode: "lower", lead: "l", rest: "owercase", desc: "chữ thường hết" },
  { mode: "upper", lead: "U", rest: "PPERCASE", desc: "VIẾT HOA HẾT" },
  { mode: "title", lead: "C", rest: "apitalize Each Word", desc: "Viết Hoa Đầu Mỗi Từ" },
  { mode: "toggle", lead: "t", rest: "OGGLE cASE", desc: "Đảo ngược hoa / thường" },
];

const QUICK_MEDICAL_SYMBOLS: Array<{
  symbol: string;
  shortcut?: string;
  label: string;
}> = [
  { symbol: "≥", shortcut: ">=", label: "Lớn hơn hoặc bằng" },
  { symbol: "≤", shortcut: "<=", label: "Nhỏ hơn hoặc bằng" },
  { symbol: "≠", shortcut: "!=", label: "Khác" },
  { symbol: "≈", shortcut: "~=", label: "Xấp xỉ" },
  { symbol: "±", shortcut: "+-", label: "Cộng trừ" },
  { symbol: "→", shortcut: "->", label: "Mũi tên phải" },
  { symbol: "←", shortcut: "<-", label: "Mũi tên trái" },
  { symbol: "↔", shortcut: "<->", label: "Mũi tên 2 chiều" },
  { symbol: "⇒", shortcut: "=>", label: "Suy ra" },
  { symbol: "⇔", shortcut: "<=>", label: "Tương đương" },
  { symbol: "↑", shortcut: "\\up", label: "Tăng" },
  { symbol: "↓", shortcut: "\\down", label: "Giảm" },
  { symbol: "°C", shortcut: "oC", label: "Độ C" },
  { symbol: "α", shortcut: "\\alpha", label: "Alpha" },
  { symbol: "β", shortcut: "\\beta", label: "Beta" },
  { symbol: "γ", shortcut: "\\gamma", label: "Gamma" },
  { symbol: "Δ", shortcut: "\\delta", label: "Delta" },
  { symbol: "μ", shortcut: "\\mu", label: "Micro (μ)" },
  { symbol: "×", label: "Dấu nhân" },
  { symbol: "÷", label: "Dấu chia" },
  { symbol: "∞", label: "Vô cực" },
  { symbol: "…", shortcut: "...", label: "Ba chấm" },
  { symbol: "♀", label: "Nữ" },
  { symbol: "♂", label: "Nam" },
];

const TABLE_CELL_BG_COLORS = [
  { label: "Mặc định", value: "" },
  { label: "Xám nhạt", value: "#f1f5f9" },
  { label: "Xanh dương nhạt", value: "#eff6ff" },
  { label: "Xanh lá nhạt", value: "#f0fdf4" },
  { label: "Vàng nhạt", value: "#fefce8" },
  { label: "Hồng nhạt", value: "#fff1f2" },
];

type IntoContainerKind =
  | "toggle"
  | "callout"
  | "blockquote"
  | "list"
  | "merge-paragraph";

type DropTarget =
  | {
      mode: "reorder";
      insertPos: number;
      lineTop: number;
      lineLeft: number;
      lineWidth: number;
    }
  | {
      mode: "into-cell";
      cellPos: number;
      label: string;
      rect: { top: number; left: number; width: number; height: number };
    }
  | {
      mode: "into";
      targetPos: number;
      containerKind: IntoContainerKind;
      label: string;
      rect: { top: number; left: number; width: number; height: number };
    }
  | {
      mode: "left" | "right";
      targetPos: number;
      rect: { top: number; left: number; height: number };
      label: string;
    };

interface DraggableBlockInfo {
  pos: number;
  size: number;
  depth: number;
  nodeName: string;
  parentName: string;
  dom: HTMLElement;
  rect: DOMRect;
}

interface TableCellInfo {
  pos: number;
  size: number;
  nodeName: "tableCell" | "tableHeader";
  dom: HTMLElement;
  rect: DOMRect;
}

interface SelectedBlockOverlay {
  pos: number;
  top: number;
  left: number;
  width: number;
  height: number;
}

type LastColorAction =
  | { kind: "text"; value: string }
  | { kind: "highlight"; value: string }
  | { kind: "cellBg"; value: string };

const LAST_COLOR_STORAGE_KEY = "nutroi_last_color_action_v1";
const BLOCK_CLIPBOARD_STORAGE_KEY = "nutroi_block_clipboard_v1";

interface CommentThreadState {
  commentId: string;
  entries: CommentEntry[];
  quotedText: string;
  top: number;
  left: number;
}

interface CommentComposerState {
  from: number;
  to: number;
  quotedText: string;
  top: number;
  left: number;
}

interface NotionSectionEditorProps {
  initialHtml: string;
  onChange: (html: string) => void;
  onSaveShortcut?: () => void;
  placeholder?: string;
  minHeightClass?: string;
  openFindRef?: React.MutableRefObject<((withReplace?: boolean) => void) | null>;
  currentMember?: {
    id: string;
    name: string;
    color?: string;
  };
}

export function NotionSectionEditor({
  initialHtml,
  onChange,
  onSaveShortcut,
  placeholder = "Gõ / để chèn nhanh khối, hoặc dán từ Notion / Word / PDF / ảnh...",
  minHeightClass = "min-h-[180px]",
  openFindRef,
  currentMember,
}: NotionSectionEditorProps) {
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [highlightMenuOpen, setHighlightMenuOpen] = useState(false);
  const [calloutMenuOpen, setCalloutMenuOpen] = useState(false);
  const [imageMenuOpen, setImageMenuOpen] = useState(false);
  const [mathMenuOpen, setMathMenuOpen] = useState(false);
  const [caseMenuOpen, setCaseMenuOpen] = useState(false);
  const [symbolMenuOpen, setSymbolMenuOpen] = useState(false);
  const [linkMenuOpen, setLinkMenuOpen] = useState(false);
  const [tableMenuOpen, setTableMenuOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState("");
  const [mathMode, setMathMode] = useState<"inline" | "block">("inline");
  const [mathLatexInput, setMathLatexInput] = useState("");
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [uploadingImg, setUploadingImg] = useState(false);
  const [mirroringNotice, setMirroringNotice] = useState<string | null>(null);
  const [attachmentNotice, setAttachmentNotice] = useState<string | null>(null);
  const [quickToast, setQuickToast] = useState<string | null>(null);
  const quickToastTimerRef = useRef<number | null>(null);

  // Last-used color / highlight / cell-bg for Ctrl+Shift+H quick apply
  const lastColorActionRef = useRef<LastColorAction>({
    kind: "highlight",
    value: "#FEF08A",
  });
  const [lastColorAction, setLastColorAction] = useState<LastColorAction>({
    kind: "highlight",
    value: "#FEF08A",
  });

  // Inline comment composer & thread popover state
  const [commentComposer, setCommentComposer] =
    useState<CommentComposerState | null>(null);
  const [activeCommentThread, setActiveCommentThread] =
    useState<CommentThreadState | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [replyDraft, setReplyDraft] = useState("");
  const [commentsMenuOpen, setCommentsMenuOpen] = useState(false);

  const showQuickToast = useCallback((msg: string) => {
    setQuickToast(msg);
    if (quickToastTimerRef.current !== null) {
      window.clearTimeout(quickToastTimerRef.current);
    }
    quickToastTimerRef.current = window.setTimeout(() => {
      setQuickToast(null);
      quickToastTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(LAST_COLOR_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as LastColorAction;
        if (parsed && typeof parsed.kind === "string" && typeof parsed.value === "string") {
          lastColorActionRef.current = parsed;
          setLastColorAction(parsed);
        }
      }
    } catch {
      // ignore storage error
    }
    return () => {
      if (quickToastTimerRef.current !== null) {
        window.clearTimeout(quickToastTimerRef.current);
      }
    };
  }, []);

  const recordLastColorAction = useCallback((action: LastColorAction) => {
    lastColorActionRef.current = action;
    setLastColorAction(action);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(LAST_COLOR_STORAGE_KEY, JSON.stringify(action));
      } catch {
        // ignore storage error
      }
    }
  }, []);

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
  const [bubblePos, setBubblePos] = useState<{
    top: number;
    left: number;
    placement: "above" | "below";
    selTop: number;
    selBottom: number;
    midX: number;
  }>({ top: 0, left: 0, placement: "above", selTop: 0, selBottom: 0, midX: 0 });
  const [bubbleTurnOpen, setBubbleTurnOpen] = useState(false);
  const [bubbleCaseOpen, setBubbleCaseOpen] = useState(false);
  const [bubbleColorOpen, setBubbleColorOpen] = useState(false);
  const [bubbleHighlightOpen, setBubbleHighlightOpen] = useState(false);
  const [bubbleLinkOpen, setBubbleLinkOpen] = useState(false);
  const [bubbleLinkUrl, setBubbleLinkUrl] = useState("");

  // Block Action Handle (+ and ⋮⋮), Multi-Block Selection & Pointer Drag-Drop state
  const [blockHandle, setBlockHandle] = useState<{
    top: number;
    left: number;
    blockPos: number;
    blockSize: number;
    nodeName: string;
    parentName: string;
  } | null>(null);
  const [blockMenuOpen, setBlockMenuOpen] = useState(false);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const [draggingBlockPos, setDraggingBlockPos] = useState<number | null>(null);
  const [dragGhost, setDragGhost] = useState<{
    x: number;
    y: number;
    count: number;
    label: string;
  } | null>(null);
  const [selectedBlockPositions, setSelectedBlockPositions] = useState<number[]>([]);
  const [selectedBlockOverlays, setSelectedBlockOverlays] = useState<
    SelectedBlockOverlay[]
  >([]);
  const [textSpannedBlockPositions, setTextSpannedBlockPositions] = useState<
    number[]
  >([]);
  const [marqueeRect, setMarqueeRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const selectedBlockPositionsRef = useRef<number[]>([]);
  selectedBlockPositionsRef.current = selectedBlockPositions;
  const runMultiBlockBatchRef = useRef<
    (action: "callout" | "toggle" | "duplicate" | "delete") => void
  >(() => {});
  const selectionAnchorPosRef = useRef<number | null>(null);
  const dragBlockRef = useRef<{
    positions: number[];
    ranges: Array<{ from: number; to: number }>;
    domEls: HTMLElement[];
  } | null>(null);
  const dropTargetRef = useRef<DropTarget | null>(null);
  const isPointerDraggingRef = useRef(false);
  const isPointerSelectingRef = useRef(false);
  const suppressNextGripClickRef = useRef(false);

  // Find & Replace state (Ctrl+F / Ctrl+H)
  const [findOpen, setFindOpen] = useState(false);
  const findOpenRef = useRef(false);
  findOpenRef.current = findOpen;
  const [showReplace, setShowReplace] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [replaceQuery, setReplaceQuery] = useState("");
  const [findCaseSensitive, setFindCaseSensitive] = useState(false);
  const [findMatchIdx, setFindMatchIdx] = useState(0);
  const [findMatches, setFindMatches] = useState<
    Array<{ from: number; to: number }>
  >([]);
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const toolbarLinkInputRef = useRef<HTMLInputElement | null>(null);
  const bubbleLinkInputRef = useRef<HTMLInputElement | null>(null);
  const pendingCleanEnterRef = useRef(false);

  const onSaveShortcutRef = useRef(onSaveShortcut);
  onSaveShortcutRef.current = onSaveShortcut;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const editorContainerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);
  const lastBlockHandleRef = useRef<{
    blockPos: number;
    top: number;
    left: number;
  } | null>(null);
  const mouseRafRef = useRef<number | null>(null);
  const bubbleOpenRef = useRef(false);
  bubbleOpenRef.current = bubbleOpen;
  const bubbleMenuRef = useRef<HTMLDivElement | null>(null);
  const lastBubblePosRef = useRef<{
    top: number;
    left: number;
    placement: "above" | "below";
  }>({ top: 0, left: 0, placement: "above" });

  // After BubbleMenu renders, verify its actual wrapped dimensions so it never overlaps selected text or clips off-screen
  useEffect(() => {
    if (!bubbleOpen || !bubbleMenuRef.current) return;
    const rect = bubbleMenuRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const GAP = 10;
    const toolbarBottom =
      toolbarRef.current?.getBoundingClientRect().bottom ?? 56;
    const minSafeTop = Math.max(8, toolbarBottom + 8);
    const maxSafeBottom = window.innerHeight - 64;

    let nextTop = bubblePos.top;
    let nextPlacement = bubblePos.placement;
    const nextLeft = Math.min(
      Math.max(8, window.innerWidth - rect.width - 8),
      Math.max(8, bubblePos.midX - rect.width / 2)
    );

    if (nextPlacement === "above" && rect.top < minSafeTop) {
      if (bubblePos.selBottom + GAP + rect.height <= maxSafeBottom) {
        nextPlacement = "below";
        nextTop = bubblePos.selBottom + GAP;
      } else {
        nextTop = Math.max(minSafeTop + rect.height, bubblePos.selTop - GAP);
      }
    } else if (nextPlacement === "below" && rect.bottom > maxSafeBottom) {
      if (bubblePos.selTop - GAP - rect.height >= minSafeTop) {
        nextPlacement = "above";
        nextTop = bubblePos.selTop - GAP;
      }
    }

    if (
      Math.abs(nextTop - bubblePos.top) >= 2 ||
      Math.abs(nextLeft - bubblePos.left) >= 2 ||
      nextPlacement !== bubblePos.placement
    ) {
      lastBubblePosRef.current = {
        top: nextTop,
        left: nextLeft,
        placement: nextPlacement,
      };
      setBubblePos((prev) => ({
        ...prev,
        top: nextTop,
        left: nextLeft,
        placement: nextPlacement,
      }));
    }
  }, [bubbleOpen, bubblePos]);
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
    setCaseMenuOpen(false);
    setSymbolMenuOpen(false);
    setLinkMenuOpen(false);
    setTableMenuOpen(false);
    setBlockMenuOpen(false);
    setCommentsMenuOpen(false);
  }, []);

  // Smart HTML insertion that preserves formatting & prevents unwanted splitting when pasting into existing blocks/bullets
  const insertCleanedHtmlSmart = useCallback(
    (
      ed: NonNullable<ReturnType<typeof useEditor>>,
      cleanedHtml: string
    ) => {
      const trimmed = cleanedHtml.trim();
      if (!trimmed) return;

      if (typeof window !== "undefined" && typeof DOMParser !== "undefined") {
        const doc = new DOMParser().parseFromString(trimmed, "text/html");
        // Remove empty leading/trailing <p> nodes that create ghost bullets
        while (
          doc.body.firstElementChild &&
          doc.body.firstElementChild.tagName === "P" &&
          !(doc.body.firstElementChild.textContent || "").trim() &&
          !doc.body.firstElementChild.querySelector(
            "img, [data-math-inline], [data-math-block]"
          )
        ) {
          doc.body.firstElementChild.remove();
        }
        while (
          doc.body.lastElementChild &&
          doc.body.lastElementChild.tagName === "P" &&
          !(doc.body.lastElementChild.textContent || "").trim() &&
          !doc.body.lastElementChild.querySelector(
            "img, [data-math-inline], [data-math-block]"
          )
        ) {
          doc.body.lastElementChild.remove();
        }

        const { selection } = ed.state;
        const { $from } = selection;
        const onlyEl =
          doc.body.children.length === 1 ? doc.body.firstElementChild : null;

        // If pasting a single <p> into an existing non-empty paragraph/list item, insert inline so it doesn't split into a new item
        if (
          onlyEl &&
          onlyEl.tagName === "P" &&
          $from.parent.isTextblock &&
          $from.parent.content.size > 0
        ) {
          const inlineHtml = onlyEl.innerHTML.trim();
          if (inlineHtml) {
            ed.chain().focus().insertContent(inlineHtml).run();
            return;
          }
        }

        const finalHtml = doc.body.innerHTML.trim();
        if (finalHtml) {
          ed.chain().focus().insertContent(finalHtml).run();
          return;
        }
      }

      ed.chain().focus().insertContent(trimmed).run();
    },
    []
  );

  // Copy 1 or more selected blocks (including full large tables) to system clipboard + sessionStorage fallback
  const copyBlocksToClipboard = useCallback(
    async (positions: number[], customLabel?: string) => {
      const ed = editorRef.current;
      if (!ed || positions.length === 0) return;
      const { doc, schema } = ed.state;

      const sorted = Array.from(new Set(positions)).sort((a, b) => a - b);
      const entries: Array<{
        pos: number;
        end: number;
        node: NonNullable<ReturnType<typeof doc.nodeAt>>;
        parentName: string;
      }> = [];
      for (const p of sorted) {
        if (p < 0 || p >= doc.content.size) continue;
        const n = doc.nodeAt(p);
        if (!n) continue;
        const end = p + n.nodeSize;
        if (entries.some((e) => p >= e.pos && end <= e.end)) continue;
        const $p = doc.resolve(p);
        entries.push({
          pos: p,
          end,
          node: n,
          parentName: $p.depth > 0 ? $p.parent.type.name : "doc",
        });
      }
      if (entries.length === 0) return;

      // Group consecutive list items into proper list wrappers
      type PMNode = (typeof entries)[number]["node"];
      const nodes: PMNode[] = [];
      let pendingListType: "bulletList" | "orderedList" | "taskList" | null = null;
      let pendingItems: PMNode[] = [];
      const flushList = () => {
        if (pendingListType && pendingItems.length > 0 && schema.nodes[pendingListType]) {
          nodes.push(schema.nodes[pendingListType].create(null, pendingItems));
        }
        pendingListType = null;
        pendingItems = [];
      };
      for (const e of entries) {
        if (e.node.type.name === "listItem" || e.node.type.name === "taskItem") {
          const desired: "bulletList" | "orderedList" | "taskList" =
            e.node.type.name === "taskItem"
              ? "taskList"
              : e.parentName === "orderedList"
              ? "orderedList"
              : "bulletList";
          if (pendingListType && pendingListType !== desired) flushList();
          pendingListType = desired;
          pendingItems.push(e.node);
        } else {
          flushList();
          nodes.push(e.node);
        }
      }
      flushList();

      const serializer = DOMSerializer.fromSchema(schema);
      const container = document.createElement("div");
      container.appendChild(serializer.serializeFragment(Fragment.from(nodes)));
      const html = container.innerHTML;
      const plain = nodes.map((n) => n.textContent).join("\n\n");

      try {
        window.sessionStorage.setItem(
          BLOCK_CLIPBOARD_STORAGE_KEY,
          JSON.stringify({ html, plain, count: entries.length, savedAt: Date.now() })
        );
      } catch {
        // ignore quota errors for huge blocks
      }

      let copiedToSystem = false;
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        typeof ClipboardItem !== "undefined"
      ) {
        try {
          await navigator.clipboard.write([
            new ClipboardItem({
              "text/html": new Blob([html], { type: "text/html" }),
              "text/plain": new Blob([plain], { type: "text/plain" }),
            }),
          ]);
          copiedToSystem = true;
        } catch {
          // fallback below
        }
      }

      if (!copiedToSystem && typeof document !== "undefined") {
        try {
          const temp = document.createElement("div");
          temp.setAttribute("contenteditable", "true");
          temp.style.position = "fixed";
          temp.style.left = "-99999px";
          temp.style.top = "0";
          temp.style.opacity = "0";
          temp.innerHTML = html;
          document.body.appendChild(temp);
          const range = document.createRange();
          range.selectNodeContents(temp);
          const sel = window.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(range);
          document.execCommand("copy");
          sel?.removeAllRanges();
          document.body.removeChild(temp);
        } catch {
          // sessionStorage fallback still works for in-app Paste button
        }
      }

      showQuickToast(
        customLabel ||
          (entries.length === 1 && entries[0].node.type.name === "table"
            ? "Đã sao chép toàn bộ bảng"
            : `Đã sao chép ${entries.length} khối`)
      );
    },
    [showQuickToast]
  );

  // Paste blocks/content from system clipboard or internal block clipboard at target position
  const pasteBlocksAt = useCallback(
    async (insertPos?: number) => {
      const ed = editorRef.current;
      if (!ed) return;

      let html = "";
      let plain = "";

      if (typeof navigator !== "undefined" && navigator.clipboard) {
        if (typeof navigator.clipboard.read === "function") {
          try {
            const items = await navigator.clipboard.read();
            for (const item of items) {
              if (item.types.includes("text/html")) {
                const blob = await item.getType("text/html");
                html = await blob.text();
              }
              if (item.types.includes("text/plain")) {
                const blob = await item.getType("text/plain");
                plain = await blob.text();
              }
            }
          } catch {
            // permission denied or unsupported -> try readText / sessionStorage
          }
        }
        if (!html && !plain && typeof navigator.clipboard.readText === "function") {
          try {
            plain = await navigator.clipboard.readText();
          } catch {
            // fallback to sessionStorage
          }
        }
      }

      if (!html && !plain && typeof window !== "undefined") {
        try {
          const raw = window.sessionStorage.getItem(BLOCK_CLIPBOARD_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as { html?: string; plain?: string };
            html = parsed.html || "";
            plain = parsed.plain || "";
          }
        } catch {
          // ignore
        }
      }

      if (!html && !plain) {
        showQuickToast("Chưa có nội dung trong bộ nhớ tạm");
        return;
      }

      const contentToInsert = html.trim()
        ? sanitizePastedHtml(html, { splitBr: false })
        : sanitizePastedHtml(markdownToHtml(plain), { splitBr: false });

      if (!contentToInsert) return;

      if (typeof insertPos === "number") {
        const safePos = Math.max(0, Math.min(ed.state.doc.content.size, insertPos));
        ed.chain().focus().insertContentAt(safePos, contentToInsert).run();
      } else {
        insertCleanedHtmlSmart(ed, contentToInsert);
      }

      setSelectedBlockPositions([]);
      selectionAnchorPosRef.current = null;
      showQuickToast("Đã dán nội dung");
    },
    [insertCleanedHtmlSmart, showQuickToast]
  );

  // 1-click copy entire enclosing table (works even for very large tables)
  const copyCurrentTable = useCallback(() => {
    const ed = editorRef.current;
    if (!ed) return;
    const { $from } = ed.state.selection;
    for (let d = $from.depth; d >= 1; d -= 1) {
      if ($from.node(d).type.name === "table") {
        const tablePos = $from.before(d);
        void copyBlocksToClipboard([tablePos], "Đã sao chép toàn bộ bảng");
        return;
      }
    }
  }, [copyBlocksToClipboard]);

  // Ctrl+Shift+H: Quick apply last-used text color, highlight, or table cell bg
  // Supports: selected text, multi-selected blocks, or entire current block when cursor is collapsed
  const applyLastColorAction = useCallback(() => {
    const ed = editorRef.current;
    if (!ed) return;
    const action = lastColorActionRef.current;
    const { state } = ed;
    const { selection, doc, schema } = state;

    // 1. Multi-selected blocks via marquee / Shift+Click / Ctrl+Click
    const multiPositions = selectedBlockPositionsRef.current;
    if (multiPositions.length > 0) {
      const tr = state.tr;
      const highlightMark = schema.marks.highlight;
      const textStyleMark = schema.marks.textStyle;

      for (const pos of multiPositions) {
        if (pos < 0 || pos >= doc.content.size) continue;
        const node = doc.nodeAt(pos);
        if (!node) continue;
        const from = pos;
        const to = pos + node.nodeSize;
        if (action.kind === "text" && textStyleMark) {
          if (action.value) {
            tr.addMark(from, to, textStyleMark.create({ color: action.value }));
          } else {
            tr.removeMark(from, to, textStyleMark);
          }
        } else if (highlightMark) {
          if (action.value) {
            tr.addMark(from, to, highlightMark.create({ color: action.value }));
          } else {
            tr.removeMark(from, to, highlightMark);
          }
        }
      }
      if (tr.steps.length > 0) {
        ed.view.dispatch(tr);
        showQuickToast(`Đã tô nhanh ${multiPositions.length} khối (Ctrl+Shift+H)`);
      }
      return;
    }

    // 2. Table cell background if last action was cellBg and cursor is in table
    if (action.kind === "cellBg" && ed.isActive("table")) {
      ed.chain()
        .focus()
        .setCellAttribute("backgroundColor", action.value || null)
        .run();
      showQuickToast("Đã tô nhanh màu ô bảng (Ctrl+Shift+H)");
      return;
    }

    // 3. Text selection or collapsed cursor (apply to entire current block!)
    const wasEmpty = selection.empty;
    const origPos = selection.from;
    if (wasEmpty) {
      const { $from } = selection;
      if (!$from.parent.isTextblock || $from.parent.content.size === 0) return;
      const blockStart = $from.start();
      const blockEnd = $from.end();
      const chain = ed.chain().focus().setTextSelection({ from: blockStart, to: blockEnd });
      if (action.kind === "text") {
        if (action.value) chain.setColor(action.value);
        else chain.unsetColor();
      } else {
        if (action.value) chain.setHighlight({ color: action.value });
        else chain.unsetHighlight();
      }
      chain.setTextSelection(origPos).run();
      showQuickToast("Đã tô nhanh cả khối theo màu gần nhất (Ctrl+Shift+H)");
      return;
    }

    if (action.kind === "text") {
      if (action.value) ed.chain().focus().setColor(action.value).run();
      else ed.chain().focus().unsetColor().run();
      showQuickToast("Đã áp dụng màu chữ gần nhất (Ctrl+Shift+H)");
    } else {
      if (action.value) {
        ed.chain().focus().setHighlight({ color: action.value }).run();
      } else {
        ed.chain().focus().unsetHighlight().run();
      }
      showQuickToast("Đã tô sáng theo màu gần nhất (Ctrl+Shift+H)");
    }
  }, [showQuickToast]);

  // Inline Comment helpers
  const openCommentComposer = useCallback(() => {
    const ed = editorRef.current;
    if (!ed) return;
    const { from, to, empty } = ed.state.selection;
    if (empty) {
      showQuickToast("Hãy tô chọn đoạn chữ cần bình luận");
      return;
    }
    const quotedText = ed.state.doc.textBetween(from, to, " ").trim();
    if (!quotedText) return;

    const coords = ed.view.coordsAtPos(to);
    const popWidth = 310;
    const left = Math.min(
      window.innerWidth - popWidth - 12,
      Math.max(12, coords.left - popWidth / 2)
    );
    const top = Math.min(window.innerHeight - 210, Math.max(68, coords.bottom + 10));

    setBubbleOpen(false);
    setActiveCommentThread(null);
    setCommentDraft("");
    setCommentComposer({
      from,
      to,
      quotedText: quotedText.slice(0, 140),
      top,
      left,
    });
  }, [showQuickToast]);

  const submitNewComment = useCallback(() => {
    const ed = editorRef.current;
    if (!ed || !commentComposer) return;
    const text = commentDraft.trim();
    if (!text) return;

    const commentId = `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const entry: CommentEntry = {
      id: `c_${Date.now()}`,
      authorId: currentMember?.id || "member",
      authorName: currentMember?.name || "Thành viên",
      authorColor: currentMember?.color || "#2563EB",
      text,
      createdAt: new Date().toISOString(),
    };

    ed.chain()
      .focus()
      .setTextSelection({ from: commentComposer.from, to: commentComposer.to })
      .setMark("comment", {
        commentId,
        comments: JSON.stringify([entry]),
      })
      .setTextSelection(commentComposer.to)
      .run();

    setCommentComposer(null);
    setCommentDraft("");
    showQuickToast("Đã thêm bình luận");
  }, [commentComposer, commentDraft, currentMember, showQuickToast]);

  const openCommentThreadById = useCallback(
    (commentId: string, anchorRect?: DOMRect) => {
      const ed = editorRef.current;
      if (!ed || !commentId) return;

      let entries: CommentEntry[] = [];
      let quotedParts: string[] = [];
      let firstPos = -1;

      ed.state.doc.descendants((node, pos) => {
        if (!node.isText) return;
        const mark = node.marks.find(
          (m) => m.type.name === "comment" && m.attrs.commentId === commentId
        );
        if (mark) {
          if (firstPos === -1) firstPos = pos;
          if (entries.length === 0) {
            entries = parseCommentEntries(String(mark.attrs.comments || "[]"));
          }
          if (node.text) quotedParts.push(node.text);
        }
      });

      if (firstPos === -1) return;

      const popWidth = 320;
      let left = 24;
      let top = 110;
      if (anchorRect) {
        left = Math.min(
          window.innerWidth - popWidth - 12,
          Math.max(12, anchorRect.left)
        );
        top = Math.min(window.innerHeight - 280, Math.max(68, anchorRect.bottom + 8));
      } else {
        try {
          const coords = ed.view.coordsAtPos(firstPos);
          left = Math.min(
            window.innerWidth - popWidth - 12,
            Math.max(12, coords.left)
          );
          top = Math.min(window.innerHeight - 280, Math.max(68, coords.bottom + 8));
        } catch {
          // keep fallback
        }
      }

      setCommentComposer(null);
      setReplyDraft("");
      setActiveCommentThread({
        commentId,
        entries,
        quotedText: quotedParts.join("").trim().slice(0, 140),
        top,
        left,
      });
    },
    []
  );

  const updateCommentThreadEntries = useCallback(
    (commentId: string, nextEntries: CommentEntry[]) => {
      const ed = editorRef.current;
      if (!ed) return;
      const { state } = ed;
      const commentMarkType = state.schema.marks.comment;
      if (!commentMarkType) return;

      const tr = state.tr;
      const ranges: Array<{ from: number; to: number }> = [];
      state.doc.descendants((node, pos) => {
        if (!node.isText) return;
        const mark = node.marks.find(
          (m) => m.type.name === "comment" && m.attrs.commentId === commentId
        );
        if (mark) {
          ranges.push({ from: pos, to: pos + node.nodeSize });
        }
      });
      if (ranges.length === 0) return;

      for (const r of ranges) {
        tr.removeMark(r.from, r.to, commentMarkType);
        if (nextEntries.length > 0) {
          tr.addMark(
            r.from,
            r.to,
            commentMarkType.create({
              commentId,
              comments: JSON.stringify(nextEntries),
            })
          );
        }
      }
      ed.view.dispatch(tr);

      if (nextEntries.length === 0) {
        setActiveCommentThread(null);
        showQuickToast("Đã xóa / đóng bình luận");
      } else {
        setActiveCommentThread((prev) =>
          prev && prev.commentId === commentId
            ? { ...prev, entries: nextEntries }
            : prev
        );
      }
    },
    [showQuickToast]
  );

  const submitCommentReply = useCallback(() => {
    if (!activeCommentThread) return;
    const text = replyDraft.trim();
    if (!text) return;
    const nextEntry: CommentEntry = {
      id: `c_${Date.now()}`,
      authorId: currentMember?.id || "member",
      authorName: currentMember?.name || "Thành viên",
      authorColor: currentMember?.color || "#2563EB",
      text,
      createdAt: new Date().toISOString(),
    };
    updateCommentThreadEntries(activeCommentThread.commentId, [
      ...activeCommentThread.entries,
      nextEntry,
    ]);
    setReplyDraft("");
  }, [activeCommentThread, replyDraft, currentMember, updateCommentThreadEntries]);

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
    // Suppress BubbleMenu during active pointer drag so mid-drag re-renders never disrupt text selection,
    // and hide text BubbleMenu when ProseMirror CellSelection (multi-cell box) is active.
    const isCellSelection = "$anchorCell" in selection;
    if (isPointerSelectingRef.current || findOpenRef.current) {
      if (bubbleOpenRef.current) {
        setBubbleOpen(false);
      }
      return;
    }

    if (
      !empty &&
      !isCellSelection &&
      !ed.isActive("image") &&
      !ed.isActive("mathInline") &&
      !ed.isActive("mathBlock")
    ) {
      try {
        const start = view.coordsAtPos(from);
        const end = view.coordsAtPos(to);
        let topY = Math.min(start.top, end.top);
        let bottomY = Math.max(start.bottom, end.bottom);
        let midX = (start.left + end.left) / 2;

        // Prefer exact DOM selection bounding box (handles multi-line wrapped selections accurately)
        const domSel = window.getSelection();
        if (domSel && domSel.rangeCount > 0) {
          const domRect = domSel.getRangeAt(0).getBoundingClientRect();
          if (domRect && (domRect.width > 0 || domRect.height > 0)) {
            topY = domRect.top;
            bottomY = domRect.bottom;
            midX = domRect.left + domRect.width / 2;
          }
        }

        const measuredWidth = bubbleMenuRef.current?.offsetWidth || 0;
        const measuredHeight = bubbleMenuRef.current?.offsetHeight || 0;
        const menuWidth =
          measuredWidth > 0
            ? Math.min(measuredWidth, window.innerWidth - 16)
            : Math.min(460, window.innerWidth - 16);
        const menuHeight =
          measuredHeight > 0
            ? measuredHeight
            : window.innerWidth < 680
            ? 88
            : 44;

        const clampedLeft = Math.min(
          Math.max(8, window.innerWidth - menuWidth - 8),
          Math.max(8, midX - menuWidth / 2)
        );
        const GAP = 10;
        const toolbarBottom =
          toolbarRef.current?.getBoundingClientRect().bottom ?? 56;
        const minSafeTop = Math.max(8, toolbarBottom + 8);
        const maxSafeBottom = window.innerHeight - 64;

        let placement: "above" | "below" = "above";
        let anchorTop = topY - GAP;

        if (topY - GAP - menuHeight >= minSafeTop) {
          placement = "above";
          anchorTop = topY - GAP;
        } else if (bottomY + GAP + menuHeight <= maxSafeBottom) {
          placement = "below";
          anchorTop = bottomY + GAP;
        } else {
          const spaceAbove = topY - minSafeTop;
          const spaceBelow = maxSafeBottom - bottomY;
          if (spaceBelow >= spaceAbove) {
            placement = "below";
            anchorTop = Math.min(
              Math.max(minSafeTop, maxSafeBottom - menuHeight),
              bottomY + GAP
            );
          } else {
            placement = "above";
            anchorTop = Math.max(minSafeTop + menuHeight, topY - GAP);
          }
        }

        if (
          Math.abs(anchorTop - lastBubblePosRef.current.top) >= 2 ||
          Math.abs(clampedLeft - lastBubblePosRef.current.left) >= 2 ||
          placement !== lastBubblePosRef.current.placement
        ) {
          lastBubblePosRef.current = {
            top: anchorTop,
            left: clampedLeft,
            placement,
          };
          setBubblePos({
            top: anchorTop,
            left: clampedLeft,
            placement,
            selTop: topY,
            selBottom: bottomY,
            midX,
          });
        }
        if (!bubbleOpenRef.current) setBubbleOpen(true);

        // Detect if text selection spans 2+ blocks so user can drag all highlighted blocks at once
        const spanned: Array<{ pos: number; end: number }> = [];
        state.doc.descendants((node, pos, parent) => {
          if (!node.isBlock) return false;
          const end = pos + node.nodeSize;
          if (end <= from || pos >= to) return false;
          const name = node.type.name;
          const parentName = parent?.type.name || "doc";
          if (
            name === "toggleSummary" ||
            name === "toggleContent" ||
            name === "columnItem" ||
            name === "columnGroup" ||
            name === "tableRow" ||
            name === "tableCell" ||
            name === "tableHeader" ||
            name === "bulletList" ||
            name === "orderedList" ||
            name === "taskList"
          ) {
            return true;
          }
          if (
            (parentName === "listItem" || parentName === "taskItem") &&
            name === "paragraph"
          ) {
            return false;
          }
          if (
            parentName === "callout" &&
            parent &&
            parent.childCount === 1 &&
            name === "paragraph"
          ) {
            return false;
          }
          spanned.push({ pos, end });
          return false;
        });
        const nextSpanned = spanned.length >= 2 ? spanned.map((s) => s.pos) : [];
        setTextSpannedBlockPositions((prev) =>
          prev.length === nextSpanned.length &&
          prev.every((v, i) => v === nextSpanned[i])
            ? prev
            : nextSpanned
        );
      } catch {
        if (bubbleOpenRef.current) setBubbleOpen(false);
        setTextSpannedBlockPositions((prev) => (prev.length === 0 ? prev : []));
      }
    } else {
      if (bubbleOpenRef.current) {
        setBubbleOpen(false);
        setBubbleTurnOpen(false);
        setBubbleCaseOpen(false);
        setBubbleColorOpen(false);
        setBubbleHighlightOpen(false);
        setBubbleLinkOpen(false);
      }
      setTextSpannedBlockPositions((prev) => (prev.length === 0 ? prev : []));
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

  const openLinkBar = useCallback(() => {
    const ed = editorRef.current;
    if (!ed) return;
    closeAllMenus();
    if (ed.isActive("link") && ed.state.selection.empty) {
      ed.chain().focus().extendMarkRange("link").run();
    }
    const currentHref = String(ed.getAttributes("link").href || "");
    const { empty } = ed.state.selection;
    if (!empty) {
      updateSlashAndBubble();
      setBubbleLinkUrl(currentHref);
      setBubbleLinkOpen(true);
      setBubbleTurnOpen(false);
      setBubbleCaseOpen(false);
      setBubbleColorOpen(false);
      setBubbleHighlightOpen(false);
      requestAnimationFrame(() => {
        bubbleLinkInputRef.current?.focus();
        bubbleLinkInputRef.current?.select();
      });
    } else {
      setLinkUrlInput(currentHref);
      setLinkMenuOpen(true);
      requestAnimationFrame(() => {
        toolbarLinkInputRef.current?.focus();
        toolbarLinkInputRef.current?.select();
      });
    }
  }, [closeAllMenus, updateSlashAndBubble]);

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

  const collectDraggableBlocks = useCallback((): DraggableBlockInfo[] => {
    const ed = editorRef.current;
    if (!ed) return [];
    const { doc } = ed.state;
    const result: DraggableBlockInfo[] = [];

    doc.descendants((node, pos, parent) => {
      if (!node.isBlock) return false;
      const name = node.type.name;
      const parentName = parent?.type.name || "doc";

      // Structural wrappers whose children are individually draggable
      if (
        name === "toggleSummary" ||
        name === "toggleContent" ||
        name === "columnItem" ||
        name === "columnGroup" ||
        name === "tableRow" ||
        name === "tableCell" ||
        name === "tableHeader" ||
        name === "bulletList" ||
        name === "orderedList" ||
        name === "taskList"
      ) {
        return true;
      }

      // Inside a listItem / taskItem, the item itself is the block, not its inner <p>
      if (
        (parentName === "listItem" || parentName === "taskItem") &&
        name === "paragraph"
      ) {
        return false;
      }

      // Inside a single-paragraph callout, treat the callout itself as the block
      if (
        parentName === "callout" &&
        parent &&
        parent.childCount === 1 &&
        name === "paragraph"
      ) {
        return false;
      }

      const dom = ed.view.nodeDOM(pos);
      if (dom instanceof HTMLElement) {
        const rect = dom.getBoundingClientRect();
        if (rect.height > 0 && rect.width > 0) {
          result.push({
            pos,
            size: node.nodeSize,
            depth: doc.resolve(pos).depth,
            nodeName: name,
            parentName,
            dom,
            rect,
          });
        }
      }

      // Descend into toggleBlock, callout, blockquote, and nested list items so sub-items are individually draggable
      return (
        name === "toggleBlock" ||
        name === "callout" ||
        name === "blockquote" ||
        ((name === "listItem" || name === "taskItem") && node.childCount > 1)
      );
    });

    return result;
  }, []);

  const collectTableCells = useCallback((): TableCellInfo[] => {
    const ed = editorRef.current;
    if (!ed) return [];
    const { doc } = ed.state;
    const cells: TableCellInfo[] = [];

    doc.descendants((node, pos) => {
      const name = node.type.name;
      if (name === "tableCell" || name === "tableHeader") {
        const dom = ed.view.nodeDOM(pos);
        if (dom instanceof HTMLElement) {
          const rect = dom.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            cells.push({
              pos,
              size: node.nodeSize,
              nodeName: name,
              dom,
              rect,
            });
          }
        }
        return false;
      }
      return true;
    });

    return cells;
  }, []);

  // Recompute visual highlight overlays for multi-selected blocks
  const refreshSelectedOverlays = useCallback((positions: number[]) => {
    const ed = editorRef.current;
    const container = editorContainerRef.current;
    if (!ed || !container || positions.length === 0) {
      setSelectedBlockOverlays([]);
      return;
    }
    const containerRect = container.getBoundingClientRect();
    const overlays: SelectedBlockOverlay[] = [];
    for (const pos of positions) {
      if (pos < 0 || pos >= ed.state.doc.content.size) continue;
      const dom = ed.view.nodeDOM(pos);
      if (dom instanceof HTMLElement) {
        const rect = dom.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          overlays.push({
            pos,
            top: Math.round(rect.top - containerRect.top - 2),
            left: Math.round(rect.left - containerRect.left - 4),
            width: Math.round(rect.width + 8),
            height: Math.round(rect.height + 4),
          });
        }
      }
    }
    setSelectedBlockOverlays(overlays);
  }, []);

  useEffect(() => {
    refreshSelectedOverlays(selectedBlockPositions);
  }, [selectedBlockPositions, refreshSelectedOverlays]);

  const executeMultiDropAction = useCallback(
    (rawFromPositions: number[], target: DropTarget) => {
      const ed = editorRef.current;
      if (!ed || rawFromPositions.length === 0) return;
      const { doc, tr, schema } = ed.state;

      type SourceEntry = {
        fromPos: number;
        fromEnd: number;
        node: NonNullable<ReturnType<typeof doc.nodeAt>>;
        sourceParentName: string;
        sourceParentPos: number;
        sourceParent: ReturnType<typeof doc.resolve>["parent"];
        depth: number;
      };

      // 1. Sort ascending & remove duplicates or nested descendants whose ancestor is already selected
      const sortedUnique = Array.from(new Set(rawFromPositions)).sort(
        (a, b) => a - b
      );
      const entries: SourceEntry[] = [];
      for (const pos of sortedUnique) {
        if (pos < 0 || pos >= doc.content.size) continue;
        const node = doc.nodeAt(pos);
        if (!node) continue;
        const end = pos + node.nodeSize;
        if (entries.some((e) => pos >= e.fromPos && end <= e.fromEnd)) continue;
        const $from = doc.resolve(pos);
        const sourceParent = $from.depth > 0 ? $from.parent : doc;
        entries.push({
          fromPos: pos,
          fromEnd: end,
          node,
          sourceParentName: sourceParent.type.name,
          sourceParentPos: $from.depth > 0 ? $from.before($from.depth) : 0,
          sourceParent,
          depth: $from.depth,
        });
      }
      if (entries.length === 0) return;

      // 2. Prevent dropping onto/into any of the dragged blocks themselves
      const isInsideAnySource = (p: number, inclusiveEnd = false) =>
        entries.some((e) =>
          inclusiveEnd
            ? p >= e.fromPos && p <= e.fromEnd
            : p >= e.fromPos && p < e.fromEnd
        );

      if (target.mode === "reorder") {
        if (isInsideAnySource(target.insertPos, true)) return;
      } else if (target.mode === "into-cell") {
        if (isInsideAnySource(target.cellPos, false)) return;
      } else {
        if (isInsideAnySource(target.targetPos, false)) return;
      }

      // Helper: convert entries into schema-valid block nodes (grouping consecutive listItems!)
      type PMNode = typeof entries[number]["node"];
      const buildBlockNodes = (forTableCell: boolean): PMNode[] => {
        const result: PMNode[] = [];
        let pendingListType: "bulletList" | "orderedList" | "taskList" | null =
          null;
        let pendingListItems: PMNode[] = [];

        const flushList = () => {
          if (pendingListType && pendingListItems.length > 0) {
            const listNodeType = schema.nodes[pendingListType];
            if (listNodeType) {
              result.push(listNodeType.create(null, pendingListItems));
            }
          }
          pendingListType = null;
          pendingListItems = [];
        };

        const pushSanitizedBlock = (n: PMNode) => {
          if (forTableCell) {
            if (n.type.name === "columnGroup") {
              // Flatten multi-column blocks cleanly when dropping inside a table cell
              n.forEach((colItem) => {
                colItem.forEach((inner) => pushSanitizedBlock(inner));
              });
              return;
            }
            if (n.type.name === "table") {
              // ProseMirror tableCell cannot nest a <table>; convert rows into clean paragraphs
              n.forEach((row) => {
                const rowParts: string[] = [];
                row.forEach((cell) => {
                  const t = cell.textContent.trim();
                  if (t) rowParts.push(t);
                });
                const line = rowParts.join(" — ");
                result.push(
                  schema.nodes.paragraph.create(
                    null,
                    line ? schema.text(line) : undefined
                  )
                );
              });
              return;
            }
            // Verify schema allows this block inside tableCell
            const cellType = schema.nodes.tableCell;
            if (cellType && !cellType.contentMatch.matchType(n.type)) {
              const fallbackText = n.textContent.trim();
              result.push(
                schema.nodes.paragraph.create(
                  null,
                  fallbackText ? schema.text(fallbackText) : undefined
                )
              );
              return;
            }
          }
          result.push(n);
        };

        for (const entry of entries) {
          const n = entry.node;
          if (n.type.name === "listItem" || n.type.name === "taskItem") {
            const desiredList: "bulletList" | "orderedList" | "taskList" =
              n.type.name === "taskItem"
                ? "taskList"
                : entry.sourceParentName === "orderedList"
                ? "orderedList"
                : "bulletList";
            if (pendingListType && pendingListType !== desiredList) {
              flushList();
            }
            pendingListType = desiredList;
            pendingListItems.push(n);
          } else {
            flushList();
            pushSanitizedBlock(n);
          }
        }
        flushList();
        return result;
      };

      const asListItemsFor = (
        targetListName: "bulletList" | "orderedList" | "taskList"
      ): PMNode[] | null => {
        const itemTypeName =
          targetListName === "taskList" ? "taskItem" : "listItem";
        const itemType = schema.nodes[itemTypeName];
        if (!itemType) return null;

        const out: PMNode[] = [];
        for (const entry of entries) {
          const n = entry.node;
          if (n.type.name === "listItem" || n.type.name === "taskItem") {
            if (n.type.name === itemTypeName) {
              out.push(n);
            } else {
              out.push(
                itemType.create(
                  itemTypeName === "taskItem" ? { checked: false } : null,
                  n.content
                )
              );
            }
          } else if (n.type.name === "paragraph" || n.type.name === "heading") {
            const p = schema.nodes.paragraph.create(null, n.content);
            out.push(
              itemType.create(
                itemTypeName === "taskItem" ? { checked: false } : null,
                [p]
              )
            );
          } else {
            return null;
          }
        }
        return out.length > 0 ? out : null;
      };

      // 3. Atomic transaction wrapped in try/catch — NEVER dispatches if insertion fails (zero data loss!)
      try {
        // Delete sources from highest pos to lowest pos so earlier positions stay intact
        for (let i = entries.length - 1; i >= 0; i -= 1) {
          const entry = entries[i];
          const curFrom = tr.mapping.map(entry.fromPos);
          const curEnd = tr.mapping.map(entry.fromEnd);
          if (curFrom >= curEnd) continue;

          const $cur = tr.doc.resolve(curFrom);
          const curParent = $cur.depth > 0 ? $cur.parent : tr.doc;
          const curParentName = curParent.type.name;
          const curParentPos = $cur.depth > 0 ? $cur.before($cur.depth) : 0;

          if (
            (curParentName === "bulletList" ||
              curParentName === "orderedList" ||
              curParentName === "taskList") &&
            curParent.childCount === 1
          ) {
            tr.delete(curParentPos, curParentPos + curParent.nodeSize);
          } else if (
            (curParentName === "toggleContent" ||
              curParentName === "callout" ||
              curParentName === "blockquote" ||
              curParentName === "tableCell" ||
              curParentName === "tableHeader") &&
            curParent.childCount === 1
          ) {
            tr.replaceWith(curFrom, curEnd, schema.nodes.paragraph.create());
          } else if (
            curParentName === "columnItem" &&
            curParent.childCount === 1
          ) {
            const grandDepth = $cur.depth - 1;
            const grandParent = grandDepth >= 0 ? $cur.node(grandDepth) : null;
            if (grandParent && grandParent.type.name === "columnGroup") {
              const grandPos = $cur.before(grandDepth);
              const colIdx = $cur.index(grandDepth);
              if (grandParent.childCount <= 2) {
                const otherIdx = colIdx === 0 ? 1 : 0;
                const otherCol = grandParent.child(otherIdx);
                tr.replaceWith(
                  grandPos,
                  grandPos + grandParent.nodeSize,
                  otherCol.content
                );
              } else {
                const remainingCols = [];
                for (let c = 0; c < grandParent.childCount; c += 1) {
                  if (c !== colIdx) remainingCols.push(grandParent.child(c));
                }
                const nextGroup = schema.nodes.columnGroup.create(
                  { columns: remainingCols.length },
                  remainingCols
                );
                tr.replaceWith(
                  grandPos,
                  grandPos + grandParent.nodeSize,
                  nextGroup
                );
              }
            } else {
              tr.replaceWith(curFrom, curEnd, schema.nodes.paragraph.create());
            }
          } else {
            tr.delete(curFrom, curEnd);
          }
        }

        // 4. Insert at mapped target position
        if (target.mode === "into-cell") {
          const mappedCellPos = tr.mapping.map(target.cellPos);
          const cellNode = tr.doc.nodeAt(mappedCellPos);
          if (
            !cellNode ||
            (cellNode.type.name !== "tableCell" &&
              cellNode.type.name !== "tableHeader")
          ) {
            return;
          }
          const safeNodes = buildBlockNodes(true);
          if (safeNodes.length === 0) return;

          const innerStart = mappedCellPos + 1;
          const innerEnd = mappedCellPos + cellNode.nodeSize - 1;
          const isEmptyCell =
            cellNode.childCount === 1 &&
            cellNode.child(0).type.name === "paragraph" &&
            cellNode.child(0).content.size === 0;

          if (isEmptyCell) {
            tr.replaceWith(innerStart, innerEnd, safeNodes);
          } else {
            tr.insert(innerEnd, safeNodes);
          }
          ed.view.dispatch(tr.scrollIntoView());
          return;
        }

        if (target.mode === "reorder") {
          const mappedPos = Math.max(
            0,
            Math.min(tr.doc.content.size, tr.mapping.map(target.insertPos))
          );
          const $dest = tr.doc.resolve(mappedPos);
          const destParentName = $dest.parent.type.name;

          if (
            destParentName === "bulletList" ||
            destParentName === "orderedList" ||
            destParentName === "taskList"
          ) {
            const items = asListItemsFor(destParentName);
            if (items) {
              tr.insert(mappedPos, items);
              ed.view.dispatch(tr.scrollIntoView());
              return;
            }
            const listEnd = $dest.after($dest.depth);
            const blocks = buildBlockNodes(false);
            if (blocks.length === 0) return;
            tr.insert(listEnd, blocks);
            ed.view.dispatch(tr.scrollIntoView());
            return;
          }

          const inTableCell =
            destParentName === "tableCell" || destParentName === "tableHeader";
          const blocksToInsert = buildBlockNodes(inTableCell);
          if (blocksToInsert.length === 0) return;
          tr.insert(mappedPos, blocksToInsert);
          ed.view.dispatch(tr.scrollIntoView());
          return;
        }

        const mappedTargetPos = tr.mapping.map(target.targetPos);
        const targetNode = tr.doc.nodeAt(mappedTargetPos);
        if (!targetNode) return;

        if (target.mode === "into") {
          const blocksToInsert = buildBlockNodes(false);
          if (blocksToInsert.length === 0) return;

          if (
            target.containerKind === "toggle" &&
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
              tr.replaceWith(contentInnerStart, contentInnerEnd, blocksToInsert);
            } else {
              tr.insert(contentInnerEnd, blocksToInsert);
            }
            tr.setNodeMarkup(mappedTargetPos, undefined, {
              ...targetNode.attrs,
              open: true,
            });
            ed.view.dispatch(tr.scrollIntoView());
            return;
          }

          if (
            target.containerKind === "callout" &&
            targetNode.type.name === "callout"
          ) {
            const innerStart = mappedTargetPos + 1;
            const innerEnd = mappedTargetPos + targetNode.nodeSize - 1;
            const isEmptyPlaceholder =
              targetNode.childCount === 1 &&
              targetNode.child(0).type.name === "paragraph" &&
              targetNode.child(0).content.size === 0;

            if (isEmptyPlaceholder) {
              tr.replaceWith(innerStart, innerEnd, blocksToInsert);
            } else {
              tr.insert(innerEnd, blocksToInsert);
            }
            ed.view.dispatch(tr.scrollIntoView());
            return;
          }

          if (
            target.containerKind === "blockquote" &&
            targetNode.type.name === "blockquote"
          ) {
            const innerEnd = mappedTargetPos + targetNode.nodeSize - 1;
            tr.insert(innerEnd, blocksToInsert);
            ed.view.dispatch(tr.scrollIntoView());
            return;
          }

          if (
            target.containerKind === "list" &&
            (targetNode.type.name === "listItem" ||
              targetNode.type.name === "taskItem")
          ) {
            const $t = tr.doc.resolve(mappedTargetPos);
            const listName = $t.parent.type.name;
            if (
              listName === "bulletList" ||
              listName === "orderedList" ||
              listName === "taskList"
            ) {
              const items = asListItemsFor(listName);
              if (items) {
                tr.insert(mappedTargetPos + targetNode.nodeSize, items);
                ed.view.dispatch(tr.scrollIntoView());
                return;
              }
            }
          }

          if (
            target.containerKind === "merge-paragraph" &&
            targetNode.type.name === "paragraph" &&
            entries.length === 1
          ) {
            const movedNode = entries[0].node;
            const inlineSource =
              movedNode.type.name === "listItem" ||
              movedNode.type.name === "taskItem"
                ? movedNode.firstChild?.content
                : movedNode.content;
            if (inlineSource && inlineSource.size > 0) {
              const insertAt = mappedTargetPos + targetNode.nodeSize - 1;
              const pieces: PMNode[] = [];
              if (targetNode.content.size > 0 && schema.nodes.hardBreak) {
                pieces.push(schema.nodes.hardBreak.create());
              }
              inlineSource.forEach((child) => pieces.push(child));
              tr.insert(insertAt, pieces);
              ed.view.dispatch(tr.scrollIntoView());
            }
            return;
          }
          return;
        }

        if (target.mode === "left" || target.mode === "right") {
          const blocksToInsert = buildBlockNodes(false).filter(
            (b) => b.type.name !== "columnGroup"
          );
          if (blocksToInsert.length === 0) return;
          const { columnGroup, columnItem } = schema.nodes;
          if (!columnGroup || !columnItem) return;

          if (targetNode.type.name === "columnGroup") {
            if (targetNode.childCount >= 3) return;
            const existingItems = [];
            for (let c = 0; c < targetNode.childCount; c += 1) {
              existingItems.push(targetNode.child(c));
            }
            const newCol = columnItem.create(null, blocksToInsert);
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

          const newCol = columnItem.create(null, blocksToInsert);
          const targetCol = columnItem.create(null, [targetNode]);
          const groupNode = columnGroup.create(
            { columns: 2 },
            target.mode === "left" ? [newCol, targetCol] : [targetCol, newCol]
          );
          tr.replaceWith(
            mappedTargetPos,
            mappedTargetPos + targetNode.nodeSize,
            groupNode
          );
          ed.view.dispatch(tr.scrollIntoView());
        }
      } catch (err) {
        console.warn("Drop action aborted safely to prevent data loss:", err);
      }
    },
    []
  );

  const executeDropAction = useCallback(
    (fromPos: number, target: DropTarget) => {
      executeMultiDropAction([fromPos], target);
    },
    [executeMultiDropAction]
  );

  const normalizedInitialHtml = useMemo(
    () => (initialHtml ? normalizeNoteHtml(initialHtml) : ""),
    [initialHtml]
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
      Highlight.extend({ priority: 200 }).configure({ multicolor: true }),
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
      BlockEnterBehaviorExtension,
      MedicalSymbolsExtension,
      Placeholder.configure({ placeholder }),
      CalloutExtension,
      ColumnItemExtension,
      ColumnGroupExtension,
      ToggleSummaryExtension,
      ToggleContentExtension,
      ToggleBlockExtension,
      MathInlineExtension,
      MathBlockExtension,
      FindHighlightExtension,
      EmbedBlockExtension,
      HtmlDiagramExtension,
      CommentMarkExtension,
    ],
    content: normalizedInitialHtml,
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
      updateSlashAndBubble();
    },
    onTransaction: ({ editor: ed, transaction }) => {
      if (!pendingCleanEnterRef.current || !transaction.docChanged) return;
      pendingCleanEnterRef.current = false;
      const { state } = ed;
      const { $from } = state.selection;
      const hasMarks =
        Boolean(state.storedMarks && state.storedMarks.length > 0) ||
        $from.marks().length > 0;
      const hasAlign =
        $from.parent.type.name === "paragraph" &&
        Boolean($from.parent.attrs.textAlign);
      if (hasMarks || hasAlign) {
        const cleanTr = state.tr;
        if (hasMarks) {
          cleanTr.setStoredMarks([]);
        }
        if (hasAlign && $from.depth >= 1) {
          cleanTr.setNodeMarkup($from.before($from.depth), undefined, {
            ...$from.parent.attrs,
            textAlign: null,
          });
        }
        ed.view.dispatch(cleanTr);
      }
    },
    onSelectionUpdate: () => {
      updateSlashAndBubble();
    },
    editorProps: {
      attributes: {
        class: cn(
          minHeightClass,
          "py-5 sm:py-7 pr-4 sm:pr-8 focus:outline-none",
          RICH_NOTE_PROSE_CLASS
        ),
      },
      handleKeyDown: (_view, event) => {
        const isMod = event.ctrlKey || event.metaKey;
        const lowerKey = event.key.toLowerCase();

        // Clear multi-block selection on Escape
        if (event.key === "Escape" && selectedBlockPositionsRef.current.length > 0) {
          event.preventDefault();
          setSelectedBlockPositions([]);
          selectionAnchorPosRef.current = null;
          return true;
        }

        // Copy / Paste / Delete when 1+ blocks are selected via gutter/marquee
        if (selectedBlockPositionsRef.current.length > 0) {
          if (isMod && !event.altKey && !event.shiftKey && lowerKey === "c") {
            event.preventDefault();
            void copyBlocksToClipboard(selectedBlockPositionsRef.current);
            return true;
          }
          if (isMod && !event.altKey && !event.shiftKey && lowerKey === "v") {
            event.preventDefault();
            const ed = editorRef.current;
            const lastPos = Math.max(...selectedBlockPositionsRef.current);
            const lastNode = ed?.state.doc.nodeAt(lastPos);
            const afterPos = lastNode ? lastPos + lastNode.nodeSize : undefined;
            void pasteBlocksAt(afterPos);
            return true;
          }
          if (
            !isMod &&
            !event.altKey &&
            (event.key === "Backspace" || event.key === "Delete")
          ) {
            event.preventDefault();
            runMultiBlockBatchRef.current("delete");
            return true;
          }
        }

        // Ctrl+Shift+H: Quick apply last-used text color / highlight / cell bg
        if (isMod && event.shiftKey && !event.altKey && lowerKey === "h") {
          event.preventDefault();
          event.stopPropagation();
          applyLastColorAction();
          return true;
        }

        // Ctrl+Alt+M: Add inline comment on selected text
        if (isMod && event.altKey && !event.shiftKey && lowerKey === "m") {
          event.preventDefault();
          event.stopPropagation();
          openCommentComposer();
          return true;
        }

        // Notion-style Tab / Shift+Tab for Lists & Tables
        if (event.key === "Tab" && !isMod && !event.altKey) {
          const ed = editorRef.current;
          if (ed) {
            if (ed.isActive("table")) {
              event.preventDefault();
              if (event.shiftKey) {
                ed.chain().focus().goToPreviousCell().run();
              } else {
                ed.chain().focus().goToNextCell().run();
              }
              return true;
            }
            if (ed.isActive("taskItem")) {
              event.preventDefault();
              if (event.shiftKey) {
                ed.chain().focus().liftListItem("taskItem").run();
              } else {
                ed.chain().focus().sinkListItem("taskItem").run();
              }
              return true;
            }
            if (ed.isActive("listItem")) {
              event.preventDefault();
              if (event.shiftKey) {
                ed.chain().focus().liftListItem("listItem").run();
              } else {
                ed.chain().focus().sinkListItem("listItem").run();
              }
              return true;
            }
          }
        }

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
        if (isMod && !event.altKey && !event.shiftKey && lowerKey === "k") {
          event.preventDefault();
          event.stopPropagation();
          openLinkBar();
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
          (event.key === "1" ||
            event.key === "2" ||
            event.key === "3" ||
            event.key === "4")
        ) {
          const ed = editorRef.current;
          if (ed) {
            event.preventDefault();
            const level = Number(event.key) as 1 | 2 | 3 | 4;
            ed.chain().focus().toggleHeading({ level }).run();
            return true;
          }
        }

        if (!slashOpenRef.current) {
          if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !isMod &&
            !event.altKey
          ) {
            pendingCleanEnterRef.current = true;
          }
          return false;
        }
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

        // 2. Rich HTML paste from Notion / Word / Google Docs / PDF
        if (html.trim() && ed) {
          event.preventDefault();
          const cleaned = sanitizePastedHtml(html, { splitBr: false });
          insertCleanedHtmlSmart(ed, cleaned);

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

        // 3. Plain text containing LaTeX, <aside>/<callout>, Markdown, or PDF/Word bullet & numbered lists
        if (
          plain.trim() &&
          ed &&
          (/(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\(.+?\\\)|(?<!\\)\$[^\s$][^$\n]*?\$|<(?:aside|callout|details)\b|^#{1,4}\s+|^\|.+\||^\s*[-*+]\s+\[[ xX]\]|^>\s*\[!(?:NOTE|INFO|WARNING|TIP|CAUTION|DANGER)\]|^>\s+|^\[!(?:NOTE|INFO|WARNING|TIP|CAUTION|DANGER)\]|^\s*(?:[-*+•◦▪▫–—➢►❖✓✔⁃∙●○])\s+\S|^\s*\d+[.)]\s+\S)/im.test(
            plain
          ))
        ) {
          event.preventDefault();
          const converted = sanitizePastedHtml(markdownToHtml(plain), {
            splitBr: false,
          });
          insertCleanedHtmlSmart(ed, converted);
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
    if (!openFindRef) return;
    openFindRef.current = (withReplace = false) => {
      openFindBar(withReplace);
    };
    return () => {
      openFindRef.current = null;
    };
  }, [openFindRef, openFindBar]);

  useEffect(() => {
    if (!editor) return;
    if (editor.getHTML() !== normalizedInitialHtml && !editor.isFocused) {
      editor.commands.setContent(normalizedInitialHtml, false);
    }
  }, [normalizedInitialHtml, editor]);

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

  // Re-show BubbleMenu cleanly after pointer drag-selection ends
  useEffect(() => {
    const handlePointerEnd = () => {
      if (!isPointerSelectingRef.current) return;
      isPointerSelectingRef.current = false;
      requestAnimationFrame(() => {
        updateSlashAndBubble();
      });
    };
    window.addEventListener("pointerup", handlePointerEnd, true);
    window.addEventListener("pointercancel", handlePointerEnd, true);
    return () => {
      window.removeEventListener("pointerup", handlePointerEnd, true);
      window.removeEventListener("pointercancel", handlePointerEnd, true);
    };
  }, [updateSlashAndBubble]);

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
        setCaseMenuOpen(false);
        setSymbolMenuOpen(false);
        setLinkMenuOpen(false);
        setTableMenuOpen(false);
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
      if (!editor || blockMenuOpen || isPointerDraggingRef.current) return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest?.(".appflowy-block-handle")) return;
      const mouseX = e.clientX;
      const mouseY = e.clientY;
      if (mouseRafRef.current !== null) return;

      mouseRafRef.current = requestAnimationFrame(() => {
        mouseRafRef.current = null;
        const container = editorContainerRef.current;
        if (!container) return;
        const containerRect = container.getBoundingClientRect();

        const blocks = collectDraggableBlocks();
        let matched: DraggableBlockInfo | null = null;
        for (let i = 0; i < blocks.length; i += 1) {
          const b = blocks[i];
          if (mouseY < b.rect.top - 4 || mouseY > b.rect.bottom + 4) continue;
          // For nested blocks (e.g. inside 2 columns), also check horizontal bounds (with gutter margin)
          if (
            b.depth > 1 &&
            (mouseX < b.rect.left - 44 || mouseX > b.rect.right + 12)
          ) {
            continue;
          }
          if (
            !matched ||
            b.depth > matched.depth ||
            (b.depth === matched.depth && b.rect.height < matched.rect.height)
          ) {
            matched = b;
          }
        }

        if (!matched) return;

        const nextTop = Math.round(
          Math.max(6, matched.rect.top - containerRect.top + 2)
        );
        const nextLeft = Math.round(
          Math.max(2, matched.rect.left - containerRect.left - 38)
        );
        const prev = lastBlockHandleRef.current;
        if (
          prev &&
          prev.blockPos === matched.pos &&
          Math.abs(prev.top - nextTop) < 2 &&
          Math.abs(prev.left - nextLeft) < 2
        ) {
          return;
        }
        lastBlockHandleRef.current = {
          blockPos: matched.pos,
          top: nextTop,
          left: nextLeft,
        };
        setBlockHandle({
          top: nextTop,
          left: nextLeft,
          blockPos: matched.pos,
          blockSize: matched.size,
          nodeName: matched.nodeName,
          parentName: matched.parentName,
        });
      });
    },
    [editor, blockMenuOpen, collectDraggableBlocks]
  );

  // Compute Find & Replace matches inside the current Tiptap document (works across bold/italic inline marks)
  const computeMatches = useCallback(
    (query: string, caseSensitive: boolean) => {
      const ed = editorRef.current;
      if (!ed || !query) return [] as Array<{ from: number; to: number }>;
      const needle = caseSensitive ? query : query.toLowerCase();
      const found: Array<{ from: number; to: number }> = [];
      ed.state.doc.descendants((node, pos) => {
        if (!node.isTextblock) return;
        let blockText = "";
        const posMap: number[] = [];
        node.descendants((child, childPos) => {
          if (child.isText && child.text) {
            const basePos = pos + 1 + childPos;
            for (let i = 0; i < child.text.length; i += 1) {
              blockText += child.text[i];
              posMap.push(basePos + i);
            }
          }
        });
        if (!blockText) return false;
        const hay = caseSensitive ? blockText : blockText.toLowerCase();
        let idx = 0;
        while (idx <= hay.length - needle.length) {
          const hit = hay.indexOf(needle, idx);
          if (hit === -1) break;
          const fromPos = posMap[hit];
          const toPos = posMap[hit + needle.length - 1] + 1;
          if (typeof fromPos === "number" && typeof toPos === "number") {
            found.push({ from: fromPos, to: toPos });
          }
          idx = hit + Math.max(1, needle.length);
        }
        return false;
      });
      return found;
    },
    []
  );

  const scrollMatchIntoView = useCallback(
    (ed: NonNullable<ReturnType<typeof useEditor>>, target: { from: number; to: number }) => {
      try {
        const coords = ed.view.coordsAtPos(target.from);
        const targetViewportY = Math.round(window.innerHeight * 0.38);
        const deltaY = coords.top - targetViewportY;
        if (Math.abs(deltaY) > 28) {
          window.scrollBy({ top: deltaY, behavior: "smooth" });
        }
      } catch {
        // fallback to ProseMirror scrollIntoView
        ed.chain().setTextSelection({ from: target.from, to: target.to }).scrollIntoView().run();
      }
    },
    []
  );

  const syncFindDecorations = useCallback(
    (
      ed: NonNullable<ReturnType<typeof useEditor>>,
      matches: Array<{ from: number; to: number }>,
      activeIndex: number
    ) => {
      const tr = ed.state.tr.setMeta(findHighlightKey, { matches, activeIndex });
      ed.view.dispatch(tr);
    },
    []
  );

  const jumpToMatch = useCallback(
    (index: number, matchesOverride?: Array<{ from: number; to: number }>) => {
      const ed = editorRef.current;
      const list = matchesOverride ?? findMatches;
      if (!ed || list.length === 0) return;
      const safeIdx = ((index % list.length) + list.length) % list.length;
      const target = list[safeIdx];
      setFindMatchIdx(safeIdx);
      syncFindDecorations(ed, list, safeIdx);
      try {
        ed.commands.setTextSelection({ from: target.from, to: target.to });
      } catch {
        // ignore if doc changed mid-flight
      }
      scrollMatchIntoView(ed, target);
    },
    [findMatches, syncFindDecorations, scrollMatchIntoView]
  );

  useEffect(() => {
    if (!editor) return;
    if (!findOpen || !findQuery) {
      setFindMatches([]);
      setFindMatchIdx(0);
      syncFindDecorations(editor, [], -1);
      return;
    }
    const hits = computeMatches(findQuery, findCaseSensitive);
    setFindMatches(hits);
    if (hits.length > 0) {
      // Auto-highlight all occurrences and jump immediately to the first match (Word-like)
      setFindMatchIdx(0);
      syncFindDecorations(editor, hits, 0);
      try {
        editor.commands.setTextSelection({ from: hits[0].from, to: hits[0].to });
      } catch {
        // ignore
      }
      scrollMatchIntoView(editor, hits[0]);
    } else {
      setFindMatchIdx(0);
      syncFindDecorations(editor, [], -1);
    }
  }, [findOpen, findQuery, findCaseSensitive, editor, computeMatches, syncFindDecorations, scrollMatchIntoView]);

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
        syncFindDecorations(ed, nextHits, nextIdx);
        ed.commands.setTextSelection({ from: m.from, to: m.to });
        scrollMatchIntoView(ed, m);
      } else {
        setFindMatchIdx(0);
        syncFindDecorations(ed, [], -1);
      }
    });
  }, [findMatches, findMatchIdx, replaceQuery, computeMatches, findQuery, findCaseSensitive, syncFindDecorations, scrollMatchIntoView]);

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

  // Compute drop target at pointer coordinates (Table Cell > Side Columns > Into Container > Reorder)
  const computePointerDropTarget = useCallback(
    (
      mouseX: number,
      mouseY: number,
      dragRanges: Array<{ from: number; to: number }>,
      dragCount: number
    ): DropTarget | null => {
      const ed = editorRef.current;
      const container = editorContainerRef.current;
      if (!ed || !container) return null;
      const { doc } = ed.state;
      const containerRect = container.getBoundingClientRect();

      const isInsideDragged = (pos: number) =>
        dragRanges.some((r) => pos >= r.from && pos < r.to);

      const firstNode =
        dragRanges.length > 0 ? doc.nodeAt(dragRanges[0].from) : null;
      const singleDrag = dragCount === 1 && firstNode !== null;

      // 1. PRIORITY 1: Table Cell (`tableCell` / `tableHeader`) — dedicated, zero-data-loss drop!
      const cells = collectTableCells().filter((c) => !isInsideDragged(c.pos));
      const hoveredCell = cells.find(
        (c) =>
          mouseX >= c.rect.left - 2 &&
          mouseX <= c.rect.right + 2 &&
          mouseY >= c.rect.top - 2 &&
          mouseY <= c.rect.bottom + 2
      );
      if (hoveredCell) {
        return {
          mode: "into-cell",
          cellPos: hoveredCell.pos,
          label:
            dragCount > 1
              ? `Thả ${dragCount} khối vào ô bảng`
              : "Thả vào ô bảng",
          rect: {
            top: Math.round(hoveredCell.rect.top - containerRect.top),
            left: Math.round(hoveredCell.rect.left - containerRect.left),
            width: Math.round(hoveredCell.rect.width),
            height: Math.round(hoveredCell.rect.height),
          },
        };
      }

      // 2. PRIORITY 2: Side-drop Left / Right of blocks in doc, toggleContent, or callout → Create 2–3 columns
      const anyColumnGroupDragged = dragRanges.some(
        (r) => doc.nodeAt(r.from)?.type.name === "columnGroup"
      );
      if (!anyColumnGroupDragged) {
        const sideCandidates: Array<{
          pos: number;
          depth: number;
          nodeName: string;
          childCount: number;
          rect: DOMRect;
        }> = [];
        doc.descendants((node, pos, parent) => {
          if (!node.isBlock) return false;
          const name = node.type.name;
          const parentName = parent?.type.name || "doc";
          if (
            name === "toggleSummary" ||
            name === "toggleContent" ||
            name === "columnItem" ||
            name === "tableRow" ||
            name === "tableCell" ||
            name === "tableHeader" ||
            name === "table"
          ) {
            return false;
          }
          const end = pos + node.nodeSize;
          const overlapsDragged = dragRanges.some(
            (r) => r.from < end && r.to > pos
          );
          if (overlapsDragged) return false;

          const canHostColumns =
            parentName === "doc" ||
            parentName === "toggleContent" ||
            parentName === "callout";
          const canSideCol =
            name !== "columnGroup" || node.childCount < 3;

          if (canHostColumns && canSideCol) {
            const dom = ed.view.nodeDOM(pos);
            if (dom instanceof HTMLElement) {
              const rect = dom.getBoundingClientRect();
              if (rect.width > 0 && rect.height > 0) {
                sideCandidates.push({
                  pos,
                  depth: doc.resolve(pos).depth,
                  nodeName: name,
                  childCount: node.childCount,
                  rect,
                });
              }
            }
          }
          return name === "toggleBlock" || name === "callout";
        });

        // Check deepest blocks first (so blocks inside a Toggle pair inside the Toggle)
        sideCandidates.sort((a, b) => b.depth - a.depth);
        for (const cand of sideCandidates) {
          const { rect } = cand;
          const padY = rect.height <= 28 ? 0 : 3;
          if (mouseY < rect.top + padY || mouseY > rect.bottom - padY) continue;
          const sideZone = Math.min(180, Math.max(56, rect.width * 0.28));
          if (mouseX >= rect.left - 24 && mouseX <= rect.left + sideZone) {
            return {
              mode: "left",
              targetPos: cand.pos,
              rect: {
                top: Math.round(rect.top - containerRect.top),
                left: Math.round(rect.left - containerRect.left - 4),
                height: Math.round(Math.max(26, rect.height)),
              },
              label:
                cand.nodeName === "columnGroup" ? "+ Cột thứ 3" : "Tạo 2 cột",
            };
          }
          if (mouseX >= rect.right - sideZone && mouseX <= rect.right + 24) {
            return {
              mode: "right",
              targetPos: cand.pos,
              rect: {
                top: Math.round(rect.top - containerRect.top),
                left: Math.round(rect.right - containerRect.left + 2),
                height: Math.round(Math.max(26, rect.height)),
              },
              label:
                cand.nodeName === "columnGroup" ? "+ Cột thứ 3" : "Tạo 2 cột",
            };
          }
        }
      }

      // 3. Collect all non-dragged blocks
      const blocks = collectDraggableBlocks().filter(
        (b) => !isInsideDragged(b.pos)
      );

      // PRIORITY 3: Hovering middle band of a container block → Drop INTO Toggle / Callout / Blockquote / List
      let hovered: DraggableBlockInfo | null = null;
      for (let i = 0; i < blocks.length; i += 1) {
        const b = blocks[i];
        if (mouseY < b.rect.top || mouseY > b.rect.bottom) continue;
        if (
          b.depth > 1 &&
          (mouseX < b.rect.left - 12 || mouseX > b.rect.right + 12)
        ) {
          continue;
        }
        if (
          !hovered ||
          b.depth > hovered.depth ||
          (b.depth === hovered.depth && b.rect.height < hovered.rect.height)
        ) {
          hovered = b;
        }
      }

      if (hovered) {
        const edgePad = Math.min(10, Math.max(5, hovered.rect.height * 0.24));
        const inMiddle =
          mouseY >= hovered.rect.top + edgePad &&
          mouseY <= hovered.rect.bottom - edgePad;

        if (inMiddle) {
          let intoKind: IntoContainerKind | null = null;
          let intoLabel = "";

          if (hovered.nodeName === "toggleBlock") {
            intoKind = "toggle";
            intoLabel =
              dragCount > 1
                ? `Thả ${dragCount} khối vào Toggle`
                : "Thả vào trong Toggle";
          } else if (hovered.nodeName === "callout") {
            intoKind = "callout";
            intoLabel =
              dragCount > 1
                ? `Thả ${dragCount} khối vào Callout`
                : "Thả vào trong Callout";
          } else if (hovered.nodeName === "blockquote") {
            intoKind = "blockquote";
            intoLabel = "Gộp vào cùng trích dẫn";
          } else if (
            (hovered.nodeName === "listItem" ||
              hovered.nodeName === "taskItem") &&
            dragRanges.every((r) => {
              const n = doc.nodeAt(r.from)?.type.name;
              return (
                n === "paragraph" ||
                n === "heading" ||
                n === "listItem" ||
                n === "taskItem"
              );
            })
          ) {
            intoKind = "list";
            intoLabel = "Gộp vào cùng danh sách";
          } else if (
            singleDrag &&
            hovered.nodeName === "paragraph" &&
            (firstNode.type.name === "paragraph" ||
              firstNode.type.name === "heading" ||
              firstNode.type.name === "listItem" ||
              firstNode.type.name === "taskItem")
          ) {
            intoKind = "merge-paragraph";
            intoLabel = "Gộp vào cùng block";
          }

          if (intoKind) {
            return {
              mode: "into",
              targetPos: hovered.pos,
              containerKind: intoKind,
              label: intoLabel,
              rect: {
                top: Math.round(hovered.rect.top - containerRect.top),
                left: Math.round(hovered.rect.left - containerRect.left),
                width: Math.round(hovered.rect.width),
                height: Math.round(hovered.rect.height),
              },
            };
          }
        }
      }

      // 4. PRIORITY 4: Reorder before / after nearest block
      if (blocks.length > 0) {
        const horizontalMatches = blocks.filter(
          (b) => mouseX >= b.rect.left - 24 && mouseX <= b.rect.right + 24
        );
        const candidates =
          horizontalMatches.length > 0
            ? horizontalMatches
            : blocks.filter((b) => b.depth <= 1);

        let chosen: DraggableBlockInfo | null = null;
        let isBefore = true;
        let bestDist = Infinity;

        for (let i = 0; i < candidates.length; i += 1) {
          const b = candidates[i];
          const mid = (b.rect.top + b.rect.bottom) / 2;
          const dist = Math.abs(mouseY - mid);
          if (
            mouseY >= b.rect.top - 8 &&
            mouseY <= b.rect.bottom + 8 &&
            (!chosen ||
              b.depth > chosen.depth ||
              (b.depth === chosen.depth && dist < bestDist))
          ) {
            chosen = b;
            isBefore = mouseY < mid;
            bestDist = dist;
          }
        }

        if (!chosen && candidates.length > 0) {
          const first = candidates[0];
          const last = candidates[candidates.length - 1];
          if (mouseY < first.rect.top) {
            chosen = first;
            isBefore = true;
          } else {
            chosen = last;
            isBefore = false;
          }
        }

        if (chosen) {
          return {
            mode: "reorder",
            insertPos: isBefore ? chosen.pos : chosen.pos + chosen.size,
            lineTop: Math.round(
              (isBefore ? chosen.rect.top - 2 : chosen.rect.bottom - 1) -
                containerRect.top
            ),
            lineLeft: Math.round(chosen.rect.left - containerRect.left),
            lineWidth: Math.round(chosen.rect.width),
          };
        }
      }

      return null;
    },
    [collectDraggableBlocks, collectTableCells]
  );

  // Smooth 60fps Pointer-Event Block Drag Engine (replaces janky HTML5 drag-and-drop)
  const startBlockPointerDrag = useCallback(
    (
      positions: number[],
      startEvent: React.PointerEvent,
      options?: { immediate?: boolean }
    ) => {
      const ed = editorRef.current;
      if (!ed || positions.length === 0) return;
      if (startEvent.button !== 0) return;

      const { doc } = ed.state;
      const validPositions = Array.from(new Set(positions))
        .filter((p) => p >= 0 && p < doc.content.size && doc.nodeAt(p))
        .sort((a, b) => a - b);
      if (validPositions.length === 0) return;

      const startX = startEvent.clientX;
      const startY = startEvent.clientY;
      let started = Boolean(options?.immediate);
      let rafId: number | null = null;
      let autoScrollRaf: number | null = null;
      let latestX = startX;
      let latestY = startY;

      const ranges: Array<{ from: number; to: number }> = [];
      const domEls: HTMLElement[] = [];
      for (const p of validPositions) {
        const n = doc.nodeAt(p);
        if (!n) continue;
        ranges.push({ from: p, to: p + n.nodeSize });
        const dom = ed.view.nodeDOM(p);
        if (dom instanceof HTMLElement) domEls.push(dom);
      }
      const firstNode = doc.nodeAt(validPositions[0]);
      const previewText = (firstNode?.textContent || "").trim().slice(0, 34);
      const ghostLabel =
        validPositions.length > 1
          ? `Đang kéo ${validPositions.length} khối`
          : previewText
          ? previewText + ((firstNode?.textContent || "").trim().length > 34 ? "…" : "")
          : "Đang kéo 1 khối";

      const activateDrag = () => {
        started = true;
        isPointerDraggingRef.current = true;
        suppressNextGripClickRef.current = true;
        dragBlockRef.current = { positions: validPositions, ranges, domEls };
        setDraggingBlockPos(validPositions[0]);
        setBlockMenuOpen(false);
        setBubbleOpen(false);
        document.body.classList.add("notion-dragging-blocks");
        for (const el of domEls) {
          el.style.opacity = "0.35";
          el.style.transition = "opacity 100ms ease";
        }
        setDragGhost({
          x: latestX,
          y: latestY,
          count: validPositions.length,
          label: ghostLabel,
        });

        const autoScrollLoop = () => {
          if (!isPointerDraggingRef.current) return;
          if (latestY < 76) {
            const speed = Math.max(4, Math.round((76 - latestY) / 5));
            window.scrollBy({ top: -speed });
          } else if (latestY > window.innerHeight - 76) {
            const speed = Math.max(
              4,
              Math.round((latestY - (window.innerHeight - 76)) / 5)
            );
            window.scrollBy({ top: speed });
          }
          autoScrollRaf = requestAnimationFrame(autoScrollLoop);
        };
        autoScrollRaf = requestAnimationFrame(autoScrollLoop);
      };

      if (started) {
        startEvent.preventDefault();
        activateDrag();
      }

      const onPointerMove = (ev: PointerEvent) => {
        latestX = ev.clientX;
        latestY = ev.clientY;
        if (!started) {
          const dist = Math.hypot(latestX - startX, latestY - startY);
          if (dist < 5) return;
          activateDrag();
        }
        if (rafId !== null) return;
        rafId = requestAnimationFrame(() => {
          rafId = null;
          setDragGhost({
            x: latestX,
            y: latestY,
            count: validPositions.length,
            label: ghostLabel,
          });
          const next = computePointerDropTarget(
            latestX,
            latestY,
            ranges,
            validPositions.length
          );
          dropTargetRef.current = next;
          setDropTarget(next);
        });
      };

      const cleanup = (commit: boolean) => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerCancel);
        if (rafId !== null) cancelAnimationFrame(rafId);
        if (autoScrollRaf !== null) cancelAnimationFrame(autoScrollRaf);

        if (started) {
          document.body.classList.remove("notion-dragging-blocks");
          for (const el of domEls) {
            el.style.opacity = "";
          }
          const finalTarget = dropTargetRef.current;
          dragBlockRef.current = null;
          dropTargetRef.current = null;
          isPointerDraggingRef.current = false;
          setDraggingBlockPos(null);
          setDropTarget(null);
          setDragGhost(null);
          if (commit && finalTarget) {
            executeMultiDropAction(validPositions, finalTarget);
            setSelectedBlockPositions([]);
            setTextSpannedBlockPositions([]);
            selectionAnchorPosRef.current = null;
          }
          setTimeout(() => {
            suppressNextGripClickRef.current = false;
          }, 80);
        }
      };

      const onPointerUp = () => cleanup(true);
      const onPointerCancel = () => cleanup(false);

      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerCancel);
    },
    [computePointerDropTarget, executeMultiDropAction]
  );

  // Notion-style Marquee Lasso selection when dragging in EITHER left or right margin
  const handleGutterMarqueeStart = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || isPointerDraggingRef.current) return;
      const targetEl = e.target as HTMLElement;
      // Ignore clicks on buttons, inputs, handles, or menus
      if (
        targetEl.closest(
          "button, a, input, textarea, [data-multi-block-bar], .appflowy-block-handle"
        )
      ) {
        return;
      }
      const container = editorContainerRef.current;
      if (!container) return;
      const containerRect = container.getBoundingClientRect();
      const pmEl = container.querySelector(".ProseMirror") as HTMLElement | null;
      const pmRect = pmEl ? pmEl.getBoundingClientRect() : null;

      // Never trigger gutter marquee when clicking inside a table cell or inside the editor text column
      const insideTable = Boolean(targetEl.closest("table, td, th"));
      const inLeftMargin = pmRect
        ? e.clientX < pmRect.left + 4
        : e.clientX - containerRect.left <= 32;
      const inRightMargin = pmRect
        ? e.clientX > pmRect.right - 4
        : containerRect.right - e.clientX <= 32;

      if (insideTable || (!inLeftMargin && !inRightMargin)) {
        // Mark pointer-selecting so BubbleMenu waits until mouse release instead of re-rendering mid-drag
        isPointerSelectingRef.current = true;
        if (bubbleOpenRef.current) {
          setBubbleOpen(false);
        }
        if (selectedBlockPositionsRef.current.length > 0) {
          setSelectedBlockPositions([]);
          selectionAnchorPosRef.current = null;
        }
        return;
      }

      e.preventDefault();
      const startClientX = e.clientX;
      const startClientY = e.clientY;
      let active = false;

      const onMove = (ev: PointerEvent) => {
        const dist = Math.hypot(
          ev.clientX - startClientX,
          ev.clientY - startClientY
        );
        if (!active && dist < 6) return;
        if (!active) {
          active = true;
          container.classList.add("notion-marquee-selecting");
          setBlockMenuOpen(false);
          setBubbleOpen(false);
        }
        const curRect = container.getBoundingClientRect();
        const minX = Math.min(startClientX, ev.clientX);
        const maxX = Math.max(startClientX, ev.clientX);
        const minY = Math.min(startClientY, ev.clientY);
        const maxY = Math.max(startClientY, ev.clientY);

        setMarqueeRect({
          left: Math.round(minX - curRect.left),
          top: Math.round(minY - curRect.top),
          width: Math.max(12, Math.round(maxX - minX)),
          height: Math.max(12, Math.round(maxY - minY)),
        });

        const blocks = collectDraggableBlocks();
        const yMatched: Array<{
          b: DraggableBlockInfo;
          checkLeft: number;
          checkRight: number;
          checkTop: number;
          checkBottom: number;
        }> = [];
        for (const b of blocks) {
          // For list items with nested sub-lists, test the item's own first-line rect
          // so marquee-selecting only sub-items does not accidentally capture the parent item
          let checkTop = b.rect.top;
          let checkBottom = b.rect.bottom;
          let checkLeft = b.rect.left;
          let checkRight = b.rect.right;
          if (
            (b.nodeName === "listItem" || b.nodeName === "taskItem") &&
            b.dom.querySelector("ul, ol")
          ) {
            const firstChildEl = b.dom.firstElementChild as HTMLElement | null;
            if (firstChildEl) {
              const firstRect = firstChildEl.getBoundingClientRect();
              if (firstRect.height > 0) {
                checkTop = firstRect.top;
                checkBottom = firstRect.bottom;
                checkLeft = firstRect.left;
                checkRight = firstRect.right;
              }
            }
          }
          if (checkBottom >= minY && checkTop <= maxY) {
            yMatched.push({ b, checkLeft, checkRight, checkTop, checkBottom });
          }
        }

        // Require horizontal intersection with the marquee box so dragging on one side
        // (e.g. only over the right column) never selects blocks on the opposite side.
        const xIntersecting = yMatched.filter(
          (m) => m.checkRight >= minX && m.checkLeft <= maxX
        );
        const candidates =
          xIntersecting.length > 0
            ? xIntersecting
            : yMatched.filter((m) => {
                // If user dragged purely in the left or right margin without entering any block,
                // only keep blocks on that same side (exclude opposite-side columns).
                if (inRightMargin) {
                  return !yMatched.some(
                    (other) =>
                      other !== m &&
                      other.checkBottom >= m.checkTop &&
                      other.checkTop <= m.checkBottom &&
                      other.checkLeft > m.checkRight - 4
                  );
                }
                return !yMatched.some(
                  (other) =>
                    other !== m &&
                    other.checkBottom >= m.checkTop &&
                    other.checkTop <= m.checkBottom &&
                    other.checkRight < m.checkLeft + 4
                );
              });

        const hitPositions: number[] = [];
        for (const { b } of candidates) {
          // Skip child blocks if their ancestor is already hit
          const end = b.pos + b.size;
          const nestedInHit = hitPositions.some((hp) => {
            const hn = editorRef.current?.state.doc.nodeAt(hp);
            return hn && b.pos > hp && end <= hp + hn.nodeSize;
          });
          if (!nestedInHit) hitPositions.push(b.pos);
        }
        setSelectedBlockPositions(hitPositions);
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        container.classList.remove("notion-marquee-selecting");
        setMarqueeRect(null);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [collectDraggableBlocks]
  );

  // Batch actions for multi-selected blocks
  const runMultiBlockBatch = useCallback(
    (action: "callout" | "toggle" | "duplicate" | "delete") => {
      const ed = editorRef.current;
      const positions = selectedBlockPositionsRef.current;
      if (!ed || positions.length === 0) return;
      const { doc, tr, schema } = ed.state;

      const sorted = Array.from(new Set(positions)).sort((a, b) => a - b);
      const entries: Array<{
        pos: number;
        end: number;
        node: NonNullable<ReturnType<typeof doc.nodeAt>>;
      }> = [];
      for (const p of sorted) {
        const n = doc.nodeAt(p);
        if (!n) continue;
        const end = p + n.nodeSize;
        if (entries.some((e) => p >= e.pos && end <= e.end)) continue;
        entries.push({ pos: p, end, node: n });
      }
      if (entries.length === 0) return;

      const toBlockNodes = () =>
        entries.map((e) => {
          if (e.node.type.name === "listItem") {
            return schema.nodes.bulletList.create(null, [e.node]);
          }
          if (e.node.type.name === "taskItem") {
            return schema.nodes.taskList.create(null, [e.node]);
          }
          return e.node;
        });

      try {
        if (action === "duplicate") {
          const lastEnd = entries[entries.length - 1].end;
          const nodes = entries.map((e) => e.node);
          tr.insert(lastEnd, nodes);
          ed.view.dispatch(tr.scrollIntoView());
          setSelectedBlockPositions([]);
          return;
        }

        const firstPos = entries[0].pos;
        const wrappedNodes =
          action === "callout" || action === "toggle" ? toBlockNodes() : [];

        // Delete selected blocks from highest pos to lowest pos
        for (let i = entries.length - 1; i >= 0; i -= 1) {
          const e = entries[i];
          const curFrom = tr.mapping.map(e.pos);
          const curEnd = tr.mapping.map(e.end);
          if (curFrom >= curEnd) continue;
          const $c = tr.doc.resolve(curFrom);
          const pNode = $c.depth > 0 ? $c.parent : tr.doc;
          if (
            (pNode.type.name === "bulletList" ||
              pNode.type.name === "orderedList" ||
              pNode.type.name === "taskList") &&
            pNode.childCount === 1
          ) {
            const pPos = $c.before($c.depth);
            tr.delete(pPos, pPos + pNode.nodeSize);
          } else if (
            (pNode.type.name === "callout" ||
              pNode.type.name === "toggleContent" ||
              pNode.type.name === "blockquote" ||
              pNode.type.name === "tableCell" ||
              pNode.type.name === "tableHeader") &&
            pNode.childCount === 1
          ) {
            tr.replaceWith(curFrom, curEnd, schema.nodes.paragraph.create());
          } else {
            tr.delete(curFrom, curEnd);
          }
        }

        if (action === "callout" && schema.nodes.callout) {
          const mappedInsert = Math.min(
            tr.doc.content.size,
            tr.mapping.map(firstPos)
          );
          const calloutNode = schema.nodes.callout.create(
            { type: "info" },
            wrappedNodes
          );
          tr.insert(mappedInsert, calloutNode);
        } else if (
          action === "toggle" &&
          schema.nodes.toggleBlock &&
          schema.nodes.toggleSummary &&
          schema.nodes.toggleContent
        ) {
          const mappedInsert = Math.min(
            tr.doc.content.size,
            tr.mapping.map(firstPos)
          );
          const toggleNode = schema.nodes.toggleBlock.create({ open: true }, [
            schema.nodes.toggleSummary.create(
              null,
              schema.text("Tiêu đề mục thu gọn...")
            ),
            schema.nodes.toggleContent.create(null, wrappedNodes),
          ]);
          tr.insert(mappedInsert, toggleNode);
        }

        ed.view.dispatch(tr.scrollIntoView());
        setSelectedBlockPositions([]);
        selectionAnchorPosRef.current = null;
      } catch (err) {
        console.warn("Multi-block action aborted safely:", err);
      }
    },
    []
  );
  runMultiBlockBatchRef.current = runMultiBlockBatch;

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

  const applyTextCase = (mode: TextCaseMode) => {
    const { state, view } = editor;
    const { selection, doc } = state;
    const { from, to, empty, $from } = selection;

    let rangeFrom = from;
    let rangeTo = to;
    if (empty) {
      if (!$from.parent.isTextblock) return;
      rangeFrom = $from.start();
      rangeTo = $from.end();
    }
    if (rangeFrom >= rangeTo) return;

    const segments: Array<{ from: number; to: number; text: string }> = [];
    doc.nodesBetween(rangeFrom, rangeTo, (node, pos) => {
      if (!node.isText || !node.text) return;
      const start = Math.max(pos, rangeFrom);
      const end = Math.min(pos + node.text.length, rangeTo);
      if (start < end) {
        segments.push({
          from: start,
          to: end,
          text: node.text.slice(start - pos, end - pos),
        });
      }
    });

    if (segments.length === 0) return;

    const transformString = (raw: string): string => {
      if (mode === "lower") return raw.toLocaleLowerCase("vi-VN");
      if (mode === "upper") return raw.toLocaleUpperCase("vi-VN");
      if (mode === "sentence") {
        return raw
          .toLocaleLowerCase("vi-VN")
          .replace(
            /(^|[.!?…\n]\s*["'“‘(\[]*)(\p{L})/gu,
            (_m, prefix: string, ch: string) =>
              prefix + ch.toLocaleUpperCase("vi-VN")
          );
      }
      if (mode === "title") {
        return raw
          .toLocaleLowerCase("vi-VN")
          .replace(
            /(^|[\s/\-(\["'“‘])(\p{L})/gu,
            (_m, sep: string, ch: string) =>
              sep + ch.toLocaleUpperCase("vi-VN")
          );
      }
      // toggle case
      return Array.from(raw)
        .map((ch) => {
          const low = ch.toLocaleLowerCase("vi-VN");
          const up = ch.toLocaleUpperCase("vi-VN");
          return ch !== low ? low : up;
        })
        .join("");
    };

    const combined = segments.map((s) => s.text).join("");
    const transformed = transformString(combined);
    const tr = state.tr;

    if (transformed.length === combined.length) {
      let offset = 0;
      const sliced = segments.map((seg) => {
        const nextText = transformed.slice(offset, offset + seg.text.length);
        offset += seg.text.length;
        return { ...seg, nextText };
      });
      for (let i = sliced.length - 1; i >= 0; i -= 1) {
        const s = sliced[i];
        if (s.nextText !== s.text) {
          tr.insertText(s.nextText, s.from, s.to);
        }
      }
    } else {
      for (let i = segments.length - 1; i >= 0; i -= 1) {
        const s = segments[i];
        const nextText = transformString(s.text);
        if (nextText !== s.text) {
          tr.insertText(nextText, s.from, s.to);
        }
      }
    }

    if (tr.docChanged) {
      view.dispatch(tr);
    }
    editor.chain().focus().run();
    setCaseMenuOpen(false);
    setBubbleCaseOpen(false);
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

  const extractSelectedBlocksJson = (): Array<Record<string, unknown>> | null => {
    const { state } = editor;
    const { from, to, empty } = state.selection;
    if (empty) return null;

    const slice = state.doc.slice(from, to);
    const blocks: Array<Record<string, unknown>> = [];
    let pendingInline: Array<Record<string, unknown>> = [];
    let pendingListType: "bulletList" | "taskList" | null = null;
    let pendingListItems: Array<Record<string, unknown>> = [];

    const flushInline = () => {
      if (pendingInline.length > 0) {
        blocks.push({ type: "paragraph", content: pendingInline });
        pendingInline = [];
      }
    };

    const flushList = () => {
      if (pendingListType && pendingListItems.length > 0) {
        blocks.push({ type: pendingListType, content: pendingListItems });
      }
      pendingListType = null;
      pendingListItems = [];
    };

    const pushNode = (node: typeof slice.content.firstChild) => {
      if (!node) return;
      const name = node.type.name;
      if (node.isInline) {
        flushList();
        pendingInline.push(node.toJSON());
        return;
      }
      flushInline();
      if (name === "listItem") {
        if (pendingListType && pendingListType !== "bulletList") flushList();
        pendingListType = "bulletList";
        pendingListItems.push(node.toJSON());
      } else if (name === "taskItem") {
        if (pendingListType && pendingListType !== "taskList") flushList();
        pendingListType = "taskList";
        pendingListItems.push(node.toJSON());
      } else if (name === "tableRow") {
        flushList();
        blocks.push({ type: "table", content: [node.toJSON()] });
      } else if (
        name === "tableCell" ||
        name === "tableHeader" ||
        name === "columnItem" ||
        name === "toggleContent"
      ) {
        flushList();
        node.content.forEach((child) => pushNode(child));
      } else if (name === "toggleSummary") {
        flushList();
        blocks.push({
          type: "paragraph",
          content: node.content.size > 0 ? node.content.toJSON() : [],
        });
      } else if (node.isBlock) {
        flushList();
        blocks.push(node.toJSON());
      }
    };

    slice.content.forEach((node) => pushNode(node));
    flushInline();
    flushList();

    if (blocks.length === 0) {
      const text = state.doc.textBetween(from, to, "\n").trim();
      if (!text) return null;
      return text.split("\n").map((line) => ({
        type: "paragraph",
        content: line ? [{ type: "text", text: line }] : [],
      }));
    }
    return blocks;
  };

  const insertToggleBlock = () => {
    const selectedBlocks = extractSelectedBlocksJson();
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
            content: selectedBlocks || [{ type: "paragraph" }],
          },
        ],
      })
      .run();
  };

  const insertColumns = (count: 2 | 3) => {
    const selectedBlocks = extractSelectedBlocksJson();
    editor
      .chain()
      .focus()
      .insertContent({
        type: "columnGroup",
        attrs: { columns: count },
        content: Array.from({ length: count }, (_, idx) => ({
          type: "columnItem",
          content:
            idx === 0 && selectedBlocks
              ? selectedBlocks
              : [{ type: "paragraph" }],
        })),
      })
      .run();
  };

  const insertCallout = (kind: "info" | "warning" | "danger" | "tip") => {
    const { state, view } = editor;
    const { selection, doc, schema, tr } = state;
    const { from, to, empty, $from, $to } = selection;
    const selectedBlocks = extractSelectedBlocksJson();

    if (!empty && selectedBlocks && selectedBlocks.length > 0 && schema.nodes.callout) {
      try {
        const calloutNode = schema.nodeFromJSON({
          type: "callout",
          attrs: { type: kind },
          content: selectedBlocks,
        });

        // Case 1: Selection is inside a list (1 item or multiple items) -> split list cleanly around the callout
        let listDepth = -1;
        for (let d = $from.depth; d >= 1; d -= 1) {
          const n = $from.node(d);
          if (
            n.type.name === "bulletList" ||
            n.type.name === "orderedList" ||
            n.type.name === "taskList"
          ) {
            listDepth = d;
          }
        }

        if (
          listDepth >= 1 &&
          $to.depth >= listDepth &&
          $from.before(listDepth) === $to.before(listDepth)
        ) {
          const listPos = $from.before(listDepth);
          const listNode = $from.node(listDepth);
          const startIdx = $from.index(listDepth);
          const endIdx = $to.index(listDepth);
          const coversFullBlocks =
            endIdx > startIdx ||
            ($from.parentOffset === 0 &&
              $to.parentOffset === $to.parent.content.size);

          if (coversFullBlocks) {
            const replacement: typeof listNode[] = [];
            if (startIdx > 0) {
              const beforeItems = [];
              for (let i = 0; i < startIdx; i += 1) {
                beforeItems.push(listNode.child(i));
              }
              replacement.push(listNode.type.create(listNode.attrs, beforeItems));
            }
            replacement.push(calloutNode);
            if (endIdx < listNode.childCount - 1) {
              const afterItems = [];
              for (let i = endIdx + 1; i < listNode.childCount; i += 1) {
                afterItems.push(listNode.child(i));
              }
              replacement.push(listNode.type.create(listNode.attrs, afterItems));
            }
            tr.replaceWith(listPos, listPos + listNode.nodeSize, replacement);
            view.dispatch(tr.scrollIntoView());
            setCalloutMenuOpen(false);
            return;
          }
        }

        // Case 2: Selection spans whole block(s) or multiple blocks in a block container
        let containerDepth = $from.sharedDepth(to);
        while (
          containerDepth > 0 &&
          !doc
            .resolve(from)
            .node(containerDepth)
            .type.contentMatch.matchType(schema.nodes.callout)
        ) {
          containerDepth -= 1;
        }
        const firstBlockPos = $from.before(containerDepth + 1);
        const lastBlockStart = $to.before(containerDepth + 1);
        const lastBlockEnd = $to.after(containerDepth + 1);
        const isMultiBlock = firstBlockPos < lastBlockStart;
        const isFullSingleBlock =
          $from.parentOffset === 0 &&
          $to.parentOffset === $to.parent.content.size;

        if (isMultiBlock || isFullSingleBlock) {
          tr.replaceWith(firstBlockPos, lastBlockEnd, calloutNode);
          view.dispatch(tr.scrollIntoView());
          setCalloutMenuOpen(false);
          return;
        }

        // Case 3: Partial inline phrase inside a single block -> extract into callout below
        tr.delete(from, to);
        const mappedAfter = tr.mapping.map(lastBlockEnd);
        tr.insert(mappedAfter, calloutNode);
        view.dispatch(tr.scrollIntoView());
        setCalloutMenuOpen(false);
        return;
      } catch (err) {
        console.warn("Callout wrap fallback:", err);
      }
    }

    if (selectedBlocks) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "callout",
          attrs: { type: kind },
          content: selectedBlocks,
        })
        .run();
      setCalloutMenuOpen(false);
      return;
    }

    const currentHasText = $from.parent.textContent.trim().length > 0;
    if (
      currentHasText &&
      !editor.isActive("callout") &&
      editor.can().wrapIn("callout", { type: kind })
    ) {
      editor.chain().focus().wrapIn("callout", { type: kind }).run();
      setCalloutMenuOpen(false);
      return;
    }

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
    if (node.type.name === "listItem" || node.type.name === "taskItem") {
      editor
        .chain()
        .focus()
        .insertContentAt(insertPos, {
          type: node.type.name,
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "/" }],
            },
          ],
        })
        .setTextSelection(insertPos + 3)
        .run();
      return;
    }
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
    const { doc, tr, schema } = editor.state;
    const node = doc.nodeAt(blockHandle.blockPos);
    if (!node) return;
    const $pos = doc.resolve(blockHandle.blockPos);
    const parent = $pos.parent;
    const parentPos = $pos.depth > 0 ? $pos.before($pos.depth) : 0;

    if (
      (parent.type.name === "bulletList" ||
        parent.type.name === "orderedList" ||
        parent.type.name === "taskList") &&
      parent.childCount === 1
    ) {
      tr.delete(parentPos, parentPos + parent.nodeSize);
    } else if (
      (parent.type.name === "toggleContent" ||
        parent.type.name === "callout" ||
        parent.type.name === "blockquote") &&
      parent.childCount === 1
    ) {
      tr.replaceWith(
        blockHandle.blockPos,
        blockHandle.blockPos + node.nodeSize,
        schema.nodes.paragraph.create()
      );
    } else {
      tr.delete(blockHandle.blockPos, blockHandle.blockPos + node.nodeSize);
    }
    editor.view.dispatch(tr);
    setBlockMenuOpen(false);
    setBlockHandle(null);
  };

  const handleMoveBlock = (dir: "up" | "down") => {
    if (!blockHandle) return;
    const { doc, tr } = editor.state;
    const $pos = doc.resolve(blockHandle.blockPos);
    const parent = $pos.parent;
    const idx = $pos.index($pos.depth);
    if (dir === "up" && idx <= 0) return;
    if (dir === "down" && idx >= parent.childCount - 1) return;

    const currentNode = parent.child(idx);
    const currentPos = blockHandle.blockPos;

    if (dir === "up") {
      const prevNode = parent.child(idx - 1);
      const prevPos = currentPos - prevNode.nodeSize;
      tr.delete(currentPos, currentPos + currentNode.nodeSize);
      tr.insert(prevPos, currentNode);
      editor.view.dispatch(tr.scrollIntoView());
    } else {
      const nextNode = parent.child(idx + 1);
      const nextPos = currentPos + currentNode.nodeSize;
      tr.delete(nextPos, nextPos + nextNode.nodeSize);
      tr.insert(currentPos, nextNode);
      editor.view.dispatch(tr.scrollIntoView());
    }
    setBlockMenuOpen(false);
  };

  const handleTransformBlock = (
    target:
      | "paragraph"
      | "h1"
      | "h2"
      | "h3"
      | "h4"
      | "taskList"
      | "toggle"
      | "callout"
  ) => {
    if (!blockHandle) return;
    const node = editor.state.doc.nodeAt(blockHandle.blockPos);
    if (!node) return;
    const innerPos = blockHandle.blockPos + 1;
    editor.chain().focus().setTextSelection(innerPos).run();

    if (target === "paragraph") {
      editor.chain().focus().setParagraph().run();
    } else if (target === "h1") {
      editor.chain().focus().setHeading({ level: 1 }).run();
    } else if (target === "h2") {
      editor.chain().focus().setHeading({ level: 2 }).run();
    } else if (target === "h3") {
      editor.chain().focus().setHeading({ level: 3 }).run();
    } else if (target === "h4") {
      editor.chain().focus().setHeading({ level: 4 }).run();
    } else if (target === "taskList") {
      toggleTaskListSafe();
    } else if (target === "toggle") {
      const isTextBlock =
        node.type.name === "paragraph" || node.type.name === "heading";
      const summaryContent = isTextBlock
        ? node.content.size > 0
          ? node.content.toJSON()
          : [{ type: "text", text: "Mục thu gọn..." }]
        : [{ type: "text", text: "Mục thu gọn..." }];
      const bodyContent = isTextBlock ? [{ type: "paragraph" }] : [node.toJSON()];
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
              content: summaryContent,
            },
            {
              type: "toggleContent",
              content: bodyContent,
            },
          ],
        })
        .run();
    } else if (target === "callout") {
      const isTextBlock =
        node.type.name === "paragraph" || node.type.name === "heading";
      const innerContent = isTextBlock
        ? [
            {
              type: "paragraph",
              content: node.content.size > 0 ? node.content.toJSON() : [],
            },
          ]
        : [node.toJSON()];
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
          content: innerContent,
        })
        .run();
    }
    setBlockMenuOpen(false);
  };

  const btnClass = (active?: boolean) =>
    cn(
      "inline-flex h-7 items-center gap-1 rounded-lg px-1.5 sm:px-2 text-xs font-medium transition-colors",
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
      {/* Sticky Top Toolbar + Find/Replace Container */}
      <div
        ref={toolbarRef}
        className="sticky top-[48px] lg:top-[56px] z-30 rounded-t-xl border-b border-slate-200 bg-slate-50/95 shadow-xs backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95"
      >
      <div className="flex flex-wrap items-center gap-0.5 sm:gap-1 overflow-visible px-1.5 sm:px-2.5 py-1 sm:py-1.5">
        <Tooltip label="Tiêu đề cấp 1 (H1)" shortcut="Ctrl+Shift+1">
          <button
            type="button"
            onClick={() =>
              editor.chain().focus().toggleHeading({ level: 1 }).run()
            }
            className={btnClass(editor.isActive("heading", { level: 1 }))}
          >
            <Heading1 className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
        <Tooltip label="Tiêu đề cấp 2 (H2)" shortcut="Ctrl+Shift+2">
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
        <Tooltip label="Tiêu đề cấp 3 (H3)" shortcut="Ctrl+Shift+3">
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
        <Tooltip label="Tiêu đề cấp 4 (H4)" shortcut="Ctrl+Shift+4">
          <button
            type="button"
            onClick={() =>
              editor.chain().focus().toggleHeading({ level: 4 }).run()
            }
            className={btnClass(editor.isActive("heading", { level: 4 }))}
          >
            <Heading4 className="h-3.5 w-3.5" />
          </button>
        </Tooltip>

        <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

        {/* Link popover anchored for Ctrl+K when cursor has no text selected */}
        {linkMenuOpen && (
          <div className="relative">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                applyLink(linkUrlInput);
              }}
              className="absolute left-0 top-full z-40 mt-1.5 flex w-64 items-center gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900"
            >
              <input
                ref={toolbarLinkInputRef}
                type="text"
                value={linkUrlInput}
                onChange={(e) => setLinkUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setLinkMenuOpen(false);
                    editor.chain().focus().run();
                  }
                }}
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
          </div>
        )}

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
            <span className="hidden md:inline">Toggle</span>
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
              <span className="hidden md:inline">LaTeX</span>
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

        {/* Medical & Math Symbols Quick Picker + Auto-replace Cheat Sheet */}
        <div className="relative">
          <Tooltip label="Ký tự y khoa & toán học (gõ nhanh: >=, <=, ->, +-, oC)">
            <button
              type="button"
              onClick={() => {
                const next = !symbolMenuOpen;
                closeAllMenus();
                setSymbolMenuOpen(next);
              }}
              className={btnClass(symbolMenuOpen)}
            >
              <span className="font-mono text-[11px] font-bold leading-none">≥→</span>
            </button>
          </Tooltip>
          {symbolMenuOpen && (
            <div className="absolute left-0 top-full z-40 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Chèn nhanh ký tự y khoa
                </span>
                <span className="text-[10px] text-slate-400">Gõ tắt tự đổi</span>
              </div>
              <div className="grid grid-cols-6 gap-1">
                {QUICK_MEDICAL_SYMBOLS.map((s) => (
                  <Tooltip
                    key={s.symbol}
                    label={
                      s.shortcut
                        ? `${s.label} (gõ ${s.shortcut})`
                        : s.label
                    }
                    side="bottom"
                  >
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        editor.chain().focus().insertContent(s.symbol).run();
                        setSymbolMenuOpen(false);
                      }}
                      className="flex h-7 w-full items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 transition hover:border-surgical-400 hover:bg-surgical-50 hover:text-surgical-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:bg-sky-950/60 dark:hover:text-sky-300"
                    >
                      {s.symbol}
                    </button>
                  </Tooltip>
                ))}
              </div>
              <p className="mt-2 border-t border-slate-100 pt-1.5 text-[10px] leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Gõ tắt:{" "}
                <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">&gt;=</code> ≥,{" "}
                <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">&lt;=</code> ≤,{" "}
                <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">-&gt;</code> →,{" "}
                <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">+-</code> ±,{" "}
                <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">oC </code> °C,{" "}
                <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">\up </code> ↑
              </p>
            </div>
          )}
        </div>

        <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

        {/* Table controls (zero layout shift: table actions live in a compact popover) */}
        <div className="relative">
          <Tooltip
            label={
              editor.isActive("table")
                ? "Tùy chỉnh bảng (thêm/xóa dòng, cột, gộp ô, màu ô)"
                : "Chèn bảng 3×3"
            }
          >
            <button
              type="button"
              onClick={() => {
                if (!editor.isActive("table")) {
                  closeAllMenus();
                  editor
                    .chain()
                    .focus()
                    .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                    .run();
                } else {
                  const next = !tableMenuOpen;
                  closeAllMenus();
                  setTableMenuOpen(next);
                }
              }}
              className={btnClass(editor.isActive("table") || tableMenuOpen)}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Bảng</span>
              {editor.isActive("table") && (
                <ChevronDown className="h-3 w-3 opacity-80" />
              )}
            </button>
          </Tooltip>
          {tableMenuOpen && editor.isActive("table") && (
            <div className="absolute left-0 top-full z-40 mt-1.5 w-60 rounded-xl border border-slate-200 bg-white p-2 text-xs shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <p className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Chỉnh sửa bảng
              </p>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor.chain().focus().addRowBefore().run();
                    setTableMenuOpen(false);
                  }}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  + Dòng trên
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor.chain().focus().addRowAfter().run();
                    setTableMenuOpen(false);
                  }}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  + Dòng dưới
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor.chain().focus().addColumnBefore().run();
                    setTableMenuOpen(false);
                  }}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  + Cột trái
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor.chain().focus().addColumnAfter().run();
                    setTableMenuOpen(false);
                  }}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  + Cột phải
                </button>
                <button
                  type="button"
                  disabled={!editor.can().mergeCells()}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor.chain().focus().mergeCells().run();
                    setTableMenuOpen(false);
                  }}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Gộp ô
                </button>
                <button
                  type="button"
                  disabled={!editor.can().splitCell()}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor.chain().focus().splitCell().run();
                    setTableMenuOpen(false);
                  }}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Tách ô
                </button>
              </div>
              <div className="mt-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                <p className="mb-1 px-0.5 text-[10px] font-semibold text-slate-400">
                  Màu nền ô
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {TABLE_CELL_BG_COLORS.map((c) => (
                    <button
                      key={c.label}
                      type="button"
                      title={c.label}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        editor
                          .chain()
                          .focus()
                          .setCellAttribute("backgroundColor", c.value || null)
                          .run();
                        recordLastColorAction({ kind: "cellBg", value: c.value });
                        setTableMenuOpen(false);
                      }}
                      className="flex h-5 w-5 items-center justify-center rounded-md border border-slate-300 text-[9px] font-bold text-slate-500 transition hover:scale-110 dark:border-slate-600"
                      style={{ backgroundColor: c.value || "transparent" }}
                    >
                      {!c.value && <X className="h-3 w-3" />}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1 border-t border-slate-100 pt-2 dark:border-slate-800">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    copyCurrentTable();
                    setTableMenuOpen(false);
                  }}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-surgical-200 bg-surgical-50/70 px-2 py-1 text-[11px] font-semibold text-surgical-700 hover:bg-surgical-100 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-300 dark:hover:bg-sky-950/80"
                >
                  <ClipboardCopy className="h-3 w-3" />
                  Chép cả bảng
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    const { $from } = editor.state.selection;
                    let afterTable: number | undefined;
                    for (let d = $from.depth; d >= 1; d -= 1) {
                      if ($from.node(d).type.name === "table") {
                        afterTable = $from.after(d);
                        break;
                      }
                    }
                    void pasteBlocksAt(afterTable);
                    setTableMenuOpen(false);
                  }}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ClipboardPaste className="h-3 w-3" />
                  Dán dưới bảng
                </button>
              </div>
              <div className="mt-2 flex items-center gap-1 border-t border-slate-100 pt-2 dark:border-slate-800">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor.chain().focus().deleteRow().run();
                    setTableMenuOpen(false);
                  }}
                  className="flex-1 rounded-lg px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  - Dòng
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor.chain().focus().deleteColumn().run();
                    setTableMenuOpen(false);
                  }}
                  className="flex-1 rounded-lg px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  - Cột
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor.chain().focus().deleteTable().run();
                    setTableMenuOpen(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  title="Xóa toàn bộ bảng"
                >
                  <Trash2 className="h-3 w-3" />
                  Xóa
                </button>
              </div>
            </div>
          )}
        </div>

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
              <span className="hidden md:inline">Callout</span>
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
              onClick={() => {
                const { empty, to } = editor.state.selection;
                const payload = {
                  type: "htmlDiagram",
                  attrs: {
                    title: "Sơ đồ HTML",
                    height: 540,
                    encodedHtml: "",
                  },
                };
                if (!empty) {
                  editor.chain().focus().insertContentAt(to, payload).run();
                } else {
                  editor.chain().focus().insertContent(payload).run();
                }
              }}
              className={btnClass(editor.isActive("htmlDiagram"))}
            >
              <FileCode2 className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          <Tooltip label="Chèn Bookmark / Nhúng PDF, Drive, YouTube">
          <button
            type="button"
            onClick={() => {
              const { empty, to } = editor.state.selection;
              const payload = {
                type: "embedBlock",
                attrs: { kind: "bookmark", url: "" },
              };
              if (!empty) {
                editor.chain().focus().insertContentAt(to, payload).run();
              } else {
                editor.chain().focus().insertContent(payload).run();
              }
            }}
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
              <span className="hidden md:inline">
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

        {/* Quick apply last-used color / highlight / cell bg (Ctrl+Shift+H) */}
        <Tooltip
          label={
            lastColorAction.kind === "text"
              ? "Tô nhanh màu chữ gần nhất (hỗ trợ cả khối khi không bôi đen)"
              : lastColorAction.kind === "cellBg"
              ? "Tô nhanh màu ô bảng gần nhất"
              : "Tô sáng nhanh màu gần nhất (hỗ trợ cả khối khi không bôi đen)"
          }
          shortcut="Ctrl+Shift+H"
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyLastColorAction()}
            className={btnClass(false)}
          >
            <span
              className="flex h-4 w-4 items-center justify-center rounded border border-slate-300 text-[10px] font-extrabold dark:border-slate-600"
              style={
                lastColorAction.kind === "text"
                  ? { color: lastColorAction.value || "#1e293b", backgroundColor: "transparent" }
                  : {
                      backgroundColor: lastColorAction.value || "#FEF08A",
                      color: "#0f172a",
                    }
              }
            >
              A
            </span>
          </button>
        </Tooltip>

        {/* Section Comments Overview Dropdown */}
        {(() => {
          const allThreads = new Map<
            string,
            { commentId: string; quoted: string; entries: CommentEntry[] }
          >();
          editor.state.doc.descendants((node) => {
            if (!node.isText) return;
            for (const m of node.marks) {
              if (m.type.name === "comment" && m.attrs.commentId) {
                const cid = String(m.attrs.commentId);
                const existing = allThreads.get(cid);
                if (existing) {
                  existing.quoted += node.text || "";
                } else {
                  allThreads.set(cid, {
                    commentId: cid,
                    quoted: node.text || "",
                    entries: parseCommentEntries(String(m.attrs.comments || "[]")),
                  });
                }
              }
            }
          });
          const threadList = Array.from(allThreads.values());
          return (
            <div className="relative">
              <Tooltip
                label={
                  threadList.length > 0
                    ? `Xem ${threadList.length} bình luận trong mục này`
                    : "Bôi đen đoạn chữ để thêm bình luận (Ctrl+Alt+M)"
                }
              >
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (!editor.state.selection.empty) {
                      openCommentComposer();
                      return;
                    }
                    const next = !commentsMenuOpen;
                    closeAllMenus();
                    setCommentsMenuOpen(next);
                  }}
                  className={btnClass(commentsMenuOpen || threadList.length > 0)}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  {threadList.length > 0 && (
                    <span className="font-mono text-[10px] font-bold">
                      {threadList.length}
                    </span>
                  )}
                </button>
              </Tooltip>
              {commentsMenuOpen && (
                <div className="absolute right-0 top-full z-40 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white p-2 text-xs shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-1.5 flex items-center justify-between px-1">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Bình luận ({threadList.length})
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Tô chữ → Ctrl+Alt+M
                    </span>
                  </div>
                  {threadList.length === 0 ? (
                    <p className="px-1 py-2 text-[11px] text-slate-500 dark:text-slate-400">
                      Chưa có bình luận nào. Hãy tô chọn một đoạn nội dung rồi bấm biểu tượng Bình luận.
                    </p>
                  ) : (
                    <div className="max-h-60 space-y-1 overflow-y-auto">
                      {threadList.map((t) => {
                        const first = t.entries[0];
                        return (
                          <button
                            key={t.commentId}
                            type="button"
                            onClick={() => {
                              setCommentsMenuOpen(false);
                              openCommentThreadById(t.commentId);
                            }}
                            className="block w-full rounded-lg border border-slate-100 bg-slate-50/70 px-2 py-1.5 text-left transition hover:border-amber-300 hover:bg-amber-50/60 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-amber-700/70 dark:hover:bg-amber-950/30"
                          >
                            <p className="truncate text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              “{t.quoted.trim().slice(0, 50)}”
                            </p>
                            {first && (
                              <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-700 dark:text-slate-200">
                                <span className="font-semibold">{first.authorName}:</span>{" "}
                                {first.text}
                              </p>
                            )}
                            {t.entries.length > 1 && (
                              <span className="mt-0.5 block text-[10px] text-slate-400">
                                +{t.entries.length - 1} phản hồi
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Find & Replace Bar (Ctrl+F / Ctrl+H) */}
      {findOpen && (
        <div className="border-t border-slate-200 bg-slate-50/95 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/95">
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
      </div>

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

      {/* Editor Surface with Notion Block Gutter Handle (+ & ⋮⋮ Pointer Drag-Drop + Marquee Multi-Select) */}
      <div
        ref={editorContainerRef}
        onPointerDown={handleGutterMarqueeStart}
        onMouseMove={handleEditorMouseMove}
        onClick={(e) => {
          const target = e.target as HTMLElement | null;
          const commentSpan = target?.closest?.(
            "span[data-comment-id]"
          ) as HTMLElement | null;
          if (commentSpan) {
            const cid = commentSpan.getAttribute("data-comment-id");
            if (cid) {
              openCommentThreadById(cid, commentSpan.getBoundingClientRect());
            }
          }
        }}
        onMouseLeave={() => {
          if (!blockMenuOpen && !isPointerDraggingRef.current) {
            setBlockHandle(null);
          }
        }}
        className="relative z-10 pl-7 pr-4 sm:pl-12 sm:pr-12 lg:pl-20 lg:pr-20 xl:pl-24 xl:pr-24"
      >
        {/* Multi-Block Selection Blue Highlight Overlays */}
        {selectedBlockOverlays.map((ov) => (
          <div
            key={ov.pos}
            style={{
              top: ov.top,
              left: ov.left,
              width: ov.width,
              height: ov.height,
            }}
            className="pointer-events-none absolute z-[12] rounded-lg border-l-[3px] border-surgical-500 bg-surgical-500/12 ring-1 ring-surgical-400/30 transition-all duration-75 dark:bg-sky-400/15 dark:ring-sky-400/35"
          />
        ))}

        {/* Marquee Lasso Rectangle (drag in left gutter) */}
        {marqueeRect && (
          <div
            style={{
              top: marqueeRect.top,
              left: marqueeRect.left,
              width: marqueeRect.width,
              height: marqueeRect.height,
            }}
            className="pointer-events-none absolute z-30 rounded-md border border-surgical-500 bg-surgical-500/12 shadow-sm dark:border-sky-400 dark:bg-sky-400/15"
          />
        )}

        {/* Floating Multi-Block Action Bar (Marquee / Shift-Click / Ctrl-Click Selection) */}
        {selectedBlockPositions.length >= 1 &&
          selectedBlockOverlays.length > 0 &&
          !dragGhost && (
            <div
              data-multi-block-bar="true"
              style={{
                top: Math.max(4, selectedBlockOverlays[0].top - 40),
                left: Math.max(8, selectedBlockOverlays[0].left),
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute z-30 flex flex-wrap items-center gap-1 rounded-xl border border-surgical-300 bg-white/95 px-2 py-1 text-xs shadow-xl backdrop-blur-md dark:border-sky-700/80 dark:bg-slate-900/95"
            >
              <button
                type="button"
                onPointerDown={(e) =>
                  startBlockPointerDrag(selectedBlockPositions, e, {
                    immediate: true,
                  })
                }
                title="Giữ và kéo để thả tất cả các khối đã chọn vào bảng hoặc vị trí khác"
                className="inline-flex cursor-grab items-center gap-1 rounded-lg bg-surgical-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm transition hover:bg-surgical-700 active:cursor-grabbing"
              >
                <GripVertical className="h-3.5 w-3.5" />
                Kéo {selectedBlockPositions.length} khối
              </button>
              <button
                type="button"
                onClick={() => void copyBlocksToClipboard(selectedBlockPositions)}
                title="Sao chép các khối đã chọn (Ctrl+C)"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-surgical-700 hover:bg-surgical-50 dark:text-sky-300 dark:hover:bg-sky-950/50"
              >
                <ClipboardCopy className="h-3 w-3" />
                Sao chép
              </button>
              <button
                type="button"
                onClick={() => {
                  const lastPos = Math.max(...selectedBlockPositions);
                  const lastNode = editor.state.doc.nodeAt(lastPos);
                  const afterPos = lastNode ? lastPos + lastNode.nodeSize : undefined;
                  void pasteBlocksAt(afterPos);
                }}
                title="Dán nội dung từ bộ nhớ tạm xuống dưới các khối đã chọn (Ctrl+V)"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ClipboardPaste className="h-3 w-3" />
                Dán dưới
              </button>
              <button
                type="button"
                onClick={() => runMultiBlockBatch("callout")}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <AlertTriangle className="h-3 w-3 text-amber-500" />
                Callout
              </button>
              <button
                type="button"
                onClick={() => runMultiBlockBatch("toggle")}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ListCollapse className="h-3 w-3 text-surgical-600 dark:text-sky-400" />
                Toggle
              </button>
              <button
                type="button"
                onClick={() => runMultiBlockBatch("duplicate")}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Copy className="h-3 w-3" />
                Nhân đôi
              </button>
              <button
                type="button"
                onClick={() => runMultiBlockBatch("delete")}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-3 w-3" />
                Xóa
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedBlockPositions([]);
                  selectionAnchorPosRef.current = null;
                }}
                title="Bỏ chọn (Esc)"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

        {/* 1. Horizontal Reorder Indicator */}
        {dropTarget?.mode === "reorder" && (
          <div
            style={{
              top: dropTarget.lineTop,
              left: dropTarget.lineLeft,
              width: dropTarget.lineWidth,
            }}
            className="pointer-events-none absolute z-30 flex items-center"
          >
            <span className="-ml-1 h-2.5 w-2.5 rounded-full bg-surgical-500 shadow-sm ring-2 ring-white dark:ring-slate-950" />
            <div className="h-0.5 flex-1 rounded-full bg-surgical-500 shadow-sm" />
          </div>
        )}

        {/* 1b. Dedicated Table Cell Drop Highlight (Zero Data Loss) */}
        {dropTarget?.mode === "into-cell" && (
          <div
            style={{
              top: dropTarget.rect.top,
              left: dropTarget.rect.left,
              width: dropTarget.rect.width,
              height: dropTarget.rect.height,
            }}
            className="pointer-events-none absolute z-30 rounded-md border-2 border-surgical-500 bg-surgical-500/18 shadow-sm transition-all duration-75 dark:border-sky-400 dark:bg-sky-400/20"
          >
            <span className="absolute -top-3 right-1.5 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-surgical-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-md">
              <Table2 className="h-3 w-3" />
              {dropTarget.label}
            </span>
          </div>
        )}

        {/* 2. Drop INTO Toggle / Callout / List / Merge into same Paragraph */}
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
              {dropTarget.label}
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
            style={{ top: blockHandle.top, left: blockHandle.left }}
            className="appflowy-block-handle absolute z-20 flex items-center gap-0.5"
          >
            <Tooltip label="Chèn khối bên dưới" side="top">
              <button
                type="button"
                onClick={handleGutterPlus}
                className="flex h-5 w-5 items-center justify-center rounded bg-white/80 text-slate-400 shadow-sm hover:bg-slate-100 hover:text-surgical-600 dark:bg-slate-900/80 dark:hover:bg-slate-800 dark:hover:text-sky-400"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
            <div className="relative">
              <Tooltip
                label="Kéo để sắp xếp / thả vào ô bảng · Shift+Click hoặc Ctrl+Click để chọn nhiều khối"
                side="top"
              >
                <button
                  type="button"
                  onPointerDown={(e) => {
                    if (e.shiftKey || e.ctrlKey || e.metaKey) return;
                    const curSel = selectedBlockPositionsRef.current;
                    const toDrag =
                      curSel.length > 0 && curSel.includes(blockHandle.blockPos)
                        ? curSel
                        : [blockHandle.blockPos];
                    startBlockPointerDrag(toDrag, e);
                  }}
                  onClick={(e) => {
                    if (suppressNextGripClickRef.current) return;
                    const pos = blockHandle.blockPos;
                    if (e.ctrlKey || e.metaKey) {
                      e.preventDefault();
                      setBlockMenuOpen(false);
                      setSelectedBlockPositions((prev) =>
                        prev.includes(pos)
                          ? prev.filter((p) => p !== pos)
                          : [...prev, pos].sort((a, b) => a - b)
                      );
                      selectionAnchorPosRef.current = pos;
                      return;
                    }
                    if (e.shiftKey) {
                      e.preventDefault();
                      setBlockMenuOpen(false);
                      const anchor = selectionAnchorPosRef.current ?? pos;
                      const blocks = collectDraggableBlocks();
                      const minP = Math.min(anchor, pos);
                      const maxP = Math.max(anchor, pos);
                      const rangePositions = blocks
                        .filter((b) => b.pos >= minP && b.pos <= maxP)
                        .map((b) => b.pos);
                      setSelectedBlockPositions(
                        rangePositions.length > 0 ? rangePositions : [pos]
                      );
                      if (selectionAnchorPosRef.current === null) {
                        selectionAnchorPosRef.current = pos;
                      }
                      return;
                    }
                    setBlockMenuOpen((v) => !v);
                  }}
                  className={cn(
                    "flex h-5 w-4 cursor-grab items-center justify-center rounded bg-white/80 text-slate-400 shadow-sm hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing dark:bg-slate-900/80 dark:hover:bg-slate-800 dark:hover:text-slate-200",
                    (draggingBlockPos === blockHandle.blockPos ||
                      selectedBlockPositions.includes(blockHandle.blockPos)) &&
                      "bg-surgical-100 text-surgical-700 dark:bg-surgical-900/60 dark:text-sky-300"
                  )}
                >
                  <GripVertical className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
              {blockMenuOpen && (() => {
                const { doc } = editor.state;
                const $pos = doc.resolve(blockHandle.blockPos);
                const parent = $pos.parent;
                const idxInParent = $pos.index($pos.depth);
                const curNode = doc.nodeAt(blockHandle.blockPos);
                const prevNode =
                  idxInParent > 0 ? parent.child(idxInParent - 1) : null;
                const nextNode =
                  idxInParent + 1 < parent.childCount
                    ? parent.child(idxInParent + 1)
                    : null;

                let prevPos = blockHandle.blockPos;
                if (prevNode) prevPos = blockHandle.blockPos - prevNode.nodeSize;
                const nextPos = curNode
                  ? blockHandle.blockPos + curNode.nodeSize
                  : blockHandle.blockPos;

                const canNestIntoPrevToggle =
                  prevNode?.type.name === "toggleBlock";
                const canMergeWithPrevParagraph =
                  prevNode?.type.name === "paragraph" &&
                  (curNode?.type.name === "paragraph" ||
                    curNode?.type.name === "heading");
                const canPairTwoCols =
                  $pos.depth === 0 &&
                  curNode &&
                  nextNode &&
                  curNode.type.name !== "columnGroup" &&
                  nextNode.type.name !== "columnGroup";

                // If block is nested inside Toggle / Callout / Column / List, allow 1-click lift out
                const isNested = $pos.depth >= 1;
                const topAncestorAfterPos = isNested ? $pos.after(1) : 0;

                return (
                  <div className="absolute left-0 top-full z-40 mt-1 w-56 rounded-xl border border-slate-200 bg-white p-1.5 text-xs shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Chuyển đổi khối
                    </p>
                    <div className="grid grid-cols-2 gap-0.5 pb-1">
                      {(
                        [
                          ["paragraph", "Văn bản"],
                          ["h1", "Tiêu đề H1"],
                          ["h2", "Tiêu đề H2"],
                          ["h3", "Tiêu đề H3"],
                          ["h4", "Tiêu đề H4"],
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
                    {(canNestIntoPrevToggle ||
                      canMergeWithPrevParagraph ||
                      canPairTwoCols ||
                      isNested) && (
                      <>
                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                        {canNestIntoPrevToggle && (
                          <button
                            type="button"
                            onClick={() => {
                              executeDropAction(blockHandle.blockPos, {
                                mode: "into",
                                targetPos: prevPos,
                                containerKind: "toggle",
                                label: "Thả vào trong Toggle",
                                rect: { top: 0, left: 0, width: 0, height: 0 },
                              });
                              setBlockMenuOpen(false);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold text-surgical-700 hover:bg-surgical-50 dark:text-sky-300 dark:hover:bg-surgical-950/50"
                          >
                            <CornerDownRight className="h-3.5 w-3.5" /> Đưa vào Toggle phía trên
                          </button>
                        )}
                        {canMergeWithPrevParagraph && (
                          <button
                            type="button"
                            onClick={() => {
                              executeDropAction(blockHandle.blockPos, {
                                mode: "into",
                                targetPos: prevPos,
                                containerKind: "merge-paragraph",
                                label: "Gộp vào cùng block",
                                rect: { top: 0, left: 0, width: 0, height: 0 },
                              });
                              setBlockMenuOpen(false);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold text-surgical-700 hover:bg-surgical-50 dark:text-sky-300 dark:hover:bg-surgical-950/50"
                          >
                            <CornerUpLeft className="h-3.5 w-3.5" /> Gộp vào block phía trên
                          </button>
                        )}
                        {isNested && (
                          <button
                            type="button"
                            onClick={() => {
                              executeDropAction(blockHandle.blockPos, {
                                mode: "reorder",
                                insertPos: topAncestorAfterPos,
                                lineTop: 0,
                                lineLeft: 0,
                                lineWidth: 0,
                              });
                              setBlockMenuOpen(false);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <CornerUpLeft className="h-3.5 w-3.5" /> Đưa ra ngoài khối chứa
                          </button>
                        )}
                        {canPairTwoCols && (
                          <button
                            type="button"
                            onClick={() => {
                              executeDropAction(blockHandle.blockPos, {
                                mode: "left",
                                targetPos: nextPos,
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
                      onClick={() => {
                        void copyBlocksToClipboard(
                          [blockHandle.blockPos],
                          curNode?.type.name === "table"
                            ? "Đã sao chép toàn bộ bảng"
                            : "Đã sao chép khối"
                        );
                        setBlockMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold text-surgical-700 hover:bg-surgical-50 dark:text-sky-300 dark:hover:bg-sky-950/50"
                    >
                      <ClipboardCopy className="h-3.5 w-3.5" />{" "}
                      {curNode?.type.name === "table"
                        ? "Sao chép cả bảng"
                        : "Sao chép khối"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const afterPos = curNode
                          ? blockHandle.blockPos + curNode.nodeSize
                          : undefined;
                        void pasteBlocksAt(afterPos);
                        setBlockMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" /> Dán khối bên dưới
                    </button>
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
            ref={bubbleMenuRef}
            style={{
              top: bubblePos.top,
              left: bubblePos.left,
              transform:
                bubblePos.placement === "above"
                  ? "translateY(-100%)"
                  : undefined,
            }}
            onMouseDown={(e) => e.preventDefault()}
            className="fixed z-[115] flex max-w-[calc(100vw-16px)] flex-wrap items-center gap-0.5 rounded-xl border border-slate-200/90 bg-white/95 px-1.5 py-1 shadow-2xl backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95"
          >
          {/* Multi-Block Drag Pill when text highlight spans 2+ blocks */}
          {textSpannedBlockPositions.length >= 2 && (
            <>
              <Tooltip label="Giữ và kéo toàn bộ các khối đang tô vào ô bảng hoặc vị trí khác">
                <button
                  type="button"
                  onPointerDown={(e) =>
                    startBlockPointerDrag(textSpannedBlockPositions, e, {
                      immediate: true,
                    })
                  }
                  className="inline-flex h-7 cursor-grab items-center gap-1 rounded-lg bg-surgical-600 px-2 text-[11px] font-bold text-white shadow-sm transition hover:bg-surgical-700 active:cursor-grabbing"
                >
                  <GripVertical className="h-3.5 w-3.5" />
                  <span>Kéo {textSpannedBlockPositions.length} khối</span>
                </button>
              </Tooltip>
              <Tooltip label="Sao chép toàn bộ các khối đang tô chọn">
                <button
                  type="button"
                  onClick={() => void copyBlocksToClipboard(textSpannedBlockPositions)}
                  className="inline-flex h-7 items-center gap-1 rounded-lg bg-slate-100 px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <ClipboardCopy className="h-3.5 w-3.5" />
                  <span>Chép</span>
                </button>
              </Tooltip>
              <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />
            </>
          )}

          {/* Turn Into Dropdown */}
          <div className="relative">
            <Tooltip label="Đổi loại khối">
              <button
                type="button"
                onClick={() => {
                  setBubbleTurnOpen((v) => !v);
                  setBubbleCaseOpen(false);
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
                    editor.chain().focus().toggleHeading({ level: 1 }).run();
                    setBubbleTurnOpen(false);
                  }}
                  className="block w-full rounded-lg px-2.5 py-1 text-left text-xs font-extrabold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Tiêu đề H1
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
                    editor.chain().focus().toggleHeading({ level: 4 }).run();
                    setBubbleTurnOpen(false);
                  }}
                  className="block w-full rounded-lg px-2.5 py-1 text-left text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Tiêu đề H4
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

          {/* Bubble Word-style Change Case */}
          <div className="relative">
            <Tooltip label="Đổi chữ HOA / thường">
              <button
                type="button"
                onClick={() => {
                  setBubbleCaseOpen((v) => !v);
                  setBubbleTurnOpen(false);
                  setBubbleColorOpen(false);
                  setBubbleHighlightOpen(false);
                  setBubbleLinkOpen(false);
                }}
                className={btnClass(bubbleCaseOpen)}
              >
                <span className="font-semibold leading-none tracking-tight">Aa</span>
                <ChevronDown className="h-3 w-3 opacity-75" />
              </button>
            </Tooltip>
            {bubbleCaseOpen && (
              <div className="absolute left-0 top-full z-50 mt-1 w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                {CASE_OPTIONS.map((opt) => (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => applyTextCase(opt.mode)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span className="font-medium">
                      <span className="underline decoration-slate-400 underline-offset-2">
                        {opt.lead}
                      </span>
                      {opt.rest}
                    </span>
                    <span className="text-[10px] text-slate-400">{opt.desc}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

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
          <Tooltip label="Căn đều">
            <button
              type="button"
              onClick={() => setTextAlignSafe("justify")}
              className={btnClass(isTextAlignActive("justify"))}
            >
              <AlignJustify className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          {/* Bubble Link */}
          <div className="relative">
            <Tooltip label="Gắn liên kết" shortcut="Ctrl+K">
              <button
                type="button"
                onClick={() => {
                  setBubbleLinkUrl(
                    String(editor.getAttributes("link").href || "")
                  );
                  setBubbleLinkOpen((v) => !v);
                  setBubbleTurnOpen(false);
                  setBubbleCaseOpen(false);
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
                className="absolute left-0 top-full z-50 mt-1 flex w-64 items-center gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900"
              >
                <input
                  ref={bubbleLinkInputRef}
                  type="text"
                  value={bubbleLinkUrl}
                  onChange={(e) => setBubbleLinkUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.preventDefault();
                      setBubbleLinkOpen(false);
                      editor.chain().focus().run();
                    }
                  }}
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

          {/* Bubble Text Color */}
          <div className="relative">
            <Tooltip label="Màu chữ">
              <button
                type="button"
                onClick={() => {
                  setBubbleColorOpen((v) => !v);
                  setBubbleTurnOpen(false);
                  setBubbleCaseOpen(false);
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
                      recordLastColorAction({ kind: "text", value: c.value });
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
                  setBubbleCaseOpen(false);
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
                        recordLastColorAction({ kind: "highlight", value: c.value });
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
                      recordLastColorAction({ kind: "highlight", value: "" });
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

          <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

          {/* Bubble Inline Comment Button */}
          <Tooltip label="Thêm bình luận cho đoạn đã chọn" shortcut="Ctrl+Alt+M">
            <button
              type="button"
              onClick={() => openCommentComposer()}
              className={btnClass(editor.isActive("comment"))}
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
        </div>,
          document.body
        )}

      {/* Floating Drag Ghost Pill (60fps Pointer Drag) */}
      {dragGhost &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            style={{
              transform: `translate3d(${dragGhost.x + 14}px, ${dragGhost.y + 14}px, 0)`,
            }}
            className="pointer-events-none fixed left-0 top-0 z-[130] flex max-w-[260px] items-center gap-1.5 rounded-xl border border-surgical-400/70 bg-surgical-600/95 px-3 py-1.5 text-xs font-semibold text-white shadow-2xl backdrop-blur-md"
          >
            <GripVertical className="h-3.5 w-3.5 shrink-0 opacity-85" />
            <span className="truncate">{dragGhost.label}</span>
          </div>,
          document.body
        )}

      {/* Floating Inline Comment Composer Popover */}
      {commentComposer &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            style={{ top: commentComposer.top, left: commentComposer.left }}
            className="fixed z-[125] w-[310px] rounded-xl border border-amber-300/90 bg-white p-3 text-xs shadow-2xl dark:border-amber-600/60 dark:bg-slate-900"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                <MessageSquarePlus className="h-3.5 w-3.5" />
                Thêm bình luận
              </span>
              <button
                type="button"
                onClick={() => setCommentComposer(null)}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mb-2 line-clamp-2 rounded-lg border-l-2 border-amber-400 bg-amber-50/70 px-2 py-1 text-[11px] italic text-slate-600 dark:bg-amber-950/30 dark:text-slate-300">
              “{commentComposer.quotedText}”
            </p>
            <textarea
              rows={2}
              autoFocus
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submitNewComment();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setCommentComposer(null);
                }
              }}
              placeholder="Nhập ghi chú / nhận xét (Enter để gửi)..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[10px] text-slate-400">
                {currentMember?.name || "Thành viên"}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCommentComposer(null)}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={!commentDraft.trim()}
                  onClick={submitNewComment}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-600 disabled:opacity-40"
                >
                  <Send className="h-3 w-3" />
                  Gửi
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Floating Inline Comment Thread Popover */}
      {activeCommentThread &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            style={{ top: activeCommentThread.top, left: activeCommentThread.left }}
            className="fixed z-[125] w-[320px] rounded-xl border border-amber-300/90 bg-white p-3 text-xs shadow-2xl dark:border-amber-600/60 dark:bg-slate-900"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                <MessageSquare className="h-3.5 w-3.5" />
                Bình luận ({activeCommentThread.entries.length})
              </span>
              <div className="flex items-center gap-1">
                <Tooltip label="Đánh dấu đã xử lý & gỡ bình luận (giữ nguyên chữ)">
                  <button
                    type="button"
                    onClick={() =>
                      updateCommentThreadEntries(activeCommentThread.commentId, [])
                    }
                    className="inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    Xong
                  </button>
                </Tooltip>
                <button
                  type="button"
                  onClick={() => setActiveCommentThread(null)}
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {activeCommentThread.quotedText && (
              <p className="mb-2 line-clamp-2 rounded-lg border-l-2 border-amber-400 bg-amber-50/70 px-2 py-1 text-[11px] italic text-slate-600 dark:bg-amber-950/30 dark:text-slate-300">
                “{activeCommentThread.quotedText}”
              </p>
            )}

            <div className="max-h-48 space-y-2 overflow-y-auto pr-0.5">
              {activeCommentThread.entries.map((entry) => (
                <div
                  key={entry.id}
                  className="group/cmt rounded-lg border border-slate-100 bg-slate-50/80 p-2 dark:border-slate-800 dark:bg-slate-950/70"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: entry.authorColor || "#2563EB" }}
                      />
                      <span className="truncate text-[11px] font-bold text-slate-800 dark:text-slate-100">
                        {entry.authorName}
                      </span>
                      <span className="shrink-0 text-[10px] text-slate-400">
                        {new Date(entry.createdAt).toLocaleString("vi-VN", {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <button
                      type="button"
                      title="Xóa bình luận này"
                      onClick={() =>
                        updateCommentThreadEntries(
                          activeCommentThread.commentId,
                          activeCommentThread.entries.filter((e) => e.id !== entry.id)
                        )
                      }
                      className="rounded p-0.5 text-slate-400 opacity-0 transition hover:text-rose-600 group-hover/cmt:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-700 dark:text-slate-200">
                    {entry.text}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-2 flex items-center gap-1.5">
              <input
                type="text"
                value={replyDraft}
                onChange={(e) => setReplyDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    submitCommentReply();
                  } else if (e.key === "Escape") {
                    setActiveCommentThread(null);
                  }
                }}
                placeholder="Trả lời bình luận..."
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={!replyDraft.trim()}
                onClick={submitCommentReply}
                className="rounded-lg bg-amber-500 p-1.5 text-white hover:bg-amber-600 disabled:opacity-40"
                title="Gửi phản hồi"
              >
                <Send className="h-3 w-3" />
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Quick Action Toast (Copy/Paste/Ctrl+Shift+H/Comments) */}
      {quickToast &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="pointer-events-none fixed bottom-5 left-1/2 z-[140] -translate-x-1/2 rounded-full border border-surgical-400/50 bg-slate-900/92 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md dark:border-sky-500/40 dark:bg-slate-800/95">
            {quickToast}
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

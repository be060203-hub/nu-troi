"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import {
  CalendarClock,
  Check,
  ChevronDown,
  ClipboardPaste,
  Copy,
  Download,
  Eye,
  FileUp,
  History,
  Layers,
  ListTree,
  Lock,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import type { NoteSection, NoteSectionRevision } from "@/types";
import { cn, formatDateTimeVN, TRACK_META } from "@/lib/utils";
import {
  markdownToHtml,
  sanitizePastedHtml,
  summarizeHtmlDiff,
} from "@/lib/noteImporter";
import { RICH_NOTE_PROSE_CLASS } from "@/lib/noteStyles";
import { RichNoteRenderer } from "@/components/RichNoteRenderer";
import { Tooltip } from "@/components/Tooltip";
import {
  AI_SKILL_SOAN_BAI_FILENAME,
  AI_SKILL_SOAN_BAI_MD,
  copyTextToClipboard,
  downloadTextFile,
  STUDY_NOTE_MD_TEMPLATE,
} from "@/lib/txtTemplatesAndSkills";
import {
  loadViewState,
  saveViewState,
  useScrollRestoration,
} from "@/lib/viewState";

interface StudyNoteViewState {
  outlineOpen: boolean;
  focusMode: boolean;
}

const NotionSectionEditor = dynamic(
  () =>
    import("@/components/NotionSectionEditor").then(
      (m) => m.NotionSectionEditor
    ),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[460px] rounded-2xl border border-slate-200 bg-slate-50/70 p-6 text-xs text-slate-400 dark:border-slate-700 dark:bg-slate-900/50">
        Đang tải trình soạn thảo...
      </div>
    ),
  }
);

interface StudyNoteWorkspaceProps {
  topicId: string;
  topicTitle: string;
}

const LECTURE_TEMPLATES: Array<{
  id: "pathology" | "pharmacology" | "clinical_case";
  label: string;
  description: string;
  sections: string[];
}> = [
  {
    id: "pathology",
    label: "Bệnh học chuẩn (6 mục)",
    description: "Đại cương, Bệnh sinh, LS/CLS, Chẩn đoán, Điều trị, Bẫy đề",
    sections: [
      "1. Đại cương & Định nghĩa",
      "2. Nguyên nhân & Bệnh sinh",
      "3. Lâm sàng & Cận lâm sàng",
      "4. Chẩn đoán & Phân độ",
      "5. Điều trị & Phác đồ",
      "6. Biến chứng, Tiên lượng & Bẫy đề",
    ],
  },
  {
    id: "pharmacology",
    label: "Chuyên đề Dược lý / Thuốc (5 mục)",
    description: "Cơ chế/DĐH, Chỉ định, Liều dùng, CCĐ/TDP, Tương tác",
    sections: [
      "1. Cơ chế & Dược động học",
      "2. Chỉ định & Ưu tiên",
      "3. Liều dùng & Chỉnh liều",
      "4. Chống chỉ định & Tác dụng phụ",
      "5. Bẫy đề & Tương tác thuốc",
    ],
  },
  {
    id: "clinical_case",
    label: "Ca lâm sàng / Triệu chứng (5 mục)",
    description: "Bệnh sử, Khám/Hội chứng, CĐPB, CLS, Hướng xử trí",
    sections: [
      "1. Bệnh sử & Tiếp cận ban đầu",
      "2. Khám & Hội chứng",
      "3. Chẩn đoán phân biệt",
      "4. Cận lâm sàng cần làm",
      "5. Hướng xử trí",
    ],
  },
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function hasMeaningfulHtml(html: string): boolean {
  if (!html) return false;
  if (stripTags(html).length > 0) return true;
  return /<(img|table|details)\b|data-math-|data-html-diagram|data-embed-block/i.test(
    html
  );
}

function mergeSectionsToUnifiedHtml(sections: NoteSection[]): string {
  if (sections.length === 0) return "";
  if (sections.length === 1) return sections[0].contentHtml || "";

  const parts: string[] = [];
  for (const sec of sections) {
    const title = (sec.title || "").trim();
    const rawContent = (sec.contentHtml || "").trim();
    let needsHeading = Boolean(title);

    if (needsHeading && rawContent) {
      const firstHeadingMatch = rawContent.match(
        /^\s*<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/i
      );
      if (firstHeadingMatch) {
        const headingText = stripTags(firstHeadingMatch[2]).toLowerCase();
        if (headingText === title.toLowerCase()) {
          needsHeading = false;
        }
      }
    }

    if (needsHeading) {
      parts.push(`<h2>${escapeHtml(title)}</h2>`);
    }
    if (rawContent) {
      parts.push(rawContent);
    } else if (needsHeading) {
      parts.push("<p></p>");
    }
  }

  return parts.join("\n");
}

function buildTemplateUnifiedHtml(headings: string[]): string {
  return headings
    .map((h) => `<h2>${escapeHtml(h)}</h2><p></p>`)
    .join("\n");
}

interface UnifiedHeadingEntry {
  index: number;
  id: string;
  level: 1 | 2 | 3;
  text: string;
}

function extractUnifiedHeadings(html: string): UnifiedHeadingEntry[] {
  if (!html) return [];
  const items: UnifiedHeadingEntry[] = [];
  const regex = /<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = regex.exec(html)) !== null) {
    const level = Number(match[1]) as 1 | 2 | 3;
    const text = stripTags(match[2]);
    if (text) {
      items.push({
        index: idx,
        id: `unified-h-${idx}`,
        level,
        text,
      });
    }
    idx += 1;
  }
  return items;
}

function collectUnifiedRevisions(sections: NoteSection[]): NoteSectionRevision[] {
  const all: NoteSectionRevision[] = [];
  const isMulti = sections.length > 1;
  for (const sec of sections) {
    for (const rev of sec.revisions || []) {
      all.push(
        isMulti && sec.title && !rev.summary.includes(sec.title)
          ? { ...rev, summary: `[${sec.title}] ${rev.summary}` }
          : rev
      );
    }
  }
  all.sort((a, b) => Date.parse(b.editedAt) - Date.parse(a.editedAt));
  return all.slice(0, 30);
}

export function StudyNoteWorkspace({
  topicId,
  topicTitle,
}: StudyNoteWorkspaceProps) {
  const {
    state,
    activeTrack,
    activeMemberId,
    trackMembers,
    getStudyNote,
    updateStudyNoteSection,
    replaceStudyNoteSections,
    getPrivateStudyNote,
    updatePrivateStudyNoteSection,
    replacePrivateStudyNoteSections,
    setStudyNoteAssignee,
    getStudyNoteDeadline,
    setStudyNoteDeadline,
  } = useStore();

  const memberMap = useMemo(
    () => new Map(state.members.map((m) => [m.id, m])),
    [state.members]
  );

  const currentMemberObj = memberMap.get(activeMemberId);
  const isAdmin =
    currentMemberObj?.role === "super_admin" ||
    currentMemberObj?.role === "track_admin";

  // Admin-only option to compose a private study note visible ONLY to this individual admin
  const [noteScope, setNoteScope] = useState<"shared" | "private">("shared");
  const effectiveScope: "shared" | "private" = isAdmin ? noteScope : "shared";

  const sharedStudyNote = getStudyNote(topicId, activeTrack);
  const privateStudyNote = isAdmin
    ? getPrivateStudyNote(topicId, activeTrack)
    : undefined;
  const studyNote =
    effectiveScope === "private" ? privateStudyNote : sharedStudyNote;
  const activeUpdateStudyNoteSection =
    effectiveScope === "private"
      ? updatePrivateStudyNoteSection
      : updateStudyNoteSection;
  const activeReplaceStudyNoteSections =
    effectiveScope === "private"
      ? replacePrivateStudyNoteSections
      : replaceStudyNoteSections;

  const hasSharedContent = useMemo(
    () => hasMeaningfulHtml(mergeSectionsToUnifiedHtml(sharedStudyNote?.sections || [])),
    [sharedStudyNote?.sections]
  );
  const hasPrivateContent = useMemo(
    () =>
      isAdmin &&
      hasMeaningfulHtml(mergeSectionsToUnifiedHtml(privateStudyNote?.sections || [])),
    [isAdmin, privateStudyNote?.sections]
  );

  const noteDeadline = getStudyNoteDeadline(topicId);
  const sections = studyNote?.sections || [];

  const mergedNoteHtml = useMemo(
    () => mergeSectionsToUnifiedHtml(sections),
    [sections]
  );

  const unifiedRevisions = useMemo(
    () => collectUnifiedRevisions(sections),
    [sections]
  );

  const noteStateKey =
    effectiveScope === "private"
      ? `topic:${topicId}:${activeTrack}:private`
      : `topic:${topicId}:${activeTrack}`;
  const noteHydratedKeyRef = useRef<string | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const openEditorFindRef = useRef<((withReplace?: boolean) => void) | null>(null);

  // Unified direct-edit state (ref-backed so typing never causes cursor jumps)
  const [editorInitialHtml, setEditorInitialHtml] = useState(mergedNoteHtml);
  const [editorResetNonce, setEditorResetNonce] = useState(0);
  const [liveHtml, setLiveHtml] = useState(mergedNoteHtml);
  const draftHtmlRef = useRef(mergedNoteHtml);
  const editStartHtmlRef = useRef(mergedNoteHtml);
  const sessionRevisionIdRef = useRef<string | null>(null);
  const hasPendingLocalEditRef = useRef(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tocUpdateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saveBadge, setSaveBadge] = useState<
    "idle" | "saving" | "autosaved" | "saved"
  >("idle");
  const [saveBadgeTime, setSaveBadgeTime] = useState<string | null>(null);

  // Revision history drawer
  const [historyOpen, setHistoryOpen] = useState(false);
  const [previewRevisionId, setPreviewRevisionId] = useState<string | null>(
    null
  );

  // Document Outline (Notion-style right hover rail), Focus Mode & Template Menu
  const [outlineOpen, setOutlineOpen] = useState(true);
  const [tocHovered, setTocHovered] = useState(false);
  const [tocPinned, setTocPinned] = useState(false);
  const [activeOutlineIdx, setActiveOutlineIdx] = useState<number>(0);
  const tocLeaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const templateMenuRef = useRef<HTMLDivElement | null>(null);

  // Import .md modal
  const [importOpen, setImportOpen] = useState(false);
  const [pasteCleanHtml, setPasteCleanHtml] = useState("");
  const [pasteRawText, setPasteRawText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [copiedSkill, setCopiedSkill] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeMember = useMemo(() => {
    const m = memberMap.get(activeMemberId);
    if (!m) return undefined;
    return {
      id: m.id,
      name: m.shortName || m.fullName,
      color: m.avatarColor,
    };
  }, [memberMap, activeMemberId]);

  // Keep latest store references for safe debounced / unmount saves
  const latestCtxRef = useRef({
    topicId,
    topicTitle,
    sections,
    activeMemberId,
    activeMember,
    updateStudyNoteSection: activeUpdateStudyNoteSection,
    replaceStudyNoteSections: activeReplaceStudyNoteSections,
  });
  latestCtxRef.current = {
    topicId,
    topicTitle,
    sections,
    activeMemberId,
    activeMember,
    updateStudyNoteSection: activeUpdateStudyNoteSection,
    replaceStudyNoteSections: activeReplaceStudyNoteSections,
  };

  const formatTimeHMS = () => {
    return new Date().toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  // Persist unified HTML into the single NoteSection (automatically consolidating legacy multi-section notes on first edit)
  const persistUnifiedHtml = useCallback(
    (
      nextHtml: string,
      options?: {
        summary?: string;
        forceNewRevision?: boolean;
        resetEditor?: boolean;
        badge?: "autosaved" | "saved";
      }
    ) => {
      const ctx = latestCtxRef.current;
      const originalHtml = editStartHtmlRef.current;
      const contentChanged = nextHtml !== originalHtml;

      if (ctx.sections.length === 1) {
        const primary = ctx.sections[0];
        if (contentChanged) {
          let revId = options?.forceNewRevision
            ? undefined
            : sessionRevisionIdRef.current;
          if (!options?.forceNewRevision && !revId) {
            revId = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            sessionRevisionIdRef.current = revId;
          }
          const summary =
            options?.summary || summarizeHtmlDiff(originalHtml, nextHtml);
          ctx.updateStudyNoteSection(
            ctx.topicId,
            primary.id,
            nextHtml,
            summary,
            primary.title || ctx.topicTitle,
            {
              previousHtmlOverride: originalHtml,
              revisionId: revId || undefined,
            }
          );
        } else if (!options?.forceNewRevision && sessionRevisionIdRef.current) {
          ctx.updateStudyNoteSection(
            ctx.topicId,
            primary.id,
            nextHtml,
            undefined,
            undefined,
            {
              skipRevision: true,
              removeRevisionId: sessionRevisionIdRef.current,
            }
          );
          sessionRevisionIdRef.current = null;
        }
      } else {
        // Consolidate empty (0) or legacy multi-section (>1) note into 1 unified section
        const now = new Date().toISOString();
        const existingRevs = collectUnifiedRevisions(ctx.sections);
        let nextRevisions = existingRevs;

        if (contentChanged) {
          const revId =
            (!options?.forceNewRevision && sessionRevisionIdRef.current) ||
            `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          if (!options?.forceNewRevision) {
            sessionRevisionIdRef.current = revId;
          }
          const summary =
            options?.summary || summarizeHtmlDiff(originalHtml, nextHtml);
          const revEntry: NoteSectionRevision = {
            id: revId,
            memberId: ctx.activeMemberId,
            memberName: ctx.activeMember?.name || "Thành viên",
            memberColor: ctx.activeMember?.color || "#0f766e",
            editedAt: now,
            summary,
            previousHtml: originalHtml,
          };
          nextRevisions = [
            revEntry,
            ...existingRevs.filter((r) => r.id !== revId),
          ].slice(0, 30);
        }

        const unifiedSection: NoteSection = {
          id: ctx.sections[0]?.id || `sec_unified_${Date.now()}`,
          title: ctx.topicTitle,
          contentHtml: nextHtml,
          updatedBy: ctx.activeMemberId,
          updatedAt: now,
          revisions: nextRevisions,
        };
        ctx.replaceStudyNoteSections(ctx.topicId, [unifiedSection]);
      }

      hasPendingLocalEditRef.current = false;

      if (options?.resetEditor) {
        if (autoSaveTimerRef.current) {
          clearTimeout(autoSaveTimerRef.current);
          autoSaveTimerRef.current = null;
        }
        editStartHtmlRef.current = nextHtml;
        draftHtmlRef.current = nextHtml;
        sessionRevisionIdRef.current = null;
        setLiveHtml(nextHtml);
        setEditorInitialHtml(nextHtml);
        setEditorResetNonce((n) => n + 1);
      }

      setSaveBadge(options?.badge || "autosaved");
      setSaveBadgeTime(formatTimeHMS());
    },
    []
  );

  // Flush any pending debounced edit immediately
  const flushPendingSave = useCallback(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    if (hasPendingLocalEditRef.current) {
      persistUnifiedHtml(draftHtmlRef.current, { badge: "autosaved" });
    }
  }, [persistUnifiedHtml]);

  // Reset editor state cleanly when switching topic or track
  const prevNoteStateKeyRef = useRef(noteStateKey);
  useEffect(() => {
    if (prevNoteStateKeyRef.current !== noteStateKey) {
      // Flush pending changes for the previous topic before switching
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      prevNoteStateKeyRef.current = noteStateKey;
      draftHtmlRef.current = mergedNoteHtml;
      editStartHtmlRef.current = mergedNoteHtml;
      sessionRevisionIdRef.current = null;
      hasPendingLocalEditRef.current = false;
      setLiveHtml(mergedNoteHtml);
      setEditorInitialHtml(mergedNoteHtml);
      setEditorResetNonce((n) => n + 1);
      setSaveBadge("idle");
      setSaveBadgeTime(null);
      setHistoryOpen(false);
      setPreviewRevisionId(null);
    }
  }, [noteStateKey, mergedNoteHtml]);

  // Sync external/cloud updates into editor when user is not actively typing
  useEffect(() => {
    if (hasPendingLocalEditRef.current) return;
    if (mergedNoteHtml !== draftHtmlRef.current) {
      draftHtmlRef.current = mergedNoteHtml;
      editStartHtmlRef.current = mergedNoteHtml;
      sessionRevisionIdRef.current = null;
      setLiveHtml(mergedNoteHtml);
      setEditorInitialHtml(mergedNoteHtml);
      setEditorResetNonce((n) => n + 1);
    }
  }, [mergedNoteHtml]);

  // Flush pending auto-save on unmount
  useEffect(() => {
    return () => {
      flushPendingSave();
      if (tocUpdateTimerRef.current) clearTimeout(tocUpdateTimerRef.current);
      if (tocLeaveTimerRef.current) clearTimeout(tocLeaveTimerRef.current);
    };
  }, [flushPendingSave]);

  // View state persistence (outlineOpen & focusMode)
  useEffect(() => {
    const saved = loadViewState<StudyNoteViewState>(noteStateKey);
    noteHydratedKeyRef.current = noteStateKey;
    if (saved) {
      if (typeof saved.outlineOpen === "boolean")
        setOutlineOpen(saved.outlineOpen);
      if (typeof saved.focusMode === "boolean") setFocusMode(saved.focusMode);
    } else {
      setOutlineOpen(true);
      setFocusMode(false);
    }
  }, [noteStateKey]);

  useEffect(() => {
    if (noteHydratedKeyRef.current !== noteStateKey) return;
    saveViewState<StudyNoteViewState>(noteStateKey, {
      outlineOpen,
      focusMode,
    });
  }, [noteStateKey, outlineOpen, focusMode]);

  useScrollRestoration(noteStateKey, hasMeaningfulHtml(mergedNoteHtml));

  // Global Ctrl+F opens the unified editor's Find & Replace bar even before clicking into ProseMirror
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const key = e.key.toLowerCase();
      if (key !== "f" && key !== "h") return;

      const target = e.target as HTMLElement | null;
      if (target && target.closest(".ProseMirror")) return;
      if (document.querySelector('[data-quiz-runner-open="true"]')) return;

      if (openEditorFindRef.current) {
        e.preventDefault();
        openEditorFindRef.current(key === "h");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!templateMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        templateMenuRef.current &&
        !templateMenuRef.current.contains(e.target as Node)
      ) {
        setTemplateMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [templateMenuOpen]);

  useEffect(() => {
    if (isAdmin) return;
    const onBlockSelectAllKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (e.key.toLowerCase() !== "a") return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable ||
          target.closest(".ProseMirror"))
      ) {
        return;
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", onBlockSelectAllKey);
    return () => window.removeEventListener("keydown", onBlockSelectAllKey);
  }, [isAdmin]);

  // Handle direct inline edits in the unified editor (debounced auto-save + live TOC update)
  const handleUnifiedChange = useCallback(
    (html: string) => {
      draftHtmlRef.current = html;
      hasPendingLocalEditRef.current = true;
      setSaveBadge("saving");

      if (tocUpdateTimerRef.current) {
        clearTimeout(tocUpdateTimerRef.current);
      }
      tocUpdateTimerRef.current = setTimeout(() => {
        setLiveHtml(html);
      }, 350);

      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
      autoSaveTimerRef.current = setTimeout(() => {
        persistUnifiedHtml(html, { badge: "autosaved" });
      }, 1500);
    },
    [persistUnifiedHtml]
  );

  const handleManualSaveShortcut = useCallback(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    persistUnifiedHtml(draftHtmlRef.current, { badge: "saved" });
    editStartHtmlRef.current = draftHtmlRef.current;
    sessionRevisionIdRef.current = null;
  }, [persistUnifiedHtml]);

  // Outline headings extracted live from the unified HTML
  const outlineHeadings = useMemo(
    () => extractUnifiedHeadings(liveHtml),
    [liveHtml]
  );

  // Scroll-spy for the Notion-style right TOC rail inside .ProseMirror
  useEffect(() => {
    if (!outlineOpen || focusMode || outlineHeadings.length === 0) return;
    let rafId: number | null = null;
    const updateActive = () => {
      rafId = null;
      const root = workspaceRef.current;
      if (!root) return;
      const headingEls = Array.from(
        root.querySelectorAll<HTMLElement>(
          ".ProseMirror h1, .ProseMirror h2, .ProseMirror h3"
        )
      );
      if (headingEls.length === 0) return;
      let currentIdx = 0;
      for (let i = 0; i < headingEls.length; i += 1) {
        const rect = headingEls[i].getBoundingClientRect();
        if (rect.top <= 165) {
          currentIdx = i;
        } else {
          break;
        }
      }
      setActiveOutlineIdx((prev) => (prev === currentIdx ? prev : currentIdx));
    };
    const onScroll = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(updateActive);
    };
    updateActive();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [outlineOpen, focusMode, outlineHeadings]);

  const handleTocMouseEnter = () => {
    if (tocLeaveTimerRef.current) {
      clearTimeout(tocLeaveTimerRef.current);
      tocLeaveTimerRef.current = null;
    }
    setTocHovered(true);
  };

  const handleTocMouseLeave = () => {
    if (tocLeaveTimerRef.current) {
      clearTimeout(tocLeaveTimerRef.current);
    }
    tocLeaveTimerRef.current = setTimeout(() => {
      setTocHovered(false);
    }, 150);
  };

  const scrollToHeadingIndex = (idx: number) => {
    const root = workspaceRef.current;
    if (!root) return;
    const headingEls = Array.from(
      root.querySelectorAll<HTMLElement>(
        ".ProseMirror h1, .ProseMirror h2, .ProseMirror h3"
      )
    );
    const el = headingEls[idx];
    if (!el) return;
    setActiveOutlineIdx(idx);
    const rect = el.getBoundingClientRect();
    window.scrollTo({
      top: Math.max(0, window.scrollY + rect.top - 125),
      behavior: "smooth",
    });
  };

  const applyLectureTemplate = (
    templateId: "pathology" | "pharmacology" | "clinical_case"
  ) => {
    setTemplateMenuOpen(false);
    const tpl = LECTURE_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const currentlyHasContent = hasMeaningfulHtml(draftHtmlRef.current);
    if (
      currentlyHasContent &&
      !window.confirm(
        "Áp dụng mẫu bài giảng mới sẽ thay thế nội dung bài soạn hiện tại (bản cũ vẫn được lưu trong Lịch sử sửa). Bạn có chắc muốn tiếp tục?"
      )
    ) {
      return;
    }
    const nextHtml = buildTemplateUnifiedHtml(tpl.sections);
    persistUnifiedHtml(nextHtml, {
      summary: `Áp dụng mẫu "${tpl.label}"`,
      forceNewRevision: true,
      resetEditor: true,
      badge: "saved",
    });
  };

  const previewImportHeadings = useMemo(
    () => extractUnifiedHeadings(pasteCleanHtml),
    [pasteCleanHtml]
  );

  const applyImportedMarkdown = (mode: "replace" | "append") => {
    const cleaned = pasteCleanHtml.trim();
    if (!cleaned) return;
    const existing = draftHtmlRef.current.trim();
    const nextHtml =
      mode === "append" && hasMeaningfulHtml(existing)
        ? `${existing}\n${cleaned}`
        : cleaned;

    persistUnifiedHtml(nextHtml, {
      summary:
        mode === "append"
          ? `Nối thêm bài soạn từ ${importFileName || "Markdown"}`
          : `Import bài soạn từ ${importFileName || "Markdown"}`,
      forceNewRevision: true,
      resetEditor: true,
      badge: "saved",
    });

    setImportOpen(false);
    setPasteCleanHtml("");
    setPasteRawText("");
    setImportFileName(null);
    setImportError(null);
  };

  const assignee = studyNote?.assigneeId
    ? memberMap.get(studyNote.assigneeId)
    : undefined;

  const lastEditor = studyNote?.updatedBy
    ? memberMap.get(studyNote.updatedBy)
    : undefined;

  const hasCurrentContent = hasMeaningfulHtml(liveHtml);

  return (
    <div ref={workspaceRef} className="space-y-3">
      {/* Top Toolbar */}
      <div
        className={cn(
          "glass-card relative overflow-visible rounded-2xl border border-slate-200/90 bg-white/95 p-2.5 sm:p-3.5 shadow-sm dark:border-sky-300/20 dark:bg-[#152540]/95",
          templateMenuOpen ? "z-[35]" : "z-20"
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                TRACK_META[activeTrack].badgeClass
              )}
            >
              <Layers className="h-3.5 w-3.5" />
              Bài soạn {TRACK_META[activeTrack].shortLabel}
            </span>

            {/* Admin-only toggle: Shared group note vs Private admin-only note */}
            {isAdmin && (
              <div
                className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100/90 p-0.5 dark:border-sky-300/20 dark:bg-[#0e1b30]"
                role="group"
                aria-label="Chế độ hiển thị bài soạn"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (effectiveScope === "shared") return;
                    flushPendingSave();
                    setNoteScope("shared");
                  }}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition",
                    effectiveScope === "shared"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-[#1c3357] dark:text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                  )}
                >
                  Bài chung
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (effectiveScope === "private") return;
                    flushPendingSave();
                    setNoteScope("private");
                  }}
                  title="Bài soạn cá nhân — chỉ riêng bạn thấy, không hiện với thành viên khác"
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition",
                    effectiveScope === "private"
                      ? "bg-violet-600 text-white shadow-xs dark:bg-violet-500"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                  )}
                >
                  <Lock className="h-3 w-3" />
                  <span>Chỉ mình tôi</span>
                  {hasPrivateContent && effectiveScope !== "private" && (
                    <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />
                  )}
                </button>
              </div>
            )}

            {effectiveScope === "private" ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-violet-300/70 bg-violet-50/90 px-2.5 py-1 text-[11px] font-semibold text-violet-800 dark:border-violet-400/35 dark:bg-violet-500/15 dark:text-violet-200">
                  <Lock className="h-3 w-3 shrink-0" />
                  Chỉ cá nhân bạn thấy · Tự đồng bộ
                </span>
                {!hasPrivateContent && hasSharedContent && (
                  <button
                    type="button"
                    onClick={() => {
                      const sharedHtml = mergeSectionsToUnifiedHtml(
                        sharedStudyNote?.sections || []
                      );
                      persistUnifiedHtml(sharedHtml, {
                        summary: "Chép từ bài chung sang bài riêng",
                        forceNewRevision: true,
                        resetEditor: true,
                        badge: "saved",
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-violet-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-violet-700 hover:bg-violet-50 dark:border-violet-400/30 dark:bg-[#192c4a] dark:text-violet-200 dark:hover:bg-violet-500/20"
                  >
                    <Copy className="h-3 w-3" />
                    Chép từ bài chung
                  </button>
                )}
              </>
            ) : (
              <>
                {/* Assignee Selector */}
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-1 dark:border-slate-700 dark:bg-slate-800/60">
                  <UserCheck className="h-3.5 w-3.5 text-slate-500" />
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Phụ trách:
                  </span>
                  <select
                    value={studyNote?.assigneeId || ""}
                    onChange={(e) =>
                      setStudyNoteAssignee(topicId, e.target.value || null)
                    }
                    className="bg-transparent text-xs font-semibold text-slate-800 outline-none dark:text-slate-100"
                  >
                    <option value="">Chưa phân công</option>
                    {trackMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.shortName} ({m.fullName})
                      </option>
                    ))}
                  </select>
                  {assignee && (
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: assignee.avatarColor }}
                    />
                  )}
                </div>

                {/* Completion Deadline Picker (Auto-synced to Calendar) */}
                <div
                  className={cn(
                    "flex items-center gap-1.5 rounded-xl border px-2.5 py-1",
                    noteDeadline
                      ? "border-amber-300 bg-amber-50/80 text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/35 dark:text-amber-200"
                      : "border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
                  )}
                  title="Chọn deadline hoàn thành bài soạn (tự động đồng bộ sang Lịch)"
                >
                  <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                  <span className="text-[11px] font-medium">Deadline:</span>
                  <input
                    type="date"
                    value={noteDeadline || ""}
                    onChange={(e) =>
                      setStudyNoteDeadline(topicId, e.target.value || null)
                    }
                    className="bg-transparent text-xs font-semibold outline-none"
                  />
                  {noteDeadline && (
                    <button
                      type="button"
                      onClick={() => setStudyNoteDeadline(topicId, null)}
                      className="rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
                      title="Xóa deadline"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Live Auto-save / Last Editor Status */}
            {saveBadge !== "idle" ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium",
                  saveBadge === "saving"
                    ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                    : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                )}
              >
                {saveBadge === "saving"
                  ? "Đang tự động lưu..."
                  : `Đã lưu ${saveBadgeTime || ""}`}
              </span>
            ) : (
              lastEditor &&
              studyNote?.updatedAt && (
                <span
                  className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 xl:inline-flex"
                  title={`Cập nhật lần cuối bởi ${lastEditor.fullName}`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: lastEditor.avatarColor }}
                  />
                  <span className="font-semibold">{lastEditor.shortName}</span>
                  <span className="text-slate-400">
                    · {formatDateTimeVN(studyNote.updatedAt)}
                  </span>
                </span>
              )
            )}

            <Tooltip label="Tìm kiếm & thay thế trong bài (Ctrl+F)">
              <button
                type="button"
                onClick={() => openEditorFindRef.current?.(false)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Tìm</span>
              </button>
            </Tooltip>

            <Tooltip label="Xem lịch sử chỉnh sửa bài soạn">
              <button
                type="button"
                onClick={() => setHistoryOpen((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  historyOpen
                    ? "border-surgical-300 bg-surgical-50 text-surgical-700 dark:border-surgical-700 dark:bg-surgical-950/50 dark:text-sky-300"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                )}
              >
                <History className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Lịch sử sửa</span>
                <span>({unifiedRevisions.length})</span>
              </button>
            </Tooltip>

            <div ref={templateMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setTemplateMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Sparkles className="h-3.5 w-3.5 text-surgical-600" />
                <span className="hidden sm:inline">Mẫu bài giảng</span>
                <ChevronDown className="h-3 w-3" />
              </button>
              {templateMenuOpen && (
                <div className="absolute right-0 top-full z-40 mt-1.5 w-72 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  {LECTURE_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyLectureTemplate(tpl.id)}
                      className="w-full rounded-xl px-3 py-2 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {tpl.label}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {tpl.description}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <Tooltip
              label={
                outlineOpen
                  ? "Ẩn thanh mục lục bên phải"
                  : "Hiện thanh mục lục bên phải (rê chuột để mở)"
              }
            >
              <button
                type="button"
                onClick={() => {
                  setFocusMode(false);
                  setOutlineOpen((v) => {
                    const next = !v;
                    if (!next) {
                      setTocPinned(false);
                      setTocHovered(false);
                    }
                    return next;
                  });
                }}
                className={cn(
                  "inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition",
                  outlineOpen && !focusMode
                    ? "border-surgical-300 bg-surgical-50 text-surgical-700 dark:border-surgical-700 dark:bg-surgical-950/40 dark:text-sky-300"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                )}
              >
                <ListTree className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Mục lục</span>
              </button>
            </Tooltip>

            <Tooltip
              label={
                focusMode ? "Thoát chế độ tập trung" : "Chế độ đọc tập trung"
              }
            >
              <button
                type="button"
                onClick={() => setFocusMode((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition",
                  focusMode
                    ? "border-surgical-600 bg-surgical-600 text-white shadow-sm"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                )}
              >
                {focusMode ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {focusMode ? "Thoát tập trung" : "Tập trung"}
                </span>
              </button>
            </Tooltip>

            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-surgical-700"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              Import .md
            </button>
          </div>
        </div>
      </div>

      {/* Unified Revision History Drawer */}
      {historyOpen && (
        <div
          className={cn(
            "glass-card rounded-2xl border border-slate-200/90 bg-slate-50/95 p-4 shadow-sm dark:border-sky-300/20 dark:bg-slate-950/85",
            focusMode && "mx-auto max-w-4xl"
          )}
        >
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Lịch sử chỉnh sửa bài soạn ({unifiedRevisions.length})
            </span>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              className="text-[11px] font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              Đóng
            </button>
          </div>
          {unifiedRevisions.length === 0 ? (
            <div className="space-y-1 text-xs text-slate-500">
              <p>Chưa có lịch sử chỉnh sửa nào được ghi nhận cho bài này.</p>
              {studyNote?.updatedAt && lastEditor && (
                <p className="text-[11px] text-slate-400">
                  Cập nhật gần nhất bởi {lastEditor.shortName} lúc{" "}
                  {formatDateTimeVN(studyNote.updatedAt)}.
                </p>
              )}
            </div>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {unifiedRevisions.map((rev) => {
                const isPreviewing = previewRevisionId === rev.id;
                const hasPrevContent = hasMeaningfulHtml(rev.previousHtml);
                return (
                  <div
                    key={rev.id}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: rev.memberColor }}
                          />
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            {rev.memberName}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {formatDateTimeVN(rev.editedAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-slate-600 dark:text-slate-300">
                          {rev.summary}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewRevisionId((curr) =>
                              curr === rev.id ? null : rev.id
                            )
                          }
                          className={cn(
                            "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors",
                            isPreviewing
                              ? "border-surgical-300 bg-surgical-50 text-surgical-700 dark:border-surgical-700 dark:bg-surgical-950/50 dark:text-sky-300"
                              : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          )}
                        >
                          <Eye className="h-3 w-3" />
                          {isPreviewing ? "Ẩn bản cũ" : "Xem bản cũ"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            persistUnifiedHtml(rev.previousHtml, {
                              summary: `Khôi phục bản của ${rev.memberName} (${formatDateTimeVN(rev.editedAt)})`,
                              forceNewRevision: true,
                              resetEditor: true,
                              badge: "saved",
                            });
                            setPreviewRevisionId(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <RotateCcw className="h-3 w-3" /> Khôi phục
                        </button>
                      </div>
                    </div>
                    {isPreviewing && (
                      <div className="mt-2 max-h-52 overflow-y-auto rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5 dark:border-slate-700/70 dark:bg-slate-950/60">
                        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Nội dung trước khi sửa:
                        </p>
                        {hasPrevContent ? (
                          <RichNoteRenderer
                            html={rev.previousHtml}
                            className={RICH_NOTE_PROSE_CLASS}
                          />
                        ) : (
                          <p className="text-[11px] italic text-slate-400">
                            (Bản trước đó chưa có nội dung)
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Single Unified Direct-Edit Document Frame */}
      <div className={cn("w-full", focusMode && "mx-auto max-w-4xl")}>
        <div className="glass-card relative overflow-visible rounded-2xl border border-slate-200/90 bg-white/95 shadow-sm dark:border-sky-300/20 dark:bg-[#152540]/92">
          <NotionSectionEditor
            key={`${noteStateKey}:${editorResetNonce}`}
            initialHtml={editorInitialHtml}
            onChange={handleUnifiedChange}
            onSaveShortcut={handleManualSaveShortcut}
            openFindRef={openEditorFindRef}
            minHeightClass="min-h-[480px]"
            placeholder={`Bắt đầu soạn trực tiếp bài "${topicTitle}"... Gõ / để chèn nhanh khối, hoặc dán từ Notion / Word / Markdown / ảnh`}
            currentMember={activeMember}
          />
        </div>
      </div>

      {/* Notion-style Floating Right-Edge Table of Contents (Hover to reveal) */}
      {outlineHeadings.length > 0 &&
        outlineOpen &&
        !focusMode &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            onMouseEnter={handleTocMouseEnter}
            onMouseLeave={handleTocMouseLeave}
            className="fixed right-2 sm:right-3 top-1/2 z-[45] -translate-y-1/2 flex items-center"
          >
            {(tocHovered || tocPinned) && (
              <aside className="mr-1.5 flex max-h-[72vh] w-[min(290px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-2xl backdrop-blur-md transition-all dark:border-sky-300/20 dark:bg-[#13233d]/95">
                <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 dark:border-sky-300/15">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-sky-200">
                    <ListTree className="h-3.5 w-3.5 text-surgical-600 dark:text-sky-400" />
                    Mục lục
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] text-slate-400">
                      {outlineHeadings.length} mục
                    </span>
                    {tocPinned && (
                      <button
                        type="button"
                        onClick={() => {
                          setTocPinned(false);
                          setTocHovered(false);
                        }}
                        title="Đóng mục lục"
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <nav className="flex-1 space-y-0.5 overflow-y-auto p-2 text-xs">
                  {outlineHeadings.map((h) => {
                    const isActive = activeOutlineIdx === h.index;
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => {
                          scrollToHeadingIndex(h.index);
                          setTocPinned(false);
                        }}
                        className={cn(
                          "block w-full truncate rounded-lg px-2 py-1.5 text-left transition",
                          h.level === 1 && "text-[12px] font-bold",
                          h.level === 2 && "text-[12px] font-semibold",
                          h.level === 3 && "pl-5 text-[11px]",
                          isActive
                            ? "bg-surgical-50 text-surgical-700 dark:bg-sky-500/20 dark:text-sky-200"
                            : h.level <= 2
                            ? "text-slate-800 hover:bg-slate-100/90 hover:text-surgical-700 dark:text-slate-100 dark:hover:bg-sky-500/15 dark:hover:text-sky-200"
                            : "text-slate-500 hover:bg-slate-100 hover:text-surgical-700 dark:text-slate-300/85 dark:hover:bg-sky-500/15 dark:hover:text-sky-200"
                        )}
                      >
                        {h.text}
                      </button>
                    );
                  })}
                </nav>
              </aside>
            )}

            {/* Notion-style Minimalist Tick Rail */}
            <button
              type="button"
              onClick={() => setTocPinned((v) => !v)}
              aria-label="Mục lục bài giảng"
              title="Rê chuột hoặc bấm để mở Mục lục"
              className="group flex flex-col items-end gap-[7px] rounded-xl px-1.5 py-3 transition hover:bg-slate-200/50 dark:hover:bg-slate-800/60"
            >
              {outlineHeadings.slice(0, 36).map((h) => {
                const isActive = activeOutlineIdx === h.index;
                const widthClass =
                  h.level <= 2
                    ? isActive
                      ? "w-5"
                      : "w-4"
                    : isActive
                    ? "w-3.5"
                    : "w-2.5";
                return (
                  <span
                    key={h.id}
                    className={cn(
                      "block h-[2px] rounded-full transition-all duration-150",
                      widthClass,
                      isActive
                        ? "bg-surgical-600 dark:bg-sky-400"
                        : h.level <= 2
                        ? "bg-slate-400/75 group-hover:bg-slate-500 dark:bg-slate-400/65 dark:group-hover:bg-slate-300"
                        : "bg-slate-300/80 group-hover:bg-slate-400 dark:bg-slate-500/55 dark:group-hover:bg-slate-400"
                    )}
                  />
                );
              })}
            </button>
          </div>,
          document.body
        )}

      {/* Import .md Modal (Portaled to body) */}
      {importOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
            <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Import bài soạn từ file .md
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Nạp trực tiếp vào khung bài soạn thống nhất, tự động nhận tiêu đề cho Mục lục bên phải.
                  </p>
                </div>
                <Tooltip label="Đóng cửa sổ">
                  <button
                    type="button"
                    onClick={() => setImportOpen(false)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </Tooltip>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/60">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".md,.txt"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setImportError(null);
                      setImportFileName(file.name);
                      try {
                        const txt = await file.text();
                        setPasteRawText(txt);
                        setPasteCleanHtml(
                          sanitizePastedHtml(markdownToHtml(txt))
                        );
                      } catch {
                        setImportError("Không đọc được file .md đã chọn.");
                      }
                      e.target.value = "";
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-surgical-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-surgical-700 dark:bg-sky-600 dark:hover:bg-sky-500"
                  >
                    <FileUp className="h-3.5 w-3.5" />
                    {importFileName
                      ? `Đã chọn: ${importFileName}`
                      : "Chọn file .md từ máy"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        "mau-bai-soan-nu-troi.md",
                        STUDY_NOTE_MD_TEMPLATE
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Tải mẫu (.md)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        AI_SKILL_SOAN_BAI_FILENAME,
                        AI_SKILL_SOAN_BAI_MD
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-purple-400/50 bg-purple-500/15 px-2.5 py-1.5 text-xs font-semibold text-purple-700 hover:bg-purple-500/25 dark:text-purple-300"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Tải SKILL.md
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextToClipboard(AI_SKILL_SOAN_BAI_MD);
                      if (ok) {
                        setCopiedSkill(true);
                        setTimeout(() => setCopiedSkill(false), 2000);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"
                  >
                    {copiedSkill ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedSkill ? "Đã copy Skill" : "Copy Skill AI"}
                  </button>
                </div>

                <textarea
                  rows={8}
                  value={pasteRawText}
                  onChange={(e) => {
                    setPasteRawText(e.target.value);
                    setPasteCleanHtml(
                      sanitizePastedHtml(markdownToHtml(e.target.value))
                    );
                  }}
                  placeholder={`# 1. Đại cương & Định nghĩa\n- Ý chính 1...\n\n# 2. Nguyên nhân & Bệnh sinh\n- Ý chính 2...`}
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />

                {importError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                    {importError}
                  </div>
                )}

                {/* Live Preview of Headings & Rich Blocks */}
                {hasMeaningfulHtml(pasteCleanHtml) && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        Xem trước nội dung chuẩn bị nhập
                        {previewImportHeadings.length > 0
                          ? ` (${previewImportHeadings.length} tiêu đề)`
                          : ""}
                      </span>
                    </div>
                    <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                      {previewImportHeadings.length > 0 ? (
                        previewImportHeadings.map((h) => (
                          <p
                            key={h.id}
                            className={cn(
                              "truncate text-xs",
                              h.level <= 2
                                ? "font-bold text-surgical-700 dark:text-sky-300"
                                : "pl-3 text-slate-600 dark:text-slate-300"
                            )}
                          >
                            {h.level <= 2 ? "▸ " : "• "}
                            {h.text}
                          </p>
                        ))
                      ) : (
                        <p className="line-clamp-3 text-xs text-slate-600 dark:text-slate-300">
                          {stripTags(pasteCleanHtml) ||
                            "(Chứa bảng / hình ảnh / công thức)"}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/70">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  Đóng
                </button>
                {hasCurrentContent && (
                  <button
                    type="button"
                    disabled={!hasMeaningfulHtml(pasteCleanHtml)}
                    onClick={() => applyImportedMarkdown("append")}
                    className="rounded-xl border border-surgical-300 bg-surgical-50 px-3.5 py-2 text-xs font-semibold text-surgical-700 hover:bg-surgical-100 disabled:opacity-40 dark:border-surgical-700 dark:bg-surgical-950/50 dark:text-sky-300"
                  >
                    Nối thêm vào cuối
                  </button>
                )}
                <button
                  type="button"
                  disabled={!hasMeaningfulHtml(pasteCleanHtml)}
                  onClick={() => applyImportedMarkdown("replace")}
                  className="rounded-xl bg-surgical-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-surgical-700 disabled:opacity-40"
                >
                  {hasCurrentContent
                    ? "Thay thế toàn bộ bài soạn"
                    : "Áp dụng vào bài soạn"}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

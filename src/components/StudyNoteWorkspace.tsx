"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Download,
  Eye,
  FileText,
  FileUp,
  History,
  Layers,
  ListTree,
  Maximize2,
  Minimize2,
  Pencil,
  Pill,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Stethoscope,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import type { NoteSection } from "@/types";
import { cn, formatDateTimeVN, TRACK_META } from "@/lib/utils";
import { getSupabaseClient } from "@/lib/supabase";
import {
  markdownToHtml,
  mirrorAndUploadImagesInHtml,
  parseUploadedFileToHtml,
  sanitizePastedHtml,
  splitHtmlIntoToggleSections,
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
  expandedIds: Record<string, boolean>;
  outlineOpen: boolean;
  focusMode: boolean;
  searchQuery: string;
}

const NotionSectionEditor = dynamic(
  () =>
    import("@/components/NotionSectionEditor").then(
      (m) => m.NotionSectionEditor
    ),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[180px] rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-400 dark:border-slate-700 dark:bg-slate-900/50">
        Đang tải trình soạn thảo...
      </div>
    ),
  }
);

interface StudyNoteWorkspaceProps {
  topicId: string;
  topicTitle: string;
}

function stripHtmlForSearch(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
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

function extractOutlineHeadings(sectionId: string, html: string): Array<{
  id: string;
  level: 1 | 2 | 3;
  text: string;
}> {
  if (!html) return [];
  const items: Array<{ id: string; level: 1 | 2 | 3; text: string }> = [];
  const regex = /<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = regex.exec(html)) !== null) {
    const level = Number(match[1]) as 1 | 2 | 3;
    const rawText = match[2]
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim();
    if (rawText) {
      items.push({
        id: `sec-${sectionId}-h-${idx}`,
        level,
        text: rawText,
      });
    }
    idx += 1;
  }
  return items;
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
    createInitialStudyNote,
    updateStudyNoteSection,
    addStudyNoteSection,
    deleteStudyNoteSection,
    reorderStudyNoteSection,
    replaceStudyNoteSections,
    setStudyNoteAssignee,
    getStudyNoteDeadline,
    setStudyNoteDeadline,
  } = useStore();

  const studyNote = getStudyNote(topicId, activeTrack);
  const noteDeadline = getStudyNoteDeadline(topicId);
  const sections = studyNote?.sections || [];

  const noteStateKey = `topic:${topicId}:${activeTrack}`;
  const noteHydratedKeyRef = useRef<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [findBarOpen, setFindBarOpen] = useState(false);
  const [hitCount, setHitCount] = useState(0);
  const [hitIndex, setHitIndex] = useState(0);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const toolbarSearchInputRef = useRef<HTMLInputElement | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const saved = loadViewState<StudyNoteViewState>(noteStateKey);
    if (saved?.expandedIds) return saved.expandedIds;
    const init: Record<string, boolean> = {};
    for (const s of sections) {
      if (s.contentHtml && s.contentHtml.trim()) init[s.id] = true;
    }
    return init;
  });

  // Editing state per section (ref-backed to avoid re-rendering parent on every keystroke)
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [initialDraftHtml, setInitialDraftHtml] = useState("");
  const draftHtmlRef = useRef("");
  const editStartHtmlRef = useRef("");
  const sessionRevisionIdRef = useRef<string | null>(null);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saveBadge, setSaveBadge] = useState<
    "idle" | "saving" | "autosaved" | "saved"
  >("idle");
  const [saveBadgeTime, setSaveBadgeTime] = useState<string | null>(null);
  const [renamingSectionId, setRenamingSectionId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  // Revision history open state
  const [historyOpenIds, setHistoryOpenIds] = useState<Record<string, boolean>>({});
  const [previewRevisionId, setPreviewRevisionId] = useState<string | null>(null);

  // Add new section inline
  const [addingSection, setAddingSection] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState("");

  // Document Outline (Notion-style right hover rail) & Focus Reading Mode & Template Menu
  const [outlineOpen, setOutlineOpen] = useState(true);
  const [tocHovered, setTocHovered] = useState(false);
  const [tocPinned, setTocPinned] = useState(false);
  const [activeOutlineId, setActiveOutlineId] = useState<string | null>(null);
  const tocLeaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);

  useEffect(() => {
    const saved = loadViewState<StudyNoteViewState>(noteStateKey);
    noteHydratedKeyRef.current = noteStateKey;
    if (saved) {
      if (saved.expandedIds) setExpandedIds(saved.expandedIds);
      if (typeof saved.outlineOpen === "boolean") setOutlineOpen(saved.outlineOpen);
      if (typeof saved.focusMode === "boolean") setFocusMode(saved.focusMode);
      if (typeof saved.searchQuery === "string") setSearchQuery(saved.searchQuery);
    } else {
      const init: Record<string, boolean> = {};
      for (const s of sections) {
        if (s.contentHtml && s.contentHtml.trim()) init[s.id] = true;
      }
      setExpandedIds(init);
      setOutlineOpen(true);
      setFocusMode(false);
      setSearchQuery("");
    }
  }, [noteStateKey]);

  useEffect(() => {
    if (noteHydratedKeyRef.current !== noteStateKey) return;
    saveViewState<StudyNoteViewState>(noteStateKey, {
      expandedIds,
      outlineOpen,
      focusMode,
      searchQuery,
    });
  }, [noteStateKey, expandedIds, outlineOpen, focusMode, searchQuery]);

  useScrollRestoration(noteStateKey, sections.length > 0);

  // Import modal
  const [importOpen, setImportOpen] = useState(false);
  const [importTab, setImportTab] = useState<"paste" | "file">("paste");
  const [pasteCleanHtml, setPasteCleanHtml] = useState("");
  const [pasteRawText, setPasteRawText] = useState("");
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importMirrorStatus, setImportMirrorStatus] = useState<string | null>(
    null
  );
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [copiedSkill, setCopiedSkill] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const templateMenuRef = useRef<HTMLDivElement | null>(null);

  const activateHitMark = useCallback((idx: number, shouldScroll = true) => {
    const root = workspaceRef.current;
    if (!root) return;
    const marks = Array.from(
      root.querySelectorAll<HTMLElement>("mark.search-hit-mark")
    );
    marks.forEach((m) => m.classList.remove("search-hit-mark-active"));
    setHitCount(marks.length);
    if (marks.length === 0) {
      setHitIndex(0);
      return;
    }
    const safeIdx = ((idx % marks.length) + marks.length) % marks.length;
    setHitIndex(safeIdx);
    const activeEl = marks[safeIdx];
    activeEl.classList.add("search-hit-mark-active");
    if (shouldScroll) {
      activeEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, []);

  // Re-count & highlight active search hit whenever query / expanded sections change
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      const root = workspaceRef.current;
      if (root) {
        root
          .querySelectorAll("mark.search-hit-mark-active")
          .forEach((m) => m.classList.remove("search-hit-mark-active"));
      }
      setHitCount(0);
      setHitIndex(0);
      return;
    }
    const timer = setTimeout(() => {
      activateHitMark(0, false);
    }, 60);
    return () => clearTimeout(timer);
  }, [searchQuery, sections, expandedIds, activateHitMark]);

  // Global Ctrl+F inside StudyNoteWorkspace (when not editing inside ProseMirror)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      if (e.key.toLowerCase() !== "f") return;

      const target = e.target as HTMLElement | null;
      // Let NotionSectionEditor handle its own Ctrl+F/Ctrl+H when editing inside ProseMirror
      if (target && target.closest(".ProseMirror")) return;
      // Let ExamQuizRunner handle Ctrl+F if open
      if (document.querySelector('[data-quiz-runner-open="true"]')) return;

      e.preventDefault();
      const sel = window.getSelection()?.toString().trim() || "";
      if (sel && sel.length <= 80 && !sel.includes("\n")) {
        setSearchQuery(sel);
      }
      setFindBarOpen(true);
      requestAnimationFrame(() => {
        findInputRef.current?.focus();
        findInputRef.current?.select();
      });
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

  const memberMap = useMemo(() => {
    const map = new Map(state.members.map((m) => [m.id, m]));
    return map;
  }, [state.members]);

  const currentMemberObj = memberMap.get(activeMemberId);
  const isAdmin =
    currentMemberObj?.role === "super_admin" ||
    currentMemberObj?.role === "track_admin";

  useEffect(() => {
    if (isAdmin) return;
    const onBlockCopyKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key !== "c" && key !== "x" && key !== "a") return;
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
    window.addEventListener("keydown", onBlockCopyKey);
    return () => window.removeEventListener("keydown", onBlockCopyKey);
  }, [isAdmin]);

  const activeMember = useMemo(() => {
    const m = memberMap.get(activeMemberId);
    if (!m) return undefined;
    return {
      id: m.id,
      name: m.shortName || m.fullName,
      color: m.avatarColor,
    };
  }, [memberMap, activeMemberId]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredSections = useMemo(() => {
    if (!normalizedQuery) return sections;
    return sections.filter(
      (s) =>
        s.title.toLowerCase().includes(normalizedQuery) ||
        stripHtmlForSearch(s.contentHtml).includes(normalizedQuery)
    );
  }, [sections, normalizedQuery]);

  const previewSplitSections = useMemo(() => {
    const html = pasteCleanHtml.trim();
    if (!html) return [];
    return splitHtmlIntoToggleSections(html);
  }, [pasteCleanHtml]);

  const outlineItems = useMemo(() => {
    return sections.map((sec) => ({
      sectionId: sec.id,
      title: sec.title,
      hasContent: Boolean(
        sec.contentHtml &&
          (sec.contentHtml.replace(/<[^>]+>/g, "").trim().length > 0 ||
            /<(img|table|details)\b|data-math-|data-html-diagram|data-embed-block/i.test(sec.contentHtml))
      ),
      headings: extractOutlineHeadings(sec.id, sec.contentHtml || ""),
    }));
  }, [sections]);

  const flatOutlineEntries = useMemo(() => {
    const entries: Array<{
      id: string;
      sectionId: string;
      level: 0 | 1 | 2 | 3;
      text: string;
      hasContent: boolean;
    }> = [];
    for (const item of outlineItems) {
      entries.push({
        id: `sec-${item.sectionId}`,
        sectionId: item.sectionId,
        level: 0,
        text: item.title,
        hasContent: item.hasContent,
      });
      for (const h of item.headings) {
        entries.push({
          id: h.id,
          sectionId: item.sectionId,
          level: h.level,
          text: h.text,
          hasContent: true,
        });
      }
    }
    return entries;
  }, [outlineItems]);

  // Scroll-spy to highlight current section/heading on the Notion-style right TOC rail
  useEffect(() => {
    if (!outlineOpen || focusMode || flatOutlineEntries.length === 0) return;
    let rafId: number | null = null;
    const updateActive = () => {
      rafId = null;
      let currentId: string | null = flatOutlineEntries[0]?.id ?? null;
      for (const entry of flatOutlineEntries) {
        const el = document.getElementById(entry.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= 150) {
          currentId = entry.id;
        } else {
          break;
        }
      }
      setActiveOutlineId((prev) => (prev === currentId ? prev : currentId));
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
  }, [outlineOpen, focusMode, flatOutlineEntries, expandedIds]);

  useEffect(() => {
    return () => {
      if (tocLeaveTimerRef.current) {
        clearTimeout(tocLeaveTimerRef.current);
      }
    };
  }, []);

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

  const scrollToOutlineTarget = (sectionId: string, elementId: string) => {
    setExpandedIds((prev) => ({ ...prev, [sectionId]: true }));
    setActiveOutlineId(elementId);
    setTimeout(() => {
      const el = document.getElementById(elementId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 60);
  };

  const applyLectureTemplate = (
    templateId: "pathology" | "pharmacology" | "clinical_case"
  ) => {
    setTemplateMenuOpen(false);
    if (
      sections.length > 0 &&
      !window.confirm(
        "Áp dụng mẫu bài giảng mới sẽ thay thế cấu trúc mục hiện tại. Bạn có chắc muốn tiếp tục?"
      )
    ) {
      return;
    }
    if (templateId === "pathology" && sections.length === 0) {
      createInitialStudyNote(topicId, activeTrack);
      return;
    }
    const tpl = LECTURE_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const now = new Date().toISOString();
    const created: NoteSection[] = tpl.sections.map((title, idx) => ({
      id: `sec_${templateId}_${Date.now()}_${idx}`,
      title,
      contentHtml: "",
      updatedBy: activeMemberId,
      updatedAt: now,
      revisions: [],
    }));
    replaceStudyNoteSections(topicId, created);
    const nextExpanded: Record<string, boolean> = {};
    for (const s of created) nextExpanded[s.id] = true;
    setExpandedIds(nextExpanded);
  };

  const toggleExpand = (secId: string) => {
    setExpandedIds((prev) => ({ ...prev, [secId]: !prev[secId] }));
  };

  const expandAll = () => {
    const next: Record<string, boolean> = {};
    for (const s of sections) next[s.id] = true;
    setExpandedIds(next);
  };

  const collapseAll = () => {
    setExpandedIds({});
  };

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, []);

  const formatTimeHMS = () => {
    const d = new Date();
    return d.toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  const startEditing = (sec: NoteSection) => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    const html = sec.contentHtml || "";
    editStartHtmlRef.current = html;
    draftHtmlRef.current = html;
    sessionRevisionIdRef.current = null;
    setInitialDraftHtml(html);
    setSaveBadge("idle");
    setSaveBadgeTime(null);
    setEditingSectionId(sec.id);
    setExpandedIds((prev) => ({ ...prev, [sec.id]: true }));
  };

  const handleDraftChange = (sec: NoteSection, html: string) => {
    draftHtmlRef.current = html;
    setSaveBadge("saving");
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = setTimeout(() => {
      const originalHtml = editStartHtmlRef.current;
      if (html !== originalHtml) {
        if (!sessionRevisionIdRef.current) {
          sessionRevisionIdRef.current = `rev_${Date.now()}_${Math.random()
            .toString(36)
            .slice(2, 6)}`;
        }
        const summary = summarizeHtmlDiff(originalHtml, html);
        updateStudyNoteSection(topicId, sec.id, html, summary, undefined, {
          previousHtmlOverride: originalHtml,
          revisionId: sessionRevisionIdRef.current,
        });
      } else if (sessionRevisionIdRef.current) {
        updateStudyNoteSection(topicId, sec.id, html, undefined, undefined, {
          skipRevision: true,
          removeRevisionId: sessionRevisionIdRef.current,
        });
        sessionRevisionIdRef.current = null;
      }
      setSaveBadge("autosaved");
      setSaveBadgeTime(formatTimeHMS());
    }, 2200);
  };

  const saveEditing = (sec: NoteSection, keepOpen = false) => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    const latestHtml = draftHtmlRef.current;
    const originalHtml = editStartHtmlRef.current;
    if (latestHtml !== originalHtml) {
      const summary = summarizeHtmlDiff(originalHtml, latestHtml);
      updateStudyNoteSection(topicId, sec.id, latestHtml, summary, undefined, {
        previousHtmlOverride: originalHtml,
        revisionId: sessionRevisionIdRef.current || undefined,
      });
    } else if (sessionRevisionIdRef.current) {
      updateStudyNoteSection(topicId, sec.id, latestHtml, undefined, undefined, {
        skipRevision: true,
        removeRevisionId: sessionRevisionIdRef.current,
      });
    }
    editStartHtmlRef.current = latestHtml;
    sessionRevisionIdRef.current = null;
    if (keepOpen) {
      setSaveBadge("saved");
      setSaveBadgeTime(formatTimeHMS());
    } else {
      setSaveBadge("idle");
      setSaveBadgeTime(null);
      setEditingSectionId(null);
    }
  };

  const cancelEditing = (sec: NoteSection) => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    const hasChanges =
      draftHtmlRef.current !== editStartHtmlRef.current ||
      Boolean(sessionRevisionIdRef.current);
    if (hasChanges) {
      if (
        !window.confirm(
          "Hủy chỉnh sửa và khôi phục lại nội dung trước khi mở mục này?"
        )
      ) {
        return;
      }
      updateStudyNoteSection(
        topicId,
        sec.id,
        editStartHtmlRef.current,
        "Khôi phục trước khi sửa",
        undefined,
        {
          skipRevision: true,
          removeRevisionId: sessionRevisionIdRef.current || undefined,
        }
      );
    }
    sessionRevisionIdRef.current = null;
    setSaveBadge("idle");
    setSaveBadgeTime(null);
    setEditingSectionId(null);
  };

  const handleRenameSubmit = (sec: NoteSection) => {
    const trimmed = renameValue.trim();
    if (trimmed && trimmed !== sec.title) {
      updateStudyNoteSection(
        topicId,
        sec.id,
        sec.contentHtml,
        `Đổi tên mục thành "${trimmed}"`,
        trimmed
      );
    }
    setRenamingSectionId(null);
  };

  const handleAddSection = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSectionTitle.trim();
    if (!trimmed) return;
    addStudyNoteSection(topicId, trimmed);
    setNewSectionTitle("");
    setAddingSection(false);
  };

  const handlePasteBox = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const html = e.clipboardData.getData("text/html");
    const text = e.clipboardData.getData("text/plain");
    if (html && html.trim()) {
      e.preventDefault();
      const cleaned = sanitizePastedHtml(html);
      setPasteCleanHtml(cleaned);
      setPasteRawText(text || "");
      setImportError(null);
      setImportMirrorStatus(null);

      if (/<img\b/i.test(cleaned)) {
        setImportMirrorStatus("Đang kiểm tra & đồng bộ ảnh lên Cloud...");
        mirrorAndUploadImagesInHtml(cleaned, getSupabaseClient())
          .then((res) => {
            setPasteCleanHtml(res.html);
            const parts: string[] = [];
            if (res.mirroredCount > 0) {
              parts.push(`Đã đồng bộ ${res.mirroredCount} ảnh lên Cloud`);
            }
            if (res.attachmentCount > 0 || res.failedCount > 0) {
              parts.push(
                `${res.attachmentCount + res.failedCount} ảnh riêng tư của Notion cần chọn lại hoặc Export Notion (.zip)`
              );
            }
            setImportMirrorStatus(parts.length > 0 ? parts.join(" · ") : null);
          })
          .catch(() => setImportMirrorStatus(null));
      }
    } else if (text && text.trim()) {
      e.preventDefault();
      setPasteRawText(text);
      setPasteCleanHtml(sanitizePastedHtml(markdownToHtml(text)));
      setImportError(null);
      setImportMirrorStatus(null);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportLoading(true);
    setImportError(null);
    setImportMirrorStatus(null);
    setImportFileName(file.name);
    try {
      const cleaned = await parseUploadedFileToHtml(file, getSupabaseClient());
      setPasteCleanHtml(cleaned);
      if (file.name.toLowerCase().endsWith(".zip")) {
        setImportMirrorStatus("Đã giải nén Notion Export (.zip) kèm hình ảnh!");
      }
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "Không thể đọc nội dung file."
      );
    } finally {
      setImportLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const applyImportedSections = (mode: "replace" | "append") => {
    if (previewSplitSections.length === 0) return;
    const now = new Date().toISOString();
    const created: NoteSection[] = previewSplitSections.map((item, idx) => ({
      id: `sec_imp_${Date.now()}_${idx}`,
      title: item.title || `Mục ${idx + 1}`,
      contentHtml: item.contentHtml || "",
      updatedBy: activeMemberId,
      updatedAt: now,
      revisions: [],
    }));

    if (mode === "append" && sections.length > 0) {
      replaceStudyNoteSections(topicId, [...sections, ...created]);
    } else {
      replaceStudyNoteSections(topicId, created);
    }

    const nextExpanded: Record<string, boolean> = {};
    for (const s of created) nextExpanded[s.id] = true;
    setExpandedIds((prev) => ({ ...prev, ...nextExpanded }));

    setImportOpen(false);
    setPasteCleanHtml("");
    setPasteRawText("");
    setImportFileName(null);
    setImportError(null);
    setImportMirrorStatus(null);
  };

  const assignee = studyNote?.assigneeId
    ? memberMap.get(studyNote.assigneeId)
    : undefined;

  return (
    <div ref={workspaceRef} className="space-y-4">
      {/* Top Toolbar */}
      <div
        className={cn(
          "glass-card relative overflow-visible rounded-2xl border border-slate-200/90 bg-white/95 p-2.5 sm:p-3.5 shadow-sm dark:border-sky-300/20 dark:bg-[#152540]/95",
          templateMenuOpen ? "z-[35]" : "z-20"
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                TRACK_META[activeTrack].badgeClass
              )}
            >
              <Layers className="h-3.5 w-3.5" />
              Bài soạn {TRACK_META[activeTrack].shortLabel}
            </span>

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
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sections.length > 0 && (
              <>
                <div className="relative flex items-center">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    ref={toolbarSearchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && hitCount > 0) {
                        e.preventDefault();
                        activateHitMark(e.shiftKey ? hitIndex - 1 : hitIndex + 1, true);
                      } else if (e.key === "Escape") {
                        setSearchQuery("");
                        toolbarSearchInputRef.current?.blur();
                      }
                    }}
                    placeholder="Tìm trong bài (Ctrl+F)..."
                    className="w-44 rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-7 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-950 sm:w-52"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      title="Xóa từ khóa"
                      className="absolute right-2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={expandAll}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Mở hết
                </button>
                <button
                  type="button"
                  onClick={collapseAll}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Thu gọn
                </button>
                <button
                  type="button"
                  onClick={() => setAddingSection((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" /> Thêm mục Toggle
                </button>
                <div ref={templateMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setTemplateMenuOpen((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-surgical-600" />
                    Mẫu bài giảng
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
                <Tooltip label={outlineOpen ? "Ẩn thanh mục lục bên phải" : "Hiện thanh mục lục bên phải (rê chuột để mở)"}>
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
                    Mục lục
                  </button>
                </Tooltip>
                <Tooltip label={focusMode ? "Thoát chế độ tập trung" : "Chế độ đọc tập trung"}>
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
              </>
            )}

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

        {/* Inline add section bar */}
        {addingSection && (
          <form
            onSubmit={handleAddSection}
            className="mt-3 flex items-center gap-2 border-t border-slate-200 pt-3 dark:border-slate-800"
          >
            <input
              type="text"
              value={newSectionTitle}
              onChange={(e) => setNewSectionTitle(e.target.value)}
              placeholder="Tên mục Toggle mới (VD: 7. Bẫy đề thi PNT)..."
              autoFocus
              className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="submit"
              className="rounded-xl bg-surgical-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-surgical-700"
            >
              Thêm
            </button>
            <button
              type="button"
              onClick={() => setAddingSection(false)}
              className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs text-slate-500 hover:bg-slate-50 dark:border-slate-700"
            >
              Hủy
            </button>
          </form>
        )}
      </div>

      {/* Empty State */}
      {sections.length === 0 ? (
        <div className="glass-card rounded-2xl border border-dashed border-slate-300 bg-white/80 p-8 text-center dark:border-slate-700 dark:bg-slate-900/70">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-surgical-600/10 text-surgical-600 dark:text-sky-400">
            <FileText className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
            Chưa có bài soạn chung cho &ldquo;{topicTitle}&rdquo;
          </h3>
          <p className="mx-auto mt-1 max-w-lg text-xs text-slate-500 dark:text-slate-400">
            Khởi tạo ngay khung mục chuẩn Y khoa hoặc nạp nhanh bài soạn từ file .md (kèm mẫu chuẩn & Skill AI).
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => applyLectureTemplate("pathology")}
              className="inline-flex items-center gap-2 rounded-xl bg-surgical-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-surgical-700"
            >
              <Sparkles className="h-4 w-4" />
              Bệnh học chuẩn (6 Toggle)
            </button>
            <button
              type="button"
              onClick={() => applyLectureTemplate("pharmacology")}
              className="inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/80 px-3.5 py-2.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200"
            >
              <Pill className="h-4 w-4" />
              Chuyên đề Dược lý / Thuốc
            </button>
            <button
              type="button"
              onClick={() => applyLectureTemplate("clinical_case")}
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3.5 py-2.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200"
            >
              <Stethoscope className="h-4 w-4" />
              Ca lâm sàng / Triệu chứng
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ClipboardPaste className="h-4 w-4" />
              Import bài soạn (.md)
            </button>
          </div>
        </div>
      ) : filteredSections.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Không tìm thấy mục nào khớp với &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
        /* Full-width Toggle Sections (Notion-style right TOC floats on viewport edge) */
        <div
          className={cn(
            "w-full space-y-3",
            focusMode && "mx-auto max-w-4xl"
          )}
        >
            {filteredSections.map((sec, idx) => {
            const isExpanded = normalizedQuery
              ? true
              : Boolean(expandedIds[sec.id]);
            const isEditing = editingSectionId === sec.id;
            const isHistoryOpen = Boolean(historyOpenIds[sec.id]);
            const editorMember = sec.updatedBy
              ? memberMap.get(sec.updatedBy)
              : undefined;
            const revisions = sec.revisions || [];
            const hasContent = Boolean(
              sec.contentHtml &&
                (sec.contentHtml.replace(/<[^>]+>/g, "").trim().length > 0 ||
                  /<(img|table|details)\b|data-math-|data-html-diagram|data-embed-block/i.test(sec.contentHtml))
            );

            return (
              <div
                key={sec.id}
                id={`sec-${sec.id}`}
                className={cn(
                  "glass-card relative scroll-mt-20 overflow-visible rounded-2xl border border-slate-200/90 bg-white/90 shadow-sm dark:border-sky-300/20 dark:bg-[#152540]/92",
                  isEditing
                    ? "z-[25]"
                    : "z-0 hover:z-10 focus-within:z-10"
                )}
              >
                {/* Toggle Header */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 rounded-t-2xl bg-slate-50/70 px-2.5 py-2 sm:px-3.5 sm:py-2.5 dark:bg-[#1b3052]/80">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <Tooltip label={isExpanded ? "Thu gọn mục" : "Mở rộng mục"}>
                      <button
                        type="button"
                        onClick={() => toggleExpand(sec.id)}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </button>
                    </Tooltip>

                    {renamingSectionId === sec.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleRenameSubmit(sec);
                        }}
                        className="flex flex-1 items-center gap-1.5"
                      >
                        <input
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          autoFocus
                          className="w-full max-w-md rounded-lg border border-surgical-400 bg-white px-2.5 py-1 text-sm font-bold text-slate-900 outline-none dark:bg-slate-950 dark:text-white"
                        />
                        <Tooltip label="Lưu tên mới">
                          <button
                            type="submit"
                            className="rounded-lg bg-surgical-600 p-1 text-white"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        </Tooltip>
                        <Tooltip label="Hủy đổi tên">
                          <button
                            type="button"
                            onClick={() => setRenamingSectionId(null)}
                            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </Tooltip>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleExpand(sec.id)}
                        className="flex min-w-0 items-center gap-2 text-left"
                      >
                        <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                          {sec.title}
                        </span>
                        {!hasContent && (
                          <span className="shrink-0 rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                            Trống
                          </span>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Header Right Controls */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {editorMember && (
                      <span
                        className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 sm:inline-flex"
                        title={`Cập nhật lần cuối bởi ${editorMember.fullName}`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: editorMember.avatarColor }}
                        />
                        <span className="font-semibold">
                          {editorMember.shortName}
                        </span>
                        {sec.updatedAt && (
                          <span className="text-slate-400">
                            · {formatDateTimeVN(sec.updatedAt)}
                          </span>
                        )}
                      </span>
                    )}

                    <Tooltip label="Xem lịch sử chỉnh sửa mục này">
                      <button
                        type="button"
                        onClick={() =>
                          setHistoryOpenIds((prev) => ({
                            ...prev,
                            [sec.id]: !prev[sec.id],
                          }))
                        }
                        className={cn(
                          "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors",
                          isHistoryOpen
                            ? "border-surgical-300 bg-surgical-50 text-surgical-700 dark:border-surgical-700 dark:bg-surgical-950/50 dark:text-sky-300"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                        )}
                      >
                        <History className="h-3 w-3" />
                        <span className="hidden md:inline">Lịch sử sửa </span>({revisions.length})
                      </button>
                    </Tooltip>

                    {!isEditing ? (
                      <button
                        type="button"
                        onClick={() => startEditing(sec)}
                        className="inline-flex items-center gap-1 rounded-lg bg-surgical-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-surgical-700"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Sửa<span className="hidden md:inline"> bài</span></span>
                      </button>
                    ) : (
                      <>
                        {saveBadge !== "idle" && (
                          <span
                            className={cn(
                              "hidden md:inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                              saveBadge === "saving"
                                ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                                : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                            )}
                          >
                            {saveBadge === "saving"
                              ? "Đang lưu nháp..."
                              : saveBadge === "autosaved"
                              ? `Tự động lưu ${saveBadgeTime || ""}`
                              : `Đã lưu ${saveBadgeTime || ""}`}
                          </span>
                        )}
                        <Tooltip label="Lưu & đóng chế độ sửa" shortcut="Ctrl+S để lưu nhanh">
                          <button
                            type="button"
                            onClick={() => saveEditing(sec, false)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                          >
                            <Save className="h-3 w-3" />
                            <span>Lưu<span className="hidden md:inline"> mục này</span></span>
                          </button>
                        </Tooltip>
                        <button
                          type="button"
                          onClick={() => cancelEditing(sec)}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                        >
                          Hủy
                        </button>
                      </>
                    )}

                    {/* Rename / Reorder / Delete */}
                    <Tooltip label="Đổi tên mục">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingSectionId(sec.id);
                          setRenameValue(sec.title);
                        }}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    </Tooltip>
                    <Tooltip label="Di chuyển mục lên">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          reorderStudyNoteSection(topicId, sec.id, "up")
                        }
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-800"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                    </Tooltip>
                    <Tooltip label="Di chuyển mục xuống">
                      <button
                        type="button"
                        disabled={idx === filteredSections.length - 1}
                        onClick={() =>
                          reorderStudyNoteSection(topicId, sec.id, "down")
                        }
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-800"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    </Tooltip>
                    <Tooltip label="Xóa mục này">
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            !hasContent ||
                            window.confirm(`Xóa mục "${sec.title}"?`)
                          ) {
                            deleteStudyNoteSection(topicId, sec.id);
                          }
                        }}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </Tooltip>
                  </div>
                </div>

                {/* Revision History Drawer */}
                {isHistoryOpen && (
                  <div className="border-t border-slate-200 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/70">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Lịch sử chỉnh sửa mục ({revisions.length})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setHistoryOpenIds((prev) => ({
                            ...prev,
                            [sec.id]: false,
                          }))
                        }
                        className="text-[11px] text-slate-400 hover:text-slate-600"
                      >
                        Đóng
                      </button>
                    </div>
                    {revisions.length === 0 ? (
                      <div className="space-y-1 text-xs text-slate-500">
                        <p>
                          Chưa có lịch sử chỉnh sửa nào được ghi nhận cho mục này.
                        </p>
                        {sec.updatedAt && editorMember && (
                          <p className="text-[11px] text-slate-400">
                            Cập nhật gần nhất bởi {editorMember.shortName} lúc{" "}
                            {formatDateTimeVN(sec.updatedAt)} (trước khi bật tự động lưu lịch sử).
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                        {revisions.map((rev) => {
                          const isPreviewing = previewRevisionId === rev.id;
                          const hasPrevContent = Boolean(
                            rev.previousHtml &&
                              rev.previousHtml.replace(/<[^>]+>/g, "").trim().length > 0
                          );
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
                                      updateStudyNoteSection(
                                        topicId,
                                        sec.id,
                                        rev.previousHtml,
                                        `Khôi phục bản của ${rev.memberName} (${formatDateTimeVN(rev.editedAt)})`
                                      );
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
                                      (Mục trước đó chưa có nội dung)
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

                {/* Body */}
                {isExpanded && (
                  <div className="border-t border-slate-100 p-2 sm:p-3.5 dark:border-slate-800/80">
                    {isEditing ? (
                      <NotionSectionEditor
                        initialHtml={initialDraftHtml}
                        onChange={(html) => handleDraftChange(sec, html)}
                        onSaveShortcut={() => saveEditing(sec, true)}
                        currentMember={activeMember}
                      />
                    ) : hasContent ? (
                      <div
                        onDoubleClick={(e) => {
                          const target = e.target as HTMLElement;
                          if (
                            target.closest(
                              "a, button, summary, img, input, span[data-comment-id]"
                            )
                          ) {
                            return;
                          }
                          startEditing(sec);
                        }}
                        onCopy={(e) => {
                          if (!isAdmin) e.preventDefault();
                        }}
                        onCut={(e) => {
                          if (!isAdmin) e.preventDefault();
                        }}
                        onContextMenu={(e) => {
                          if (!isAdmin) e.preventDefault();
                        }}
                        title="Click đúp để chỉnh sửa nhanh"
                        className={cn(
                          "cursor-text px-2 py-1 sm:px-6 lg:px-14 xl:px-20",
                          !isAdmin && "select-none"
                        )}
                      >
                        <RichNoteRenderer
                          html={sec.contentHtml}
                          sectionId={sec.id}
                          highlightQuery={searchQuery}
                          className={RICH_NOTE_PROSE_CLASS}
                          currentMember={activeMember}
                          onUpdateHtml={(nextHtml, summary) => {
                            updateStudyNoteSection(
                              topicId,
                              sec.id,
                              nextHtml,
                              summary || "Cập nhật bình luận"
                            );
                          }}
                          onReplaceImage={(oldSrc, newSrc) => {
                            if (!oldSrc) return;
                            const nextHtml = sec.contentHtml.replaceAll(
                              oldSrc,
                              newSrc
                            );
                            updateStudyNoteSection(
                              topicId,
                              sec.id,
                              nextHtml,
                              "Cập nhật hình ảnh từ Notion"
                            );
                          }}
                        />
                      </div>
                    ) : (
                      <div
                        onDoubleClick={() => startEditing(sec)}
                        className="flex items-center justify-between rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-3.5 py-3 text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-950/30"
                      >
                        <span>Mục này chưa có nội dung (click đúp để viết).</span>
                        <button
                          type="button"
                          onClick={() => startEditing(sec)}
                          className="font-semibold text-surgical-600 hover:underline dark:text-sky-400"
                        >
                          + Viết ngay
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Notion-style Floating Right-Edge Table of Contents (Hover to reveal) */}
      {sections.length > 0 &&
        outlineOpen &&
        !focusMode &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            onMouseEnter={handleTocMouseEnter}
            onMouseLeave={handleTocMouseLeave}
            className="fixed right-2 sm:right-3 top-1/2 z-[45] -translate-y-1/2 flex items-center"
          >
            {/* Expanded Floating TOC Panel */}
            {(tocHovered || tocPinned) && (
              <aside className="mr-1.5 flex max-h-[72vh] w-[min(290px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-2xl backdrop-blur-md transition-all dark:border-sky-300/20 dark:bg-[#13233d]/95">
                <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 dark:border-sky-300/15">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-sky-200">
                    <ListTree className="h-3.5 w-3.5 text-surgical-600 dark:text-sky-400" />
                    Mục lục
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] text-slate-400">
                      {sections.length} mục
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
                <nav className="flex-1 space-y-1 overflow-y-auto p-2 text-xs">
                  {outlineItems.map((item) => {
                    const secTargetId = `sec-${item.sectionId}`;
                    const isSecActive = activeOutlineId === secTargetId;
                    return (
                      <div key={item.sectionId} className="space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            scrollToOutlineTarget(item.sectionId, secTargetId);
                            setTocPinned(false);
                          }}
                          className={cn(
                            "flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-[12px] font-semibold transition",
                            isSecActive
                              ? "bg-surgical-50 text-surgical-700 dark:bg-sky-500/20 dark:text-sky-200"
                              : item.hasContent
                              ? "text-slate-800 hover:bg-slate-100/90 hover:text-surgical-700 dark:text-slate-100 dark:hover:bg-sky-500/15 dark:hover:text-sky-200"
                              : "text-slate-400 hover:bg-slate-100/70 dark:text-slate-500 dark:hover:bg-slate-800/70"
                          )}
                        >
                          <span className="truncate">{item.title}</span>
                        </button>
                        {item.headings.length > 0 && (
                          <div className="ml-2.5 space-y-0.5 border-l border-slate-200/90 pl-2 dark:border-sky-300/20">
                            {item.headings.map((h) => {
                              const isHeadingActive = activeOutlineId === h.id;
                              return (
                                <button
                                  key={h.id}
                                  type="button"
                                  onClick={() => {
                                    scrollToOutlineTarget(item.sectionId, h.id);
                                    setTocPinned(false);
                                  }}
                                  className={cn(
                                    "block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[11px] transition",
                                    h.level === 3 && "pl-3 text-[10.5px]",
                                    isHeadingActive
                                      ? "bg-surgical-50 font-semibold text-surgical-700 dark:bg-sky-500/20 dark:text-sky-200"
                                      : "text-slate-500 hover:bg-slate-100 hover:text-surgical-700 dark:text-slate-300/85 dark:hover:bg-sky-500/15 dark:hover:text-sky-200"
                                  )}
                                >
                                  {h.text}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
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
              {flatOutlineEntries.slice(0, 36).map((entry) => {
                const isActive = activeOutlineId === entry.id;
                const widthClass =
                  entry.level === 0
                    ? isActive
                      ? "w-5"
                      : "w-4"
                    : entry.level <= 2
                    ? isActive
                      ? "w-3.5"
                      : "w-2.5"
                    : isActive
                    ? "w-3"
                    : "w-2";
                return (
                  <span
                    key={entry.id}
                    className={cn(
                      "block h-[2px] rounded-full transition-all duration-150",
                      widthClass,
                      isActive
                        ? "bg-surgical-600 dark:bg-sky-400"
                        : entry.level === 0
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

      {/* Floating Ctrl+F Search Bar for Study Note (Portaled to body) */}
      {findBarOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed right-3 top-14 z-[60] flex w-[min(360px,calc(100vw-24px))] items-center gap-1 rounded-xl border border-slate-200 bg-white/95 px-2.5 py-1.5 shadow-2xl backdrop-blur-md dark:border-sky-300/25 dark:bg-[#13233d]/95">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              ref={findInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (hitCount > 0) {
                    activateHitMark(e.shiftKey ? hitIndex - 1 : hitIndex + 1, true);
                  }
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setFindBarOpen(false);
                }
              }}
              placeholder="Tìm trong bài soạn..."
              className="min-w-0 flex-1 bg-transparent text-xs text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
            />
            <span className="shrink-0 font-mono text-[10px] text-slate-400">
              {searchQuery.trim().length >= 2
                ? hitCount > 0
                  ? `${hitIndex + 1}/${hitCount}`
                  : "0/0"
                : ""}
            </span>
            <button
              type="button"
              disabled={hitCount === 0}
              onClick={() => activateHitMark(hitIndex - 1, true)}
              title="Kết quả trước (Shift+Enter)"
              className="rounded-md p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={hitCount === 0}
              onClick={() => activateHitMark(hitIndex + 1, true)}
              title="Kết quả tiếp theo (Enter)"
              className="rounded-md p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  findInputRef.current?.focus();
                }}
                title="Xóa từ khóa"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setFindBarOpen(false)}
              title="Đóng (Esc)"
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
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
                  Chuẩn Markdown (.md) thống nhất: mỗi dòng bắt đầu bằng # sẽ tự động tách thành 1 mục Toggle.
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
                      setPasteCleanHtml(sanitizePastedHtml(markdownToHtml(txt)));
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
                  {importFileName ? `Đã chọn: ${importFileName}` : "Chọn file .md từ máy"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile("mau-bai-soan-nu-troi.md", STUDY_NOTE_MD_TEMPLATE)
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  Tải mẫu (.md)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(AI_SKILL_SOAN_BAI_FILENAME, AI_SKILL_SOAN_BAI_MD)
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
                  {copiedSkill ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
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

              {/* Live Preview */}
              {previewSplitSections.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      Xem trước ({previewSplitSections.length} mục Toggle được tách tự động)
                    </span>
                  </div>
                  <div className="max-h-60 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                    {previewSplitSections.map((sec, i) => {
                      const imgCount = (sec.contentHtml.match(/<img\b/gi) || []).length;
                      const mathCount = (
                        sec.contentHtml.match(/data-math-(?:inline|block)/gi) || []
                      ).length;
                      return (
                        <div
                          key={i}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-surgical-700 dark:text-sky-300">
                              ▸ {sec.title}
                            </p>
                            {(imgCount > 0 || mathCount > 0) && (
                              <span className="shrink-0 text-[10px] font-medium text-slate-400">
                                {imgCount > 0 ? `${imgCount} ảnh` : ""}
                                {imgCount > 0 && mathCount > 0 ? " · " : ""}
                                {mathCount > 0 ? `${mathCount} công thức` : ""}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">
                            {sec.contentHtml.replace(/<[^>]+>/g, " ").trim() ||
                              "(Chứa bảng / hình ảnh / công thức)"}
                          </p>
                        </div>
                      );
                    })}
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
              {sections.length > 0 && (
                <button
                  type="button"
                  disabled={previewSplitSections.length === 0}
                  onClick={() => applyImportedSections("append")}
                  className="rounded-xl border border-surgical-300 bg-surgical-50 px-3.5 py-2 text-xs font-semibold text-surgical-700 hover:bg-surgical-100 disabled:opacity-40 dark:border-surgical-700 dark:bg-surgical-950/50 dark:text-sky-300"
                >
                  Nối thêm vào cuối
                </button>
              )}
              <button
                type="button"
                disabled={previewSplitSections.length === 0}
                onClick={() => applyImportedSections("replace")}
                className="rounded-xl bg-surgical-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-surgical-700 disabled:opacity-40"
              >
                {sections.length > 0
                  ? "Thay thế toàn bộ mục"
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

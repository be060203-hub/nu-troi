"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  FileUp,
  FolderOpen,
  FolderPlus,
  GripVertical,
  Layers,
  Loader2,
  Lock,
  NotebookPen, PlayCircle,
  Plus,
  Presentation,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlink,
  UserCheck,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { isPrivateMaterialUrl } from "@/lib/supabaseSync";
import {
  hasActiveGoogleDriveToken,
  isGoogleDriveConfigured,
  loadGoogleDriveConfig,
  preloadGoogleIdentityScript,
  requestGoogleDriveToken,
  uploadFileToGoogleDrive,
} from "@/lib/googleDriveUpload";
import { SearchableSelect } from "@/components/SearchableSelect";
import { StatusSelect } from "@/components/StatusBadge";
import type { Resource, ResourceTrack, Topic } from "@/types";
import {
  addDaysISO,
  cn,
  daysBetween,
  formatDateVN,
  formatShortDateVN,
  getTodayISO,
  normalizeVN,
  SUBJECT_COLOR_HEX,
  topicHref,
  TRACK_META,
} from "@/lib/utils";
import {
  AI_SKILL_SOAN_BAI_FILENAME,
  AI_SKILL_SOAN_BAI_MD,
  downloadTextFile,
  SYLLABUS_TOPICS_TXT_TEMPLATE,
} from "@/lib/txtTemplatesAndSkills";
import {
  applyCustomOrder,
  groupItemsByDeadline,
  loadCustomOrder,
  moveItemInOrder,
  saveCustomOrder,
  shiftItemInOrder,
  type ListSortMode,
} from "@/lib/sortOrder";
import {
  loadViewState,
  saveViewState,
  useScrollRestoration,
} from "@/lib/viewState";

interface SyllabusViewState {
  selectedSubjectId: string;
  query: string;
  topicFilter: "all" | "notes" | "slides";
  sortMode: ListSortMode;
  collapsedSections: Record<string, boolean>;
}

function UnifiedDocumentsContent() {
  const searchParams = useSearchParams();
  const {
    state,
    activeMember,
    activeTrack,
    mobileMode,
    trackMembers,
    mySubjects,
    mySections,
    myTopics,
    visibleResources,
    getProgress,
    updateTopicStatus,
    getStudyNote,
    setStudyNoteAssignee,
    setDefaultTopicAssignees,
    getStudyNoteDeadline,
    setStudyNoteDeadline,
    addSection,
    updateSection,
    deleteSection,
    addTopic,
    updateTopic,
    deleteTopic,
    importTopicsToSection,
    addResource,
    updateResource,
    deleteResource,
    unlinkResourceFromTopic,
    setPreviewResource,
  } = useStore();

  const syllabusStateKey = `syllabus:${activeTrack}`;
  const paramSub = searchParams.get("subject");
  const hydratedKeyRef = useRef<string | null>(null);

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    () => paramSub || mySubjects[0]?.id || ""
  );
  const [query, setQuery] = useState("");
  const [topicFilter, setTopicFilter] = useState<"all" | "notes" | "slides">("all");
  const [sortMode, setSortMode] = useState<ListSortMode>("deadline");
  const [customOrderIds, setCustomOrderIds] = useState<string[]>([]);
  const [draggedTopicId, setDraggedTopicId] = useState<string | null>(null);
  const [dragOverTopicId, setDragOverTopicId] = useState<string | null>(null);
  const [dragOverDeadlineKey, setDragOverDeadlineKey] = useState<string | null>(null);
  const [bookCustomOrderIds, setBookCustomOrderIds] = useState<string[]>([]);
  const [draggedBookId, setDraggedBookId] = useState<string | null>(null);
  const [dragOverBookId, setDragOverBookId] = useState<string | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

  // Restore saved view state on mount or track change
  useEffect(() => {
    const saved = loadViewState<SyllabusViewState>(syllabusStateKey);
    hydratedKeyRef.current = syllabusStateKey;
    if (saved) {
      if (!paramSub && saved.selectedSubjectId && mySubjects.some((s) => s.id === saved.selectedSubjectId)) {
        setSelectedSubjectId(saved.selectedSubjectId);
      }
      if (typeof saved.query === "string") setQuery(saved.query);
      if (saved.topicFilter) setTopicFilter(saved.topicFilter);
      if (saved.sortMode) {
        setSortMode(saved.sortMode === "custom" ? "topic_group" : saved.sortMode);
      }
      if (saved.collapsedSections) setCollapsedSections(saved.collapsedSections);
    }
  }, [syllabusStateKey]);

  // Persist view state changes
  useEffect(() => {
    if (hydratedKeyRef.current !== syllabusStateKey) return;
    saveViewState<SyllabusViewState>(syllabusStateKey, {
      selectedSubjectId,
      query,
      topicFilter,
      sortMode,
      collapsedSections,
    });
  }, [syllabusStateKey, selectedSubjectId, query, topicFilter, sortMode, collapsedSections]);

  // Sync selectedSubjectId when query param or track changes
  useEffect(() => {
    if (paramSub && mySubjects.some((s) => s.id === paramSub)) {
      setSelectedSubjectId(paramSub);
      return;
    }
    if (!mySubjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(mySubjects[0]?.id || "");
    }
  }, [paramSub, mySubjects, selectedSubjectId]);

  const activeSubject = useMemo(
    () => mySubjects.find((s) => s.id === selectedSubjectId) || mySubjects[0] || null,
    [mySubjects, selectedSubjectId]
  );

  useScrollRestoration(
    `syllabus:${activeTrack}:${activeSubject?.id || ""}`,
    myTopics.length > 0
  );

  const memberMap = useMemo(
    () => new Map(state.members.map((m) => [m.id, m])),
    [state.members]
  );

  const customOrderScopeKey = activeSubject
    ? `topics:${activeTrack}:${activeSubject.id}`
    : "";
  const bookOrderScopeKey = activeSubject
    ? `books:${activeTrack}:${activeSubject.id}`
    : "";

  useEffect(() => {
    if (!customOrderScopeKey) {
      setCustomOrderIds([]);
      return;
    }
    setCustomOrderIds(loadCustomOrder(customOrderScopeKey));
  }, [customOrderScopeKey]);

  useEffect(() => {
    if (!bookOrderScopeKey) {
      setBookCustomOrderIds([]);
      return;
    }
    setBookCustomOrderIds(loadCustomOrder(bookOrderScopeKey));
  }, [bookOrderScopeKey]);

  // Map resourceId -> Resource
  const resourceMap = useMemo(
    () => new Map(visibleResources.map((r) => [r.id, r])),
    [visibleResources]
  );

  const isRecResource = (res: Resource): boolean => {
    if (res.resourceType === "video") return true;
    if (/youtube\.com|youtu\.be/i.test(res.driveUrl || "")) return true;
    if (/\brec\b|record|ghi\s*âm|video/i.test(res.title || "")) return true;
    return false;
  };

  // Map topicId -> linked Recs & Slides (Rec always sorted BEFORE Slide)
  const topicSlidesMap = useMemo(() => {
    const map = new Map<string, Resource[]>();
    for (const tr of state.topicResources) {
      const res = resourceMap.get(tr.resourceId);
      if (!res) continue;
      const list = map.get(tr.topicId) || [];
      if (!list.some((item) => item.id === res.id)) list.push(res);
      map.set(tr.topicId, list);
    }
    for (const [tid, list] of map.entries()) {
      map.set(
        tid,
        [...list].sort((a, b) => (isRecResource(a) ? 0 : 1) - (isRecResource(b) ? 0 : 1))
      );
    }
    return map;
  }, [state.topicResources, resourceMap]);

  // Set of resourceIds linked strictly as topic materials (slide or video/rec)
  const linkedSlideIds = useMemo(() => {
    const set = new Set<string>();
    for (const tr of state.topicResources) {
      const res = resourceMap.get(tr.resourceId);
      if (res && (res.resourceType === "slide" || res.resourceType === "video")) {
        set.add(res.id);
      }
    }
    return set;
  }, [state.topicResources, resourceMap]);

  // Sections of active subject
  const subjectSections = useMemo(
    () =>
      activeSubject
        ? mySections.filter((sec) => sec.subjectId === activeSubject.id)
        : [],
    [mySections, activeSubject]
  );

  const normQ = normalizeVN(query.trim());

  // Column 1 data: Sections + filtered topics
  const filteredSectionsWithTopics = useMemo(() => {
    return subjectSections.map((sec) => {
      const topics = myTopics.filter((t) => {
        if (t.sectionId !== sec.id) return false;
        const note = getStudyNote(t.id, activeTrack);
        const hasNote = Boolean(
          note &&
            note.sections.some((s) => s.contentHtml && s.contentHtml.trim().length > 15)
        );
        const slides = topicSlidesMap.get(t.id) || [];
        if (topicFilter === "notes" && !hasNote) return false;
        if (topicFilter === "slides" && slides.length === 0) return false;
        if (normQ) {
          const matchTitle = normalizeVN(t.title).includes(normQ);
          const matchSlide = slides.some((sl) =>
            normalizeVN(sl.title).includes(normQ)
          );
          const matchSec = normalizeVN(sec.name).includes(normQ);
          return matchTitle || matchSlide || matchSec;
        }
        return true;
      });
      return { sec, topics: applyCustomOrder(topics, customOrderIds) };
    });
  }, [subjectSections, myTopics, getStudyNote, activeTrack, topicSlidesMap, topicFilter, normQ, customOrderIds]);

  const deadlineGroupedTopics = useMemo(() => {
    const flat = filteredSectionsWithTopics.flatMap(({ sec, topics }) =>
      topics.map((topic) => ({ id: topic.id, topic, sectionName: sec.name }))
    );
    return groupItemsByDeadline(flat, (item) =>
      getStudyNoteDeadline(item.topic.id)
    );
  }, [filteredSectionsWithTopics, getStudyNoteDeadline]);

  const allSubjectTopicIdsInOrder = useMemo(() => {
    const secIds = new Set(subjectSections.map((s) => s.id));
    const base = myTopics.filter((t) => secIds.has(t.sectionId));
    return applyCustomOrder(base, customOrderIds).map((t) => t.id);
  }, [subjectSections, myTopics, customOrderIds]);

  const persistCustomTopicOrder = (nextIds: string[]) => {
    if (!customOrderScopeKey) return;
    setCustomOrderIds(nextIds);
    saveCustomOrder(customOrderScopeKey, nextIds);
  };

  // Column 2 data: Books & textbooks for active subject
  const orderedSubjectBooks = useMemo(() => {
    if (!activeSubject) return [];
    const base = visibleResources.filter((r) => {
      if (r.subjectId !== activeSubject.id) return false;
      // Exclude slide/video items already attached to a specific topic
      if ((r.resourceType === "slide" || r.resourceType === "video") && linkedSlideIds.has(r.id)) return false;
      return true;
    });
    return applyCustomOrder(base, bookCustomOrderIds);
  }, [activeSubject, visibleResources, linkedSlideIds, bookCustomOrderIds]);

  const allSubjectBookIdsInOrder = useMemo(
    () => orderedSubjectBooks.map((b) => b.id),
    [orderedSubjectBooks]
  );

  const persistCustomBookOrder = (nextIds: string[]) => {
    if (!bookOrderScopeKey) return;
    setBookCustomOrderIds(nextIds);
    saveCustomOrder(bookOrderScopeKey, nextIds);
  };

  const subjectBooks = useMemo(() => {
    if (!normQ) return orderedSubjectBooks;
    return orderedSubjectBooks.filter(
      (r) =>
        normalizeVN(r.title).includes(normQ) ||
        normalizeVN(r.sourceLabel).includes(normQ)
    );
  }, [orderedSubjectBooks, normQ]);

  // --- Modals ---
  // 1. Add/Edit Topic Modal
  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null);
  const [tSectionId, setTSectionId] = useState("");
  const [tTitle, setTTitle] = useState("");

  // 2. Add/Edit Book or Slide Modal (streamlined — Google Drive only)
  const [resModalOpen, setResModalOpen] = useState(false);
  const [editingRes, setEditingRes] = useState<Resource | null>(null);
  const [resMode, setResMode] = useState<"book" | "slide" | "video">("book");
  const [resTitle, setResTitle] = useState("");
  const [resUrl, setResUrl] = useState("");
  const [resTopicId, setResTopicId] = useState("");
  const [resSourceMode, setResSourceMode] = useState<"drive" | "gdrive_upload">("gdrive_upload");
  const [resUploading, setResUploading] = useState(false);
  const [resUploadPct, setResUploadPct] = useState(0);
  const [resUploadProgress, setResUploadProgress] = useState<string>("");
  const [resUploadError, setResUploadError] = useState<string | null>(null);
  const [resUploadWarning, setResUploadWarning] = useState<string | null>(null);
  const [resCopiedUrl, setResCopiedUrl] = useState(false);
  const [gdriveConnected, setGdriveConnected] = useState(false);
  const [gdriveConnecting, setGdriveConnecting] = useState(false);
  const [pendingDriveFile, setPendingDriveFile] = useState<File | null>(null);
  const resGdriveFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (resModalOpen && isGoogleDriveConfigured()) {
      preloadGoogleIdentityScript();
      setGdriveConnected(hasActiveGoogleDriveToken());
    }
  }, [resModalOpen]);

  // 3. Import Topics (.txt) Modal
  const [importOpen, setImportOpen] = useState(false);
  const [importSecId, setImportSecId] = useState("");
  const [importText, setImportText] = useState("");
  const importFileRef = useRef<HTMLInputElement>(null);

  // 4. Add/Rename Chapter prompt
  const [secModalOpen, setSecModalOpen] = useState(false);
  const [editingSecId, setEditingSecId] = useState<string | null>(null);
  const [secNameInput, setSecNameInput] = useState("");

  // 5. Batch Weekly Deadline Modal (assign deadline + author to multiple topics at once)
  const [deadlineModalOpen, setDeadlineModalOpen] = useState(false);
  const [deadlineBatchDate, setDeadlineBatchDate] = useState(() =>
    addDaysISO(getTodayISO(), 7)
  );
  const [deadlineSelectedIds, setDeadlineSelectedIds] = useState<Set<string>>(
    () => new Set()
  );
  const [deadlineAssigneeMap, setDeadlineAssigneeMap] = useState<
    Record<string, string>
  >({});
  const [bulkAssigneeId, setBulkAssigneeId] = useState<string>("");
  const [deadlineModalQuery, setDeadlineModalQuery] = useState("");

  const openBatchDeadlineModal = (presetDate?: string) => {
    const targetDate = presetDate || addDaysISO(getTodayISO(), 7);
    setDeadlineBatchDate(targetDate);
    setDeadlineModalQuery("");
    setBulkAssigneeId("");
    const preselected = new Set<string>();
    const initialAssignees: Record<string, string> = {};
    const secIds = new Set(subjectSections.map((s) => s.id));
    for (const t of myTopics) {
      if (!secIds.has(t.sectionId)) continue;
      initialAssignees[t.id] = getStudyNote(t.id, activeTrack)?.assigneeId || "";
      if (presetDate && getStudyNoteDeadline(t.id) === presetDate) {
        preselected.add(t.id);
      }
    }
    setDeadlineAssigneeMap(initialAssignees);
    setDeadlineSelectedIds(preselected);
    setDeadlineModalOpen(true);
  };

  const handleSaveBatchDeadline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deadlineBatchDate || deadlineSelectedIds.size === 0) return;
    deadlineSelectedIds.forEach((tid) => {
      setStudyNoteDeadline(tid, deadlineBatchDate);
    });
    Object.entries(deadlineAssigneeMap).forEach(([tid, nextAssigneeId]) => {
      const currentAssigneeId = getStudyNote(tid, activeTrack)?.assigneeId || "";
      if (nextAssigneeId !== currentAssigneeId || (deadlineSelectedIds.has(tid) && nextAssigneeId !== (getStudyNote(tid, activeTrack)?.examAssigneeId !== undefined ? getStudyNote(tid, activeTrack)?.examAssigneeId || "" : currentAssigneeId))) {
        setDefaultTopicAssignees(tid, nextAssigneeId || null);
      }
    });
    setDeadlineModalOpen(false);
    setSortMode("deadline");
  };

  const openAddTopic = (secId?: string) => {
    setEditingTopic(null);
    setTSectionId(secId || subjectSections[0]?.id || "");
    setTTitle("");
    setTopicModalOpen(true);
  };

  const openEditTopic = (t: Topic) => {
    setEditingTopic(t);
    setTSectionId(t.sectionId);
    setTTitle(t.title);
    setTopicModalOpen(true);
  };

  const handleSaveTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim() || !tSectionId) return;
    if (editingTopic) {
      updateTopic(editingTopic.id, {
        title: tTitle.trim(),
        sectionId: tSectionId,
      });
    } else {
      addTopic({
        sectionId: tSectionId,
        title: tTitle.trim(),
        priority: "medium",
      });
    }
    setTopicModalOpen(false);
  };

  const openAddResource = (mode: "book" | "slide" | "video", presetTopicId = "") => {
    setEditingRes(null);
    setResMode(mode);
    setResTitle("");
    setResUrl("");
    setResTopicId(presetTopicId);
    setResSourceMode(
      mode === "video"
        ? "drive"
        : isGoogleDriveConfigured()
        ? "gdrive_upload"
        : "drive"
    );
    setResUploadError(null);
    setResUploadWarning(null);
    setResUploadPct(0);
    setResCopiedUrl(false);
    setPendingDriveFile(null);
    setGdriveConnected(hasActiveGoogleDriveToken());
    if (isGoogleDriveConfigured()) {
      preloadGoogleIdentityScript();
    }
    setResModalOpen(true);
  };

  const runDriveUpload = async (file: File) => {
    setResUploadError(null);
    setResUploadWarning(null);
    setResUploading(true);
    setResUploadPct(0);
    setResUploadProgress("Đang chuẩn bị tải lên Google Drive...");
    try {
      const result = await uploadFileToGoogleDrive(file, (pct, msg) => {
        setResUploadPct(pct);
        setResUploadProgress(msg);
      });
      setResUrl(result.webViewLink);
      setPendingDriveFile(null);
      setGdriveConnected(true);
      setResTitle((prev) => (prev.trim() ? prev : file.name));
      if (result.warning) {
        setResUploadWarning(result.warning);
      }
    } catch (err) {
      setGdriveConnected(hasActiveGoogleDriveToken());
      setResUploadError(
        err instanceof Error
          ? err.message
          : "Không thể tải file lên Google Drive."
      );
    } finally {
      setResUploading(false);
      setResUploadProgress("");
    }
  };

  const handleConnectDriveInModal = async (forcePrompt?: boolean) => {
    const cfg = loadGoogleDriveConfig();
    if (!cfg.clientId) {
      setResUploadError("Chưa nhập Google OAuth Client ID trong Cài đặt.");
      return;
    }
    setResUploadError(null);
    setGdriveConnecting(true);
    try {
      // Called directly in button onClick so browser preserves user gesture (no popup block)
      await requestGoogleDriveToken(cfg.clientId, { forcePrompt });
      setGdriveConnected(true);
      setGdriveConnecting(false);
      if (pendingDriveFile) {
        await runDriveUpload(pendingDriveFile);
      }
    } catch (err) {
      setGdriveConnected(hasActiveGoogleDriveToken());
      setGdriveConnecting(false);
      setResUploadError(
        err instanceof Error
          ? err.message
          : "Không thể kết nối Google Drive."
      );
    }
  };

  const handleUploadToGoogleDrive = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!hasActiveGoogleDriveToken()) {
      // Never trigger OAuth popup inside file input onChange (browsers block popups there)
      setPendingDriveFile(file);
      setGdriveConnected(false);
      setResUploadError(null);
      setResTitle((prev) => (prev.trim() ? prev : file.name));
      return;
    }
    await runDriveUpload(file);
  };

  const openEditResource = (res: Resource) => {
    setEditingRes(res);
    setResMode(
      res.resourceType === "video"
        ? "video"
        : res.resourceType === "slide"
        ? "slide"
        : "book"
    );
    setResTitle(res.title);
    setResUrl(res.driveUrl);
    setResTopicId("");
    setResUploadError(null);
    setResUploadWarning(null);
    setResUploadPct(0);
    setPendingDriveFile(null);
    setResModalOpen(true);
  };

  const handleSaveResource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resTitle.trim() || !resUrl.trim()) return;
    const nextResourceType =
      resMode === "video" ? "video" : resMode === "slide" ? "slide" : "book";
    const nextSourceLabel =
      resMode === "video"
        ? "Record YouTube"
        : resMode === "slide"
        ? "Slide bài giảng"
        : "Sách / Giáo trình";
    if (editingRes) {
      updateResource({
        ...editingRes,
        title: resTitle.trim(),
        driveUrl: resUrl.trim(),
        resourceType: editingRes.resourceType === "book" ? "book" : nextResourceType,
        sourceLabel:
          editingRes.resourceType === "book"
            ? editingRes.sourceLabel
            : nextSourceLabel,
      });
    } else {
      addResource({
        title: resTitle.trim(),
        driveUrl: resUrl.trim(),
        subjectId: activeSubject?.id || null,
        resourceType: nextResourceType,
        sourceLabel: nextSourceLabel,
        track: activeTrack as ResourceTrack,
        referenceTier: "primary",
        topicLinks:
          (resMode === "slide" || resMode === "video") && resTopicId
            ? [{ topicId: resTopicId, pageHint: "" }]
            : [],
      });
    }
    setResModalOpen(false);
  };

  const handleImportTxtFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      setImportText(txt);
    } catch {
      // ignore
    }
    e.target.value = "";
  };

  const handleConfirmImportTopics = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importSecId || !importText.trim()) return;
    importTopicsToSection(importSecId, importText);
    setImportOpen(false);
    setImportText("");
  };

  const handleSaveSection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!secNameInput.trim() || !activeSubject) return;
    if (editingSecId) {
      updateSection(editingSecId, secNameInput.trim());
    } else {
      addSection(activeSubject.id, secNameInput.trim());
    }
    setSecModalOpen(false);
  };

  const renderTopicRow = (
    topic: Topic,
    opts?: { sectionBadge?: string; deadlineGroupDate?: string | null }
  ) => {
    const prog = getProgress(activeMember.id, topic.id);
    const note = getStudyNote(topic.id, activeTrack);
    const filledSections =
      note?.sections.filter(
        (s) => s.contentHtml && s.contentHtml.trim().length > 15
      ).length || 0;
    const totalSections = note?.sections.length || 0;
    const slides = topicSlidesMap.get(topic.id) || [];
    const noteDeadline = getStudyNoteDeadline(topic.id);
    const noteAssigneeId = note?.assigneeId || "";
    const noteAssignee = noteAssigneeId ? memberMap.get(noteAssigneeId) : undefined;
    const isTopicGroupMode = sortMode !== "deadline";
    const isDragOver =
      isTopicGroupMode && dragOverTopicId === topic.id && draggedTopicId !== topic.id;
    const assigneeInitial = noteAssignee
      ? (noteAssignee.shortName.trim().slice(0, 1) || "?").toUpperCase()
      : "";

    return (
      <div
        key={topic.id}
        draggable
        onDragStart={(e) => {
          setDraggedTopicId(topic.id);
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", topic.id);
        }}
        onDragOver={(e) => {
          if (!draggedTopicId || draggedTopicId === topic.id) return;
          if (isTopicGroupMode) {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            if (dragOverTopicId !== topic.id) setDragOverTopicId(topic.id);
          }
        }}
        onDragLeave={() => {
          if (dragOverTopicId === topic.id) setDragOverTopicId(null);
        }}
        onDrop={(e) => {
          if (!draggedTopicId) return;
          if (isTopicGroupMode) {
            e.preventDefault();
            const draggedObj = myTopics.find((t) => t.id === draggedTopicId);
            if (draggedObj && draggedObj.sectionId !== topic.sectionId) {
              updateTopic(draggedTopicId, { sectionId: topic.sectionId });
            }
            const next = moveItemInOrder(
              allSubjectTopicIdsInOrder,
              draggedTopicId,
              topic.id
            );
            persistCustomTopicOrder(next);
            setDraggedTopicId(null);
            setDragOverTopicId(null);
          }
        }}
        onDragEnd={() => {
          setDraggedTopicId(null);
          setDragOverTopicId(null);
          setDragOverDeadlineKey(null);
        }}
        className={cn(
          "group/row flex flex-col gap-1.5 px-3 py-2.5 transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40 sm:px-4",
          draggedTopicId === topic.id && "opacity-45",
          isDragOver && "border-t-2 border-t-sky-500 bg-sky-50/40 dark:bg-sky-950/30"
        )}
      >
        <div
          className={cn(
            "flex gap-2",
            mobileMode
              ? "flex-col"
              : "flex-col sm:flex-row sm:items-center sm:justify-between"
          )}
        >
          {/* Left: Drag + Status + Full readable Topic Title */}
          <div className="flex min-w-0 flex-1 items-start gap-2 sm:items-center">
            <span
              title={
                sortMode === "deadline"
                  ? "Kéo thả bài này vào mốc deadline khác (tự đồng bộ Lịch & Đề thi)"
                  : "Kéo thả để sắp xếp thứ tự bài học"
              }
              className="shrink-0 cursor-grab rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 active:cursor-grabbing dark:hover:bg-slate-700 dark:hover:text-slate-200"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </span>

            {/* Status Dropdown Selector */}
            <div className="shrink-0">
              <StatusSelect
                value={prog.status}
                onChange={(next) => updateTopicStatus(topic.id, next)}
                compact
              />
            </div>

            {/* Direct Link to Bài soạn chung (clicking title opens study note) */}
            <div className="min-w-0 flex-1">
              <Link
                href={topicHref(topic.id)}
                title={
                  filledSections > 0
                    ? `${topic.title} — Đã soạn ${filledSections}/${totalSections} mục (bấm để mở bài soạn)`
                    : `${topic.title} (bấm để mở bài soạn)`
                }
                className="flex items-center gap-1.5 text-[13px] font-semibold leading-snug text-slate-900 hover:text-surgical-600 dark:text-slate-100 dark:hover:text-sky-300"
              >
                <span className="line-clamp-2 sm:truncate">{topic.title}</span>
                {filledSections > 0 && (
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400"
                    title={`Đã soạn ${filledSections}/${totalSections} mục`}
                  />
                )}
              </Link>
              {opts?.sectionBadge && (
                <p className="mt-0.5 truncate text-[10px] text-slate-500 dark:text-slate-400">
                  {opts.sectionBadge}
                </p>
              )}
            </div>
          </div>

          {/* Right: Compact Icon-Only Controls (Người soạn màu, Deadline, Slide) */}
          <div className="flex shrink-0 items-center justify-end gap-1.5 pl-1 sm:pl-0">
            {/* Compact Colored Assignee Icon */}
            <div
              className={cn(
                "relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition",
                noteAssignee
                  ? "border-transparent text-white shadow-xs"
                  : "border-slate-200 bg-white text-slate-400 hover:border-slate-300 hover:text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              )}
              style={
                noteAssignee
                  ? { backgroundColor: noteAssignee.avatarColor }
                  : undefined
              }
              title={
                noteAssignee
                  ? `Người soạn: ${noteAssignee.shortName} (bấm để đổi)`
                  : "Chưa phân công người soạn (bấm để chọn)"
              }
            >
              {noteAssignee ? (
                <span className="text-[11px] font-extrabold leading-none">
                  {assigneeInitial}
                </span>
              ) : (
                <UserCheck className="h-3.5 w-3.5" />
              )}
              <select
                aria-label="Phân công người soạn"
                value={noteAssigneeId}
                onChange={(e) =>
                  setStudyNoteAssignee(topic.id, e.target.value || null)
                }
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              >
                <option value="">Chưa phân công</option>
                {trackMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.shortName}
                  </option>
                ))}
              </select>
            </div>

            {/* Compact Deadline Icon + Short Date */}
            <div
              className={cn(
                "relative inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition",
                noteDeadline
                  ? daysBetween(getTodayISO(), noteDeadline) < 0
                    ? "border-slate-200 bg-slate-100/70 text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400"
                    : "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                  : "border-slate-200 bg-white text-slate-400 hover:border-slate-300 hover:text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              )}
              title={
                noteDeadline
                  ? `Deadline: ${formatDateVN(noteDeadline)} (bấm để đổi)`
                  : "Đặt deadline bài soạn (tự động đồng bộ sang Đề thi & Lịch)"
              }
            >
              <CalendarClock className="h-3.5 w-3.5 shrink-0" />
              {noteDeadline && (
                <span className="font-mono text-[10px]">
                  {formatShortDateVN(noteDeadline)}
                </span>
              )}
              <input
                type="date"
                aria-label="Đặt deadline bài soạn"
                value={noteDeadline || ""}
                onClick={(e) => {
                  try {
                    e.currentTarget.showPicker?.();
                  } catch {
                    // Fallback for browsers without showPicker
                  }
                }}
                onChange={(e) =>
                  setStudyNoteDeadline(topic.id, e.target.value || null)
                }
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0"
              />
            </div>
            {noteDeadline && (
              <button
                type="button"
                onClick={() => setStudyNoteDeadline(topic.id, null)}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                title="Xóa deadline"
              >
                <X className="h-3 w-3" />
              </button>
            )}

            {/* Compact Add Material (Rec YouTube / Slide) Icon Button */}
            <button
              type="button"
              onClick={() => openAddResource("slide", topic.id)}
              title={
                slides.length > 0
                  ? `Đã gắn ${slides.length} tài liệu (bấm để thêm tài liệu)`
                  : "Thêm tài liệu (Rec YouTube / Slide)"
              }
              className={cn(
                "inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition",
                slides.length > 0
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300"
                  : "border-slate-200 bg-white text-slate-400 hover:border-emerald-400/60 hover:text-emerald-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-emerald-300"
              )}
            >
              <Presentation className="h-3.5 w-3.5" />
              {slides.length > 0 && <span>{slides.length}</span>}
            </button>

            <div className="flex items-center gap-0.5 transition sm:opacity-0 sm:group-hover/row:opacity-100 sm:focus-within:opacity-100">
              <button
                type="button"
                onClick={() => openEditTopic(topic)}
                title="Sửa tên bài"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => deleteTopic(topic.id)}
                title="Xóa bài (Ctrl+Z để hoàn tác)"
                className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Attached Recs & Slides chips right under the row (Rec always before Slide) */}
        {slides.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pl-14">
            {slides.map((sl) => {
              const isRec = isRecResource(sl);
              return (
                <span
                  key={sl.id}
                  className={cn(
                    "inline-flex max-w-full items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium",
                    isRec
                      ? "border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                  )}
                >
                  {isRec ? (
                    <PlayCircle className="h-3 w-3 shrink-0" />
                  ) : (
                    <Presentation className="h-3 w-3 shrink-0" />
                  )}
                  <button
                    type="button"
                    onClick={() => setPreviewResource(sl)}
                    className="max-w-[200px] truncate hover:underline"
                    title={`Xem trực tiếp: ${sl.title}`}
                  >
                    {sl.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditResource(sl)}
                    title="Sửa tên / link"
                    className={cn(
                      "transition",
                      isRec
                        ? "text-rose-500/80 hover:text-rose-900 dark:text-rose-300 dark:hover:text-white"
                        : "text-emerald-600/80 hover:text-emerald-900 dark:text-emerald-300 dark:hover:text-white"
                    )}
                  >
                    <Edit3 className="h-2.5 w-2.5" />
                  </button>
                  {!isPrivateMaterialUrl(sl.driveUrl) && (
                    <a
                      href={sl.driveUrl}
                      target="_blank"
                      rel="noreferrer"
                      title="Mở link gốc"
                      className={cn(
                        "transition",
                        isRec
                          ? "text-rose-500/80 hover:text-rose-900 dark:text-rose-300 dark:hover:text-white"
                          : "text-emerald-600/80 hover:text-emerald-900 dark:text-emerald-300 dark:hover:text-white"
                      )}
                    >
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => unlinkResourceFromTopic(topic.id, sl.id)}
                    title="Gỡ tài liệu"
                    className="text-slate-400 hover:text-rose-500"
                  >
                    <Unlink className="h-2.5 w-2.5" />
                  </button>
                </span>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const subjectTopicOptions = useMemo(() => {
    const secIds = new Set(subjectSections.map((s) => s.id));
    return myTopics
      .filter((t) => secIds.has(t.sectionId))
      .map((t) => ({
        value: t.id,
        label: t.title,
        sublabel: subjectSections.find((s) => s.id === t.sectionId)?.name,
      }));
  }, [myTopics, subjectSections]);

  const { totalTopicsInSub, doneTopicsInSub, subjectProgressPct } = useMemo(() => {
    const secIds = new Set(subjectSections.map((s) => s.id));
    const list = myTopics.filter((t) => secIds.has(t.sectionId));
    const done = list.filter((t) => {
      const st = getProgress(activeMember.id, t.id).status;
      return st === "round_1" || st === "round_2" || st === "mastered";
    }).length;
    const pct = list.length > 0 ? Math.round((done / list.length) * 100) : 0;
    return {
      totalTopicsInSub: list.length,
      doneTopicsInSub: done,
      subjectProgressPct: pct,
    };
  }, [myTopics, subjectSections, getProgress, activeMember.id]);

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white">
            <FolderOpen className="h-5 w-5 text-surgical-600 dark:text-sky-400" />
            Tài liệu · {TRACK_META[activeTrack].shortLabel}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Bấm trực tiếp vào tên bài để mở Bài soạn chung · Thêm tài liệu (Rec YouTube / Slide) theo bài · Sách giáo trình riêng cột phải.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setImportSecId(subjectSections[0]?.id || "");
              setImportText("");
              setImportOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FileUp className="h-3.5 w-3.5" />
            Import .md
          </button>
          <button
            type="button"
            onClick={() => openAddTopic()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-surgical-700 dark:bg-sky-600 dark:hover:bg-sky-500"
          >
            <Plus className="h-4 w-4" />
            Thêm bài
          </button>
        </div>
      </div>

      {/* Subject Tabs + Quick Search */}
      <div className="glass-card space-y-3 p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {mySubjects.map((sub) => {
            const active = activeSubject?.id === sub.id;
            const dot = SUBJECT_COLOR_HEX[sub.id] || "#0284c7";
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => setSelectedSubjectId(sub.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition",
                  active
                    ? "border-surgical-600 bg-surgical-600 text-white shadow-xs dark:border-sky-500 dark:bg-sky-600 dark:text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                )}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: active ? "#ffffff" : dot }}
                />
                {sub.name}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Tìm nhanh bài học, slide hoặc sách trong môn ${activeSubject?.name || ""}...`}
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="inline-flex items-center rounded-xl bg-slate-100 p-0.5 text-xs dark:bg-slate-800">
            {(
              [
                { id: "all", label: `Tất cả (${totalTopicsInSub})` },
                { id: "notes", label: "Bài soạn" },
                { id: "slides", label: "Tài liệu" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTopicFilter(tab.id)}
                className={cn(
                  "rounded-lg px-3 py-1.5 font-semibold transition",
                  topicFilter === tab.id
                    ? "bg-white text-slate-900 shadow-xs dark:bg-sky-600 dark:text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2-COLUMN LAYOUT: Col 1 = Bài học (Bài soạn + Slide) | Col 2 = Sách của môn thi */}
      <div
        className={cn(
          "grid grid-cols-1 gap-5",
          !mobileMode && "lg:grid-cols-12 lg:items-start"
        )}
      >
        {/* COLUMN 1: Danh sách bài học theo Đề cương (Bài soạn & Slide) */}
        <section
          className={cn(
            "glass-card overflow-hidden",
            !mobileMode && "lg:col-span-8"
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2.5">
              <NotebookPen className="h-4 w-4 text-surgical-600 dark:text-sky-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {activeSubject?.name} — Bài soạn &amp; Tài liệu
              </h2>
              {totalTopicsInSub > 0 && (
                <div className="flex items-center gap-2 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      className="h-full rounded-full bg-surgical-600 transition-all dark:bg-sky-400"
                      style={{ width: `${subjectProgressPct}%` }}
                    />
                  </div>
                  <span>
                    {doneTopicsInSub}/{totalTopicsInSub} ({subjectProgressPct}%)
                  </span>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 text-[11px] dark:bg-slate-800"
                title="Chọn kiểu sắp xếp danh sách bài học"
              >
                {(
                  [
                    { id: "topic_group", label: "Theo chủ đề", icon: Layers },
                    { id: "deadline", label: "Theo deadline", icon: CalendarClock },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSortMode(opt.id)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold transition",
                        sortMode === opt.id
                          ? "bg-white text-slate-900 shadow-xs dark:bg-sky-600 dark:text-white"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                      )}
                    >
                      <Icon className="h-3 w-3" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setEditingSecId(null);
                  setSecNameInput("");
                  setSecModalOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                + Chương
              </button>
            </div>
          </div>

          {sortMode === "deadline" && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/70 bg-amber-50/70 px-4 py-2 text-[11px] text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/25 dark:text-amber-200">
              <span>
                Kéo thả bài vào bất kỳ mốc deadline nào để đổi ngày nhanh — tự động đồng bộ sang <strong>Đề thi</strong>, <strong>Lịch</strong> và <strong>Lộ trình</strong>.
              </span>
              <button
                type="button"
                onClick={() => openBatchDeadlineModal()}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs hover:bg-amber-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm mốc deadline &amp; chọn bài
              </button>
            </div>
          )}

          <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
            {sortMode === "deadline" ? (
              deadlineGroupedTopics.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Không có bài học nào khớp bộ lọc.
                </p>
              ) : (
                deadlineGroupedTopics.map((group) => {
                  const groupKey = group.dateISO || "undated";
                  const diff = group.dateISO
                    ? daysBetween(getTodayISO(), group.dateISO)
                    : null;
                  const isPastReview = Boolean(group.isPastReview || (diff !== null && diff < 0));
                  const isToday = diff === 0;
                  const isDropTarget = dragOverDeadlineKey === groupKey && Boolean(draggedTopicId);
                  return (
                    <div
                      key={groupKey}
                      onDragOver={(e) => {
                        if (!draggedTopicId) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        if (dragOverDeadlineKey !== groupKey) {
                          setDragOverDeadlineKey(groupKey);
                        }
                      }}
                      onDragLeave={(e) => {
                        if (
                          !e.currentTarget.contains(e.relatedTarget as Node | null) &&
                          dragOverDeadlineKey === groupKey
                        ) {
                          setDragOverDeadlineKey(null);
                        }
                      }}
                      onDrop={(e) => {
                        if (!draggedTopicId) return;
                        e.preventDefault();
                        const currentDl = getStudyNoteDeadline(draggedTopicId) || null;
                        const targetDl = group.dateISO || null;
                        if (currentDl !== targetDl) {
                          setStudyNoteDeadline(draggedTopicId, targetDl);
                        }
                        setDraggedTopicId(null);
                        setDragOverDeadlineKey(null);
                      }}
                      className={cn(
                        "transition-colors",
                        isDropTarget &&
                          "ring-2 ring-inset ring-amber-400 bg-amber-50/40 dark:bg-amber-950/30"
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 px-4 py-2 dark:bg-slate-900/70">
                        <div className="flex flex-wrap items-center gap-2">
                          <CalendarClock
                            className={cn(
                              "h-3.5 w-3.5 shrink-0",
                              !group.dateISO || isPastReview
                                ? "text-slate-400"
                                : "text-amber-500"
                            )}
                          />
                          <span
                            className={cn(
                              "text-xs font-bold",
                              isPastReview
                                ? "text-slate-500 dark:text-slate-400"
                                : "text-slate-800 dark:text-slate-100"
                            )}
                          >
                            {group.dateISO
                              ? `Deadline: ${formatDateVN(group.dateISO)}`
                              : "Chưa đặt deadline"}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            ({group.items.length} bài)
                          </span>
                          {isDropTarget && (
                            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">
                              Thả vào đây để đổi deadline
                            </span>
                          )}
                          {group.dateISO && (
                            <span
                              className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700 dark:bg-teal-950/60 dark:text-teal-300"
                              title="Deadline có đề tự động trước 3 ngày so với deadline bài soạn & họp sửa đề"
                            >
                              Có đề: {formatDateVN(addDaysISO(group.dateISO, -3))}
                            </span>
                          )}
                          {diff !== null && !isPastReview && (
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[10px] font-bold",
                                isToday
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                                  : "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                              )}
                            >
                              {isToday ? "Hôm nay" : `Còn ${diff} ngày`}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              openBatchDeadlineModal(group.dateISO || undefined)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-amber-400 hover:text-amber-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-amber-500"
                          >
                            {group.dateISO ? (
                              <Edit3 className="h-3 w-3" />
                            ) : (
                              <Plus className="h-3 w-3" />
                            )}
                            {group.dateISO ? "Chỉnh sửa" : "Chia deadline"}
                          </button>
                        </div>
                      </div>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {group.items.map((item) =>
                          renderTopicRow(item.topic, {
                            sectionBadge: item.sectionName,
                            deadlineGroupDate: group.dateISO,
                          })
                        )}
                      </div>
                    </div>
                  );
                })
              )
            ) : filteredSectionsWithTopics.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Chưa có chương mục nào cho môn này.
              </p>
            ) : (
              filteredSectionsWithTopics.map(({ sec, topics }) => {
                const collapsed = !!collapsedSections[sec.id];
                return (
                  <div key={sec.id}>
                    {/* Chapter Header */}
                    <div className="flex items-center justify-between gap-2 bg-slate-50/80 px-4 py-2 dark:bg-slate-900/70">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedSections((prev) => ({
                            ...prev,
                            [sec.id]: !prev[sec.id],
                          }))
                        }
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                      >
                        {collapsed ? (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        )}
                        <span className="truncate text-xs font-bold text-slate-800 dark:text-slate-200">
                          {sec.name}
                        </span>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          ({topics.length})
                        </span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openAddTopic(sec.id)}
                          title="Thêm bài vào chương này"
                          className="rounded-md p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSecId(sec.id);
                            setSecNameInput(sec.name);
                            setSecModalOpen(true);
                          }}
                          title="Đổi tên chương"
                          className="rounded-md p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <Edit3 className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSection(sec.id)}
                          title="Xóa chương (Ctrl+Z để hoàn tác)"
                          className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {/* Topic Rows */}
                    {!collapsed && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {topics.length === 0 ? (
                          <p className="px-4 py-3 text-[11px] italic text-slate-400">
                            Không có bài nào khớp bộ lọc.
                          </p>
                        ) : (
                          topics.map((topic) => renderTopicRow(topic))
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* COLUMN 2: Sách & Giáo trình riêng cho môn thi đang chọn */}
        <section
          className={cn(
            "glass-card overflow-visible",
            !mobileMode && "lg:col-span-4"
          )}
        >
          <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Sách · {activeSubject?.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => openAddResource("book")}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm sách
            </button>
          </div>

          <div className="divide-y divide-slate-200/70 p-3 dark:divide-slate-800">
            {subjectBooks.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Chưa có sách/giáo trình nào cho môn này. Bấm &ldquo;Thêm sách&rdquo; để lưu link Drive.
              </p>
            ) : (
              <div className="space-y-2">
                {subjectBooks.map((book, idx) => {
                  const isBookDragOver =
                    dragOverBookId === book.id && draggedBookId !== book.id;
                  return (
                  <div
                    key={book.id}
                    draggable
                    onDragStart={(e) => {
                      setDraggedBookId(book.id);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", book.id);
                    }}
                    onDragOver={(e) => {
                      if (!draggedBookId || draggedBookId === book.id) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (dragOverBookId !== book.id) setDragOverBookId(book.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverBookId === book.id) setDragOverBookId(null);
                    }}
                    onDrop={(e) => {
                      if (!draggedBookId) return;
                      e.preventDefault();
                      const next = moveItemInOrder(
                        allSubjectBookIdsInOrder,
                        draggedBookId,
                        book.id
                      );
                      persistCustomBookOrder(next);
                      setDraggedBookId(null);
                      setDragOverBookId(null);
                    }}
                    onDragEnd={() => {
                      setDraggedBookId(null);
                      setDragOverBookId(null);
                    }}
                    title={book.title}
                    className={cn(
                      "group relative flex items-start justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 transition hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-indigo-500/50",
                      draggedBookId === book.id && "opacity-45",
                      isBookDragOver && "border-t-2 border-t-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30"
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2">
                      <div className="flex shrink-0 flex-col items-center gap-0.5 pt-0.5">
                        <span
                          title="Kéo thả để đổi thứ tự sách"
                          className="cursor-grab rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 active:cursor-grabbing dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <GripVertical className="h-3.5 w-3.5" />
                        </span>
                        <div className="flex items-center gap-0.5 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              persistCustomBookOrder(
                                shiftItemInOrder(allSubjectBookIdsInOrder, book.id, -1)
                              )
                            }
                            title="Đưa sách lên"
                            className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-25 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            <ArrowUp className="h-2.5 w-2.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx >= subjectBooks.length - 1}
                            onClick={() =>
                              persistCustomBookOrder(
                                shiftItemInOrder(allSubjectBookIdsInOrder, book.id, 1)
                              )
                            }
                            title="Đưa sách xuống"
                            className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-25 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            <ArrowDown className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          title={book.title}
                          className="line-clamp-2 text-xs font-semibold leading-snug text-slate-900 dark:text-slate-100"
                        >
                          {isPrivateMaterialUrl(book.driveUrl) && (
                            <Lock className="mr-1 inline h-3 w-3 text-emerald-500" />
                          )}
                          {book.title}
                        </p>
                        {book.sourceLabel && (
                          <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {book.sourceLabel}
                          </p>
                        )}
                        {/* Hover floating full-title tooltip */}
                        <div className="pointer-events-none invisible absolute left-2 right-2 -top-2 z-30 -translate-y-full rounded-lg border border-slate-700 bg-slate-900/95 px-2.5 py-1.5 text-[11px] font-medium text-white shadow-xl opacity-0 transition group-hover:visible group-hover:opacity-100">
                          {book.title}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setPreviewResource(book)}
                        title="Xem trực tiếp trên web"
                        className="rounded-lg bg-sky-500/15 p-1.5 text-sky-700 hover:bg-sky-500/25 dark:text-sky-300"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      {!isPrivateMaterialUrl(book.driveUrl) && (
                        <a
                          href={book.driveUrl}
                          target="_blank"
                          rel="noreferrer"
                          title="Mở link Google Drive"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditResource(book)}
                        title="Sửa"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteResource(book.id)}
                        title="Xóa (Ctrl+Z để hoàn tác)"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* MODAL 1: Add / Edit Topic */}
      {topicModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingTopic ? "Chỉnh sửa bài học" : "Thêm bài học mới"}
              </h3>
              <button
                type="button"
                onClick={() => setTopicModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveTopic} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Chương / Phân môn
                </label>
                <SearchableSelect
                  value={tSectionId}
                  onChange={setTSectionId}
                  options={subjectSections.map((s) => ({ value: s.id, label: s.name }))}
                  placeholder="Chọn chương..."
                  searchPlaceholder="Gõ tên chương..."
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Tên bài học *
                </label>
                <input
                  required
                  autoFocus
                  value={tTitle}
                  onChange={(e) => setTTitle(e.target.value)}
                  placeholder="VD: Tắc ruột cơ học"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTopicModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-surgical-600 px-4 py-2 text-xs font-semibold text-white dark:bg-sky-600"
                >
                  Lưu bài học
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Add / Edit Book or Slide (3 fields max!) */}
      {resModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingRes
                  ? editingRes.resourceType === "book"
                    ? "Chỉnh sửa sách / giáo trình"
                    : "Chỉnh sửa tài liệu"
                  : resMode === "book"
                  ? `Thêm sách · ${activeSubject?.name || ""}`
                  : "Thêm tài liệu cho bài học"}
              </h3>
              <button
                type="button"
                onClick={() => setResModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveResource} className="space-y-3">
              {resMode !== "book" && (
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 text-xs dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setResMode("video");
                      setResSourceMode("drive");
                      setResUploadError(null);
                    }}
                    className={cn(
                      "inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold transition",
                      resMode === "video"
                        ? "bg-white text-rose-700 shadow-xs dark:bg-rose-600 dark:text-white"
                        : "text-slate-600 dark:text-slate-300"
                    )}
                  >
                    <PlayCircle className="h-3.5 w-3.5" />
                    Record YouTube
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResMode("slide");
                      setResUploadError(null);
                    }}
                    className={cn(
                      "inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold transition",
                      resMode === "slide"
                        ? "bg-white text-emerald-700 shadow-xs dark:bg-emerald-600 dark:text-white"
                        : "text-slate-600 dark:text-slate-300"
                    )}
                  >
                    <Presentation className="h-3.5 w-3.5" />
                    Slide (Drive)
                  </button>
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {resMode === "video"
                    ? "Tên Record *"
                    : resMode === "slide"
                    ? "Tên Slide *"
                    : "Tên Sách / Giáo trình *"}
                </label>
                <input
                  required
                  autoFocus
                  value={resTitle}
                  onChange={(e) => setResTitle(e.target.value)}
                  placeholder={
                    resMode === "video"
                      ? "VD: Rec (hoặc Rec Y6 - Thầy/Cô ...)"
                      : resMode === "slide"
                      ? "VD: Slide Áp xe gan (BM Ngoại PNT)"
                      : "VD: Bệnh học Ngoại Tiêu Hóa PNT 2025.pdf"
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              {!editingRes && resMode !== "video" && (
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-[11px] dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setResSourceMode("gdrive_upload");
                      setResUploadError(null);
                    }}
                    className={cn(
                      "inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold transition",
                      resSourceMode === "gdrive_upload"
                        ? "bg-white text-slate-900 shadow-xs dark:bg-sky-600 dark:text-white"
                        : "text-slate-600 dark:text-slate-300"
                    )}
                  >
                    <Cloud className="h-3.5 w-3.5" />
                    Tải lên Drive
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResSourceMode("drive");
                      setResUploadError(null);
                    }}
                    className={cn(
                      "rounded-lg py-1.5 font-semibold transition",
                      resSourceMode === "drive"
                        ? "bg-white text-slate-900 shadow-xs dark:bg-sky-600 dark:text-white"
                        : "text-slate-600 dark:text-slate-300"
                    )}
                  >
                    Dán link Drive
                  </button>
                </div>
              )}

              {resSourceMode === "gdrive_upload" && !editingRes && resMode !== "video" ? (
                <div className="space-y-2.5">
                  {!isGoogleDriveConfigured() ? (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                      <p className="font-semibold">
                        Chưa liên kết Google Drive trên trình duyệt này.
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed">
                        Chỉ cần dán Google OAuth Client ID 1 lần trong trang Cài đặt, từ sau tải sách/giáo trình sẽ tự lưu lên Drive và tự tạo link.
                      </p>
                      <Link
                        href="/settings"
                        onClick={() => setResModalOpen(false)}
                        className="mt-2 inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                      >
                        Mở Cài đặt → Liên kết Google Drive
                      </Link>
                    </div>
                  ) : !gdriveConnected && !resUploading ? (
                    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-sky-500/40 bg-sky-500/5 p-4 text-center">
                      <ShieldCheck className="h-5 w-5 text-sky-500" />
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {pendingDriveFile
                          ? `Đã chọn: ${pendingDriveFile.name}`
                          : "Xác thực Google Drive trước khi chọn file"}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {pendingDriveFile
                          ? "Bấm nút bên dưới để đăng nhập Google Drive và tải file này lên ngay."
                          : "Bấm nút bên dưới 1 lần (lưu phiên ~1 tiếng), sau đó chọn file sẽ tự động tải lên không cần đăng nhập lại."}
                      </p>
                      <button
                        type="button"
                        disabled={gdriveConnecting}
                        onClick={() => handleConnectDriveInModal(false)}
                        className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-sky-500 disabled:opacity-60"
                      >
                        {gdriveConnecting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Cloud className="h-3.5 w-3.5" />
                        )}
                        {gdriveConnecting
                          ? "Đang mở cửa sổ Google..."
                          : pendingDriveFile
                          ? "Kết nối Drive & Tải file này lên"
                          : "Kết nối Google Drive ngay"}
                      </button>
                    </div>
                  ) : (
                    <>
                      <input
                        ref={resGdriveFileRef}
                        type="file"
                        accept=".pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp"
                        onChange={handleUploadToGoogleDrive}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={resUploading}
                        onClick={() => resGdriveFileRef.current?.click()}
                        className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-sky-500/40 bg-sky-500/5 p-4 text-center transition hover:bg-sky-500/10 disabled:opacity-80"
                      >
                        {resUploading ? (
                          <Loader2 className="h-5 w-5 animate-spin text-sky-500" />
                        ) : (
                          <Cloud className="h-5 w-5 text-sky-500" />
                        )}
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {resUploading
                            ? resUploadProgress || "Đang tải lên Google Drive..."
                            : resUrl && !isPrivateMaterialUrl(resUrl)
                            ? "Đã tải lên Google Drive ✓ (bấm để chọn file khác)"
                            : "Chọn file Sách / Giáo trình từ máy để lưu thẳng lên Google Drive"}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Đã kết nối Google Drive · Hỗ trợ PDF nặng, tự tạo link chia sẻ ngay bên dưới.
                        </span>
                      </button>

                      {!resUploading && (
                        <div className="flex items-center justify-end">
                          <button
                            type="button"
                            disabled={gdriveConnecting}
                            onClick={() => handleConnectDriveInModal(true)}
                            className="text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                          >
                            {gdriveConnecting ? "Đang mở cửa sổ..." : "Đổi tài khoản Google"}
                          </button>
                        </div>
                      )}

                      {resUploading && (
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                          <div
                            className="h-full rounded-full bg-sky-500 transition-all duration-150"
                            style={{ width: `${resUploadPct}%` }}
                          />
                        </div>
                      )}
                    </>
                  )}

                  {resUrl && !isPrivateMaterialUrl(resUrl) && (
                    <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-2.5 text-xs">
                      <p className="font-semibold text-emerald-800 dark:text-emerald-200">
                        Link Google Drive đã tạo tự động:
                      </p>
                      <div className="mt-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          readOnly
                          value={resUrl}
                          className="min-w-0 flex-1 rounded-lg border border-emerald-400/30 bg-white px-2 py-1 font-mono text-[11px] text-slate-800 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(resUrl);
                              setResCopiedUrl(true);
                              setTimeout(() => setResCopiedUrl(false), 1600);
                            } catch {
                              // ignore
                            }
                          }}
                          title="Copy link Drive"
                          className="shrink-0 rounded-lg border border-emerald-400/40 bg-white p-1.5 text-emerald-700 hover:bg-emerald-50 dark:bg-slate-800 dark:text-emerald-300"
                        >
                          {resCopiedUrl ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <a
                          href={resUrl}
                          target="_blank"
                          rel="noreferrer"
                          title="Mở thử trên Google Drive"
                          className="shrink-0 rounded-lg border border-emerald-400/40 bg-white p-1.5 text-emerald-700 hover:bg-emerald-50 dark:bg-slate-800 dark:text-emerald-300"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>
                  )}

                  {resUploadWarning && (
                    <p className="text-[11px] font-medium text-amber-600 dark:text-amber-300">
                      {resUploadWarning}
                    </p>
                  )}
                  {resUploadError && (
                    <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                      {resUploadError}
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {resMode === "video"
                      ? "Link Record YouTube / Drive *"
                      : "Link Google Drive / URL *"}
                  </label>
                  <input
                    required
                    type="text"
                    value={resUrl}
                    onChange={(e) => {
                      const val = e.target.value;
                      setResUrl(val);
                      if (
                        resMode === "video" &&
                        !resTitle.trim() &&
                        /youtube\.com|youtu\.be/i.test(val)
                      ) {
                        setResTitle("Rec");
                      }
                    }}
                    placeholder={
                      resMode === "video"
                        ? "https://www.youtube.com/watch?v=... hoặc https://youtu.be/..."
                        : "https://drive.google.com/file/d/..."
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {resMode === "video"
                      ? "Hỗ trợ xem video YouTube (hoặc video Drive) trực tiếp ngay trên web."
                      : "Hỗ trợ xem trực tiếp Slide / PDF / Google Slides / thư mục Drive ngay trên web."}
                  </p>
                </div>
              )}
              {(resMode === "slide" || resMode === "video") && !editingRes && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Gắn vào bài học
                  </label>
                  <SearchableSelect
                    value={resTopicId}
                    onChange={setResTopicId}
                    options={subjectTopicOptions}
                    placeholder="Tìm & chọn bài học..."
                    searchPlaceholder="Gõ tên bài học..."
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={resUploading || !resUrl.trim()}
                  className="rounded-xl bg-surgical-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-45 dark:bg-sky-600"
                >
                  Lưu ngay
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Unified .txt Import + Skill AI Download */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Import nhanh danh sách bài (.md)
              </h3>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmImportTopics} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Nạp vào chương
                </label>
                <SearchableSelect
                  value={importSecId}
                  onChange={setImportSecId}
                  options={subjectSections.map((s) => ({ value: s.id, label: s.name }))}
                  placeholder="Chọn chương..."
                  searchPlaceholder="Gõ tên chương..."
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/60">
                <input
                  ref={importFileRef}
                  type="file"
                  accept=".md,.txt"
                  onChange={handleImportTxtFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => importFileRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg bg-surgical-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-surgical-700 dark:bg-sky-600"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  Chọn file .md
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile("mau-de-cuong-nu-troi.md", SYLLABUS_TOPICS_TXT_TEMPLATE)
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
                  Tải Skill soạn bài AI (.md)
                </button>
              </div>

              <textarea
                rows={6}
                required
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={`Mỗi dòng 1 bài (Tên bài | high/medium/low | Ghi chú):\nÁp xe gan | high | BV Bình Dân\nViêm túi mật do sỏi | high | TG18`}
                className="w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Import ngay
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: Batch Weekly Deadline Modal */}
      {deadlineModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <CalendarClock className="h-4 w-4 text-amber-500" />
                Chia deadline theo tuần · {activeSubject?.name}
              </h3>
              <button
                type="button"
                onClick={() => setDeadlineModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-3 text-[11px] text-slate-500 dark:text-slate-400">
              Chọn ngày deadline, tick các bài cần hoàn thành và phân công mặc định cho cả <strong>Bài soạn</strong> & <strong>Đề thi</strong> (sau đó vẫn có thể đổi riêng từng bên cho 2 người khác nhau).
            </p>
            <form onSubmit={handleSaveBatchDeadline} className="flex min-h-0 flex-1 flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Ngày deadline:
                </label>
                <input
                  type="date"
                  required
                  value={deadlineBatchDate}
                  onChange={(e) => setDeadlineBatchDate(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                {[
                  { label: "+1 tuần", days: 7 },
                  { label: "+2 tuần", days: 14 },
                  { label: "+3 tuần", days: 21 },
                ].map((preset) => (
                  <button
                    key={preset.days}
                    type="button"
                    onClick={() =>
                      setDeadlineBatchDate(addDaysISO(getTodayISO(), preset.days))
                    }
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-amber-400 hover:text-amber-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={deadlineModalQuery}
                    onChange={(e) => setDeadlineModalQuery(e.target.value)}
                    placeholder="Tìm nhanh bài học..."
                    className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={bulkAssigneeId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBulkAssigneeId(val);
                      if (deadlineSelectedIds.size > 0) {
                        setDeadlineAssigneeMap((prev) => {
                          const next = { ...prev };
                          deadlineSelectedIds.forEach((tid) => {
                            next[tid] = val;
                          });
                          return next;
                        });
                      }
                    }}
                    disabled={deadlineSelectedIds.size === 0}
                    title="Phân công nhanh 1 người soạn cho tất cả các bài đã tick"
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 outline-none disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="">Phân công nhanh ({deadlineSelectedIds.size} bài)...</option>
                    {trackMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        Giao cho: {m.shortName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const secIds = new Set(subjectSections.map((s) => s.id));
                      const next = new Set<string>();
                      myTopics
                        .filter(
                          (t) =>
                            secIds.has(t.sectionId) && !getStudyNoteDeadline(t.id)
                        )
                        .forEach((t) => next.add(t.id));
                      setDeadlineSelectedIds(next);
                    }}
                    className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Chọn bài chưa có deadline
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeadlineSelectedIds(new Set())}
                    className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    Bỏ chọn
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
                {subjectSections.map((sec) => {
                  const normModalQ = normalizeVN(deadlineModalQuery.trim());
                  const secTopics = myTopics.filter(
                    (t) =>
                      t.sectionId === sec.id &&
                      (!normModalQ ||
                        normalizeVN(t.title).includes(normModalQ) ||
                        normalizeVN(sec.name).includes(normModalQ))
                  );
                  if (secTopics.length === 0) return null;
                  return (
                    <div key={sec.id} className="space-y-1">
                      <p className="px-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {sec.name}
                      </p>
                      {secTopics.map((t) => {
                        const checked = deadlineSelectedIds.has(t.id);
                        const existingDl = getStudyNoteDeadline(t.id);
                        const rowAssigneeId = deadlineAssigneeMap[t.id] ?? "";
                        const rowAssignee = rowAssigneeId
                          ? memberMap.get(rowAssigneeId)
                          : undefined;
                        return (
                          <div
                            key={t.id}
                            className={cn(
                              "flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition",
                              checked
                                ? "border-amber-500/60 bg-amber-50 text-amber-950 dark:border-amber-500/50 dark:bg-amber-950/40 dark:text-amber-100"
                                : "border-slate-200/70 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:bg-slate-800"
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setDeadlineSelectedIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(t.id)) next.delete(t.id);
                                  else next.add(t.id);
                                  return next;
                                });
                              }}
                              className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            >
                              <span
                                className={cn(
                                  "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                                  checked
                                    ? "border-amber-500 bg-amber-500 text-white"
                                    : "border-slate-300 dark:border-slate-600"
                                )}
                              >
                                {checked && <Check className="h-3 w-3" />}
                              </span>
                              <span className="truncate font-medium">
                                {t.title}
                              </span>
                              {existingDl && (
                                <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                  {formatDateVN(existingDl)}
                                </span>
                              )}
                            </button>

                            <div className="flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white/80 px-1.5 py-0.5 dark:border-slate-700 dark:bg-slate-800/80">
                              {rowAssignee ? (
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: rowAssignee.avatarColor }}
                                />
                              ) : (
                                <UserCheck className="h-3 w-3 shrink-0 text-slate-400" />
                              )}
                              <select
                                value={rowAssigneeId}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setDeadlineAssigneeMap((prev) => ({
                                    ...prev,
                                    [t.id]: val,
                                  }));
                                }}
                                title="Chọn người soạn bài này"
                                className="max-w-[100px] bg-transparent text-[11px] font-semibold text-slate-700 outline-none dark:text-slate-200"
                              >
                                <option
                                  value=""
                                  className="bg-white text-slate-800 dark:bg-slate-900 dark:text-slate-100"
                                >
                                  Chưa phân công
                                </option>
                                {trackMembers.map((m) => (
                                  <option
                                    key={m.id}
                                    value={m.id}
                                    className="bg-white text-slate-800 dark:bg-slate-900 dark:text-slate-100"
                                  >
                                    {m.shortName}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Đã chọn: <strong>{deadlineSelectedIds.size}</strong> bài
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setDeadlineModalOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={deadlineSelectedIds.size === 0 || !deadlineBatchDate}
                    className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-40"
                  >
                    Lưu deadline ({deadlineSelectedIds.size} bài)
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Add / Rename Section */}
      {secModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingSecId ? "Đổi tên chương" : "Thêm chương mới"}
              </h3>
              <button
                type="button"
                onClick={() => setSecModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSection} className="space-y-3">
              <input
                required
                autoFocus
                value={secNameInput}
                onChange={(e) => setSecNameInput(e.target.value)}
                placeholder="VD: Tiết niệu, Lồng ngực..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSecModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-surgical-600 px-3.5 py-1.5 text-xs font-semibold text-white dark:bg-sky-600"
                >
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SyllabusPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          Đang tải Tài liệu...
        </div>
      }
    >
      <UnifiedDocumentsContent />
    </Suspense>
  );
}

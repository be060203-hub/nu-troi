"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Lightbulb,
  NotebookPen,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { SearchableSelect } from "@/components/SearchableSelect";
import type { ProgressStatus, TopicPriority } from "@/types";
import {
  cn,
  formatDateVN,
  isProgressCompleted,
  normalizeSyllabusPrefs,
  PROGRESS_STATUS_META,
  SUBJECT_COLOR_HEX,
  SUBJECT_PRESETS,
  topicHref,
  TRACK_META,
} from "@/lib/utils";
import {
  PriorityBadge,
  ProgressPill,
  ResourceTypeBadge,
} from "@/components/StatusBadge";

const STATUS_OPTIONS: ProgressStatus[] = [
  "not_started",
  "in_progress",
  "round_1",
  "round_2",
  "mastered",
  "needs_review",
];

type PersonalFilter =
  | "all"
  | "not_started"
  | "in_progress"
  | "completed"
  | "needs_review";

function SyllabusContent() {
  const searchParams = useSearchParams();
  const paramSubject = searchParams.get("subject");

  const {
    state,
    activeMember,
    activeTrack,
    trackMembers,
    trackStudyNotes,
    mySubjects,
    mySections,
    myTopics,
    updateMySyllabusSubjects,
    resetMySyllabusCustomizations,
    getProgress,
    updateTopicStatus,
    markTopicReviewed,
    updatePersonalNote,
    addTopic,
    updateTopic,
    deleteTopic,
    importTopicsToSection,
    addSection,
    updateSection,
    deleteSection,
    setPreviewResource,
  } = useStore();

  const syllabusPrefs = useMemo(
    () => normalizeSyllabusPrefs(activeMember.syllabusPrefs),
    [activeMember.syllabusPrefs]
  );

  const customizedCount =
    syllabusPrefs.hiddenSectionIds.length +
    syllabusPrefs.hiddenTopicIds.length +
    Object.keys(syllabusPrefs.topicOverrides).length +
    Object.keys(syllabusPrefs.sectionOverrides).length;

  const toggleMySubject = (subId: string) => {
    const exists = syllabusPrefs.selectedSubjectIds.includes(subId);
    if (exists && syllabusPrefs.selectedSubjectIds.length <= 1) return;
    const next = exists
      ? syllabusPrefs.selectedSubjectIds.filter((id) => id !== subId)
      : [...syllabusPrefs.selectedSubjectIds, subId];
    updateMySyllabusSubjects(next);
  };

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<PersonalFilter>("all");

  // Collapsible states
  const [openSubjects, setOpenSubjects] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const s of state.subjects) {
      init[s.id] = paramSubject ? s.id === paramSubject : true;
    }
    return init;
  });
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (paramSubject) {
      setOpenSubjects((prev) => {
        const next: Record<string, boolean> = { ...prev };
        for (const s of state.subjects) {
          next[s.id] = s.id === paramSubject;
        }
        return next;
      });
    }
  }, [paramSubject, state.subjects]);

  // Quick status popover per topic row
  const [statusPopoverId, setStatusPopoverId] = useState<string | null>(null);

  // Slide-over Drawer state
  const [drawerTopicId, setDrawerTopicId] = useState<string | null>(null);
  const [drawerEditMode, setDrawerEditMode] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editSectionId, setEditSectionId] = useState("");
  const [editPriority, setEditPriority] = useState<TopicPriority>("medium");
  const [editLecturer, setEditLecturer] = useState("");
  const [editTip, setEditTip] = useState("");
  const [localPersonalNote, setLocalPersonalNote] = useState("");

  // Section inline rename / add
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [editingSectionName, setEditingSectionName] = useState("");
  const [addingSectionSubId, setAddingSectionSubId] = useState<string | null>(
    null
  );
  const [newSectionName, setNewSectionName] = useState("");

  // Add topic modal
  const [addOpen, setAddOpen] = useState(false);
  const [newTopicSectionId, setNewTopicSectionId] = useState(
    mySections[0]?.id || ""
  );
  const [newTopicTitle, setNewTopicTitle] = useState("");
  const [newTopicPriority, setNewTopicPriority] =
    useState<TopicPriority>("high");
  const [newTopicLecturer, setNewTopicLecturer] = useState("");
  const [newTopicTip, setNewTopicTip] = useState("");

  // Import CSV modal
  const [importOpen, setImportOpen] = useState(false);
  const [importSectionId, setImportSectionId] = useState(
    mySections[0]?.id || ""
  );
  const [importRaw, setImportRaw] = useState("");
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const drawerTopic = useMemo(
    () => myTopics.find((t) => t.id === drawerTopicId) || null,
    [myTopics, drawerTopicId]
  );

  const drawerProg = useMemo(
    () => (drawerTopic ? getProgress(activeMember.id, drawerTopic.id) : null),
    [drawerTopic, getProgress, activeMember.id]
  );

  const drawerResources = useMemo(() => {
    if (!drawerTopic) return [];
    return state.topicResources
      .filter((tr) => tr.topicId === drawerTopic.id)
      .map((tr) => ({
        link: tr,
        resource: state.resources.find((r) => r.id === tr.resourceId),
      }))
      .filter((item) => item.resource);
  }, [drawerTopic, state.topicResources, state.resources]);

  const openDrawer = (topicId: string, startInEdit = false) => {
    const t = myTopics.find((x) => x.id === topicId);
    if (!t) return;
    const p = getProgress(activeMember.id, t.id);
    setDrawerTopicId(t.id);
    setDrawerEditMode(startInEdit);
    setEditTitle(t.title);
    setEditSectionId(t.sectionId);
    setEditPriority(t.priority);
    setEditLecturer(t.lecturerTag || "");
    setEditTip(t.studyTip || "");
    setLocalPersonalNote(p.personalNote || "");
  };

  // Sync localPersonalNote if activeMember changes while drawer is open
  useEffect(() => {
    if (drawerTopic && drawerProg) {
      setLocalPersonalNote(drawerProg.personalNote || "");
    }
  }, [activeMember.id, drawerTopicId]);

  const matchesFilter = (topicId: string, title: string, lecturerTag?: string, studyTip?: string) => {
    const q = search.trim().toLowerCase();
    const prog = getProgress(activeMember.id, topicId);
    if (q) {
      const hit =
        title.toLowerCase().includes(q) ||
        (lecturerTag || "").toLowerCase().includes(q) ||
        (studyTip || "").toLowerCase().includes(q) ||
        (prog.personalNote || "").toLowerCase().includes(q);
      if (!hit) return false;
    }
    if (statusFilter === "not_started") return prog.status === "not_started";
    if (statusFilter === "in_progress") return prog.status === "in_progress";
    if (statusFilter === "completed") return isProgressCompleted(prog.status);
    if (statusFilter === "needs_review") return prog.status === "needs_review";
    return true;
  };

  const handleSaveTopicEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!drawerTopic || !editTitle.trim()) return;
    updateTopic(drawerTopic.id, {
      title: editTitle.trim(),
      sectionId: editSectionId,
      priority: editPriority,
      lecturerTag: editLecturer.trim() || undefined,
      studyTip: editTip.trim() || undefined,
    });
    setDrawerEditMode(false);
  };

  const handleAddTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopicTitle.trim() || !newTopicSectionId) return;
    addTopic({
      sectionId: newTopicSectionId,
      title: newTopicTitle.trim(),
      priority: newTopicPriority,
      lecturerTag: newTopicLecturer.trim() || undefined,
      studyTip: newTopicTip.trim() || undefined,
    });
    setNewTopicTitle("");
    setNewTopicLecturer("");
    setNewTopicTip("");
    setAddOpen(false);
  };

  const handleImport = (e: React.FormEvent) => {
    e.preventDefault();
    const count = importTopicsToSection(importSectionId, importRaw);
    if (count > 0) {
      setImportFeedback(`Đã thêm thành công ${count} bài học vào đề cương!`);
      setImportRaw("");
      setTimeout(() => {
        setImportFeedback(null);
        setImportOpen(false);
      }, 1200);
    }
  };

  const isSectionOpen = (secId: string) => {
    if (search.trim() || statusFilter !== "all") return true;
    return openSections[secId] ?? true;
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
            <FileSpreadsheet className="h-5 w-5 text-surgical-600" />
            Đề cương BSNT ({activeMember.shortName})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Bấm vào tên bài để mở Ghi chú cá nhân &amp; Sửa trực tiếp. Bấm vào
            nhãn trạng thái để cập nhật nhanh.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setImportSectionId(mySections[0]?.id || "");
              setImportOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Upload className="h-3.5 w-3.5" />
            Import hàng loạt
          </button>
          <button
            type="button"
            onClick={() => {
              setNewTopicSectionId(mySections[0]?.id || "");
              setAddOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-surgical-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm bài
          </button>
        </div>
      </div>

      {/* Personalized Subject Selector Bar (strictly scoped to activeTrack) */}
      <div className="glass-card rounded-2xl border border-slate-200 bg-white/90 p-3.5 dark:border-slate-800 dark:bg-slate-900/90 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
              Môn học {TRACK_META[activeTrack].shortLabel} ({activeMember.shortName}):
            </span>
            <button
              type="button"
              onClick={() =>
                updateMySyllabusSubjects([
                  ...SUBJECT_PRESETS[activeTrack].subjectIds,
                ])
              }
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 transition hover:border-surgical-400 hover:bg-surgical-50 hover:text-surgical-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              Mặc định {TRACK_META[activeTrack].shortLabel} (4 môn)
            </button>
          </div>

          {customizedCount > 0 && (
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    "Khôi phục lại tên/bài học gốc của đề cương chuẩn (vẫn giữ nguyên ghi chú và bài bạn tự thêm)?"
                  )
                ) {
                  resetMySyllabusCustomizations();
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <RotateCcw className="h-3 w-3" />
              Khôi phục đề cương gốc ({customizedCount})
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[...state.subjects]
            .filter((sub) =>
              (SUBJECT_PRESETS[activeTrack].subjectIds as readonly string[]).includes(
                sub.id
              )
            )
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((sub) => {
              const active = syllabusPrefs.selectedSubjectIds.includes(sub.id);
              const colorHex = SUBJECT_COLOR_HEX[sub.id] || "#2350C6";
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => toggleMySubject(sub.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-semibold transition",
                    active
                      ? "border-surgical-600 bg-surgical-50 text-surgical-800 dark:border-surgical-500 dark:bg-surgical-900/50 dark:text-surgical-200"
                      : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                  )}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: colorHex }}
                  />
                  {active && <Check className="h-3 w-3 text-surgical-600" />}
                  {sub.name}
                </button>
              );
            })}
        </div>
      </div>

      {/* Top Search & Personal Status Filter Bar */}
      <div className="glass-card flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white/90 p-3 dark:border-slate-800 dark:bg-slate-900/90 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm bài học, ghi chú cá nhân, bẫy đề, giảng viên..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-surgical-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "all", label: "Tất cả" },
              { key: "not_started", label: "Chưa học" },
              { key: "in_progress", label: "Đang ôn" },
              { key: "completed", label: "Đã xong" },
              { key: "needs_review", label: "Cần xem lại" },
            ] as Array<{ key: PersonalFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition",
                statusFilter === tab.key
                  ? "border-surgical-700 bg-surgical-700 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Personalized Notion-Style Collapsible Subject Toggles */}
      <div className="space-y-3">
        {mySubjects.map((subject) => {
          const subjectSections = mySections
            .filter((s) => s.subjectId === subject.id)
            .sort((a, b) => a.sortOrder - b.sortOrder);
          const allSubjectTopics = myTopics.filter((t) =>
            subjectSections.some((s) => s.id === t.sectionId)
          );
          const doneCount = allSubjectTopics.filter((t) =>
            isProgressCompleted(getProgress(activeMember.id, t.id).status)
          ).length;
          const totalCount = allSubjectTopics.length;
          const percent =
            totalCount === 0 ? 0 : Math.round((doneCount / totalCount) * 100);

          const isSubOpen =
            search.trim() || statusFilter !== "all"
              ? true
              : openSubjects[subject.id] ?? true;

          // Filtered sections for this subject
          const visibleSections = subjectSections.map((sec) => {
            const topics = myTopics
              .filter((t) => t.sectionId === sec.id)
              .filter((t) =>
                matchesFilter(t.id, t.title, t.lecturerTag, t.studyTip)
              );
            return { section: sec, topics };
          });

          const totalVisible = visibleSections.reduce(
            (sum, x) => sum + x.topics.length,
            0
          );

          if ((search.trim() || statusFilter !== "all") && totalVisible === 0) {
            return null;
          }

          return (
            <div
              key={subject.id}
              className="glass-card overflow-hidden rounded-2xl border border-slate-200 bg-white/90 dark:border-slate-800 dark:bg-slate-900/90"
            >
              {/* Subject Toggle Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/80">
                <button
                  type="button"
                  onClick={() =>
                    setOpenSubjects((prev) => ({
                      ...prev,
                      [subject.id]: !isSubOpen,
                    }))
                  }
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  {isSubOpen ? (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor:
                            SUBJECT_COLOR_HEX[subject.id] || "#2350C6",
                        }}
                      />
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {subject.name}
                      </span>
                      <span className="rounded-full bg-surgical-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-surgical-700 dark:bg-surgical-900/50 dark:text-surgical-300">
                        {doneCount}/{totalCount} bài ({percent}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-1 w-full max-w-xs overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className="h-full rounded-full bg-surgical-600 transition-all"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAddingSectionSubId(
                        addingSectionSubId === subject.id ? null : subject.id
                      );
                      setNewSectionName("");
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    <FolderPlus className="h-3 w-3" />
                    + Chương
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewTopicSectionId(subjectSections[0]?.id || "");
                      setAddOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-surgical-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-surgical-800"
                  >
                    <Plus className="h-3 w-3" />
                    + Bài
                  </button>
                </div>
              </div>

              {/* Inline Add Section Form */}
              {addingSectionSubId === subject.id && (
                <div className="flex items-center gap-2 border-b border-slate-100 bg-surgical-50/40 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-surgical-950/20">
                  <input
                    value={newSectionName}
                    onChange={(e) => setNewSectionName(e.target.value)}
                    placeholder="Tên chương / phân môn mới..."
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newSectionName.trim()) return;
                      addSection(subject.id, newSectionName.trim());
                      setNewSectionName("");
                      setAddingSectionSubId(null);
                      setOpenSubjects((prev) => ({ ...prev, [subject.id]: true }));
                    }}
                    className="rounded-lg bg-surgical-700 px-3 py-1.5 font-semibold text-white hover:bg-surgical-800"
                  >
                    Tạo chương
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingSectionSubId(null)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Subject Body: Section Sub-Toggles */}
              {isSubOpen && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {visibleSections.map(({ section, topics }) => {
                    if (
                      (search.trim() || statusFilter !== "all") &&
                      topics.length === 0
                    ) {
                      return null;
                    }
                    const secOpen = isSectionOpen(section.id);
                    const secDone = topics.filter((t) =>
                      isProgressCompleted(
                        getProgress(activeMember.id, t.id).status
                      )
                    ).length;

                    return (
                      <div key={section.id}>
                        {/* Section Toggle Header */}
                        <div className="group flex items-center justify-between gap-2 bg-slate-50/40 px-4 py-2 dark:bg-slate-800/20">
                          {editingSectionId === section.id ? (
                            <div className="flex flex-1 items-center gap-2">
                              <input
                                value={editingSectionName}
                                onChange={(e) =>
                                  setEditingSectionName(e.target.value)
                                }
                                className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (editingSectionName.trim()) {
                                    updateSection(
                                      section.id,
                                      editingSectionName.trim()
                                    );
                                  }
                                  setEditingSectionId(null);
                                }}
                                className="rounded-md bg-surgical-700 p-1 text-white"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingSectionId(null)}
                                className="rounded-md p-1 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setOpenSections((prev) => ({
                                  ...prev,
                                  [section.id]: !secOpen,
                                }))
                              }
                              className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            >
                              {secOpen ? (
                                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              )}
                              <span className="truncate text-xs font-bold text-slate-700 dark:text-slate-200">
                                {section.name}
                              </span>
                              {section.ownerId === activeMember.id && (
                                <span className="shrink-0 rounded bg-surgical-50 px-1.5 py-0.5 text-[10px] font-semibold text-surgical-700 dark:bg-surgical-900/50 dark:text-surgical-300">
                                  Riêng của bạn
                                </span>
                              )}
                              <span className="shrink-0 font-mono text-[11px] text-slate-500">
                                {secDone}/{topics.length}
                              </span>
                            </button>
                          )}

                          {editingSectionId !== section.id && (
                            <div className="flex items-center gap-1 opacity-70 transition group-hover:opacity-100">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSectionId(section.id);
                                  setEditingSectionName(section.name);
                                }}
                                title="Đổi tên chương"
                                className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `Xóa chương "${section.name}" và toàn bộ bài bên trong?`
                                    )
                                  ) {
                                    deleteSection(section.id);
                                  }
                                }}
                                title="Xóa chương"
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Section Topic Rows */}
                        {secOpen && (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                            {topics.length === 0 ? (
                              <p className="px-8 py-2.5 text-[11px] italic text-slate-400">
                                Chưa có bài học nào trong chương này.
                              </p>
                            ) : (
                              topics.map((topic) => {
                                const prog = getProgress(
                                  activeMember.id,
                                  topic.id
                                );
                                const hasPersonalNote = Boolean(
                                  prog.personalNote?.trim()
                                );
                                const popoverOpen =
                                  statusPopoverId === topic.id;
                                const studyNote = trackStudyNotes.find(
                                  (n) => n.topicId === topic.id
                                );
                                const noteAssignee = studyNote?.assigneeId
                                  ? trackMembers.find(
                                      (m) => m.id === studyNote.assigneeId
                                    )
                                  : undefined;
                                const filledSecCount = studyNote
                                  ? studyNote.sections.filter(
                                      (s) =>
                                        s.contentHtml &&
                                        s.contentHtml
                                          .replace(/<[^>]+>/g, "")
                                          .trim().length > 0
                                    ).length
                                  : 0;

                                return (
                                  <div
                                    key={topic.id}
                                    className={cn(
                                      "group flex items-center justify-between gap-2 px-4 py-2 pl-8 text-xs transition hover:bg-slate-50/90 dark:hover:bg-slate-800/40",
                                      drawerTopicId === topic.id &&
                                        "bg-surgical-50/60 dark:bg-surgical-900/20"
                                    )}
                                  >
                                    {/* Left: Status Pill + Title + Badges */}
                                    <div className="relative flex min-w-0 flex-1 items-center gap-2.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setStatusPopoverId(
                                            popoverOpen ? null : topic.id
                                          )
                                        }
                                        className="shrink-0 rounded-full transition hover:ring-2 hover:ring-surgical-400"
                                        title="Đổi trạng thái học"
                                      >
                                        <ProgressPill
                                          status={prog.status}
                                          compact
                                        />
                                      </button>

                                      {popoverOpen && (
                                        <div className="absolute left-0 top-7 z-30 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                                          {STATUS_OPTIONS.map((opt) => (
                                            <button
                                              key={opt}
                                              type="button"
                                              onClick={() => {
                                                updateTopicStatus(
                                                  topic.id,
                                                  opt
                                                );
                                                setStatusPopoverId(null);
                                              }}
                                              className={cn(
                                                "flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition hover:bg-slate-100 dark:hover:bg-slate-800",
                                                prog.status === opt &&
                                                  "bg-surgical-50 font-semibold dark:bg-surgical-900/40"
                                              )}
                                            >
                                              <span>
                                                {
                                                  PROGRESS_STATUS_META[opt]
                                                    .label
                                                }
                                              </span>
                                              <span
                                                className={cn(
                                                  "h-2 w-2 rounded-full",
                                                  PROGRESS_STATUS_META[opt]
                                                    .dotClass
                                                )}
                                              />
                                            </button>
                                          ))}
                                        </div>
                                      )}

                                      <button
                                        type="button"
                                        onClick={() => openDrawer(topic.id)}
                                        className="min-w-0 flex-1 text-left"
                                      >
                                        <span className="font-medium text-slate-900 hover:text-surgical-700 dark:text-slate-100 dark:hover:text-surgical-300">
                                          {topic.title}
                                        </span>
                                      </button>

                                      {topic.ownerId === activeMember.id && (
                                        <span className="hidden sm:inline-flex shrink-0 rounded bg-surgical-50 px-1.5 py-0.5 text-[10px] font-semibold text-surgical-700 dark:bg-surgical-900/50 dark:text-surgical-300">
                                          Riêng của bạn
                                        </span>
                                      )}

                                      {hasPersonalNote && (
                                        <span
                                          className="inline-flex shrink-0 items-center gap-1 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                                          title="Có ghi chú cá nhân"
                                        >
                                          <NotebookPen className="h-2.5 w-2.5" />
                                          Note
                                        </span>
                                      )}

                                      {topic.studyTip && (
                                        <span
                                          className="hidden sm:inline-flex shrink-0 items-center text-amber-600 dark:text-amber-400"
                                          title={topic.studyTip}
                                        >
                                          <Lightbulb className="h-3.5 w-3.5" />
                                        </span>
                                      )}
                                    </div>

                                    {/* Right: Study Note badge + Priority + Quick Edit/Delete */}
                                    <div className="flex shrink-0 items-center gap-1.5">
                                      <Link
                                        href={topicHref(topic.id, "note")}
                                        className={cn(
                                          "inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition",
                                          filledSecCount > 0 || noteAssignee
                                            ? "border-surgical-300 bg-surgical-50 text-surgical-700 hover:bg-surgical-100 dark:border-surgical-700 dark:bg-surgical-950/40 dark:text-sky-300"
                                            : "border-slate-200 bg-white text-slate-600 hover:border-surgical-400 hover:text-surgical-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                                        )}
                                        title="Mở bài soạn chung của Khối (Notion)"
                                      >
                                        <FileText className="h-3 w-3" />
                                        <span>
                                          {filledSecCount > 0
                                            ? `Bài soạn (${filledSecCount}/${studyNote?.sections.length || 6})`
                                            : "Bài soạn"}
                                        </span>
                                        {noteAssignee && (
                                          <span className="inline-flex items-center gap-1 border-l border-current/25 pl-1 font-medium">
                                            <span
                                              className="h-1.5 w-1.5 rounded-full"
                                              style={{
                                                backgroundColor:
                                                  noteAssignee.avatarColor,
                                              }}
                                            />
                                            {noteAssignee.shortName}
                                          </span>
                                        )}
                                      </Link>
                                      <PriorityBadge priority={topic.priority} />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openDrawer(topic.id, true)
                                        }
                                        title="Sửa bài học"
                                        className="rounded p-1 text-slate-400 opacity-60 transition hover:bg-slate-200 hover:text-slate-700 group-hover:opacity-100 dark:hover:bg-slate-700"
                                      >
                                        <Pencil className="h-3 w-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (
                                            window.confirm(
                                              `Xóa bài "${topic.title}"?`
                                            )
                                          ) {
                                            if (drawerTopicId === topic.id) {
                                              setDrawerTopicId(null);
                                            }
                                            deleteTopic(topic.id);
                                          }
                                        }}
                                        title="Xóa bài học"
                                        className="rounded p-1 text-slate-400 opacity-60 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100 dark:hover:bg-rose-950/40"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Slide-Over Personal Note & Edit Drawer */}
      {drawerTopic && drawerProg && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-xs"
          onClick={() => setDrawerTopicId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            {/* Drawer Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <PriorityBadge priority={drawerTopic.priority} />
                  {drawerTopic.lecturerTag && (
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {drawerTopic.lecturerTag}
                    </span>
                  )}
                </div>
                <h3 className="mt-1.5 text-base font-bold text-slate-900 dark:text-white">
                  {drawerTopic.title}
                </h3>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Link
                  href={topicHref(drawerTopic.id, "note")}
                  className="inline-flex items-center gap-1 rounded-lg bg-surgical-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-surgical-700"
                >
                  <FileText className="h-3 w-3" />
                  Bài soạn chung
                </Link>
                <button
                  type="button"
                  onClick={() => setDrawerEditMode((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition",
                    drawerEditMode
                      ? "border-surgical-600 bg-surgical-50 text-surgical-700 dark:bg-surgical-900/40 dark:text-surgical-300"
                      : "border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                  )}
                >
                  <Pencil className="h-3 w-3" />
                  {drawerEditMode ? "Đóng sửa" : "Sửa bài"}
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTopicId(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              {/* Inline Edit Mode */}
              {drawerEditMode && (
                <form
                  onSubmit={handleSaveTopicEdit}
                  className="space-y-3 rounded-xl border border-surgical-200 bg-surgical-50/40 p-3.5 dark:border-surgical-800 dark:bg-surgical-950/20"
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider text-surgical-700 dark:text-surgical-300">
                    Chỉnh sửa thông tin bài học
                  </p>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300">
                      Tên bài
                    </label>
                    <input
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        Chương
                      </label>
                      <select
                        value={editSectionId}
                        onChange={(e) => setEditSectionId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                      >
                        {mySections.map((sec) => (
                          <option key={sec.id} value={sec.id}>
                            {sec.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        Trọng tâm
                      </label>
                      <select
                        value={editPriority}
                        onChange={(e) =>
                          setEditPriority(e.target.value as TopicPriority)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="high">High-yield</option>
                        <option value="medium">Đề cương</option>
                        <option value="low">Ngoài ĐC hay ra</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300">
                      Thầy/Cô · Bệnh viện
                    </label>
                    <input
                      value={editLecturer}
                      onChange={(e) => setEditLecturer(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300">
                      Lưu ý bẫy đề
                    </label>
                    <textarea
                      rows={2}
                      value={editTip}
                      onChange={(e) => setEditTip(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Xóa bài "${drawerTopic.title}"?`)) {
                          deleteTopic(drawerTopic.id);
                          setDrawerTopicId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Xóa bài
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-surgical-700 px-3.5 py-1.5 font-semibold text-white hover:bg-surgical-800"
                    >
                      Lưu thay đổi
                    </button>
                  </div>
                </form>
              )}

              {/* Prominent Personal Note */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                    <NotebookPen className="h-4 w-4 text-surgical-600" />
                    Ghi chú cá nhân của tôi ({activeMember.shortName})
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Riêng tư · Tự động lưu
                  </span>
                </div>
                <textarea
                  rows={6}
                  value={localPersonalNote}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLocalPersonalNote(val);
                    updatePersonalNote(drawerTopic.id, val);
                  }}
                  onBlur={() =>
                    updatePersonalNote(drawerTopic.id, localPersonalNote)
                  }
                  placeholder="Ghi chú riêng của bạn: phác đồ nhớ nhanh, bẫy trắc nghiệm, câu hỏi cần tra lại..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed focus:border-surgical-500 focus:outline-none focus:ring-2 focus:ring-surgical-500/20 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              {/* Study Tip */}
              {drawerTopic.studyTip && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900/60 dark:bg-amber-950/30">
                  <p className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                    <Lightbulb className="h-3.5 w-3.5" />
                    Lưu ý bẫy đề
                  </p>
                  <p className="mt-1 leading-relaxed text-amber-950 dark:text-amber-100">
                    {drawerTopic.studyTip}
                  </p>
                </div>
              )}

              {/* Personal Status + SR Review Buttons */}
              <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    Trạng thái &amp; Lịch ôn (SR)
                  </span>
                  <select
                    value={drawerProg.status}
                    onChange={(e) =>
                      updateTopicStatus(
                        drawerTopic.id,
                        e.target.value as ProgressStatus
                      )
                    }
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold dark:border-slate-700 dark:bg-slate-800"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {PROGRESS_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    Đã ôn: <strong>{drawerProg.reviewCount}</strong> lượt
                  </span>
                  <span>
                    Lịch kế tiếp:{" "}
                    <strong className="text-surgical-700 dark:text-surgical-300">
                      {formatDateVN(drawerProg.nextReviewAt)}
                    </strong>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => markTopicReviewed(drawerTopic.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-surgical-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-surgical-800"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Ôn xong hôm nay
                  </button>
                  {[1, 3, 7, 14, 30].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => markTopicReviewed(drawerTopic.id, d)}
                      className="rounded-lg border border-slate-200 px-2 py-1 font-mono text-[11px] hover:border-surgical-500 dark:border-slate-700"
                    >
                      +{d}d
                    </button>
                  ))}
                </div>
              </div>

              {/* Attached Resources */}
              <div className="space-y-2">
                <p className="font-bold text-slate-800 dark:text-slate-100">
                  Sách &amp; Tài liệu gắn kèm ({drawerResources.length})
                </p>
                {drawerResources.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    Chưa có sách gắn kèm. Mở trang chi tiết để gắn thêm từ Thư viện.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {drawerResources.map(({ link, resource }) => {
                      if (!resource) return null;
                      return (
                        <div
                          key={resource.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-2.5 dark:border-slate-800"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <ResourceTypeBadge type={resource.resourceType} />
                              {link.pageHint && (
                                <span className="font-mono text-[10px] text-amber-700 dark:text-amber-300">
                                  {link.pageHint}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate font-semibold text-slate-800 dark:text-slate-100">
                              {resource.title}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setPreviewResource(resource)}
                              className="rounded-lg bg-surgical-50 p-1.5 text-surgical-700 hover:bg-surgical-100 dark:bg-surgical-900/50 dark:text-surgical-300"
                              title="Xem nhanh"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <a
                              href={resource.driveUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700"
                              title="Mở Drive"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 dark:border-slate-800">
              <Link
                href={topicHref(drawerTopic.id)}
                className="text-xs font-semibold text-surgical-700 hover:underline dark:text-surgical-400"
              >
                Mở trang chi tiết đầy đủ →
              </Link>
              <button
                type="button"
                onClick={() => setDrawerTopicId(null)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add Single Topic */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setAddOpen(false)}
        >
          <form
            onSubmit={handleAddTopic}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Thêm bài học mới</h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Thuộc chương / phân môn
                </label>
                <div className="mt-1">
                  <SearchableSelect
                    value={newTopicSectionId}
                    onChange={setNewTopicSectionId}
                    options={mySections.map((sec) => {
                      const sub = state.subjects.find(
                        (s) => s.id === sec.subjectId
                      );
                      return {
                        value: sec.id,
                        label: sec.name,
                        sublabel: sub?.name,
                      };
                    })}
                    placeholder="Chọn chương / phân môn..."
                    searchPlaceholder="Gõ tên môn hoặc chương..."
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Tên bài học
                </label>
                <input
                  required
                  value={newTopicTitle}
                  onChange={(e) => setNewTopicTitle(e.target.value)}
                  placeholder="VD: Sỏi niệu quản & Cơn đau quặn thận"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Mức độ trọng tâm
                  </label>
                  <select
                    value={newTopicPriority}
                    onChange={(e) =>
                      setNewTopicPriority(e.target.value as TopicPriority)
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="high">High-yield</option>
                    <option value="medium">Đề cương</option>
                    <option value="low">Ngoài ĐC hay ra</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Thầy/Cô · Bệnh viện
                  </label>
                  <input
                    value={newTopicLecturer}
                    onChange={(e) => setNewTopicLecturer(e.target.value)}
                    placeholder="VD: BV Bình Dân"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Lưu ý ôn / Bẫy đề (tuỳ chọn)
                </label>
                <textarea
                  rows={2}
                  value={newTopicTip}
                  onChange={(e) => setNewTopicTip(e.target.value)}
                  placeholder="Ghi chú trọng tâm..."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-xl px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-surgical-700 px-4 py-2 text-xs font-semibold text-white hover:bg-surgical-800"
              >
                Thêm vào Đề cương
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Bulk Import */}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setImportOpen(false)}
        >
          <form
            onSubmit={handleImport}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                Import đề cương hàng loạt (CSV / Dòng)
              </h3>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Nạp vào chương
                </label>
                <div className="mt-1">
                  <SearchableSelect
                    value={importSectionId}
                    onChange={setImportSectionId}
                    options={mySections.map((sec) => {
                      const sub = state.subjects.find(
                        (s) => s.id === sec.subjectId
                      );
                      return {
                        value: sec.id,
                        label: sec.name,
                        sublabel: sub?.name,
                      };
                    })}
                    placeholder="Chọn chương cần nạp..."
                    searchPlaceholder="Gõ tên môn hoặc chương..."
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Dán danh sách bài (mỗi dòng 1 bài)
                </label>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Định dạng tùy chọn:{" "}
                  <code>Tên bài | high/medium/low | Thầy/Cô - BV</code>
                </p>
                <textarea
                  rows={6}
                  required
                  value={importRaw}
                  onChange={(e) => setImportRaw(e.target.value)}
                  placeholder={`Viêm tụy cấp | high | Thầy Cương BV Bình Dân\nThủng dạ dày tá tràng | high | BV 115\nThoát vị bẹn | medium`}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              {importFeedback && (
                <p className="rounded-lg bg-emerald-50 px-3 py-2 font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  {importFeedback}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-xl px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Đóng
              </button>
              <button
                type="submit"
                className="rounded-xl bg-surgical-700 px-4 py-2 text-xs font-semibold text-white hover:bg-surgical-800"
              >
                Import ngay
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function SyllabusPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Đang tải đề cương...
        </div>
      }
    >
      <SyllabusContent />
    </Suspense>
  );
}

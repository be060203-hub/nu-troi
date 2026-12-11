"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Play,
  NotebookPen,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { ExamQuizImportModal } from "@/components/ExamQuizImportModal";
import { ExamQuizRunner } from "@/components/ExamQuizRunner";
import {
  loadQuizBank,
  saveQuizBankItem,
  type QuizBankItem,
} from "@/types/quiz";
import type {
  ExamPaper,
  ExamPaperStatus,
  ExamScope,
  Resource,
} from "@/types";
import {
  cn,
  EXAM_PAPER_STATUS_META,
  EXAM_SCOPE_META,
  SUBJECT_COLOR_HEX,
  topicHref,
  TRACK_META,
} from "@/lib/utils";

const STATUS_FILTERS: Array<{ key: "all" | ExamPaperStatus; label: string }> = [
  { key: "all", label: "Tất cả trạng thái" },
  { key: "upcoming", label: "Chưa giải" },
  { key: "in_progress", label: "Đang giải / Bình đề" },
  { key: "reviewed", label: "Đã chốt đáp án" },
];

const GENERAL_KEY = "__general_exams__";

export default function ExamsPage() {
  const {
    state,
    activeMember,
    activeTrack,
    mySubjects,
    mySections,
    myTopics,
    visibleExamPapers,
    addExamPaper,
    importExamPapers,
    updateExamPaper,
    deleteExamPaper,
    setPreviewResource,
  } = useStore();

  const [scopeFilter, setScopeFilter] = useState<"all" | ExamScope>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | ExamPaperStatus>(
    "all"
  );
  const [search, setSearch] = useState("");

  // Toggle states
  const [openSubjects, setOpenSubjects] = useState<Record<string, boolean>>({});
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>(
    {}
  );

  // Add / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingPaper, setEditingPaper] = useState<ExamPaper | null>(null);
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState<string>("sub_ngoai");
  const [examScope, setExamScope] = useState<ExamScope>("full");
  const [topicId, setTopicId] = useState<string>("");
  const [topicLabel, setTopicLabel] = useState<string>("");
  const [year, setYear] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [reviewDate, setReviewDate] = useState("");
  const [reviewTime, setReviewTime] = useState("");
  const [status, setStatus] = useState<ExamPaperStatus>("upcoming");
  const [notes, setNotes] = useState("");

  // Bulk import modal
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importMsg, setImportMsg] = useState<string | null>(null);

  // Local note drafts
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  // Interactive MCQ Quiz bank & modals
  const [quizBank, setQuizBank] = useState<Record<string, QuizBankItem>>({});
  const [quizImportOpen, setQuizImportOpen] = useState(false);
  const [quizImportTarget, setQuizImportTarget] = useState<ExamPaper | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<QuizBankItem | null>(null);

  useEffect(() => {
    setQuizBank(loadQuizBank());
  }, []);

  const displayedSubjects = useMemo(
    () => [...mySubjects].sort((a, b) => a.sortOrder - b.sortOrder),
    [mySubjects]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...visibleExamPapers]
      .sort((a, b) => {
        if (a.reviewDate && b.reviewDate) {
          return a.reviewDate.localeCompare(b.reviewDate);
        }
        if (a.reviewDate) return -1;
        if (b.reviewDate) return 1;
        return (b.year || 0) - (a.year || 0);
      })
      .filter((p) =>
        scopeFilter === "all" ? true : (p.examScope || "full") === scopeFilter
      )
      .filter((p) =>
        statusFilter === "all" ? true : p.status === statusFilter
      )
      .filter((p) => {
        if (!q) return true;
        const linkedTopic = p.topicId
          ? state.topics.find((t) => t.id === p.topicId)?.title || ""
          : "";
        return (
          p.title.toLowerCase().includes(q) ||
          p.notes.toLowerCase().includes(q) ||
          (p.topicLabel || "").toLowerCase().includes(q) ||
          linkedTopic.toLowerCase().includes(q) ||
          String(p.year || "").includes(q)
        );
      });
  }, [visibleExamPapers, scopeFilter, statusFilter, search, state.topics]);

  const subjectGroups = useMemo(() => {
    const groups: Array<{
      key: string;
      name: string;
      subjectId: string | null;
      fullPapers: ExamPaper[];
      topicPapers: ExamPaper[];
    }> = displayedSubjects.map((sub) => {
      const items = filtered.filter((p) => p.subjectId === sub.id);
      return {
        key: sub.id,
        name: sub.name,
        subjectId: sub.id,
        fullPapers: items.filter((p) => (p.examScope || "full") === "full"),
        topicPapers: items
          .filter((p) => p.examScope === "topic")
          .sort((a, b) =>
            (a.topicLabel || a.topicId || "").localeCompare(
              b.topicLabel || b.topicId || ""
            )
          ),
      };
    });

    const generalItems = filtered.filter((p) => !p.subjectId);
    if (generalItems.length > 0) {
      groups.push({
        key: GENERAL_KEY,
        name: "Đề chung / Tổng hợp",
        subjectId: null,
        fullPapers: generalItems.filter(
          (p) => (p.examScope || "full") === "full"
        ),
        topicPapers: generalItems.filter((p) => p.examScope === "topic"),
      });
    }

    return groups.filter((g) =>
      search.trim() || statusFilter !== "all" || scopeFilter !== "all"
        ? g.fullPapers.length + g.topicPapers.length > 0
        : true
    );
  }, [displayedSubjects, filtered, search, statusFilter, scopeFilter]);

  const modalSectionGroups = useMemo(() => {
    const subSecs = mySections.filter((s) =>
      subjectId === "none" ? true : s.subjectId === subjectId
    );
    return subSecs
      .map((sec) => ({
        section: sec,
        topics: myTopics.filter((t) => t.sectionId === sec.id),
      }))
      .filter((x) => x.topics.length > 0);
  }, [subjectId, mySections, myTopics]);

  const openCreateModal = (
    preSubjectId?: string | null,
    preScope: ExamScope = "full"
  ) => {
    setEditingPaper(null);
    setTitle("");
    setSubjectId(
      preSubjectId === null
        ? "none"
        : preSubjectId || displayedSubjects[0]?.id || "sub_ngoai"
    );
    setExamScope(preScope);
    setTopicId("");
    setTopicLabel("");
    setYear(String(new Date().getFullYear()));
    setFileUrl("");
    setReviewDate("");
    setReviewTime("20:00");
    setStatus("upcoming");
    setNotes("");
    setFormOpen(true);
  };

  const openEditModal = (paper: ExamPaper) => {
    setEditingPaper(paper);
    setTitle(paper.title);
    setSubjectId(paper.subjectId || "none");
    setExamScope(paper.examScope || "full");
    setTopicId(paper.topicId || "");
    setTopicLabel(paper.topicLabel || "");
    setYear(paper.year ? String(paper.year) : "");
    setFileUrl(paper.fileUrl);
    setReviewDate(paper.reviewDate || "");
    setReviewTime(paper.reviewTime || "");
    setStatus(paper.status);
    setNotes(paper.notes);
    setFormOpen(true);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const selectedTopic = topicId
      ? state.topics.find((t) => t.id === topicId)
      : null;
    const resolvedTopicLabel =
      examScope === "topic"
        ? topicLabel.trim() || selectedTopic?.title || ""
        : "";
    const payload = {
      title: title.trim(),
      subjectId: subjectId === "none" ? null : subjectId,
      examScope,
      topicId: examScope === "topic" && topicId ? topicId : null,
      topicLabel: resolvedTopicLabel,
      year: year ? Number(year) : null,
      fileUrl: fileUrl.trim(),
      reviewDate: reviewDate || null,
      reviewTime: reviewTime || null,
      status,
      notes: notes.trim(),
    };
    if (editingPaper) {
      updateExamPaper({ ...editingPaper, ...payload });
    } else {
      addExamPaper(payload);
    }
    setFormOpen(false);
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim()) return;
    const count = importExamPapers(importText);
    if (count > 0) {
      setImportText("");
      setImportMsg(`Đã thêm ${count} đề thi mới.`);
      setTimeout(() => {
        setImportMsg(null);
        setImportOpen(false);
      }, 900);
    } else {
      setImportMsg("Không đọc được dòng hợp lệ. Kiểm tra lại định dạng.");
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportText(text);
    e.target.value = "";
  };

  const handlePreview = (paper: ExamPaper) => {
    if (!paper.fileUrl) return;
    const tempRes: Resource = {
      id: paper.id,
      title: paper.title,
      resourceType: "past_exam",
      driveUrl: paper.fileUrl,
      subjectId: paper.subjectId,
      examYear: paper.year,
      sourceLabel: "Đề thi & Họp sửa đề",
      createdBy: paper.createdBy,
      createdAt: paper.createdAt,
    };
    setPreviewResource(tempRes);
  };

  const isSubjectOpen = (key: string) => {
    if (search.trim() || statusFilter !== "all" || scopeFilter !== "all") {
      return true;
    }
    return openSubjects[key] ?? true;
  };

  const renderPaperRow = (paper: ExamPaper) => {
    const statusMeta = EXAM_PAPER_STATUS_META[paper.status];
    const currentNote =
      noteDrafts[paper.id] !== undefined ? noteDrafts[paper.id] : paper.notes;
    const linkedTopic = paper.topicId
      ? state.topics.find((t) => t.id === paper.topicId)
      : null;
    const topicDisplay = linkedTopic?.title || paper.topicLabel || "";
    const author =
      paper.createdBy && paper.createdBy !== activeMember.id
        ? state.members.find((m) => m.id === paper.createdBy)
        : null;
    const noteOpen =
      expandedNotes[paper.id] ?? Boolean(paper.notes && paper.notes.trim());

    return (
      <div
        key={paper.id}
        className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/40 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/30"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {paper.examScope === "topic" && topicDisplay && (
                linkedTopic ? (
                  <Link
                    href={topicHref(linkedTopic.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200"
                  >
                    <BookOpen className="h-3 w-3" />
                    Bài: {topicDisplay}
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200">
                    <BookOpen className="h-3 w-3" />
                    Bài: {topicDisplay}
                  </span>
                )
              )}

              {paper.year && (
                <span className="rounded bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                  {paper.year}
                </span>
              )}

              <select
                value={paper.status}
                onChange={(e) =>
                  updateExamPaper({
                    ...paper,
                    status: e.target.value as ExamPaperStatus,
                  })
                }
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[11px] font-semibold focus:outline-none",
                  statusMeta.badgeClass
                )}
              >
                {(
                  Object.keys(EXAM_PAPER_STATUS_META) as ExamPaperStatus[]
                ).map((k) => (
                  <option key={k} value={k}>
                    {EXAM_PAPER_STATUS_META[k].label}
                  </option>
                ))}
              </select>

              {author && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: author.avatarColor }}
                  />
                  {author.shortName}
                </span>
              )}
            </div>

            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
              {paper.title}
            </h4>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1">
            {quizBank[paper.id] ? (
              <button
                type="button"
                onClick={() => setActiveQuiz(quizBank[paper.id])}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
              >
                <Play className="h-3 w-3" />
                Làm đề ({quizBank[paper.id].questions.length} câu)
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setQuizImportTarget(paper);
                  setQuizImportOpen(true);
                }}
                title="Import file đề Google Docs (.docx/.txt/link) để làm trắc nghiệm trực tiếp"
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
              >
                <FileText className="h-3 w-3" />
                Nạp trắc nghiệm
              </button>
            )}
            {paper.fileUrl && (
              <>
                <button
                  type="button"
                  onClick={() => handlePreview(paper)}
                  className="inline-flex items-center gap-1 rounded-lg bg-surgical-50 px-2.5 py-1 text-[11px] font-semibold text-surgical-700 hover:bg-surgical-100 dark:bg-surgical-900/50 dark:text-surgical-300"
                >
                  <Eye className="h-3 w-3" />
                  Xem
                </button>
                <a
                  href={paper.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  <ExternalLink className="h-3 w-3" />
                  Link
                </a>
              </>
            )}
            <button
              type="button"
              onClick={() =>
                setExpandedNotes((prev) => ({
                  ...prev,
                  [paper.id]: !noteOpen,
                }))
              }
              title="Ghi chú sửa đề"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800"
            >
              <NotebookPen className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => openEditModal(paper)}
              title="Sửa đề thi"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Xóa đề "${paper.title}"?`)) {
                  deleteExamPaper(paper.id);
                }
              }}
              title="Xóa đề thi"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Inline Review Date & Time */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
            <Calendar className="h-3 w-3 text-sky-600" />
            Họp sửa đề:
          </span>
          <input
            type="date"
            value={paper.reviewDate || ""}
            onChange={(e) =>
              updateExamPaper({
                ...paper,
                reviewDate: e.target.value || null,
              })
            }
            className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
          />
          <Clock className="h-3 w-3 text-slate-400" />
          <input
            type="time"
            value={paper.reviewTime || ""}
            onChange={(e) =>
              updateExamPaper({
                ...paper,
                reviewTime: e.target.value || null,
              })
            }
            className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
          />
        </div>

        {noteOpen && (
          <textarea
            rows={2}
            value={currentNote}
            onChange={(e) =>
              setNoteDrafts((prev) => ({
                ...prev,
                [paper.id]: e.target.value,
              }))
            }
            onBlur={() => {
              if (
                noteDrafts[paper.id] !== undefined &&
                noteDrafts[paper.id] !== paper.notes
              ) {
                updateExamPaper({
                  ...paper,
                  notes: noteDrafts[paper.id],
                });
              }
            }}
            placeholder="Ghi chú sửa đề, câu lệch đáp án cần hỏi..."
            className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-surgical-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          />
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
            <FileCheck2 className="h-5 w-5 text-surgical-600" />
            Đề thi theo Môn &amp; Lịch họp sửa đề
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Mỗi môn chia rõ Đề thi Full môn và Đề theo bài (gắn trực tiếp bài học). Ngày họp tự đồng bộ lên Timeline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setQuizImportTarget(null);
              setQuizImportOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <FileText className="h-3.5 w-3.5" />
            Import Đề Trắc Nghiệm (Google Docs)
          </button>
          <button
            type="button"
            onClick={() => {
              setImportMsg(null);
              setImportOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Upload className="h-3.5 w-3.5" />
            Import hàng loạt
          </button>
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-surgical-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm đề thi
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-card space-y-2.5 p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên đề, tên bài học, năm thi, ghi chú..."
              className="w-full rounded-xl border border-slate-200 bg-white/80 py-1.5 pl-8 pr-3 text-xs focus:border-surgical-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <span className="inline-flex self-start items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {TRACK_META[activeTrack].shortLabel} · {mySubjects.length} môn
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: "all", label: "Tất cả loại đề" },
                { key: "full", label: "Đề thi Full môn" },
                { key: "topic", label: "Đề theo bài" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setScopeFilter(opt.key)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition",
                  scopeFilter === opt.key
                    ? "border-surgical-700 bg-surgical-700 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | ExamPaperStatus)
            }
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
          >
            {STATUS_FILTERS.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Subject -> Full / Topic Grouped View */}
      {subjectGroups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900">
          Chưa có đề thi phù hợp. Bấm &ldquo;+ Thêm đề thi&rdquo; hoặc
          &ldquo;Import hàng loạt&rdquo; để thêm đề.
        </div>
      ) : (
        <div className="space-y-3">
          {subjectGroups.map((group) => {
            const subOpen = isSubjectOpen(group.key);
            return (
              <div
                key={group.key}
                className="glass-card overflow-hidden"
              >
                {/* Subject Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/60">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenSubjects((prev) => ({
                        ...prev,
                        [group.key]: !subOpen,
                      }))
                    }
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    {subOpen ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                    )}
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: group.subjectId
                          ? SUBJECT_COLOR_HEX[group.subjectId] || "#2350C6"
                          : "#64748B",
                      }}
                    />
                    <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                      {group.name}
                    </span>
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                      {group.fullPapers.length} Full
                    </span>
                    <span className="rounded-full bg-teal-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                      {group.topicPapers.length} Theo bài
                    </span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openCreateModal(group.subjectId, "full")}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <Plus className="h-3 w-3" />
                      Đề Full
                    </button>
                    <button
                      type="button"
                      onClick={() => openCreateModal(group.subjectId, "topic")}
                      className="inline-flex items-center gap-1 rounded-lg bg-surgical-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-surgical-800"
                    >
                      <Plus className="h-3 w-3" />
                      Đề theo bài
                    </button>
                  </div>
                </div>

                {/* Body: Full vs Topic-based */}
                {subOpen && (
                  <div className="space-y-4 p-4">
                    {group.fullPapers.length === 0 &&
                    group.topicPapers.length === 0 ? (
                      <p className="text-center text-[11px] italic text-slate-400">
                        Chưa có đề thi nào cho môn này.
                      </p>
                    ) : (
                      <>
                        {group.fullPapers.length > 0 &&
                          scopeFilter !== "topic" && (
                            <div className="space-y-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className={cn(
                                    "rounded-md border px-2 py-0.5 text-[11px] font-bold",
                                    EXAM_SCOPE_META.full.badgeClass
                                  )}
                                >
                                  Đề thi Full môn ({group.fullPapers.length})
                                </span>
                              </div>
                              <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                                {group.fullPapers.map(renderPaperRow)}
                              </div>
                            </div>
                          )}

                        {group.topicPapers.length > 0 &&
                          scopeFilter !== "full" && (
                            <div className="space-y-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className={cn(
                                    "rounded-md border px-2 py-0.5 text-[11px] font-bold",
                                    EXAM_SCOPE_META.topic.badgeClass
                                  )}
                                >
                                  Đề theo bài ({group.topicPapers.length})
                                </span>
                              </div>
                              <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                                {group.topicPapers.map(renderPaperRow)}
                              </div>
                            </div>
                          )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Add / Edit Exam Paper */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setFormOpen(false)}
        >
          <form
            onSubmit={handleFormSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-xs shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingPaper ? "Chỉnh sửa đề thi" : "Thêm đề thi mới"}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scope Toggle */}
            <div className="grid grid-cols-2 gap-2">
              {(["full", "topic"] as ExamScope[]).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setExamScope(sc)}
                  className={cn(
                    "rounded-xl border py-2 text-xs font-semibold transition",
                    examScope === sc
                      ? "border-surgical-600 bg-surgical-700 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  )}
                >
                  {sc === "full" ? "Đề thi Full môn" : "Đề theo bài học"}
                </button>
              ))}
            </div>

            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                examScope === "full"
                  ? "Tên đề (VD: Đề thi BSNT Nội TQ PNT 2024)"
                  : "Tên đề (VD: Trắc nghiệm Nhiễm trùng đường mật TG18)"
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />

            <div className="grid grid-cols-3 gap-2">
              <select
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setTopicId("");
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="none">Chung</option>
                {displayedSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <input
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="Năm (2024)"
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              />

              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ExamPaperStatus)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                {(
                  Object.keys(EXAM_PAPER_STATUS_META) as ExamPaperStatus[]
                ).map((k) => (
                  <option key={k} value={k}>
                    {EXAM_PAPER_STATUS_META[k].label}
                  </option>
                ))}
              </select>
            </div>

            {examScope === "topic" && (
              <div className="space-y-2 rounded-xl border border-teal-200 bg-teal-50/40 p-3 dark:border-teal-900 dark:bg-teal-950/20">
                <label className="block text-[11px] font-bold text-teal-800 dark:text-teal-300">
                  Đề này của bài nào?
                </label>
                <select
                  value={topicId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setTopicId(nextId);
                    const found = state.topics.find((t) => t.id === nextId);
                    if (found) setTopicLabel(found.title);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">-- Chọn bài trong đề cương --</option>
                  {modalSectionGroups.map(({ section, topics }) => (
                    <optgroup key={section.id} label={section.name}>
                      {topics.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <input
                  value={topicLabel}
                  onChange={(e) => setTopicLabel(e.target.value)}
                  placeholder="Hoặc nhập tên bài tự do nếu không có trong danh sách..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            )}

            <input
              type="url"
              value={fileUrl}
              onChange={(e) => setFileUrl(e.target.value)}
              placeholder="Link Google Drive / PDF đề thi (tùy chọn)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-500">
                  Ngày họp sửa đề
                </label>
                <input
                  type="date"
                  value={reviewDate}
                  onChange={(e) => setReviewDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-500">
                  Giờ họp sửa đề
                </label>
                <input
                  type="time"
                  value={reviewTime}
                  onChange={(e) => setReviewTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ghi chú sửa đề, đáp án cần lưu ý..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800"
            />

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl px-3 py-2 text-slate-600 dark:text-slate-300"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-surgical-700 px-4 py-2 font-semibold text-white hover:bg-surgical-800"
              >
                {editingPaper ? "Lưu thay đổi" : "Thêm đề thi"}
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
            onSubmit={handleImportSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-xs shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Import hàng loạt Đề thi</h3>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1 rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
              <p className="font-semibold">
                Mỗi dòng 1 đề theo định dạng (có thể bỏ trống các cột sau):
              </p>
              <code className="block font-mono text-[10px] text-surgical-700 dark:text-surgical-300">
                Tên đề | ngoai / san / noi / nhi / toan / tonghop | Năm | Link Drive | YYYY-MM-DD | full / bai | Tên bài
              </code>
              <p className="text-[10px] text-slate-400">
                VD: Đề Nội TQ PNT 2024 | noi | 2024 | https://drive.google.com/... | 2026-06-15 | full
              </p>
            </div>

            <div className="flex items-center justify-between">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <Upload className="h-3.5 w-3.5" />
                Chọn file .txt / .csv
                <input
                  type="file"
                  accept=".txt,.csv"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </label>
              {importMsg && (
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  {importMsg}
                </span>
              )}
            </div>

            <textarea
              rows={6}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Dán danh sách đề thi tại đây..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-800"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-xl px-3 py-2 text-slate-600 dark:text-slate-300"
              >
                Đóng
              </button>
              <button
                type="submit"
                className="rounded-xl bg-surgical-700 px-4 py-2 font-semibold text-white hover:bg-surgical-800"
              >
                Import đề thi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Import MCQ Quiz from Google Docs */}
      <ExamQuizImportModal
        open={quizImportOpen}
        onClose={() => {
          setQuizImportOpen(false);
          setQuizImportTarget(null);
        }}
        targetPaper={quizImportTarget}
        subjects={displayedSubjects}
        defaultSubjectId={displayedSubjects[0]?.id || "sub_ngoai"}
        onSaveQuiz={({ quiz, createPaperMeta }) => {
          let finalQuiz = quiz;
          if (createPaperMeta) {
            const created = addExamPaper({
              title: createPaperMeta.title,
              subjectId: createPaperMeta.subjectId,
              examScope: createPaperMeta.examScope,
              topicId: null,
              topicLabel: "",
              year: createPaperMeta.year,
              fileUrl: createPaperMeta.fileUrl,
              reviewDate: null,
              reviewTime: null,
              status: "in_progress",
              notes: `Đã import ${quiz.questions.length} câu trắc nghiệm từ Google Docs.`,
              track: activeTrack,
            });
            finalQuiz = { ...quiz, examPaperId: created.id };
          }
          const nextBank = saveQuizBankItem(finalQuiz);
          setQuizBank(nextBank);
          setActiveQuiz(finalQuiz);
        }}
      />

      {/* Interactive MCQ Quiz Runner */}
      {activeQuiz && (
        <ExamQuizRunner
          quiz={activeQuiz}
          onClose={() => setActiveQuiz(null)}
          onUpdateQuiz={(updatedQuiz) => {
            const nextBank = saveQuizBankItem(updatedQuiz);
            setQuizBank(nextBank);
            setActiveQuiz(updatedQuiz);
          }}
          onReimport={() => {
            const paper =
              visibleExamPapers.find((x) => x.id === activeQuiz.examPaperId) || null;
            setActiveQuiz(null);
            setQuizImportTarget(paper);
            setQuizImportOpen(true);
          }}
        />
      )}
    </div>
  );
}

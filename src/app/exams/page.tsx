"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FileCheck2,
  FileText,
  Play,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { ExamQuizImportModal } from "@/components/ExamQuizImportModal";
import { ExamQuizRunner } from "@/components/ExamQuizRunner";
import {
  deleteQuizBankItem,
  loadQuizAttempt,
  loadQuizBank,
  saveQuizBankItem,
  type QuizBankItem,
  type QuizQuestion,
} from "@/types/quiz";
import type { ExamPaper } from "@/types";
import { SUBJECT_COLOR_HEX } from "@/lib/utils";
import { getSupabaseClient } from "@/lib/supabase";
import {
  deleteExamQuizRow,
  fetchExamQuizzesFromCloud,
  upsertExamQuizRow,
} from "@/lib/supabaseSync";

const GENERAL_KEY = "__general_exams__";

export default function ExamsPage() {
  const {
    activeMember,
    activeTrack,
    mySubjects,
    visibleExamPapers,
    addExamPaper,
    deleteExamPaper,
    isSupabaseReady,
    localPreviewMode,
  } = useStore();

  const [search, setSearch] = useState("");
  const [openSubjects, setOpenSubjects] = useState<Record<string, boolean>>({});

  // Quiz bank & modals
  const [quizBank, setQuizBank] = useState<Record<string, QuizBankItem>>({});
  const [quizImportOpen, setQuizImportOpen] = useState(false);
  const [quizImportTarget, setQuizImportTarget] = useState<ExamPaper | null>(
    null
  );
  const [activeQuiz, setActiveQuiz] = useState<QuizBankItem | null>(null);
  const [attemptTick, setAttemptTick] = useState(0);

  // Load from localStorage + merge shared cloud quizzes for the track
  useEffect(() => {
    const local = loadQuizBank();
    setQuizBank(local);

    if (!isSupabaseReady || localPreviewMode) return;
    const client = getSupabaseClient();
    if (!client) return;

    let cancelled = false;
    void fetchExamQuizzesFromCloud(client).then((rows) => {
      if (cancelled || rows.length === 0) return;
      let merged = loadQuizBank();
      for (const row of rows) {
        const cloudTime = row.updated_at ? Date.parse(row.updated_at) : 0;
        const localItem = merged[row.exam_paper_id];
        const localTime = localItem?.importedAt
          ? Date.parse(localItem.importedAt)
          : 0;

        if (!localItem || cloudTime >= localTime) {
          const item: QuizBankItem = {
            examPaperId: row.exam_paper_id,
            title: row.title,
            subjectId: row.subject_id,
            importedAt: row.updated_at || new Date().toISOString(),
            questions: Array.isArray(row.questions)
              ? (row.questions as QuizQuestion[])
              : [],
          };
          merged = saveQuizBankItem(item);
        }
      }
      if (!cancelled) {
        setQuizBank(merged);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isSupabaseReady, localPreviewMode, activeTrack]);

  const syncQuizToCloud = (item: QuizBankItem) => {
    if (!isSupabaseReady || localPreviewMode) return;
    const client = getSupabaseClient();
    if (!client) return;
    void upsertExamQuizRow(client, {
      examPaperId: item.examPaperId,
      track: activeTrack,
      title: item.title,
      subjectId: item.subjectId,
      questions: item.questions,
      updatedBy: activeMember.id,
    });
  };

  const displayedSubjects = useMemo(
    () => [...mySubjects].sort((a, b) => a.sortOrder - b.sortOrder),
    [mySubjects]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...visibleExamPapers]
      .sort((a, b) => {
        const aHasQuiz = Boolean(quizBank[a.id]);
        const bHasQuiz = Boolean(quizBank[b.id]);
        if (aHasQuiz !== bHasQuiz) return aHasQuiz ? -1 : 1;
        return (b.year || 0) - (a.year || 0);
      })
      .filter((p) => {
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          String(p.year || "").includes(q)
        );
      });
  }, [visibleExamPapers, search, quizBank]);

  const subjectGroups = useMemo(() => {
    const groups: Array<{
      key: string;
      name: string;
      subjectId: string | null;
      papers: ExamPaper[];
    }> = displayedSubjects.map((sub) => ({
      key: sub.id,
      name: sub.name,
      subjectId: sub.id,
      papers: filtered.filter((p) => p.subjectId === sub.id),
    }));

    const generalItems = filtered.filter((p) => !p.subjectId);
    if (generalItems.length > 0) {
      groups.push({
        key: GENERAL_KEY,
        name: "Đề chung / Tổng hợp",
        subjectId: null,
        papers: generalItems,
      });
    }

    return groups.filter((g) => (search.trim() ? g.papers.length > 0 : true));
  }, [displayedSubjects, filtered, search]);

  const isSubjectOpen = (key: string) => {
    if (search.trim()) return true;
    return openSubjects[key] ?? true;
  };

  const renderPaperRow = (paper: ExamPaper) => {
    const quiz = quizBank[paper.id];
    const attempt = quiz ? loadQuizAttempt(paper.id) : null;
    const markedCount = attempt
      ? Object.keys(attempt.selectedAnswers || {}).length
      : 0;
    const editedCount = quiz
      ? quiz.questions.filter((q) => Boolean(q.editedAt)).length
      : 0;

    return (
      <div
        key={`${paper.id}-${attemptTick}`}
        className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/30"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
              {paper.title}
            </h4>
            {quiz && (
              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                {quiz.questions.length} câu
              </span>
            )}
            {markedCount > 0 && (
              <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                Đã làm {markedCount}/{quiz?.questions.length}
              </span>
            )}
            {editedCount > 0 && (
              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                Đã sửa {editedCount} câu
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {quiz ? (
            <>
              <button
                type="button"
                onClick={() => setActiveQuiz(quiz)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Play className="h-3.5 w-3.5" />
                Làm đề
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuizImportTarget(paper);
                  setQuizImportOpen(true);
                }}
                title="Nạp lại đề từ file .txt hoặc sửa thủ công"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <FileText className="h-3.5 w-3.5" />
                Nạp lại
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setQuizImportTarget(paper);
                setQuizImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
            >
              <FileText className="h-3.5 w-3.5" />
              Nạp đề (.txt / thủ công)
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (window.confirm(`Xóa đề "${paper.title}"?`)) {
                deleteExamPaper(paper.id);
                setQuizBank(deleteQuizBankItem(paper.id));
                const client = getSupabaseClient();
                if (client && isSupabaseReady && !localPreviewMode) {
                  void deleteExamQuizRow(client, paper.id);
                }
              }
            }}
            title="Xóa đề thi"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Clean Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
            <FileCheck2 className="h-5 w-5 text-surgical-600" />
            Ngân hàng Đề thi
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Đồng bộ dùng chung cho tất cả thành viên cùng khối — ai cũng có thể thêm đề, làm bài và chỉnh sửa lời giải.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setQuizImportTarget(null);
            setQuizImportOpen(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          Thêm đề thi
        </button>
      </div>

      {/* Simple Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm tên đề thi..."
          className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs focus:border-surgical-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
        />
      </div>

      {/* Subject Groups */}
      <div className="space-y-3">
        {subjectGroups.map((group) => {
          const open = isSubjectOpen(group.key);
          const colorHex = group.subjectId
            ? SUBJECT_COLOR_HEX[group.subjectId] || "#0f766e"
            : "#64748b";

          return (
            <section
              key={group.key}
              className="glass-card overflow-hidden border border-slate-200/80 dark:border-slate-800"
            >
              <button
                type="button"
                onClick={() =>
                  setOpenSubjects((prev) => ({
                    ...prev,
                    [group.key]: !open,
                  }))
                }
                className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-900/50"
              >
                <div className="flex items-center gap-2.5">
                  {open ? (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  )}
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: colorHex }}
                  />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {group.name}
                  </h3>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {group.papers.length} đề
                  </span>
                </div>
              </button>

              {open && (
                <div className="space-y-2 border-t border-slate-100 px-4 py-3 dark:border-slate-800">
                  {group.papers.length === 0 ? (
                    <p className="py-2 text-center text-xs text-slate-400">
                      Chưa có đề nào cho môn này. Bấm &ldquo;Thêm đề thi&rdquo; để tạo mới.
                    </p>
                  ) : (
                    group.papers.map(renderPaperRow)
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Add Exam Modal */}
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
              fileUrl: "",
              reviewDate: null,
              reviewTime: null,
              status: "in_progress",
              notes: "",
              track: activeTrack,
            });
            finalQuiz = { ...quiz, examPaperId: created.id };
          }
          const nextBank = saveQuizBankItem(finalQuiz);
          setQuizBank(nextBank);
          syncQuizToCloud(finalQuiz);
          setActiveQuiz(finalQuiz);
        }}
      />

      {/* Interactive Study & Annotate Runner */}
      {activeQuiz && (
        <ExamQuizRunner
          quiz={activeQuiz}
          onClose={() => {
            setActiveQuiz(null);
            setAttemptTick((t) => t + 1);
          }}
          onUpdateQuiz={(updatedQuiz) => {
            const nextBank = saveQuizBankItem(updatedQuiz);
            setQuizBank(nextBank);
            syncQuizToCloud(updatedQuiz);
            setActiveQuiz(updatedQuiz);
          }}
        />
      )}
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  FileCheck2,
  FileSpreadsheet,
  Pencil,
  Play,
  RefreshCw,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { loadQuizBank, type QuizBankItem } from "@/types/quiz";
import {
  daysBetween,
  formatDateVN,
  getTodayISO,
  isProgressCompleted,
  SUBJECT_COLOR_HEX,
  topicHref,
} from "@/lib/utils";
import { ProgressPill } from "@/components/StatusBadge";

export default function DashboardPage() {
  const {
    state,
    activeMember,
    activeTrack,
    mySubjects,
    mySections,
    myTopics,
    visibleExamPapers,
    getProgress,
    markTopicReviewed,
    updateSettings,
  } = useStore();

  const today = getTodayISO();
  const activeExamDate =
    activeTrack === "noi"
      ? state.settings.examDateNoi || state.settings.examDate
      : state.settings.examDate;
  const daysLeft = Math.max(0, daysBetween(today, activeExamDate));

  const [editingExamDate, setEditingExamDate] = useState(false);
  const [draftExamDate, setDraftExamDate] = useState(activeExamDate);
  const [quizBank, setQuizBank] = useState<Record<string, QuizBankItem>>({});

  useEffect(() => {
    setQuizBank(loadQuizBank());
  }, []);

  const overallStats = useMemo(() => {
    const total = myTopics.length;
    let completed = 0;
    let inProgress = 0;
    for (const t of myTopics) {
      const p = getProgress(activeMember.id, t.id);
      if (isProgressCompleted(p.status)) completed++;
      else if (p.status === "in_progress" || p.status === "needs_review") {
        inProgress++;
      }
    }
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, inProgress, pct };
  }, [myTopics, getProgress, activeMember.id]);

  // Top 5 topics that need attention (due for review or in_progress)
  const focusTopics = useMemo(() => {
    const list = myTopics
      .map((t) => ({ topic: t, prog: getProgress(activeMember.id, t.id) }))
      .filter(({ prog }) => {
        const isDue = Boolean(prog.nextReviewAt && prog.nextReviewAt <= today);
        return (
          isDue ||
          prog.status === "needs_review" ||
          prog.status === "in_progress"
        );
      })
      .sort((a, b) => {
        const aDue = a.prog.nextReviewAt && a.prog.nextReviewAt <= today ? 0 : 1;
        const bDue = b.prog.nextReviewAt && b.prog.nextReviewAt <= today ? 0 : 1;
        if (aDue !== bDue) return aDue - bDue;
        return (a.topic.priority === "high" ? 0 : 1) - (b.topic.priority === "high" ? 0 : 1);
      });
    return list.slice(0, 5);
  }, [myTopics, getProgress, activeMember.id, today]);

  // Top 5 recent exams (prioritize ones imported as interactive quizzes)
  const recentExams = useMemo(() => {
    return [...visibleExamPapers]
      .sort((a, b) => {
        const aHas = Boolean(quizBank[a.id]);
        const bHas = Boolean(quizBank[b.id]);
        if (aHas !== bHas) return aHas ? -1 : 1;
        return (b.year || 0) - (a.year || 0);
      })
      .slice(0, 5);
  }, [visibleExamPapers, quizBank]);

  const subjectCards = useMemo(() => {
    return [...mySubjects]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((sub) => {
        const secIds = new Set(
          mySections.filter((s) => s.subjectId === sub.id).map((s) => s.id)
        );
        const topics = myTopics.filter((t) => secIds.has(t.sectionId));
        const done = topics.filter((t) =>
          isProgressCompleted(getProgress(activeMember.id, t.id).status)
        ).length;
        const pct = topics.length > 0 ? Math.round((done / topics.length) * 100) : 0;
        const examCount = visibleExamPapers.filter(
          (p) => p.subjectId === sub.id
        ).length;
        return {
          subject: sub,
          total: topics.length,
          done,
          pct,
          examCount,
          color: SUBJECT_COLOR_HEX[sub.id] || "#0f766e",
        };
      });
  }, [mySubjects, mySections, myTopics, visibleExamPapers, getProgress, activeMember.id]);

  const readyExamCount = useMemo(
    () => visibleExamPapers.filter((p) => Boolean(quizBank[p.id])).length,
    [visibleExamPapers, quizBank]
  );

  const handleSaveExamDate = () => {
    if (!draftExamDate) return;
    if (activeTrack === "noi") {
      updateSettings({ ...state.settings, examDateNoi: draftExamDate });
    } else {
      updateSettings({ ...state.settings, examDate: draftExamDate });
    }
    setEditingExamDate(false);
  };

  return (
    <div className="space-y-6">
      {/* Compact Hero Summary Strip */}
      <section className="glass-card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
              Chào {activeMember.shortName}
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-surgical-50 px-2.5 py-0.5 text-xs font-bold text-surgical-700 dark:bg-surgical-950/60 dark:text-surgical-300">
              <CalendarDays className="h-3.5 w-3.5" />
              Còn {daysLeft} ngày
            </span>

            {editingExamDate ? (
              <div className="inline-flex items-center gap-1">
                <input
                  type="date"
                  value={draftExamDate}
                  onChange={(e) => setDraftExamDate(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={handleSaveExamDate}
                  className="rounded-md bg-emerald-600 p-1 text-white hover:bg-emerald-700"
                >
                  <Check className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingExamDate(false)}
                  className="rounded-md bg-slate-200 p-1 text-slate-600 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-200"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDraftExamDate(activeExamDate);
                  setEditingExamDate(true);
                }}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                title="Đổi ngày thi"
              >
                <span>({formatDateVN(activeExamDate)})</span>
                <Pencil className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-2 w-40 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800 sm:w-52">
                <div
                  className="h-full rounded-full bg-surgical-600 transition-all"
                  style={{ width: `${overallStats.pct}%` }}
                />
              </div>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {overallStats.completed}/{overallStats.total} bài ({overallStats.pct}%)
              </span>
            </div>
            <span className="hidden text-slate-300 dark:text-slate-700 sm:inline">•</span>
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {readyExamCount}/{visibleExamPapers.length} đề sẵn sàng làm
            </span>
          </div>
        </div>

        {/* 2 Direct Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/exams"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
          >
            <FileCheck2 className="h-4 w-4" />
            Vào Đề thi
          </Link>
          <Link
            href="/syllabus"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Mở Đề cương
          </Link>
        </div>
      </section>

      {/* 2-Column Focused Workspace: Exams + Topics to Review */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Recent Exams */}
        <section className="glass-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <FileCheck2 className="h-4 w-4 text-emerald-600" />
              Đề thi gần đây
            </h2>
            <Link
              href="/exams"
              className="inline-flex items-center gap-1 text-xs font-semibold text-surgical-700 hover:underline dark:text-surgical-300"
            >
              Xem tất cả
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          {recentExams.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              Chưa có đề thi nào. Vào mục Đề thi để thêm file .txt hoặc tạo thủ công.
            </p>
          ) : (
            <div className="space-y-2">
              {recentExams.map((paper) => {
                const quiz = quizBank[paper.id];
                return (
                  <Link
                    key={paper.id}
                    href={quiz ? `/exams?open=${paper.id}` : "/exams"}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5 transition hover:border-emerald-300 hover:bg-emerald-50/40 dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                        {paper.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {quiz ? `${quiz.questions.length} câu sẵn sàng làm` : "Chưa nạp câu hỏi"}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <Play className="h-3 w-3" />
                      Mở
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Topics to Continue / Review */}
        <section className="glass-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <BookOpen className="h-4 w-4 text-surgical-600" />
              Bài đang học &amp; cần ôn lại
            </h2>
            <Link
              href="/syllabus"
              className="inline-flex items-center gap-1 text-xs font-semibold text-surgical-700 hover:underline dark:text-surgical-300"
            >
              Đề cương
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          {focusTopics.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              Không có bài tồn đọng hôm nay. Chọn một môn bên dưới để bắt đầu học bài mới.
            </p>
          ) : (
            <div className="space-y-2">
              {focusTopics.map(({ topic, prog }) => (
                <div
                  key={topic.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <Link
                    href={topicHref(topic.id)}
                    className="min-w-0 flex-1 hover:underline"
                  >
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                      {topic.title}
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <ProgressPill status={prog.status} />
                      {prog.nextReviewAt && (
                        <span className="text-[11px] text-slate-400">
                          Ôn: {formatDateVN(prog.nextReviewAt)}
                        </span>
                      )}
                    </div>
                  </Link>

                  <button
                    type="button"
                    onClick={() => markTopicReviewed(topic.id)}
                    title="Đánh dấu đã ôn xong lượt này"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Đã ôn
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Subject Grid */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Các môn học ({subjectCards.length})
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {subjectCards.map(({ subject, total, done, pct, examCount, color }) => (
            <Link
              key={subject.id}
              href={`/syllabus?subject=${subject.id}`}
              className="glass-card group flex flex-col justify-between gap-3 p-4 transition hover:-translate-y-0.5 hover:border-surgical-300"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span className="text-[11px] font-semibold text-slate-400">
                    {examCount} đề
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-bold text-slate-900 group-hover:text-surgical-700 dark:text-white dark:group-hover:text-surgical-300">
                  {subject.name}
                </h3>
              </div>

              <div className="space-y-1.5">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: color }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    {done}/{total} bài
                  </span>
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    {pct}%
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

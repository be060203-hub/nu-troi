"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckSquare,
  Layers,
  Play,
  Save,
  Search,
  Shuffle,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import type { ExamPaper, ProgressStatus, Section, Subject, Topic } from "@/types";
import {
  mergeQuizSourceExams,
  type QuizBankItem,
  type QuizQuestion,
  type QuizSourceExam,
} from "@/types/quiz";
import {
  cn,
  normalizeVN,
  PROGRESS_STATUS_META,
  SUBJECT_COLOR_HEX,
} from "@/lib/utils";

interface TopicExamComposerModalProps {
  open: boolean;
  onClose: () => void;
  subjects: Subject[];
  sections: Section[];
  topics: Topic[];
  examPapers: ExamPaper[];
  quizBank: Record<string, QuizBankItem>;
  initialSelectedTopicIds?: string[];
  defaultSubjectId?: string;
  getProgressStatus?: (topicId: string) => ProgressStatus;
  onLaunchCustomQuiz: (payload: {
    quiz: QuizBankItem;
    saveToBank: boolean;
    subjectId: string | null;
  }) => void;
}

const QUESTION_LIMIT_OPTIONS = [0, 20, 40, 60, 100];

export function TopicExamComposerModal({
  open,
  onClose,
  subjects,
  sections,
  topics,
  examPapers,
  quizBank,
  initialSelectedTopicIds = [],
  defaultSubjectId = "all",
  getProgressStatus,
  onLaunchCustomQuiz,
}: TopicExamComposerModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [subjectFilter, setSubjectFilter] = useState<string>(defaultSubjectId);
  const [search, setSearch] = useState("");
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [questionLimit, setQuestionLimit] = useState<number>(0); // 0 = all
  const [customTitle, setCustomTitle] = useState("");

  useEffect(() => {
    if (!open) return;
    setSelectedIds(initialSelectedTopicIds);
    setSubjectFilter(defaultSubjectId || "all");
    setSearch("");
    setCustomTitle("");
    setQuestionLimit(0);
    setShuffleQuestions(true);
  }, [open, initialSelectedTopicIds, defaultSubjectId]);

  // Map topicId -> all QuizQuestions from examPapers linked to that topic
  const topicQuestionsMap = useMemo(() => {
    const map = new Map<string, QuizQuestion[]>();
    for (const paper of examPapers) {
      if (paper.examScope !== "topic" || !paper.topicId) continue;
      const quiz = quizBank[paper.id];
      if (!quiz || !quiz.questions.length) continue;
      const existing = map.get(paper.topicId) || [];
      map.set(paper.topicId, [...existing, ...quiz.questions]);
    }
    return map;
  }, [examPapers, quizBank]);

  // Map topicId -> all QuizSourceExams from examPapers linked to that topic
  const topicSourceExamsMap = useMemo(() => {
    const map = new Map<string, QuizSourceExam[]>();
    for (const paper of examPapers) {
      if (paper.examScope !== "topic" || !paper.topicId) continue;
      const quiz = quizBank[paper.id];
      if (!quiz?.sourceExams?.length) continue;
      const existing = map.get(paper.topicId) || [];
      map.set(paper.topicId, mergeQuizSourceExams([existing, quiz.sourceExams]));
    }
    return map;
  }, [examPapers, quizBank]);

  const topicMap = useMemo(
    () => new Map(topics.map((t) => [t.id, t])),
    [topics]
  );

  const sectionMap = useMemo(
    () => new Map(sections.map((s) => [s.id, s])),
    [sections]
  );

  const normQ = normalizeVN(search.trim());

  const groupedData = useMemo(() => {
    const targetSubjects =
      subjectFilter === "all"
        ? subjects
        : subjects.filter((s) => s.id === subjectFilter);

    return targetSubjects
      .map((sub) => {
        const subSections = sections
          .filter((sec) => sec.subjectId === sub.id)
          .map((sec) => {
            const secTopics = topics
              .filter((t) => t.sectionId === sec.id)
              .filter((t) => {
                if (!normQ) return true;
                return (
                  normalizeVN(t.title).includes(normQ) ||
                  normalizeVN(sec.name).includes(normQ)
                );
              });
            return { sec, topics: secTopics };
          })
          .filter((g) => g.topics.length > 0);

        return { sub, sections: subSections };
      })
      .filter((g) => g.sections.length > 0);
  }, [subjects, sections, topics, subjectFilter, normQ]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const totalSelectedQuestions = useMemo(() => {
    let total = 0;
    for (const tid of selectedIds) {
      total += topicQuestionsMap.get(tid)?.length || 0;
    }
    return total;
  }, [selectedIds, topicQuestionsMap]);

  if (!open) return null;

  const toggleTopic = (topicId: string) => {
    setSelectedIds((prev) =>
      prev.includes(topicId)
        ? prev.filter((id) => id !== topicId)
        : [...prev, topicId]
    );
  };

  const toggleSection = (secTopics: Topic[]) => {
    const available = secTopics
      .filter((t) => (topicQuestionsMap.get(t.id)?.length || 0) > 0)
      .map((t) => t.id);
    if (available.length === 0) return;
    const allPicked = available.every((id) => selectedSet.has(id));
    if (allPicked) {
      const rem = new Set(available);
      setSelectedIds((prev) => prev.filter((id) => !rem.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...available])));
    }
  };

  const selectAllAvailableInView = () => {
    const ids: string[] = [];
    for (const g of groupedData) {
      for (const s of g.sections) {
        for (const t of s.topics) {
          if ((topicQuestionsMap.get(t.id)?.length || 0) > 0) {
            ids.push(t.id);
          }
        }
      }
    }
    setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const selectStudiedTopics = () => {
    if (!getProgressStatus) return;
    const ids: string[] = [];
    for (const g of groupedData) {
      for (const s of g.sections) {
        for (const t of s.topics) {
          if ((topicQuestionsMap.get(t.id)?.length || 0) === 0) continue;
          const st = getProgressStatus(t.id);
          if (st === "round_1" || st === "round_2" || st === "mastered") {
            ids.push(t.id);
          }
        }
      }
    }
    setSelectedIds(ids);
  };

  const handleLaunch = (saveToBank: boolean) => {
    if (selectedIds.length === 0 || totalSelectedQuestions === 0) return;

    let merged: QuizQuestion[] = [];
    const selectedSubjectIds = new Set<string>();

    for (const tid of selectedIds) {
      const topic = topicMap.get(tid);
      const sec = topic ? sectionMap.get(topic.sectionId) : null;
      if (sec?.subjectId) selectedSubjectIds.add(sec.subjectId);
      const qs = topicQuestionsMap.get(tid) || [];
      for (const q of qs) {
        merged.push({
          ...q,
          id: `${tid}_${q.id}_${merged.length}`,
          sectionLabel: topic?.title || q.sectionLabel || "",
        });
      }
    }

    if (shuffleQuestions) {
      const arr = [...merged];
      for (let i = arr.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      merged = arr;
    }

    if (questionLimit > 0 && merged.length > questionLimit) {
      merged = merged.slice(0, questionLimit);
    }

    const numbered = merged.map((q, idx) => ({
      ...q,
      number: idx + 1,
    }));

    const inferredSubjectId =
      selectedSubjectIds.size === 1
        ? Array.from(selectedSubjectIds)[0]
        : subjectFilter !== "all"
        ? subjectFilter
        : null;

    const defaultTitle =
      selectedIds.length === 1
        ? `Ôn bài: ${topicMap.get(selectedIds[0])?.title || "Tùy chọn"} (${numbered.length} câu)`
        : `Đề tổng hợp ${selectedIds.length} bài (${numbered.length} câu)`;

    const mergedSourceExams = mergeQuizSourceExams(
      selectedIds.map((tid) => topicSourceExamsMap.get(tid))
    );

    const quiz: QuizBankItem = {
      examPaperId: saveToBank
        ? `ep_mix_${Date.now()}`
        : `ep_custom_mix_${Date.now()}`,
      title: customTitle.trim() || defaultTitle,
      subjectId: inferredSubjectId,
      ...(mergedSourceExams.length > 0 ? { sourceExams: mergedSourceExams } : {}),
      importedAt: new Date().toISOString(),
      questions: numbered,
    };

    onLaunchCustomQuiz({
      quiz,
      saveToBank,
      subjectId: inferredSubjectId,
    });
    onClose();
  };

  const effectiveCount =
    questionLimit > 0
      ? Math.min(questionLimit, totalSelectedQuestions)
      : totalSelectedQuestions;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-5">
      <div className="glass-card flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden bg-white dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Layers className="h-5 w-5 text-surgical-600 dark:text-sky-400" />
              Tổng hợp đề tùy chọn theo bài
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Chọn các bài vừa học xong để gộp thành 1 đề ôn tập riêng trước khi chuyển sang bài mới.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Filter & Quick Actions */}
        <div className="space-y-2.5 border-b border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSubjectFilter("all")}
              className={cn(
                "rounded-lg border px-2.5 py-1 text-xs font-semibold transition",
                subjectFilter === "all"
                  ? "border-surgical-600 bg-surgical-600 text-white dark:border-sky-500 dark:bg-sky-600"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              )}
            >
              Tất cả môn
            </button>
            {subjects.map((sub) => {
              const active = subjectFilter === sub.id;
              const dot = SUBJECT_COLOR_HEX[sub.id] || "#0284c7";
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSubjectFilter(sub.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition",
                    active
                      ? "border-surgical-600 bg-surgical-600 text-white dark:border-sky-500 dark:bg-sky-600"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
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

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm bài học hoặc chương..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            {getProgressStatus && (
              <button
                type="button"
                onClick={selectStudiedTopics}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
              >
                <Sparkles className="h-3 w-3" />
                Chọn bài đã học
              </button>
            )}
            <button
              type="button"
              onClick={selectAllAvailableInView}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              Chọn tất cả có đề
            </button>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="rounded-lg px-2 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
              >
                Bỏ chọn ({selectedIds.length})
              </button>
            )}
          </div>
        </div>

        {/* Topic Selection List */}
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {groupedData.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Không tìm thấy bài học nào khớp bộ lọc.
            </p>
          ) : (
            groupedData.map(({ sub, sections: subSections }) => (
              <div
                key={sub.id}
                className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"
              >
                <div className="flex items-center gap-2 bg-slate-100/80 px-3.5 py-2 dark:bg-slate-800/80">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{
                      backgroundColor: SUBJECT_COLOR_HEX[sub.id] || "#0284c7",
                    }}
                  />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {sub.name}
                  </span>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {subSections.map(({ sec, topics: secTopics }) => {
                    const availableInSec = secTopics.filter(
                      (t) => (topicQuestionsMap.get(t.id)?.length || 0) > 0
                    );
                    const allSecSelected =
                      availableInSec.length > 0 &&
                      availableInSec.every((t) => selectedSet.has(t.id));

                    return (
                      <div key={sec.id} className="p-3">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            {sec.name}
                          </span>
                          {availableInSec.length > 0 && (
                            <button
                              type="button"
                              onClick={() => toggleSection(secTopics)}
                              className="text-[11px] font-semibold text-surgical-600 hover:underline dark:text-sky-400"
                            >
                              {allSecSelected ? "Bỏ chọn chương" : `Chọn cả chương (${availableInSec.length} bài)`}
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {secTopics.map((topic) => {
                            const qCount =
                              topicQuestionsMap.get(topic.id)?.length || 0;
                            const hasQ = qCount > 0;
                            const checked = selectedSet.has(topic.id);
                            const st = getProgressStatus
                              ? getProgressStatus(topic.id)
                              : null;
                            const stMeta = st ? PROGRESS_STATUS_META[st] : null;

                            return (
                              <button
                                key={topic.id}
                                type="button"
                                disabled={!hasQ}
                                onClick={() => toggleTopic(topic.id)}
                                className={cn(
                                  "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition",
                                  !hasQ
                                    ? "cursor-not-allowed border-slate-100 bg-slate-50/50 opacity-50 dark:border-slate-800/60 dark:bg-slate-900/30"
                                    : checked
                                    ? "border-surgical-500 bg-surgical-50/70 text-slate-900 dark:border-sky-500 dark:bg-sky-950/50 dark:text-white"
                                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:border-slate-700"
                                )}
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  {checked ? (
                                    <CheckSquare className="h-4 w-4 shrink-0 text-surgical-600 dark:text-sky-400" />
                                  ) : (
                                    <Square className="h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600" />
                                  )}
                                  <span className="truncate font-medium">
                                    {topic.title}
                                  </span>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                  {stMeta && st !== "not_started" && (
                                    <span
                                      className={cn(
                                        "hidden rounded-full border px-1.5 py-0.5 text-[9px] font-semibold sm:inline-block",
                                        stMeta.bgClass,
                                        stMeta.textClass
                                      )}
                                    >
                                      {stMeta.shortLabel}
                                    </span>
                                  )}
                                  <span
                                    className={cn(
                                      "rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                                      hasQ
                                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                        : "bg-slate-100 text-slate-400 dark:bg-slate-800"
                                    )}
                                  >
                                    {hasQ ? `${qCount} câu` : "Chưa nạp"}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Options & Footer */}
        <div className="space-y-3 border-t border-slate-200 bg-slate-50/90 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-950/70">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <input
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Tên đề tổng hợp (tùy chọn)..."
              className="min-w-[180px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />

            <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-surgical-600"
              />
              <Shuffle className="h-3.5 w-3.5 text-slate-400" />
              Xáo trộn câu hỏi
            </label>

            <div className="inline-flex items-center gap-1">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Số câu:
              </span>
              {QUESTION_LIMIT_OPTIONS.map((lim) => (
                <button
                  key={lim}
                  type="button"
                  onClick={() => setQuestionLimit(lim)}
                  className={cn(
                    "rounded-md border px-2 py-0.5 text-[11px] font-semibold transition",
                    questionLimit === lim
                      ? "border-surgical-600 bg-surgical-600 text-white dark:border-sky-500 dark:bg-sky-600"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  )}
                >
                  {lim === 0 ? "Tất cả" : lim}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-600 dark:text-slate-300">
              Đã chọn <strong>{selectedIds.length}</strong> bài · Tổng{" "}
              <strong className="text-emerald-600 dark:text-emerald-400">
                {effectiveCount}
              </strong>
              {totalSelectedQuestions > effectiveCount
                ? ` / ${totalSelectedQuestions}`
                : ""}{" "}
              câu hỏi
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={effectiveCount === 0}
                onClick={() => handleLaunch(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-surgical-300 bg-white px-3.5 py-2 text-xs font-semibold text-surgical-700 hover:bg-surgical-50 disabled:opacity-40 dark:border-sky-700 dark:bg-slate-900 dark:text-sky-300 dark:hover:bg-sky-950/50"
              >
                <Save className="h-3.5 w-3.5" />
                Lưu thành đề &amp; Làm
              </button>
              <button
                type="button"
                disabled={effectiveCount === 0}
                onClick={() => handleLaunch(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5" />
                Làm ngay ({effectiveCount} câu)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

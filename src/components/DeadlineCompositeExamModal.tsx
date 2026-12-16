"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Download,
  FileUp,
  Layers,
  Shuffle,
  Sparkles,
  X,
} from "lucide-react";
import type { ExamPaper, Topic } from "@/types";
import {
  mergeQuizSourceExams,
  type QuizBankItem,
  type QuizQuestion,
  type QuizSourceExam,
} from "@/types/quiz";
import { parseQuizFromText } from "@/lib/examQuizParser";
import {
  downloadSampleTxtTemplate,
  exportQuizToMarkdown,
} from "@/lib/examQuizExporter";
import {
  AI_SKILL_DE_THI_FILENAME,
  AI_SKILL_DE_THI_MD,
  downloadTextFile,
  EXAM_QUIZ_MD_TEMPLATE,
} from "@/lib/txtTemplatesAndSkills";
import { cn, formatDateVN } from "@/lib/utils";

interface DeadlineCompositeExamModalProps {
  open: boolean;
  onClose: () => void;
  dateISO: string | null;
  subjectId: string | null;
  subjectName: string;
  topicsInGroup: Topic[];
  papersByTopicId: Map<string, ExamPaper[]>;
  quizBank: Record<string, QuizBankItem>;
  onCreateFromSelection: (opts: {
    selectedTopics: Topic[];
    title: string;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
  }) => void;
  onImportMarkdownExam: (opts: {
    title: string;
    questions: QuizQuestion[];
    year: number | null;
    sourceExams?: QuizSourceExam[];
  }) => void;
}

export function DeadlineCompositeExamModal({
  open,
  onClose,
  dateISO,
  subjectName,
  topicsInGroup,
  papersByTopicId,
  quizBank,
  onCreateFromSelection,
  onImportMarkdownExam,
}: DeadlineCompositeExamModalProps) {
  const [activeTab, setActiveTab] = useState<"select" | "import">("select");

  // Tab 1: Select exams in deadline
  const [selectedTopicIds, setSelectedTopicIds] = useState<Set<string>>(
    () => new Set()
  );
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [customTitle, setCustomTitle] = useState("");

  // Tab 2: Import .md
  const [importTitle, setImportTitle] = useState("");
  const [rawMdText, setRawMdText] = useState("");
  const mdFileRef = useRef<HTMLInputElement>(null);

  const deadlineLabel = dateISO
    ? `Deadline ${formatDateVN(dateISO)}`
    : "Chưa đặt deadline";
  const subjectSuffix = subjectName ? ` — ${subjectName}` : "";
  const defaultTitle = `Đề tổng hợp ${deadlineLabel}${subjectSuffix}`;

  const topicStats = useMemo(() => {
    return topicsInGroup.map((topic) => {
      const papers = papersByTopicId.get(topic.id) || [];
      const quizzes = papers
        .map((p) => quizBank[p.id])
        .filter((q): q is QuizBankItem => Boolean(q && q.questions.length > 0));
      const questionCount = quizzes.reduce(
        (sum, q) => sum + q.questions.length,
        0
      );
      return {
        topic,
        papers,
        quizzes,
        questionCount,
      };
    });
  }, [topicsInGroup, papersByTopicId, quizBank]);

  useEffect(() => {
    if (!open) return;
    const available = new Set(
      topicStats.filter((ts) => ts.questionCount > 0).map((ts) => ts.topic.id)
    );
    setSelectedTopicIds(available);
    setShuffleQuestions(true);
    setShuffleOptions(true);
    setCustomTitle(defaultTitle);
    setImportTitle(defaultTitle);
    setRawMdText("");
    setActiveTab(available.size > 0 ? "select" : "import");
  }, [open, dateISO, subjectName]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedTopics = useMemo(
    () => topicsInGroup.filter((t) => selectedTopicIds.has(t.id)),
    [topicsInGroup, selectedTopicIds]
  );

  const selectedQuestionCount = useMemo(
    () =>
      topicStats
        .filter((ts) => selectedTopicIds.has(ts.topic.id))
        .reduce((sum, ts) => sum + ts.questionCount, 0),
    [topicStats, selectedTopicIds]
  );

  const parsedImport = useMemo(() => {
    if (!rawMdText.trim()) return null;
    return parseQuizFromText(rawMdText);
  }, [rawMdText]);

  if (!open) return null;

  const handleUploadMdFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      setRawMdText(txt);
      const parsed = parseQuizFromText(txt);
      if (parsed.metadata.title) {
        setImportTitle(parsed.metadata.title);
      }
    } catch {
      // ignore
    }
    e.target.value = "";
  };

  const handleExportTopicMd = (
    topic: Topic,
    quizzes: QuizBankItem[],
    papers: ExamPaper[]
  ) => {
    if (quizzes.length === 0) return;
    if (quizzes.length === 1) {
      exportQuizToMarkdown(quizzes[0], {
        subjectName,
        examScopeLabel: "Theo bài",
        year: papers[0]?.year || null,
      });
      return;
    }
    const mergedQuestions: QuizQuestion[] = [];
    for (const qz of quizzes) {
      for (const q of qz.questions) {
        mergedQuestions.push({
          ...q,
          number: mergedQuestions.length + 1,
        });
      }
    }
    const mergedSourceExams = mergeQuizSourceExams(
      quizzes.map((qz) => qz.sourceExams)
    );
    exportQuizToMarkdown(
      {
        examPaperId: quizzes[0].examPaperId,
        title: topic.title,
        subjectId: quizzes[0].subjectId,
        ...(mergedSourceExams.length > 0 ? { sourceExams: mergedSourceExams } : {}),
        importedAt: quizzes[0].importedAt,
        questions: mergedQuestions,
      },
      {
        subjectName,
        examScopeLabel: "Theo bài",
        year: papers[0]?.year || null,
      }
    );
  };

  const handleSubmitSelection = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedQuestionCount === 0) return;
    onCreateFromSelection({
      selectedTopics,
      title: customTitle.trim() || defaultTitle,
      shuffleQuestions,
      shuffleOptions,
    });
    onClose();
  };

  const handleSubmitImport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedImport || parsedImport.questions.length === 0) return;
    const finalTitle =
      importTitle.trim() || parsedImport.metadata.title || defaultTitle;
    onImportMarkdownExam({
      title: finalTitle,
      questions: parsedImport.questions,
      year: parsedImport.metadata.year,
      sourceExams:
        parsedImport.metadata.sourceExams.length > 0
          ? parsedImport.metadata.sourceExams
          : undefined,
    });
    onClose();
  };

  const availableTopicCount = topicStats.filter(
    (ts) => ts.questionCount > 0
  ).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Layers className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Tạo đề tổng hợp · {deadlineLabel}
            </h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <CalendarClock className="h-3.5 w-3.5 text-amber-500" />
              <span>
                {subjectName || "Môn học"} · {topicsInGroup.length} bài trong mốc
                deadline
              </span>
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

        {/* 2 Mode Tabs */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-slate-200 bg-slate-50 px-5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={() => setActiveTab("select")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition",
              activeTab === "select"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-white text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white"
            )}
          >
            <Shuffle className="h-3.5 w-3.5" />
            Chọn đề trong deadline để xáo
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("import")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition",
              activeTab === "import"
                ? "bg-sky-600 text-white shadow-xs"
                : "bg-white text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white"
            )}
          >
            <FileUp className="h-3.5 w-3.5" />
            Import đề .md theo form đề
          </button>
        </div>

        {/* Tab 1: Select & Shuffle */}
        {activeTab === "select" ? (
          <form
            onSubmit={handleSubmitSelection}
            className="flex min-h-0 flex-1 flex-col gap-3 p-5"
          >
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Tên đề tổng hợp
              </label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder={defaultTitle}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Chọn bài muốn gộp ({selectedTopics.length}/{availableTopicCount}{" "}
                bài có đề):
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedTopicIds(
                      new Set(
                        topicStats
                          .filter((ts) => ts.questionCount > 0)
                          .map((ts) => ts.topic.id)
                      )
                    )
                  }
                  className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Chọn tất cả có đề
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTopicIds(new Set())}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  Bỏ chọn
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
              {topicStats.map(({ topic, papers, quizzes, questionCount }) => {
                const hasQuiz = questionCount > 0;
                const checked = selectedTopicIds.has(topic.id);
                return (
                  <div
                    key={topic.id}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition",
                      !hasQuiz
                        ? "border-slate-200/60 bg-slate-50/60 opacity-60 dark:border-slate-800/70 dark:bg-slate-900/40"
                        : checked
                        ? "border-emerald-500/60 bg-emerald-50/70 dark:border-emerald-500/50 dark:bg-emerald-950/30"
                        : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:bg-slate-800"
                    )}
                  >
                    <button
                      type="button"
                      disabled={!hasQuiz}
                      onClick={() => {
                        setSelectedTopicIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(topic.id)) next.delete(topic.id);
                          else next.add(topic.id);
                          return next;
                        });
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className={cn(
                          "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                          !hasQuiz
                            ? "border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
                            : checked
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-300 dark:border-slate-600"
                        )}
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                      <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                        {topic.title}
                      </span>
                      {hasQuiz ? (
                        <span className="shrink-0 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                          {questionCount} câu
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          Chưa có đề
                        </span>
                      )}
                    </button>

                    {hasQuiz && (
                      <button
                        type="button"
                        onClick={() =>
                          handleExportTopicMd(topic, quizzes, papers)
                        }
                        title="Xuất đề gốc của bài này ra file .md"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300"
                      >
                        <Download className="h-3 w-3" />
                        Xuất .md
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Shuffle options */}
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/50">
              <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                Xáo trộn thứ tự câu hỏi
              </label>
              <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={shuffleOptions}
                  onChange={(e) => setShuffleOptions(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                Xáo trộn đáp án A / B / C / D
              </label>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Tổng hợp:{" "}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {selectedQuestionCount} câu
                </strong>{" "}
                từ {selectedTopics.length} bài
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={selectedQuestionCount === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-40"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  Tạo đề tổng hợp ({selectedQuestionCount} câu)
                </button>
              </div>
            </div>
          </form>
        ) : (
          /* Tab 2: Import .md exam */
          <form
            onSubmit={handleSubmitImport}
            className="flex min-h-0 flex-1 flex-col gap-3 p-5"
          >
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Tên đề tổng hợp
              </label>
              <input
                type="text"
                value={importTitle}
                onChange={(e) => setImportTitle(e.target.value)}
                placeholder={defaultTitle}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/60">
              <input
                ref={mdFileRef}
                type="file"
                accept=".md,.txt"
                onChange={handleUploadMdFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => mdFileRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
              >
                <FileUp className="h-3.5 w-3.5" />
                Chọn file .md
              </button>
              <button
                type="button"
                onClick={() => downloadSampleTxtTemplate(EXAM_QUIZ_MD_TEMPLATE)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                Tải mẫu (.md)
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(AI_SKILL_DE_THI_FILENAME, AI_SKILL_DE_THI_MD)
                }
                className="inline-flex items-center gap-1 rounded-lg border border-purple-400/50 bg-purple-500/15 px-2.5 py-1.5 text-xs font-semibold text-purple-700 hover:bg-purple-500/25 dark:text-purple-300"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Tải SKILL.md
              </button>
            </div>

            <textarea
              rows={8}
              required
              value={rawMdText}
              onChange={(e) => setRawMdText(e.target.value)}
              placeholder={`Dán nội dung đề thi tổng hợp chuẩn form .md (hoặc chọn file .md ở trên)...\n\n### Câu 1. ...\nA. ...\nB. ...\nC. ...\nD. ...\nĐáp án: B\nGiải thích: ...\nNguồn đề: ...\nNguồn tài liệu: ...`}
              className="min-h-[180px] flex-1 resize-y rounded-xl border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />

            {parsedImport && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/70">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    Nhận diện được:{" "}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      {parsedImport.questions.length} câu hỏi
                    </strong>
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Có đáp án:{" "}
                    {
                      parsedImport.questions.filter((q) =>
                        Boolean(q.correctAnswer)
                      ).length
                    }
                    /{parsedImport.questions.length}
                  </span>
                </div>
                {parsedImport.warnings.length > 0 && (
                  <div className="mt-1.5 space-y-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                    {parsedImport.warnings.slice(0, 3).map((w, i) => (
                      <p key={i} className="flex items-center gap-1">
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        {w}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={!parsedImport || parsedImport.questions.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-sky-700 disabled:opacity-40"
              >
                <FileUp className="h-3.5 w-3.5" />
                Import &amp; Làm đề ({parsedImport?.questions.length || 0} câu)
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Flag,
  Highlighter,
  RotateCcw,
  Send,
  Strikethrough,
  X,
  XCircle,
} from "lucide-react";
import type { QuizAttempt, QuizBankItem, QuizOptionKey, QuizQuestion } from "@/types/quiz";
import { loadQuizAttempt, saveQuizAttempt } from "@/types/quiz";
import { exportQuizToGoogleDoc, exportQuizToGoogleSheetCsv } from "@/lib/examQuizExporter";
import { cn } from "@/lib/utils";

const OPTION_KEYS: QuizOptionKey[] = ["A", "B", "C", "D"];

interface ExamQuizRunnerProps {
  quiz: QuizBankItem;
  onClose: () => void;
  onReimport?: () => void;
}

function renderHighlightedStem(stem: string, phrases: string[]) {
  if (!phrases || phrases.length === 0) return stem;
  let parts: Array<string | React.ReactNode> = [stem];

  phrases.forEach((phrase, pIdx) => {
    if (!phrase.trim()) return;
    const nextParts: Array<string | React.ReactNode> = [];
    parts.forEach((part, idx) => {
      if (typeof part !== "string") {
        nextParts.push(part);
        return;
      }
      const split = part.split(phrase);
      split.forEach((seg, sIdx) => {
        if (seg) nextParts.push(seg);
        if (sIdx < split.length - 1) {
          nextParts.push(
            <mark
              key={`hl-${pIdx}-${idx}-${sIdx}`}
              className="rounded bg-yellow-200 px-1 py-0.5 text-slate-900 dark:bg-yellow-400/80 dark:text-slate-950"
            >
              {phrase}
            </mark>
          );
        }
      });
    });
    parts = nextParts;
  });

  return parts;
}

export function ExamQuizRunner({ quiz, onClose, onReimport }: ExamQuizRunnerProps) {
  const [attempt, setAttempt] = useState<QuizAttempt>(() =>
    loadQuizAttempt(quiz.examPaperId)
  );
  const [filter, setFilter] = useState<"all" | "unanswered" | "wrong" | "flagged">("all");
  const [highlightHint, setHighlightHint] = useState<string | null>(null);

  useEffect(() => {
    saveQuizAttempt(attempt);
  }, [attempt]);

  const stats = useMemo(() => {
    const total = quiz.questions.length;
    let answered = 0;
    let correct = 0;
    let wrong = 0;
    for (const q of quiz.questions) {
      const picked = attempt.selectedAnswers[q.id];
      if (picked) {
        answered++;
        if (q.correctAnswer) {
          if (picked === q.correctAnswer) correct++;
          else wrong++;
        }
      }
    }
    return {
      total,
      answered,
      correct,
      wrong,
      pct: total > 0 ? Math.round((correct / total) * 100) : 0,
    };
  }, [quiz.questions, attempt.selectedAnswers]);

  const isQuestionRevealed = (qId: string) => {
    if (attempt.submitted) return true;
    if (attempt.mode === "exam") return false;
    if (attempt.revealedQuestionIds.includes(qId)) return true;
    if (attempt.autoReveal && attempt.selectedAnswers[qId]) return true;
    return false;
  };

  const selectOption = (q: QuizQuestion, opt: QuizOptionKey) => {
    if (attempt.submitted) return;
    setAttempt((prev) => ({
      ...prev,
      selectedAnswers: { ...prev.selectedAnswers, [q.id]: opt },
      revealedQuestionIds:
        prev.mode === "practice" && prev.autoReveal && !prev.revealedQuestionIds.includes(q.id)
          ? [...prev.revealedQuestionIds, q.id]
          : prev.revealedQuestionIds,
    }));
  };

  const toggleStrike = (qId: string, opt: QuizOptionKey) => {
    setAttempt((prev) => {
      const cur = prev.struckOptions[qId] || [];
      const next = cur.includes(opt) ? cur.filter((x) => x !== opt) : [...cur, opt];
      return { ...prev, struckOptions: { ...prev.struckOptions, [qId]: next } };
    });
  };

  const toggleFlag = (qId: string) => {
    setAttempt((prev) => {
      const exists = prev.flaggedQuestionIds.includes(qId);
      return {
        ...prev,
        flaggedQuestionIds: exists
          ? prev.flaggedQuestionIds.filter((id) => id !== qId)
          : [...prev.flaggedQuestionIds, qId],
      };
    });
  };

  const toggleReveal = (qId: string) => {
    setAttempt((prev) => {
      const exists = prev.revealedQuestionIds.includes(qId);
      return {
        ...prev,
        revealedQuestionIds: exists
          ? prev.revealedQuestionIds.filter((id) => id !== qId)
          : [...prev.revealedQuestionIds, qId],
      };
    });
  };

  const handleHighlightSelection = (q: QuizQuestion) => {
    const sel = window.getSelection()?.toString().trim() || "";
    if (!sel) {
      setHighlightHint("Hãy bôi đen 1 cụm từ trong câu hỏi trước, rồi bấm nút Highlight.");
      setTimeout(() => setHighlightHint(null), 3000);
      return;
    }
    if (!q.stem.includes(sel)) {
      setHighlightHint("Cụm từ bôi đen không nằm trong phần đề bài của câu này.");
      setTimeout(() => setHighlightHint(null), 3000);
      return;
    }
    setAttempt((prev) => {
      const cur = prev.highlightedPhrases[q.id] || [];
      if (cur.includes(sel)) return prev;
      return {
        ...prev,
        highlightedPhrases: { ...prev.highlightedPhrases, [q.id]: [...cur, sel] },
      };
    });
    window.getSelection()?.removeAllRanges();
  };

  const removeHighlight = (qId: string, phrase: string) => {
    setAttempt((prev) => ({
      ...prev,
      highlightedPhrases: {
        ...prev.highlightedPhrases,
        [qId]: (prev.highlightedPhrases[qId] || []).filter((p) => p !== phrase),
      },
    }));
  };

  const handleReset = () => {
    if (!window.confirm("Làm lại đề này từ đầu? Các đáp án đã chọn sẽ được xóa.")) return;
    setAttempt({
      examPaperId: quiz.examPaperId,
      selectedAnswers: {},
      struckOptions: {},
      flaggedQuestionIds: [],
      highlightedPhrases: {},
      revealedQuestionIds: [],
      mode: attempt.mode,
      autoReveal: attempt.autoReveal,
      submitted: false,
      updatedAt: new Date().toISOString(),
    });
  };

  const visibleQuestions = useMemo(() => {
    return quiz.questions.filter((q) => {
      const picked = attempt.selectedAnswers[q.id];
      if (filter === "unanswered") return !picked;
      if (filter === "wrong") return !!picked && !!q.correctAnswer && picked !== q.correctAnswer;
      if (filter === "flagged") return attempt.flaggedQuestionIds.includes(q.id);
      return true;
    });
  }, [quiz.questions, attempt.selectedAnswers, attempt.flaggedQuestionIds, filter]);

  const scrollToQuestion = (qId: string) => {
    const el = document.getElementById(`quiz-q-${qId}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-100 dark:bg-slate-950">
      {/* Top Action Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-slate-900 dark:text-white sm:text-base">
              {quiz.title}
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
              <span>
                Đã làm: <strong className="font-mono">{stats.answered}/{stats.total}</strong>
              </span>
              {(attempt.submitted || attempt.mode === "practice") && (
                <span>
                  · Đúng: <strong className="font-mono text-emerald-600">{stats.correct}</strong> · Sai:{" "}
                  <strong className="font-mono text-rose-600">{stats.wrong}</strong> ({stats.pct}%)
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mode switch */}
            <div className="flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-semibold dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setAttempt((p) => ({ ...p, mode: "practice" }))}
                className={cn(
                  "rounded-lg px-2.5 py-1 transition",
                  attempt.mode === "practice"
                    ? "bg-white text-surgical-700 shadow-sm dark:bg-slate-700 dark:text-white"
                    : "text-slate-500"
                )}
              >
                Luyện tập
              </button>
              <button
                type="button"
                onClick={() => setAttempt((p) => ({ ...p, mode: "exam", submitted: false }))}
                className={cn(
                  "rounded-lg px-2.5 py-1 transition",
                  attempt.mode === "exam"
                    ? "bg-white text-rose-600 shadow-sm dark:bg-slate-700 dark:text-white"
                    : "text-slate-500"
                )}
              >
                Thi thử
              </button>
            </div>

            {attempt.mode === "practice" && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-1 text-[11px] font-medium dark:border-slate-700">
                <input
                  type="checkbox"
                  checked={attempt.autoReveal}
                  onChange={(e) =>
                    setAttempt((p) => ({ ...p, autoReveal: e.target.checked }))
                  }
                  className="rounded border-slate-300"
                />
                Hiện đáp án ngay khi chọn
              </label>
            )}

            {attempt.mode === "exam" && !attempt.submitted && (
              <button
                type="button"
                onClick={() => setAttempt((p) => ({ ...p, submitted: true }))}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Send className="h-3.5 w-3.5" /> Nộp bài &amp; Chấm điểm
              </button>
            )}

            {/* Export Google Docs & Sheets */}
            <button
              type="button"
              onClick={() => exportQuizToGoogleDoc(quiz, attempt)}
              title="Xuất file Word/HTML mở trực tiếp trên Google Docs"
              className="inline-flex items-center gap-1 rounded-xl border border-surgical-200 bg-surgical-50 px-2.5 py-1.5 text-xs font-semibold text-surgical-700 hover:bg-surgical-100 dark:border-surgical-800 dark:bg-surgical-950/60 dark:text-surgical-300"
            >
              <FileText className="h-3.5 w-3.5" /> Xuất Docs
            </button>
            <button
              type="button"
              onClick={() => exportQuizToGoogleSheetCsv(quiz, attempt)}
              title="Xuất file CSV mở trực tiếp trên Google Sheets"
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Xuất Sheets
            </button>

            {onReimport && (
              <button
                type="button"
                onClick={onReimport}
                className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
              >
                Nạp lại đề
              </button>
            )}
            <button
              type="button"
              onClick={handleReset}
              title="Làm lại từ đầu"
              className="rounded-xl border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200"
            >
              <X className="inline h-3.5 w-3.5" /> Đóng
            </button>
          </div>
        </div>
      </header>

      {highlightHint && (
        <div className="bg-amber-100 px-4 py-1.5 text-center text-xs font-semibold text-amber-900 dark:bg-amber-900/60 dark:text-amber-100">
          {highlightHint}
        </div>
      )}

      {/* Main Split Area */}
      <div className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-5 overflow-hidden p-4 lg:grid-cols-12">
        {/* Questions List */}
        <div className="space-y-4 overflow-y-auto pr-1 lg:col-span-9">
          {visibleQuestions.length === 0 ? (
            <div className="glass-card p-8 text-center text-xs text-slate-500">
              Không có câu hỏi nào khớp với bộ lọc hiện tại.
            </div>
          ) : (
            visibleQuestions.map((q) => {
              const picked = attempt.selectedAnswers[q.id];
              const revealed = isQuestionRevealed(q.id);
              const flagged = attempt.flaggedQuestionIds.includes(q.id);
              const struck = attempt.struckOptions[q.id] || [];
              const phrases = attempt.highlightedPhrases[q.id] || [];

              return (
                <div
                  key={q.id}
                  id={`quiz-q-${q.id}`}
                  className="glass-card scroll-mt-4 p-5"
                >
                  {/* Question Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-surgical-700 px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                        Câu {q.number}
                      </span>
                      {q.questionSource && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          Nguồn đề: {q.questionSource}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleHighlightSelection(q)}
                        title="Bôi đen chữ trong câu hỏi rồi bấm để tô vàng Highlight"
                        className="inline-flex items-center gap-1 rounded-lg border border-yellow-300 bg-yellow-50 px-2 py-1 text-[11px] font-semibold text-yellow-800 hover:bg-yellow-100 dark:border-yellow-700 dark:bg-yellow-950/40 dark:text-yellow-300"
                      >
                        <Highlighter className="h-3.5 w-3.5" /> Highlight
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFlag(q.id)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition",
                          flagged
                            ? "border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                            : "border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700"
                        )}
                      >
                        <Flag className="h-3.5 w-3.5" />
                        {flagged ? "Đã gắn cờ" : "Gắn cờ"}
                      </button>
                    </div>
                  </div>

                  {/* Stem */}
                  <p className="mt-3 text-sm font-semibold leading-relaxed text-slate-900 dark:text-slate-100">
                    {renderHighlightedStem(q.stem, phrases)}
                  </p>

                  {phrases.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-semibold text-slate-400">Đã highlight:</span>
                      {phrases.map((ph) => (
                        <button
                          key={ph}
                          type="button"
                          onClick={() => removeHighlight(q.id, ph)}
                          title="Bấm để bỏ highlight"
                          className="inline-flex items-center gap-1 rounded-full bg-yellow-100 px-2 py-0.5 text-[11px] font-medium text-yellow-900 hover:bg-yellow-200"
                        >
                          {ph} <X className="h-3 w-3" />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* 4 Options A B C D */}
                  <div className="mt-4 space-y-2">
                    {OPTION_KEYS.map((key) => {
                      const isSelected = picked === key;
                      const isCorrectOpt = q.correctAnswer === key;
                      const isStruck = struck.includes(key);

                      let boxStyle =
                        "border-slate-200 bg-white hover:border-surgical-400 dark:border-slate-700 dark:bg-slate-900";
                      if (revealed) {
                        if (isCorrectOpt) {
                          boxStyle =
                            "border-emerald-500 bg-emerald-50/90 text-emerald-950 dark:border-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-100";
                        } else if (isSelected && !isCorrectOpt) {
                          boxStyle =
                            "border-rose-500 bg-rose-50/90 text-rose-950 dark:border-rose-600 dark:bg-rose-950/50 dark:text-rose-100";
                        }
                      } else if (isSelected) {
                        boxStyle =
                          "border-yellow-500 bg-yellow-50 ring-2 ring-yellow-300/60 dark:border-yellow-500 dark:bg-yellow-950/40";
                      }

                      return (
                        <div
                          key={key}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 transition",
                            boxStyle
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => selectOption(q, key)}
                            className="flex flex-1 items-start gap-2.5 text-left text-sm"
                          >
                            <span
                              className={cn(
                                "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold",
                                revealed && isCorrectOpt
                                  ? "bg-emerald-600 text-white"
                                  : revealed && isSelected && !isCorrectOpt
                                  ? "bg-rose-600 text-white"
                                  : isSelected
                                  ? "bg-yellow-500 text-slate-950"
                                  : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              )}
                            >
                              {key}
                            </span>
                            <span
                              className={cn(
                                "leading-relaxed",
                                isStruck && "line-through opacity-50"
                              )}
                            >
                              {q.options[key] || "(Trống)"}
                            </span>
                          </button>

                          <div className="flex shrink-0 items-center gap-1">
                            {revealed && isCorrectOpt && (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            )}
                            {revealed && isSelected && !isCorrectOpt && (
                              <XCircle className="h-4 w-4 text-rose-600" />
                            )}
                            {!attempt.submitted && (
                              <button
                                type="button"
                                onClick={() => toggleStrike(q.id, key)}
                                title="Gạch bỏ phương án nhiễu"
                                className={cn(
                                  "rounded-lg p-1 text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800",
                                  isStruck && "text-rose-500"
                                )}
                              >
                                <Strikethrough className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Manual Reveal Button (Practice mode) */}
                  {attempt.mode === "practice" && !attempt.submitted && (
                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() => toggleReveal(q.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-surgical-600 hover:underline dark:text-surgical-400"
                      >
                        {revealed ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" /> Ẩn đáp án &amp; giải thích
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" /> Xem đáp án &amp; giải thích
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* Answer & Detailed Explanation Drawer */}
                  {revealed && (
                    <div className="mt-3 rounded-xl border border-teal-200 bg-teal-50/60 p-4 text-xs dark:border-teal-800 dark:bg-teal-950/30">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-emerald-600 px-2 py-0.5 font-mono font-bold text-white">
                          Đáp án đúng: {q.correctAnswer || "Chưa cập nhật"}
                        </span>
                        {picked && q.correctAnswer && (
                          <span
                            className={cn(
                              "font-bold",
                              picked === q.correctAnswer ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"
                            )}
                          >
                            {picked === q.correctAnswer
                              ? "Bạn chọn chính xác!"
                              : `Bạn chọn ${picked} (chưa đúng)`}
                          </span>
                        )}
                      </div>

                      {q.explanation ? (
                        <p className="mt-2 whitespace-pre-line leading-relaxed text-slate-800 dark:text-slate-200">
                          <strong>Giải thích chi tiết:</strong> {q.explanation}
                        </p>
                      ) : (
                        <p className="mt-2 italic text-slate-500">
                          Chưa có giải thích chi tiết cho câu này.
                        </p>
                      )}

                      {(q.referenceSource || q.questionSource) && (
                        <div className="mt-2.5 flex flex-col gap-1 border-t border-teal-200/70 pt-2 text-[11px] dark:border-teal-800/70">
                          {q.referenceSource && (
                            <div className="flex items-start gap-1.5 font-semibold text-teal-800 dark:text-teal-300">
                              <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span>Nguồn tài liệu đối chiếu: {q.referenceSource}</span>
                            </div>
                          )}
                          {q.questionSource && (
                            <div className="text-slate-500">
                              Vị trí trong đề gốc: {q.questionSource}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Right Sidebar: Question Navigator & Filter */}
        <aside className="hidden flex-col gap-3 overflow-y-auto lg:col-span-3 lg:flex">
          <div className="glass-card p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Bộ lọc câu hỏi
            </h3>
            <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px] font-semibold">
              {(
                [
                  { id: "all", label: `Tất cả (${quiz.questions.length})` },
                  { id: "unanswered", label: `Chưa làm (${stats.total - stats.answered})` },
                  { id: "wrong", label: `Làm sai (${stats.wrong})` },
                  { id: "flagged", label: `Gắn cờ (${attempt.flaggedQuestionIds.length})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    "rounded-lg border px-2 py-1.5 text-center transition",
                    filter === f.id
                      ? "border-surgical-600 bg-surgical-600 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="glass-card flex-1 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Danh sách câu ({quiz.questions.length})
            </h3>
            <div className="mt-3 grid grid-cols-5 gap-1.5">
              {quiz.questions.map((q) => {
                const picked = attempt.selectedAnswers[q.id];
                const revealed = isQuestionRevealed(q.id);
                const flagged = attempt.flaggedQuestionIds.includes(q.id);
                let cls =
                  "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300";
                if (revealed && picked && q.correctAnswer) {
                  cls =
                    picked === q.correctAnswer
                      ? "border-emerald-500 bg-emerald-500 text-white"
                      : "border-rose-500 bg-rose-500 text-white";
                } else if (picked) {
                  cls = "border-yellow-500 bg-yellow-300 text-slate-950";
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => scrollToQuestion(q.id)}
                    className={cn(
                      "relative flex h-8 items-center justify-center rounded-lg border font-mono text-xs font-bold transition hover:scale-105",
                      cls
                    )}
                  >
                    {q.number}
                    {flagged && (
                      <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-900" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

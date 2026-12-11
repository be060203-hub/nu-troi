"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BookMarked,
  Check,
  ChevronDown,
  ChevronUp,
  Eraser,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Flag,
  Highlighter,
  Pencil,
  Save,
  Search,
  StickyNote,
  Upload,
  X,
} from "lucide-react";
import {
  exportQuizToGoogleDoc,
  exportQuizToGoogleSheetCsv,
} from "@/lib/examQuizExporter";
import {
  loadQuizAttempt,
  saveQuizAttempt,
  saveQuizBankItem,
  type HighlightColor,
  type QuizAttempt,
  type QuizBankItem,
  type QuizOptionKey,
  type QuizQuestion,
  type TextHighlight,
} from "@/types/quiz";

interface ExamQuizRunnerProps {
  quiz: QuizBankItem;
  onClose: () => void;
  onReimport?: () => void;
  onUpdateQuiz?: (updated: QuizBankItem) => void;
}

const OPTION_KEYS: QuizOptionKey[] = ["A", "B", "C", "D"];

const HIGHLIGHT_STYLES: Record<
  HighlightColor,
  { label: string; markClass: string; dotClass: string; rowClass: string }
> = {
  yellow: {
    label: "Vàng",
    markClass: "bg-amber-200/90 text-slate-900",
    dotClass: "bg-amber-300 border-amber-500",
    rowClass: "bg-amber-50/90 border-l-4 border-amber-400",
  },
  green: {
    label: "Xanh lá",
    markClass: "bg-emerald-200/90 text-slate-900",
    dotClass: "bg-emerald-300 border-emerald-500",
    rowClass: "bg-emerald-50/85 border-l-4 border-emerald-400",
  },
  pink: {
    label: "Hồng",
    markClass: "bg-pink-200/90 text-slate-900",
    dotClass: "bg-pink-300 border-pink-500",
    rowClass: "bg-pink-50/85 border-l-4 border-pink-400",
  },
  blue: {
    label: "Xanh dương",
    markClass: "bg-sky-200/90 text-slate-900",
    dotClass: "bg-sky-300 border-sky-500",
    rowClass: "bg-sky-50/85 border-l-4 border-sky-400",
  },
};

const COLOR_ORDER: HighlightColor[] = ["yellow", "green", "pink", "blue"];

type FilterMode = "all" | "noted" | "flagged" | "edited" | "marked";

interface QuestionEditDraft {
  correctAnswer: QuizOptionKey | null;
  explanation: string;
  referenceSource: string;
  questionSource: string;
}

function renderHighlightedText(
  text: string,
  highlights: TextHighlight[],
  onRemoveHighlight: (phrase: string) => void
): React.ReactNode {
  if (!highlights || highlights.length === 0) return text;

  const valid = highlights
    .filter((h) => h.text && h.text.trim().length > 0)
    .sort((a, b) => b.text.length - a.text.length);

  if (valid.length === 0) return text;

  const escaped = valid.map((h) =>
    h.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  );
  const regex = new RegExp(`(${escaped.join("|")})`, "g");
  const colorByPhrase = new Map<string, HighlightColor>();
  for (const h of valid) {
    if (!colorByPhrase.has(h.text)) {
      colorByPhrase.set(h.text, h.color || "yellow");
    }
  }

  const parts = text.split(regex);
  return parts.map((part, idx) => {
    const color = colorByPhrase.get(part);
    if (color) {
      return (
        <mark
          key={idx}
          onClick={(e) => {
            e.stopPropagation();
            onRemoveHighlight(part);
          }}
          title="Bấm vào để bỏ highlight đoạn này"
          className={`cursor-pointer rounded px-0.5 transition hover:opacity-75 ${HIGHLIGHT_STYLES[color].markClass}`}
        >
          {part}
        </mark>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function ExamQuizRunner({
  quiz: initialQuiz,
  onClose,
  onReimport,
  onUpdateQuiz,
}: ExamQuizRunnerProps) {
  const [quiz, setQuiz] = useState<QuizBankItem>(initialQuiz);
  const [attempt, setAttempt] = useState<QuizAttempt>(() =>
    loadQuizAttempt(initialQuiz.examPaperId)
  );

  // Highlight toolbar state
  const [highlightEnabled, setHighlightEnabled] = useState(true);
  const [activeColor, setActiveColor] = useState<HighlightColor>("yellow");

  // Search & filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<FilterMode>("all");

  // Open note editors (even when note is still empty)
  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>({});

  // Inline answer/explanation editor state per question
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<QuestionEditDraft | null>(null);

  // Sync if prop changes
  useEffect(() => {
    setQuiz(initialQuiz);
    setAttempt(loadQuizAttempt(initialQuiz.examPaperId));
    setEditingId(null);
    setEditDraft(null);
  }, [initialQuiz.examPaperId, initialQuiz]);

  // Persist attempt changes
  useEffect(() => {
    saveQuizAttempt(attempt);
  }, [attempt]);

  const stats = useMemo(() => {
    let marked = 0;
    let noted = 0;
    let edited = 0;
    for (const q of quiz.questions) {
      if (attempt.selectedAnswers[q.id]) marked++;
      if (attempt.notes?.[q.id]?.trim()) noted++;
      if (q.editedAt) edited++;
    }
    return {
      total: quiz.questions.length,
      marked,
      noted,
      flagged: attempt.flaggedQuestionIds.length,
      edited,
      revealed: attempt.revealedQuestionIds.length,
    };
  }, [quiz.questions, attempt]);

  const allRevealed =
    quiz.questions.length > 0 &&
    attempt.revealedQuestionIds.length >= quiz.questions.length;

  const filteredQuestions = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    return quiz.questions.filter((q) => {
      if (filterMode === "noted" && !(attempt.notes?.[q.id] || "").trim()) {
        return false;
      }
      if (
        filterMode === "flagged" &&
        !attempt.flaggedQuestionIds.includes(q.id)
      ) {
        return false;
      }
      if (filterMode === "edited" && !q.editedAt) {
        return false;
      }
      if (filterMode === "marked" && !attempt.selectedAnswers[q.id]) {
        return false;
      }
      if (!qLower) return true;
      const noteText = (attempt.notes?.[q.id] || "").toLowerCase();
      return (
        String(q.number).includes(qLower) ||
        q.stem.toLowerCase().includes(qLower) ||
        q.options.A.toLowerCase().includes(qLower) ||
        q.options.B.toLowerCase().includes(qLower) ||
        q.options.C.toLowerCase().includes(qLower) ||
        q.options.D.toLowerCase().includes(qLower) ||
        q.explanation.toLowerCase().includes(qLower) ||
        q.referenceSource.toLowerCase().includes(qLower) ||
        noteText.includes(qLower)
      );
    });
  }, [quiz.questions, searchQuery, filterMode, attempt]);

  // Toggle marking an option as "Ans của tôi" (pure highlight, no grading)
  const toggleMarkedOption = (qId: string, opt: QuizOptionKey) => {
    setAttempt((prev) => {
      const next = { ...prev.selectedAnswers };
      if (next[qId] === opt) {
        delete next[qId];
      } else {
        next[qId] = opt;
      }
      return { ...prev, selectedAnswers: next };
    });
  };

  // Highlight selected text inside stem or any option A/B/C/D
  const handleMouseUpHighlight = (
    qId: string,
    zone: "stem" | QuizOptionKey
  ) => {
    if (!highlightEnabled || typeof window === "undefined") return;
    const selection = window.getSelection();
    const raw = selection?.toString() || "";
    const selected = raw.trim();
    if (!selected || selected.length < 2 || selected.length > 260) return;

    // Avoid highlighting across multiple newlines
    if (selected.includes("\n")) return;

    setAttempt((prev) => {
      const allQ = prev.textHighlights || {};
      const qMap = allQ[qId] || {};
      const currentList = qMap[zone] || [];

      const existingIdx = currentList.findIndex((h) => h.text === selected);
      let nextList: TextHighlight[];
      if (existingIdx >= 0) {
        // Update color if different, otherwise keep
        nextList = currentList.map((h, i) =>
          i === existingIdx ? { ...h, color: activeColor } : h
        );
      } else {
        nextList = [...currentList, { text: selected, color: activeColor }];
      }

      return {
        ...prev,
        textHighlights: {
          ...allQ,
          [qId]: {
            ...qMap,
            [zone]: nextList,
          },
        },
      };
    });

    selection?.removeAllRanges();
  };

  const removeTextHighlight = (
    qId: string,
    zone: "stem" | QuizOptionKey,
    phrase: string
  ) => {
    setAttempt((prev) => {
      const allQ = prev.textHighlights || {};
      const qMap = allQ[qId] || {};
      const currentList = qMap[zone] || [];
      return {
        ...prev,
        textHighlights: {
          ...allQ,
          [qId]: {
            ...qMap,
            [zone]: currentList.filter((h) => h.text !== phrase),
          },
        },
      };
    });
  };

  const clearQuestionHighlights = (qId: string) => {
    setAttempt((prev) => {
      const nextHighlights = { ...(prev.textHighlights || {}) };
      delete nextHighlights[qId];
      const nextSelected = { ...prev.selectedAnswers };
      delete nextSelected[qId];
      return {
        ...prev,
        textHighlights: nextHighlights,
        selectedAnswers: nextSelected,
      };
    });
  };

  const updateNote = (qId: string, value: string) => {
    setAttempt((prev) => ({
      ...prev,
      notes: {
        ...(prev.notes || {}),
        [qId]: value,
      },
    }));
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

  const toggleRevealAll = () => {
    setAttempt((prev) => ({
      ...prev,
      revealedQuestionIds: allRevealed ? [] : quiz.questions.map((q) => q.id),
    }));
  };

  const startEditing = (q: QuizQuestion) => {
    // Ensure explanation drawer is open when editing
    if (!attempt.revealedQuestionIds.includes(q.id)) {
      toggleReveal(q.id);
    }
    setEditingId(q.id);
    setEditDraft({
      correctAnswer: q.correctAnswer,
      explanation: q.explanation || "",
      referenceSource: q.referenceSource || "",
      questionSource: q.questionSource || "",
    });
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditDraft(null);
  };

  const saveQuestionEdit = (qId: string) => {
    if (!editDraft) return;
    const nowIso = new Date().toISOString();

    const updatedQuestions = quiz.questions.map((q) => {
      if (q.id !== qId) return q;
      const originalAns =
        q.originalCorrectAnswer !== undefined
          ? q.originalCorrectAnswer
          : q.correctAnswer;
      return {
        ...q,
        originalCorrectAnswer: originalAns,
        correctAnswer: editDraft.correctAnswer,
        explanation: editDraft.explanation.trim(),
        referenceSource: editDraft.referenceSource.trim(),
        questionSource: editDraft.questionSource.trim(),
        editedAt: nowIso,
      };
    });

    const updatedQuiz: QuizBankItem = {
      ...quiz,
      questions: updatedQuestions,
    };

    setQuiz(updatedQuiz);
    saveQuizBankItem(updatedQuiz);
    onUpdateQuiz?.(updatedQuiz);
    setEditingId(null);
    setEditDraft(null);
  };

  const scrollToQuestion = (qId: string) => {
    const el = document.getElementById(`mcq-card-${qId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-100">
      {/* Sticky Top Header */}
      <header className="border-b border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-800">
                Ôn đề & Ghi chú
              </span>
              <h2 className="truncate text-base font-bold text-slate-900">
                {quiz.title}
              </h2>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
              <span>{stats.total} câu hỏi</span>
              <span>•</span>
              <span>
                Đã đánh dấu ans:{" "}
                <strong className="text-slate-700">{stats.marked}</strong>
              </span>
              <span>•</span>
              <span>
                Có note:{" "}
                <strong className="text-slate-700">{stats.noted}</strong>
              </span>
              {stats.edited > 0 && (
                <>
                  <span>•</span>
                  <span className="text-blue-700 font-medium">
                    Đã đính chính: {stats.edited} câu
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleRevealAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {allRevealed ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Ẩn hết đáp án
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  Mở hết đáp án
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => exportQuizToGoogleDoc(quiz, attempt)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              title="Xuất file .doc mở trực tiếp bằng Google Docs (kèm highlight, note và lời giải đã sửa)"
            >
              <FileText className="h-3.5 w-3.5" />
              Xuất Docs
            </button>

            <button
              type="button"
              onClick={() => exportQuizToGoogleSheetCsv(quiz, attempt)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              title="Xuất bảng .csv mở trực tiếp bằng Google Sheets"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Xuất Sheets
            </button>

            {onReimport && (
              <button
                type="button"
                onClick={onReimport}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                title="Import lại đề từ Google Docs / file"
              >
                <Upload className="h-3.5 w-3.5" />
                Nạp lại
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900"
            >
              <X className="h-3.5 w-3.5" />
              Đóng
            </button>
          </div>
        </div>

        {/* Second row: Highlighter Controls + Search + Filters */}
        <div className="mx-auto mt-2.5 flex max-w-6xl flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
          {/* Highlighter tool */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setHighlightEnabled((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                highlightEnabled
                  ? "border-amber-300 bg-amber-50 text-amber-900"
                  : "border-slate-200 bg-slate-50 text-slate-500"
              }`}
              title="Khi bật, chỉ cần bôi đen chữ bất kỳ trong đề hoặc 4 đáp án để tô màu ngay"
            >
              <Highlighter className="h-3.5 w-3.5" />
              Bút Highlight: {highlightEnabled ? "BẬT" : "TẮT"}
            </button>

            {highlightEnabled && (
              <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1">
                {COLOR_ORDER.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setActiveColor(c)}
                    title={`Màu ${HIGHLIGHT_STYLES[c].label}`}
                    className={`h-4 w-4 rounded-full border-2 transition ${
                      HIGHLIGHT_STYLES[c].dotClass
                    } ${
                      activeColor === c
                        ? "scale-110 ring-2 ring-slate-400 ring-offset-1"
                        : "opacity-65 hover:opacity-100"
                    }`}
                  />
                ))}
                <span className="ml-1 hidden text-[11px] text-slate-500 sm:inline">
                  Quét chữ để tô · Bấm chữ tô để xóa
                </span>
              </div>
            )}
          </div>

          {/* Search & Filter pills */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm câu hỏi, từ khóa, note..."
                className="w-48 rounded-lg border border-slate-200 bg-slate-50 py-1 pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:outline-none sm:w-56"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-xs">
              {(
                [
                  { id: "all", label: `Tất cả (${stats.total})` },
                  { id: "marked", label: `Ans (${stats.marked})` },
                  { id: "noted", label: `Note (${stats.noted})` },
                  { id: "flagged", label: `Cờ (${stats.flagged})` },
                  { id: "edited", label: `Đã sửa (${stats.edited})` },
                ] as Array<{ id: FilterMode; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`rounded-md px-2 py-1 font-medium transition ${
                    filterMode === tab.id
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area: Full List + Compact Jump Navigator */}
      <div className="mx-auto flex w-full max-w-6xl flex-1 gap-5 overflow-hidden px-4 py-4">
        {/* Scrollable Question Cards List */}
        <main className="flex-1 space-y-4 overflow-y-auto pr-1 pb-16">
          {filteredQuestions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Không tìm thấy câu hỏi nào khớp với bộ lọc hiện tại.
            </div>
          ) : (
            filteredQuestions.map((q) => {
              const markedOpt = attempt.selectedAnswers[q.id] || null;
              const isFlagged = attempt.flaggedQuestionIds.includes(q.id);
              const isRevealed = attempt.revealedQuestionIds.includes(q.id);
              const noteValue = attempt.notes?.[q.id] || "";
              const isNoteVisible = Boolean(openNotes[q.id] || noteValue.trim());
              const qHighlights = attempt.textHighlights?.[q.id] || {};
              const hasAnyHighlight =
                Boolean(markedOpt) ||
                Object.values(qHighlights).some((arr) => arr.length > 0);
              const isEditingThis = editingId === q.id && editDraft !== null;

              return (
                <article
                  key={q.id}
                  id={`mcq-card-${q.id}`}
                  className="scroll-mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                >
                  {/* Unified Box: Question Header + Stem + All 4 Options together */}
                  <div className="p-4 sm:p-5">
                    {/* Top meta bar of the question */}
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-lg bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white">
                          Câu {q.number}
                        </span>
                        {q.questionSource && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            {q.questionSource}
                          </span>
                        )}
                        {q.editedAt && (
                          <span
                            className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700"
                            title={`Chỉnh sửa lần cuối: ${new Date(
                              q.editedAt
                            ).toLocaleString("vi-VN")}`}
                          >
                            Đã sửa lời giải
                          </span>
                        )}
                        {markedOpt && (
                          <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                            Ans của tôi: {markedOpt}
                          </span>
                        )}
                      </div>

                      {/* Quick tools on card */}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenNotes((prev) => ({
                              ...prev,
                              [q.id]: !isNoteVisible,
                            }))
                          }
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition ${
                            noteValue.trim()
                              ? "border-amber-300 bg-amber-50 text-amber-800"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                          title="Thêm / xem ghi chú cá nhân cho câu này"
                        >
                          <StickyNote className="h-3.5 w-3.5" />
                          Note
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleFlag(q.id)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition ${
                            isFlagged
                              ? "border-orange-300 bg-orange-50 text-orange-700"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                          title="Gắn cờ xem lại"
                        >
                          <Flag className="h-3.5 w-3.5" />
                        </button>

                        {hasAnyHighlight && (
                          <button
                            type="button"
                            onClick={() => clearQuestionHighlights(q.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                            title="Xóa toàn bộ highlight của câu này"
                          >
                            <Eraser className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Question Stem + 4 Options inside ONE clean block */}
                    <div className="rounded-xl border border-slate-200/90 bg-slate-50/40 p-3.5 sm:p-4">
                      {/* Stem */}
                      <p
                        onMouseUp={() => handleMouseUpHighlight(q.id, "stem")}
                        className="whitespace-pre-line text-[15px] font-medium leading-relaxed text-slate-900 select-text"
                      >
                        {renderHighlightedText(
                          q.stem,
                          qHighlights.stem || [],
                          (phrase) =>
                            removeTextHighlight(q.id, "stem", phrase)
                        )}
                      </p>

                      {/* 4 Options directly inside the same box — no grading ticks, just click letter to highlight your answer or select text to highlight */}
                      <div className="mt-3 space-y-1.5 border-t border-slate-200/80 pt-3">
                        {OPTION_KEYS.map((key) => {
                          const isMarked = markedOpt === key;
                          const optHighlights = qHighlights[key] || [];
                          return (
                            <div
                              key={key}
                              className={`group flex items-start gap-2.5 rounded-lg px-2.5 py-2 transition ${
                                isMarked
                                  ? HIGHLIGHT_STYLES.yellow.rowClass
                                  : "hover:bg-slate-100/80"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => toggleMarkedOption(q.id, key)}
                                title={
                                  isMarked
                                    ? "Bấm để bỏ đánh dấu ans của tôi"
                                    : "Bấm để highlight phương án này là ans của tôi"
                                }
                                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold transition ${
                                  isMarked
                                    ? "bg-amber-400 text-slate-950 shadow-sm"
                                    : "border border-slate-300 bg-white text-slate-700 group-hover:border-amber-400 group-hover:bg-amber-50"
                                }`}
                              >
                                {key}
                              </button>

                              <div
                                onMouseUp={() =>
                                  handleMouseUpHighlight(q.id, key)
                                }
                                className="flex-1 text-sm leading-relaxed text-slate-800 select-text"
                              >
                                {renderHighlightedText(
                                  q.options[key] || "(Trống)",
                                  optHighlights,
                                  (phrase) =>
                                    removeTextHighlight(q.id, key, phrase)
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Personal Note Box (collapsible or auto-shown when non-empty) */}
                    {isNoteVisible && (
                      <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                        <div className="mb-1.5 flex items-center justify-between">
                          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                            <StickyNote className="h-3.5 w-3.5" />
                            Ghi chú của tôi (tự động lưu)
                          </label>
                          {!noteValue.trim() && (
                            <button
                              type="button"
                              onClick={() =>
                                setOpenNotes((prev) => ({
                                  ...prev,
                                  [q.id]: false,
                                }))
                              }
                              className="text-[11px] text-amber-700 hover:underline"
                            >
                              Thu gọn
                            </button>
                          )}
                        </div>
                        <textarea
                          rows={2}
                          value={noteValue}
                          onChange={(e) => updateNote(q.id, e.target.value)}
                          placeholder="Ghi nhanh lý do chọn ans, từ khóa phân biệt, mẹo nhớ hoặc điểm cần đối chiếu lại..."
                          className="w-full resize-y rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Bottom Toggle Bar for Answer & Detailed Explanation */}
                  <div className="border-t border-slate-200 bg-slate-50/80">
                    <div className="flex items-center justify-between px-4 py-2.5 sm:px-5">
                      <button
                        type="button"
                        onClick={() => toggleReveal(q.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900"
                      >
                        {isRevealed ? (
                          <>
                            <ChevronUp className="h-4 w-4" />
                            Ẩn đáp án & giải thích
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-4 w-4" />
                            Mở đáp án đúng & giải thích chi tiết
                          </>
                        )}
                      </button>

                      {isRevealed && !isEditingThis && (
                        <button
                          type="button"
                          onClick={() => startEditing(q)}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Sửa đáp án / lời giải
                        </button>
                      )}
                    </div>

                    {/* Revealed Answer + Explanation OR Inline Edit Form */}
                    {isRevealed && (
                      <div className="border-t border-slate-200/80 bg-white px-4 py-4 sm:px-5">
                        {isEditingThis && editDraft ? (
                          /* Inline Editor */
                          <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold text-blue-900">
                                Chỉnh sửa đáp án chuẩn & lời giải (Câu {q.number})
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={cancelEditing}
                                  className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                                >
                                  Hủy
                                </button>
                                <button
                                  type="button"
                                  onClick={() => saveQuestionEdit(q.id)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                                >
                                  <Save className="h-3.5 w-3.5" />
                                  Lưu thay đổi
                                </button>
                              </div>
                            </div>

                            {/* Correct Answer Selector */}
                            <div>
                              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                                Đáp án đúng chuẩn nhất:
                              </label>
                              <div className="flex flex-wrap items-center gap-2">
                                {OPTION_KEYS.map((opt) => (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      setEditDraft({
                                        ...editDraft,
                                        correctAnswer: opt,
                                      })
                                    }
                                    className={`flex h-8 w-10 items-center justify-center rounded-lg border text-xs font-bold transition ${
                                      editDraft.correctAnswer === opt
                                        ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                                        : "border-slate-300 bg-white text-slate-700 hover:border-emerald-400"
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditDraft({
                                      ...editDraft,
                                      correctAnswer: null,
                                    })
                                  }
                                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                                    editDraft.correctAnswer === null
                                      ? "border-slate-700 bg-slate-700 text-white"
                                      : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                                  }`}
                                >
                                  Chưa chốt
                                </button>
                              </div>
                            </div>

                            {/* Explanation textarea */}
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-700">
                                Giải thích chi tiết:
                              </label>
                              <textarea
                                rows={5}
                                value={editDraft.explanation}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    explanation: e.target.value,
                                  })
                                }
                                placeholder="Nhập lời giải chi tiết, lý do chọn đáp án đúng và loại trừ các phương án sai..."
                                className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none"
                              />
                            </div>

                            {/* Sources */}
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-700">
                                  Nguồn tài liệu đối chiếu (Giáo trình / Slide / Guideline):
                                </label>
                                <input
                                  type="text"
                                  value={editDraft.referenceSource}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      referenceSource: e.target.value,
                                    })
                                  }
                                  placeholder="VD: Bài giảng Ngoại TQ PNT 2025, trang 42"
                                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-700">
                                  Nguồn đề gốc:
                                </label>
                                <input
                                  type="text"
                                  value={editDraft.questionSource}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      questionSource: e.target.value,
                                    })
                                  }
                                  placeholder="VD: Câu 15 (Trang 3) - Đề BSNT 2024"
                                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                                />
                              </div>
                            </div>
                          </div>
                        ) : (
                          /* Read-only View of Answer & Explanation */
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                                <Check className="h-3.5 w-3.5" />
                                Đáp án đúng: {q.correctAnswer || "Chưa có"}
                              </span>

                              {q.editedAt &&
                                q.originalCorrectAnswer &&
                                q.originalCorrectAnswer !== q.correctAnswer && (
                                  <span className="text-xs text-blue-700">
                                    (Đã sửa từ {q.originalCorrectAnswer} →{" "}
                                    {q.correctAnswer || "Chưa chốt"})
                                  </span>
                                )}

                              {markedOpt && (
                                <span className="text-xs text-slate-500">
                                  · Ans bạn đánh dấu:{" "}
                                  <strong className="text-slate-800">
                                    {markedOpt}
                                  </strong>
                                </span>
                              )}
                            </div>

                            {q.explanation ? (
                              <div className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
                                {q.explanation}
                              </div>
                            ) : (
                              <p className="text-xs italic text-slate-400">
                                Chưa có giải thích chi tiết. Bấm &ldquo;Sửa đáp án / lời giải&rdquo; để bổ sung.
                              </p>
                            )}

                            {q.referenceSource && (
                              <div className="flex items-start gap-1.5 rounded-lg bg-teal-50/80 px-3 py-2 text-xs text-teal-900">
                                <BookMarked className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
                                <div>
                                  <span className="font-semibold">
                                    Nguồn tài liệu:{" "}
                                  </span>
                                  {q.referenceSource}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </main>

        {/* Right Sticky Quick Jump Palette (Desktop) */}
        <aside className="hidden w-56 shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:flex">
          <div className="border-b border-slate-100 px-3.5 py-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Danh sách câu ({quiz.questions.length})
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Bấm số câu để nhảy nhanh
            </p>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            <div className="grid grid-cols-5 gap-1.5">
              {quiz.questions.map((q) => {
                const hasMarked = Boolean(attempt.selectedAnswers[q.id]);
                const hasNote = Boolean(attempt.notes?.[q.id]?.trim());
                const isFlagged = attempt.flaggedQuestionIds.includes(q.id);
                const isEdited = Boolean(q.editedAt);

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => scrollToQuestion(q.id)}
                    title={`Câu ${q.number}${
                      hasMarked ? ` · Ans: ${attempt.selectedAnswers[q.id]}` : ""
                    }${hasNote ? " · Có note" : ""}${
                      isEdited ? " · Đã sửa lời giải" : ""
                    }`}
                    className={`relative flex h-8 items-center justify-center rounded-lg border text-xs font-semibold transition ${
                      hasMarked
                        ? "border-amber-400 bg-amber-100 text-amber-950"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50"
                    }`}
                  >
                    {q.number}
                    {isFlagged && (
                      <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-orange-500" />
                    )}
                    {isEdited && !isFlagged && (
                      <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-blue-500" />
                    )}
                    {hasNote && (
                      <span className="absolute -bottom-0.5 -left-0.5 h-1.5 w-1.5 rounded-full bg-amber-600" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-100 bg-slate-50/70 px-3 py-2.5 text-[11px] text-slate-500 space-y-1">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded border border-amber-400 bg-amber-100" />
              <span>Đã highlight ans</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-orange-500" />
              <span>Gắn cờ xem lại</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-blue-500" />
              <span>Đã đính chính lời giải</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

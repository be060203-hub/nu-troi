"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Sparkles,
  FileText,
  FileUp,
  ImagePlus,
  Loader2,
  PenLine,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { uploadNoteImage } from "@/lib/supabaseSync";
import type { ExamPaper, ExamScope, Section, Subject, Topic } from "@/types";
import type { QuizBankItem, QuizOptionKey, QuizOptionsMap, QuizQuestion } from "@/types/quiz";
import {
  parseQuizFromText,
  SAMPLE_GOOGLE_DOC_TEMPLATE,
  SAMPLE_MULTI_LESSON_TEMPLATE,
} from "@/lib/examQuizParser";
import { downloadSampleTxtTemplate } from "@/lib/examQuizExporter";
import {
  AI_SKILL_DE_THI_FILENAME,
  AI_SKILL_DE_THI_MD,
  copyTextToClipboard,
  downloadTextFile,
} from "@/lib/txtTemplatesAndSkills";
import { cn } from "@/lib/utils";
import { SearchableSelect } from "./SearchableSelect";

interface ExamQuizImportModalProps {
  open: boolean;
  onClose: () => void;
  targetPaper?: ExamPaper | null;
  subjects: Subject[];
  sections?: Section[];
  topics?: Topic[];
  defaultSubjectId: string | null;
  defaultExamScope?: ExamScope;
  defaultTopicId?: string | null;
  onSaveQuiz: (payload: {
    quiz: QuizBankItem;
    createPaperMeta?: {
      title: string;
      subjectId: string | null;
      examScope: ExamScope;
      topicId: string | null;
      topicLabel: string;
      year: number | null;
      fileUrl: string;
    };
  }) => void;
}

type AddMode = "txt" | "manual";

interface ManualQuestionDraft {
  id: string;
  stem: string;
  options: QuizOptionsMap;
  correctAnswer: QuizOptionKey | null;
  explanation: string;
  referenceSource: string;
  questionSource: string;
}

const OPTION_KEYS: QuizOptionKey[] = ["A", "B", "C", "D"];

function createEmptyManualQuestion(): ManualQuestionDraft {
  return {
    id: `mq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    stem: "",
    options: { A: "", B: "", C: "", D: "" },
    correctAnswer: null,
    explanation: "",
    referenceSource: "",
    questionSource: "",
  };
}

export function ExamQuizImportModal({
  open,
  onClose,
  targetPaper,
  subjects,
  sections = [],
  topics = [],
  defaultSubjectId,
  defaultExamScope = "full",
  defaultTopicId = null,
  onSaveQuiz,
}: ExamQuizImportModalProps) {
  const [mode, setMode] = useState<AddMode>("txt");
  const [rawText, setRawText] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [titleOverride, setTitleOverride] = useState("");
  const [subjectOverride, setSubjectOverride] = useState<string>(
    defaultSubjectId || "sub_ngoai"
  );
  const [subjectLayoutMode, setSubjectLayoutMode] = useState<
    "standard" | "by_lesson"
  >("standard");
  const [topicIdOverride, setTopicIdOverride] = useState<string>(
    defaultTopicId || ""
  );
  const [manualQuestions, setManualQuestions] = useState<ManualQuestionDraft[]>(
    () => [createEmptyManualQuestion()]
  );
  const [copiedSkill, setCopiedSkill] = useState(false);
  const [uploadingManualKey, setUploadingManualKey] = useState<string | null>(null);

  const uploadManualImage = async (file: File): Promise<string> => {
    const client = getSupabaseClient();
    if (client) {
      try {
        const publicUrl = await uploadNoteImage(client, file);
        if (publicUrl) return publicUrl;
      } catch {
        // fallback to data URL below
      }
    }
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Không đọc được file ảnh"));
      reader.onload = () => resolve(String(reader.result || ""));
      reader.readAsDataURL(file);
    });
  };

  const insertImageIntoManualField = async (
    qId: string,
    field: "stem" | QuizOptionKey | "explanation",
    file: File
  ) => {
    const key = `${qId}:${field}`;
    setUploadingManualKey(key);
    try {
      const url = await uploadManualImage(file);
      const token = `![ảnh](${url})`;
      setManualQuestions((prev) =>
        prev.map((q) => {
          if (q.id !== qId) return q;
          if (field === "stem") {
            const sep = q.stem.trim() ? "\n" : "";
            return { ...q, stem: `${q.stem}${sep}${token}` };
          }
          if (field === "explanation") {
            const sep = q.explanation.trim() ? "\n" : "";
            return { ...q, explanation: `${q.explanation}${sep}${token}` };
          }
          const cur = q.options[field] || "";
          const sep = cur.trim() ? " " : "";
          return {
            ...q,
            options: { ...q.options, [field]: `${cur}${sep}${token}` },
          };
        })
      );
    } catch {
      setErrorMsg("Không tải được ảnh lên, vui lòng thử lại.");
    } finally {
      setUploadingManualKey(null);
    }
  };

  const handleManualPasteImage = async (
    e: React.ClipboardEvent<HTMLTextAreaElement | HTMLInputElement>,
    qId: string,
    field: "stem" | QuizOptionKey | "explanation"
  ) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((it) => it.type.startsWith("image/"));
    if (!imgItem) return;
    const file = imgItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    await insertImageIntoManualField(qId, field, file);
  };

  const fileRef = useRef<HTMLInputElement>(null);
  const effectiveScope: ExamScope =
    targetPaper?.examScope || defaultExamScope || "full";
  const isTopicScopeMode = effectiveScope === "topic";

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setRawText("");
    const presetTopic = defaultTopicId
      ? topics.find((t) => t.id === defaultTopicId)
      : null;
    setTitleOverride(
      targetPaper?.title ||
        (defaultExamScope === "topic" && presetTopic
          ? `Đề bài: ${presetTopic.title}`
          : "")
    );
    setSubjectOverride(targetPaper?.subjectId || defaultSubjectId || "sub_ngoai");
    setSubjectLayoutMode("standard");
    setTopicIdOverride(targetPaper?.topicId || defaultTopicId || "");
    setManualQuestions([createEmptyManualQuestion()]);
    setMode("txt");
  }, [open, targetPaper, defaultSubjectId, defaultExamScope, defaultTopicId, topics]);

  const topicOptions = useMemo(() => {
    const secMap = new Map(sections.map((s) => [s.id, s]));
    return topics
      .filter((t) => {
        if (!subjectOverride || subjectOverride === "none") return true;
        const sec = secMap.get(t.sectionId);
        return !sec || sec.subjectId === subjectOverride;
      })
      .map((t) => ({
        value: t.id,
        label: t.title,
        sublabel: secMap.get(t.sectionId)?.name,
      }));
  }, [topics, sections, subjectOverride]);

  const parsed = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseQuizFromText(rawText);
  }, [rawText]);

  if (!open) return null;

  const handleTxtFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      setRawText(txt);
      const p = parseQuizFromText(txt);
      if (!titleOverride) {
        setTitleOverride(
          p.metadata.title || file.name.replace(/\.(txt|md)$/i, "")
        );
      }
      if (p.metadata.subjectId) setSubjectOverride(p.metadata.subjectId);
      if (
        !isTopicScopeMode &&
        p.questions.some((q) => Boolean(q.sectionLabel?.trim()))
      ) {
        setSubjectLayoutMode("by_lesson");
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Không đọc được file: ${err.message}`
          : "Không đọc được file .md đã chọn."
      );
    }
    e.target.value = "";
  };

  const handleLoadSampleTxt = () => {
    setErrorMsg(null);
    setRawText(SAMPLE_GOOGLE_DOC_TEMPLATE);
    if (!titleOverride) {
      setTitleOverride("Đề mẫu Ngoại Tổng Quát (Chuẩn .md)");
    }
    setSubjectOverride("sub_ngoai");
  };

  const updateManualQuestion = (
    id: string,
    patch: Partial<ManualQuestionDraft>
  ) => {
    setManualQuestions((prev) =>
      prev.map((q) => (q.id === id ? { ...q, ...patch } : q))
    );
  };

  const updateManualOption = (id: string, key: QuizOptionKey, val: string) => {
    setManualQuestions((prev) =>
      prev.map((q) =>
        q.id === id ? { ...q, options: { ...q.options, [key]: val } } : q
      )
    );
  };

  const removeManualQuestion = (id: string) => {
    setManualQuestions((prev) =>
      prev.length <= 1 ? prev : prev.filter((q) => q.id !== id)
    );
  };

  const handleConfirmSave = () => {
    setErrorMsg(null);

    let finalQuestions: QuizQuestion[] = [];
    let inferredTitle = "";
    let inferredYear: number | null = new Date().getFullYear();

    if (mode === "txt") {
      if (!parsed || parsed.questions.length === 0) {
        setErrorMsg("Chưa có câu hỏi hợp lệ từ file/nội dung .md.");
        return;
      }
      finalQuestions = parsed.questions;
      inferredTitle = parsed.metadata.title || "";
      inferredYear = parsed.metadata.year || new Date().getFullYear();
    } else {
      const validDrafts = manualQuestions.filter((q) => q.stem.trim().length > 0);
      if (validDrafts.length === 0) {
        setErrorMsg("Vui lòng nhập nội dung cho ít nhất 1 câu hỏi.");
        return;
      }
      finalQuestions = validDrafts.map((q, idx) => ({
        id: `q_${idx + 1}_${Date.now()}`,
        number: idx + 1,
        stem: q.stem.trim(),
        options: {
          A: q.options.A.trim(),
          B: q.options.B.trim(),
          C: q.options.C.trim(),
          D: q.options.D.trim(),
        },
        correctAnswer: q.correctAnswer,
        explanation: q.explanation.trim(),
        referenceSource: q.referenceSource.trim(),
        questionSource: q.questionSource.trim(),
      }));
    }

    const finalTitle =
      titleOverride.trim() ||
      inferredTitle ||
      targetPaper?.title ||
      `Đề thi (${finalQuestions.length} câu)`;

    const finalSubject =
      subjectOverride === "none" ? null : subjectOverride || null;
    const selectedTopic =
      isTopicScopeMode && topicIdOverride
        ? topics.find((t) => t.id === topicIdOverride) || null
        : null;

    if (!targetPaper && isTopicScopeMode && !selectedTopic) {
      setErrorMsg("Vui lòng chọn bài học trong Đề cương cho đề thi theo bài.");
      return;
    }

    const lessonCount = new Set(
      finalQuestions
        .map((q) => q.sectionLabel?.trim())
        .filter((v): v is string => Boolean(v))
    ).size;

    const examPaperId = targetPaper?.id || `ep_quiz_${Date.now()}`;
    const parsedSourceExams =
      mode === "txt" && parsed?.metadata.sourceExams?.length
        ? parsed.metadata.sourceExams
        : undefined;
    const quiz: QuizBankItem = {
      examPaperId,
      title: finalTitle,
      subjectId: finalSubject,
      ...(parsedSourceExams ? { sourceExams: parsedSourceExams } : {}),
      importedAt: new Date().toISOString(),
      questions: finalQuestions,
    };

    onSaveQuiz({
      quiz,
      createPaperMeta: targetPaper
        ? undefined
        : {
            title: finalTitle,
            subjectId: finalSubject,
            examScope: isTopicScopeMode ? "topic" : "full",
            topicId: selectedTopic ? selectedTopic.id : null,
            topicLabel: selectedTopic
              ? selectedTopic.title
              : lessonCount > 0
              ? `Sắp xếp theo ${lessonCount} bài học`
              : "",
            year: inferredYear,
            fileUrl: "",
          },
    });
    onClose();
  };

  const withAnswerCount =
    parsed?.questions.filter((q) => !!q.correctAnswer).length || 0;
  const withExplanationCount =
    parsed?.questions.filter((q) => !!q.explanation.trim()).length || 0;
  const parsedLessonCount = useMemo(() => {
    if (!parsed) return 0;
    const set = new Set(
      parsed.questions
        .map((q) => q.sectionLabel?.trim())
        .filter((v): v is string => Boolean(v))
    );
    return set.size;
  }, [parsed]);
  const validManualCount = manualQuestions.filter(
    (q) => q.stem.trim().length > 0
  ).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-5">
      <div className="glass-card flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden bg-white dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <FileText className="h-5 w-5 text-surgical-600" />
              {targetPaper
                ? `Nạp lại đề cho: ${targetPaper.title}`
                : isTopicScopeMode
                ? "Thêm đề thi theo bài (Đề cương)"
                : "Thêm đề thi theo môn"}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Chuẩn Markdown (.md) thống nhất: chọn file .md theo mẫu hoặc nhập thủ công từng câu.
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

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* 2 Mode Tabs ONLY */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMode("txt");
                setErrorMsg(null);
              }}
              className={cn(
                "flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition",
                mode === "txt"
                  ? "border-surgical-600 bg-surgical-600 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              )}
            >
              <FileUp className="h-4 w-4" />
              Import file .md theo mẫu
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("manual");
                setErrorMsg(null);
              }}
              className={cn(
                "flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition",
                mode === "manual"
                  ? "border-surgical-600 bg-surgical-600 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              )}
            >
              <PenLine className="h-4 w-4" />
              Thêm thủ công từng câu
            </button>
          </div>

          {/* Title & Subject */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Tên đề thi
              </label>
              <input
                value={titleOverride}
                onChange={(e) => setTitleOverride(e.target.value)}
                placeholder="VD: Đề Ngoại Tổng Quát BSNT 2025..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Môn học
              </label>
              <SearchableSelect
                value={subjectOverride}
                onChange={setSubjectOverride}
                options={[
                  ...subjects.map((s) => ({
                    value: s.id,
                    label: s.name,
                    
                  })),
                  { value: "none", label: "Đề chung / Tổng hợp" },
                ]}
                placeholder="Chọn môn học..."
                searchPlaceholder="Gõ tên môn học..."
              />
            </div>
          </div>

          {/* Scope / Layout selector (when creating new) */}
          {!targetPaper && !isTopicScopeMode && (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40 sm:grid-cols-3 sm:items-center">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Cấu trúc đề thi trong môn
                </label>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-200/70 p-0.5 text-[11px] dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setSubjectLayoutMode("standard")}
                    className={cn(
                      "rounded-md px-2 py-1.5 font-semibold transition",
                      subjectLayoutMode === "standard"
                        ? "bg-white text-slate-900 shadow-xs dark:bg-sky-600 dark:text-white"
                        : "text-slate-600 dark:text-slate-400"
                    )}
                  >
                    Theo môn
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubjectLayoutMode("by_lesson")}
                    className={cn(
                      "rounded-md px-2 py-1.5 font-semibold transition",
                      subjectLayoutMode === "by_lesson"
                        ? "bg-white text-slate-900 shadow-xs dark:bg-sky-600 dark:text-white"
                        : "text-slate-600 dark:text-slate-400"
                    )}
                  >
                    Sắp xếp theo bài học
                  </button>
                </div>
              </div>

              <div className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {subjectLayoutMode === "by_lesson"
                  ? "Cả 1 môn trong 1 đề, dùng chung 1 Skill AI đồng nhất — chỉ cần thêm dòng ## Bài ... để tự chia mục lục theo từng bài."
                  : "Đề cả môn liền mạch (dùng chung Skill AI; có thể bấm Import thêm ngay khi đang làm đề)."}
              </div>
            </div>
          )}

          {!targetPaper && isTopicScopeMode && topics.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Gắn vào bài học (đồng bộ Đề cương) *
              </label>
              <SearchableSelect
                value={topicIdOverride}
                onChange={(val) => {
                  setTopicIdOverride(val);
                  const picked = topics.find((t) => t.id === val);
                  if (picked && !titleOverride.trim()) {
                    setTitleOverride(`Đề bài: ${picked.title}`);
                  }
                }}
                options={topicOptions}
                placeholder="Chọn bài học trong Đề cương..."
                searchPlaceholder="Gõ tên bài học..."
              />
            </div>
          )}

          {/* MODE 1: TXT TEMPLATE */}
          {mode === "txt" && (
            <div className="space-y-3">
              {/* Template Download & File Upload bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surgical-200 bg-surgical-50/60 px-3.5 py-2.5 text-xs dark:border-surgical-800 dark:bg-surgical-950/40">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".md,.txt"
                    onChange={handleTxtFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-surgical-700 px-3 py-1.5 font-semibold text-white hover:bg-surgical-800"
                  >
                    <FileUp className="h-3.5 w-3.5" />
                    Chọn file .md từ máy
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadSampleTxtTemplate(SAMPLE_GOOGLE_DOC_TEMPLATE)
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-surgical-300 bg-white px-2.5 py-1.5 font-semibold text-surgical-700 hover:bg-surgical-50 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-300 dark:hover:bg-slate-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Tải mẫu (.md)
                  </button>
                  {!isTopicScopeMode && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          "mau-de-nhieu-bai-nu-troi.md",
                          SAMPLE_MULTI_LESSON_TEMPLATE
                        )
                      }
                      title="Tải mẫu sắp xếp theo bài học: 1 đề thi chia mục lục theo từng bài"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700/60 dark:bg-slate-800 dark:text-emerald-300 dark:hover:bg-slate-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Mẫu sắp xếp theo bài (.md)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(AI_SKILL_DE_THI_FILENAME, AI_SKILL_DE_THI_MD)
                    }
                    title="Tải file Skill de moi HLH (de-moi-hlh) chuẩn Gemini để tạo đề 1 bài, đề cả môn theo bài, hoặc đề cả môn liền mạch"
                    className="inline-flex items-center gap-1 rounded-lg border border-purple-400/50 bg-purple-50 px-2.5 py-1.5 font-semibold text-purple-700 hover:bg-purple-100 dark:border-purple-500/40 dark:bg-purple-500/15 dark:text-purple-300 dark:hover:bg-purple-500/25"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Tải Skill de moi HLH
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextToClipboard(AI_SKILL_DE_THI_MD);
                      if (ok) {
                        setCopiedSkill(true);
                        setTimeout(() => setCopiedSkill(false), 2000);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"
                  >
                    {copiedSkill ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedSkill ? "Đã copy de moi HLH" : "Copy de moi HLH"}
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleLoadSampleTxt}
                    className="text-xs font-semibold text-surgical-700 hover:underline dark:text-surgical-300"
                  >
                    Nạp thử mẫu 2 câu
                  </button>
                  {!isTopicScopeMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setSubjectLayoutMode("by_lesson");
                        setRawText(SAMPLE_MULTI_LESSON_TEMPLATE);
                        if (!titleOverride) {
                          setTitleOverride("Đề thi Ngoại Tổng Quát (Sắp xếp theo bài học)");
                        }
                        setSubjectOverride("sub_ngoai");
                      }}
                      className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                    >
                      Nạp thử mẫu sắp xếp theo bài
                    </button>
                  )}
                </div>
              </div>

              {/* Paste / preview raw md */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Hoặc dán trực tiếp nội dung chuẩn .md vào ô bên dưới:
                </label>
                <textarea
                  rows={8}
                  value={rawText}
                  onChange={(e) => {
                    setRawText(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder={`### Câu 1. Nội dung câu hỏi...\n- A. Phương án A\n- B. Phương án B\n- C. Phương án C\n- D. Phương án D\n- Đáp án: B\n- Giải thích: ...\n- Nguồn tài liệu: ...`}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 font-mono text-xs leading-relaxed text-slate-800 focus:border-surgical-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              {/* Parsed Summary */}
              {parsed && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/60">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" />
                      Nhận diện được {parsed.questions.length} câu hỏi
                    </span>
                    <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-300">
                      {isTopicScopeMode
                        ? "Kiểu 1: Đề 1 bài"
                        : parsedLessonCount > 0
                        ? `Kiểu 2: Đề cả môn · ${parsedLessonCount} bài`
                        : "Kiểu 3: Đề cả môn liền mạch"}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      Có đáp án: <strong>{withAnswerCount}</strong> · Có giải
                      thích: <strong>{withExplanationCount}</strong>
                      {parsed.metadata.sourceExams.length > 0 && (
                        <>
                          {" "}
                          · Nguồn đề:{" "}
                          <strong className="text-sky-700 dark:text-sky-300">
                            {parsed.metadata.sourceExams.length}
                          </strong>
                        </>
                      )}
                    </span>
                  </div>
                  {parsed.warnings.length > 0 && (
                    <div className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{parsed.warnings.slice(0, 2).join(" • ")}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* MODE 2: MANUAL ENTRY */}
          {mode === "manual" && (
            <div className="space-y-3">
              {manualQuestions.map((q, index) => (
                <div
                  key={q.id}
                  className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-700 dark:bg-slate-800/40"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">
                      Câu {index + 1}
                    </span>
                    {manualQuestions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeManualQuestion(q.id)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="h-3 w-3" />
                        Xóa câu
                      </button>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Hỗ trợ dán ảnh (Ctrl+V) vào câu hỏi, đáp án &amp; giải thích
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-sky-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-50 dark:border-sky-500/40 dark:bg-slate-900 dark:text-sky-300">
                        {uploadingManualKey === `${q.id}:stem` ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <ImagePlus className="h-3 w-3" />
                        )}
                        Ảnh đề
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void insertImageIntoManualField(q.id, "stem", f);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      value={q.stem}
                      onPaste={(e) => void handleManualPasteImage(e, q.id, "stem")}
                      onChange={(e) =>
                        updateManualQuestion(q.id, { stem: e.target.value })
                      }
                      placeholder="Nhập nội dung câu hỏi (có thể dán ảnh Ctrl+V)..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-surgical-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {OPTION_KEYS.map((key) => (
                      <div key={key} className="flex items-center gap-1.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-200 text-xs font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                          {key}
                        </span>
                        <input
                          value={q.options[key]}
                          onPaste={(e) => void handleManualPasteImage(e, q.id, key)}
                          onChange={(e) =>
                            updateManualOption(q.id, key, e.target.value)
                          }
                          placeholder={`Đáp án ${key} (dán ảnh Ctrl+V)...`}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-surgical-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <label
                          title={`Chèn ảnh vào đáp án ${key}`}
                          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-sky-400 hover:text-sky-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                        >
                          {uploadingManualKey === `${q.id}:${key}` ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <ImagePlus className="h-3 w-3" />
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void insertImageIntoManualField(q.id, key, f);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Đáp án đúng:
                    </span>
                    {OPTION_KEYS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          updateManualQuestion(q.id, {
                            correctAnswer: q.correctAnswer === opt ? null : opt,
                          })
                        }
                        className={cn(
                          "flex h-7 w-8 items-center justify-center rounded-lg border text-xs font-bold transition",
                          q.correctAnswer === opt
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-200 bg-white text-slate-600 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-emerald-400"
                        )}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-end">
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-sky-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-50 dark:border-sky-500/40 dark:bg-slate-900 dark:text-sky-300">
                        {uploadingManualKey === `${q.id}:explanation` ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <ImagePlus className="h-3 w-3" />
                        )}
                        Ảnh giải thích
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void insertImageIntoManualField(q.id, "explanation", f);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      value={q.explanation}
                      onPaste={(e) => void handleManualPasteImage(e, q.id, "explanation")}
                      onChange={(e) =>
                        updateManualQuestion(q.id, { explanation: e.target.value })
                      }
                      placeholder="Giải thích chi tiết (dán ảnh Ctrl+V được, có thể sửa sau khi làm đề)..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-surgical-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <input
                    value={q.referenceSource}
                    onChange={(e) =>
                      updateManualQuestion(q.id, {
                        referenceSource: e.target.value,
                      })
                    }
                    placeholder="Nguồn tài liệu đối chiếu (VD: Giáo trình Ngoại TQ PNT 2025, trang 45)..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-surgical-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              ))}

              <button
                type="button"
                onClick={() =>
                  setManualQuestions((prev) => [
                    ...prev,
                    createEmptyManualQuestion(),
                  ])
                }
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-surgical-400 bg-surgical-50/40 py-2.5 text-xs font-semibold text-surgical-700 hover:bg-surgical-50 dark:border-sky-500/50 dark:bg-sky-950/30 dark:text-sky-300 dark:hover:bg-sky-950/50"
              >
                <Plus className="h-4 w-4" />
                Thêm câu hỏi tiếp theo
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {mode === "txt"
              ? parsed
                ? `${parsed.questions.length} câu sẵn sàng`
                : "Chọn file .md hoặc dán nội dung"
              : `${validManualCount} câu đã nhập`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleConfirmSave}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Lưu &amp; Mở đề thi
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

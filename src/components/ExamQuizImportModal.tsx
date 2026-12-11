"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileText,
  FileUp,
  Link2,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import type { ExamPaper, ExamScope, Subject } from "@/types";
import type { QuizBankItem } from "@/types/quiz";
import {
  fetchGoogleDocPlainText,
  parseQuizFromText,
  readDocxFileAsText,
  SAMPLE_GOOGLE_DOC_TEMPLATE,
} from "@/lib/examQuizParser";
import { downloadSampleGoogleDoc } from "@/lib/examQuizExporter";
import { cn } from "@/lib/utils";

interface ExamQuizImportModalProps {
  open: boolean;
  onClose: () => void;
  targetPaper?: ExamPaper | null;
  subjects: Subject[];
  defaultSubjectId: string | null;
  onSaveQuiz: (payload: {
    quiz: QuizBankItem;
    createPaperMeta?: {
      title: string;
      subjectId: string | null;
      examScope: ExamScope;
      year: number | null;
      fileUrl: string;
    };
  }) => void;
}

type ImportMode = "gdoc_url" | "file" | "paste";

export function ExamQuizImportModal({
  open,
  onClose,
  targetPaper,
  subjects,
  defaultSubjectId,
  onSaveQuiz,
}: ExamQuizImportModalProps) {
  const [mode, setMode] = useState<ImportMode>("gdoc_url");
  const [gdocUrl, setGdocUrl] = useState(targetPaper?.fileUrl || "");
  const [rawText, setRawText] = useState("");
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [titleOverride, setTitleOverride] = useState(targetPaper?.title || "");
  const [subjectOverride, setSubjectOverride] = useState<string>(
    targetPaper?.subjectId || defaultSubjectId || "sub_ngoai"
  );
  const [scopeOverride, setScopeOverride] = useState<ExamScope>(
    targetPaper?.examScope || "full"
  );
  const fileRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseQuizFromText(rawText);
  }, [rawText]);

  if (!open) return null;

  const handleFetchGoogleDoc = async () => {
    setErrorMsg(null);
    if (!gdocUrl.trim()) {
      setErrorMsg("Vui lòng dán link Google Docs.");
      return;
    }
    setLoadingUrl(true);
    try {
      const txt = await fetchGoogleDocPlainText(gdocUrl.trim());
      setRawText(txt);
      const p = parseQuizFromText(txt);
      if (!titleOverride && p.metadata.title) setTitleOverride(p.metadata.title);
      if (p.metadata.subjectId) setSubjectOverride(p.metadata.subjectId);
      if (p.metadata.examScope) setScopeOverride(p.metadata.examScope);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Không thể tải file từ Google Docs.");
    } finally {
      setLoadingUrl(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      let txt = "";
      if (file.name.toLowerCase().endsWith(".docx")) {
        txt = await readDocxFileAsText(file);
      } else {
        txt = await file.text();
      }
      setRawText(txt);
      const p = parseQuizFromText(txt);
      if (!titleOverride) {
        setTitleOverride(
          p.metadata.title || file.name.replace(/\.(docx|txt|md)$/i, "")
        );
      }
      if (p.metadata.subjectId) setSubjectOverride(p.metadata.subjectId);
      if (p.metadata.examScope) setScopeOverride(p.metadata.examScope);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Không đọc được file: ${err.message}`
          : "Không đọc được file đã chọn."
      );
    }
  };

  const handleLoadSample = () => {
    setErrorMsg(null);
    setRawText(SAMPLE_GOOGLE_DOC_TEMPLATE);
    setMode("paste");
    if (!titleOverride) {
      setTitleOverride("Đề thi BSNT Ngoại Tổng Quát PNT 2024 (Mẫu Chuẩn Nụ Trối)");
    }
    setSubjectOverride("sub_ngoai");
  };

  const handleConfirmSave = () => {
    if (!parsed || parsed.questions.length === 0) {
      setErrorMsg("Chưa có câu hỏi hợp lệ để lưu.");
      return;
    }
    const finalTitle =
      titleOverride.trim() ||
      parsed.metadata.title ||
      targetPaper?.title ||
      `Đề trắc nghiệm (${parsed.questions.length} câu)`;
    const finalSubject =
      subjectOverride === "none"
        ? null
        : subjectOverride || parsed.metadata.subjectId || null;

    const examPaperId = targetPaper?.id || `ep_quiz_${Date.now()}`;
    const quiz: QuizBankItem = {
      examPaperId,
      title: finalTitle,
      subjectId: finalSubject,
      sourceDocUrl: gdocUrl.trim() || targetPaper?.fileUrl || undefined,
      importedAt: new Date().toISOString(),
      questions: parsed.questions,
    };

    onSaveQuiz({
      quiz,
      createPaperMeta: targetPaper
        ? undefined
        : {
            title: finalTitle,
            subjectId: finalSubject,
            examScope: scopeOverride,
            year: parsed.metadata.year || new Date().getFullYear(),
            fileUrl: gdocUrl.trim(),
          },
    });
    onClose();
  };

  const withAnswerCount =
    parsed?.questions.filter((q) => !!q.correctAnswer).length || 0;
  const withExplanationCount =
    parsed?.questions.filter((q) => !!q.explanation.trim()).length || 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-5">
      <div className="glass-card flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <FileText className="h-5 w-5 text-surgical-600" />
              {targetPaper
                ? `Nạp đề trắc nghiệm cho: ${targetPaper.title}`
                : "Import Đề Trắc Nghiệm từ Google Docs"}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Hỗ trợ chuẩn Google Docs Nụ Trối (đáp án + giải thích ngay dưới từng câu) và chuẩn RHM FULL (Tab đáp án cuối file).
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
          {/* Quick Template Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surgical-200 bg-surgical-50/60 px-3.5 py-2.5 text-xs dark:border-surgical-800 dark:bg-surgical-950/40">
            <span className="font-medium text-surgical-900 dark:text-surgical-200">
              Muốn xem cấu trúc file Google Docs chuẩn để import không lỗi?
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-semibold text-surgical-700 shadow-sm hover:bg-surgical-100 dark:bg-slate-800 dark:text-surgical-300"
              >
                <Sparkles className="h-3.5 w-3.5" /> Thử đề mẫu 2 câu
              </button>
              <button
                type="button"
                onClick={() => downloadSampleGoogleDoc(SAMPLE_GOOGLE_DOC_TEMPLATE)}
                className="inline-flex items-center gap-1 rounded-lg bg-surgical-700 px-2.5 py-1 font-semibold text-white hover:bg-surgical-800"
              >
                <Download className="h-3.5 w-3.5" /> Tải file mẫu (.doc)
              </button>
            </div>
          </div>

          {/* 3 Mode Tabs */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "gdoc_url", label: "Link Google Docs", icon: Link2 },
                { id: "file", label: "Tải .docx / .txt", icon: FileUp },
                { id: "paste", label: "Dán từ Google Docs", icon: ClipboardPaste },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setMode(t.id);
                    setErrorMsg(null);
                  }}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition",
                    mode === t.id
                      ? "border-surgical-600 bg-surgical-600 text-white shadow-sm"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Mode Content */}
          {mode === "gdoc_url" && (
            <div className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Dán đường link Google Docs (cần bật quyền &ldquo;Bất kỳ ai có đường liên kết đều có thể xem&rdquo;)
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={gdocUrl}
                  onChange={(e) => setGdocUrl(e.target.value)}
                  placeholder="https://docs.google.com/document/d/.../edit"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="button"
                  disabled={loadingUrl}
                  onClick={handleFetchGoogleDoc}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-surgical-700 px-4 py-2 text-xs font-semibold text-white hover:bg-surgical-800 disabled:opacity-60"
                >
                  {loadingUrl ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Link2 className="h-4 w-4" />
                  )}
                  Tải đề về
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Nếu file đang để chế độ riêng tư của nhóm, bạn chỉ cần mở Google Docs → <strong>Ctrl+A, Ctrl+C</strong> rồi dán sang tab <strong>Dán từ Google Docs</strong> hoặc tải xuống file <strong>.docx</strong>.
              </p>
            </div>
          )}

          {mode === "file" && (
            <div className="rounded-xl border-2 border-dashed border-slate-300 p-6 text-center dark:border-slate-700">
              <FileUp className="mx-auto h-8 w-8 text-surgical-600" />
              <p className="mt-2 text-xs font-semibold">
                Chọn file tải từ Google Docs (<code>.docx</code>, <code>.txt</code> hoặc <code>.md</code>)
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Trên Google Docs: Tệp → Tải xuống → Microsoft Word (.docx) hoặc Văn bản thuần túy (.txt).
              </p>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="mt-3 rounded-xl bg-surgical-700 px-4 py-2 text-xs font-semibold text-white hover:bg-surgical-800"
              >
                Chọn file từ máy tính
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".docx,.txt,.md"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          )}

          {mode === "paste" && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">
                Dán toàn bộ nội dung từ Google Docs (Ctrl+A → Ctrl+C → Ctrl+V)
              </label>
              <textarea
                rows={8}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={`Câu 1. [Nguồn đề: Câu 12 (Trang 2) - Đề Y20B] Nội dung câu hỏi...\nA. Phương án A\nB. Phương án B\nC. Phương án C\nD. Phương án D\nĐáp án: B\nGiải thích: ...\nNguồn tài liệu: Sách PNT trang ...`}
                className="w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Metadata Override */}
          {!targetPaper && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold">Tên đề thi trên web</label>
                <input
                  value={titleOverride}
                  onChange={(e) => setTitleOverride(e.target.value)}
                  placeholder={parsed?.metadata.title || "VD: Đề thi BSNT Ngoại PNT 2024"}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Môn học</label>
                <select
                  value={subjectOverride}
                  onChange={(e) => setSubjectOverride(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                  <option value="none">Đề chung / Tổng hợp</option>
                </select>
              </div>
            </div>
          )}

          {/* Live Preview */}
          {parsed && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/50">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Nhận diện: {parsed.questions.length} câu hỏi
                </span>
                <span className="rounded-full bg-sky-100 px-2.5 py-0.5 font-semibold text-sky-800 dark:bg-sky-950/70 dark:text-sky-300">
                  Có đáp án: {withAnswerCount}/{parsed.questions.length}
                </span>
                <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 font-semibold text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300">
                  Có giải thích: {withExplanationCount}/{parsed.questions.length}
                </span>
              </div>

              {parsed.warnings.length > 0 && (
                <div className="max-h-24 overflow-y-auto rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                  <strong>Lưu ý kiểm tra ({parsed.warnings.length}):</strong>
                  <ul className="mt-1 list-disc pl-4">
                    {parsed.warnings.slice(0, 6).map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {parsed.questions.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Xem trước 2 câu đầu tiên:
                  </div>
                  {parsed.questions.slice(0, 2).map((q) => (
                    <div
                      key={q.id}
                      className="rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <div className="font-bold">
                        Câu {q.number}. {q.stem}
                      </div>
                      <div className="mt-1 grid grid-cols-1 gap-1 text-[11px] text-slate-600 dark:text-slate-300 sm:grid-cols-2">
                        <div>A. {q.options.A || "—"}</div>
                        <div>B. {q.options.B || "—"}</div>
                        <div>C. {q.options.C || "—"}</div>
                        <div>D. {q.options.D || "—"}</div>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-2 text-[11px]">
                        {q.correctAnswer && (
                          <span className="font-bold text-emerald-600">
                            Đáp án: {q.correctAnswer}
                          </span>
                        )}
                        {q.questionSource && (
                          <span className="text-slate-500">Nguồn đề: {q.questionSource}</span>
                        )}
                        {q.referenceSource && (
                          <span className="text-teal-600 dark:text-teal-400">
                            Tài liệu: {q.referenceSource}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={!parsed || parsed.questions.length === 0}
            onClick={handleConfirmSave}
            className="rounded-xl bg-surgical-700 px-5 py-2 text-xs font-semibold text-white hover:bg-surgical-800 disabled:opacity-50"
          >
            Lưu &amp; Mở Làm Trắc Nghiệm ({parsed?.questions.length || 0} câu)
          </button>
        </div>
      </div>
    </div>
  );
}

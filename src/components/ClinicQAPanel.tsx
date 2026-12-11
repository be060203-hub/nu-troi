"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  MessageCircleQuestion,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { cn, formatDateVN, topicHref } from "@/lib/utils";

export function ClinicQAPanel({
  hideHeader = false,
}: {
  hideHeader?: boolean;
}) {
  const {
    state,
    addClinicQuestion,
    resolveClinicQuestion,
    reopenClinicQuestion,
    deleteClinicQuestion,
  } = useStore();

  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "resolved"
  >("all");
  const [question, setQuestion] = useState("");
  const [targetLecturer, setTargetLecturer] = useState("");
  const [topicId, setTopicId] = useState<string>("");
  const [subjectId, setSubjectId] = useState<string>("sub_ngoai");
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});

  const counts = useMemo(() => {
    const pending = state.clinicQuestions.filter(
      (q) => q.status === "pending"
    ).length;
    const resolved = state.clinicQuestions.length - pending;
    return { all: state.clinicQuestions.length, pending, resolved };
  }, [state.clinicQuestions]);

  const filtered = useMemo(() => {
    return state.clinicQuestions.filter((q) =>
      statusFilter === "all" ? true : q.status === statusFilter
    );
  }, [state.clinicQuestions, statusFilter]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || !targetLecturer.trim()) return;
    addClinicQuestion({
      topicId: topicId || null,
      subjectId: subjectId || null,
      question,
      targetLecturer,
    });
    setQuestion("");
    setTargetLecturer("");
    setTopicId("");
  };

  return (
    <div className="space-y-4">
      {!hideHeader && (
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <MessageCircleQuestion className="h-5 w-5 text-amber-600" />
            Sổ Hỏi Thầy/Cô Lâm sàng &amp; Giảng đường
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Kinh nghiệm từ Review PNT: &ldquo;Đánh đề trước khi đi lâm sàng,
            note lại các câu còn tranh cãi để hỏi trực tiếp thầy/cô tại BV 115,
            Bình Dân hoặc buổi ôn giảng đường.&rdquo;
          </p>
        </div>
      )}

      {/* Add Question Form */}
      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-2.5 text-xs"
      >
        <p className="font-bold text-slate-800 dark:text-slate-100">
          + Ghi nhận câu hỏi cần hỏi thầy/cô
        </p>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <input
            required
            value={targetLecturer}
            onChange={(e) => setTargetLecturer(e.target.value)}
            placeholder="Hỏi ai / Ở đâu? (VD: Thầy Khoa · BV 115)"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
          />
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
          >
            {state.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={topicId}
            onChange={(e) => setTopicId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="">-- Gắn bài học (tùy chọn) --</option>
            {state.topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <textarea
            required
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Nội dung câu hỏi / tình huống lâm sàng còn băn khoăn..."
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="submit"
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-surgical-700 px-4 py-2 font-semibold text-white hover:bg-surgical-800"
          >
            <Plus className="h-4 w-4" />
            Lưu câu hỏi
          </button>
        </div>
      </form>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["all", "Tất cả", counts.all],
            ["pending", "Chờ hỏi Thầy/Cô", counts.pending],
            ["resolved", "Đã chốt đáp án", counts.resolved],
          ] as const
        ).map(([k, label, count]) => (
          <button
            key={k}
            type="button"
            onClick={() => setStatusFilter(k)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition",
              statusFilter === k
                ? "bg-surgical-700 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
            )}
          >
            <span>{label}</span>
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 font-mono text-[10px]",
                statusFilter === k
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              )}
            >
              {count}
            </span>
          </button>
        ))}
      </div>

      {/* Question List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900">
          Chưa có câu hỏi nào trong mục này.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((q) => {
            const asker = state.members.find((m) => m.id === q.askedBy);
            const topic = state.topics.find((t) => t.id === q.topicId);
            const subject = state.subjects.find((s) => s.id === q.subjectId);

            return (
              <div
                key={q.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                        q.status === "resolved"
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                      )}
                    >
                      {q.status === "resolved" ? "Đã chốt đáp án" : "Chờ hỏi"}
                    </span>
                    <span className="font-bold text-surgical-700 dark:text-surgical-300">
                      {q.targetLecturer}
                    </span>
                    {subject && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {subject.name}
                      </span>
                    )}
                    {topic && (
                      <Link
                        href={topicHref(topic.id)}
                        className="text-surgical-700 hover:underline dark:text-surgical-400"
                      >
                        Bài: {topic.title}
                      </Link>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-slate-400">
                    <span>
                      {asker?.shortName} · {formatDateVN(q.createdAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteClinicQuestion(q.id)}
                      className="rounded p-1 hover:bg-rose-50 hover:text-rose-600"
                      title="Xóa câu hỏi"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                  {q.question}
                </p>

                {q.status === "resolved" ? (
                  <div className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
                    <div>
                      <p className="font-bold text-emerald-800 dark:text-emerald-300">
                        Đáp án đã chốt ({formatDateVN(q.resolvedAt)}):
                      </p>
                      <p className="mt-1 text-emerald-950 dark:text-emerald-100 leading-relaxed">
                        {q.answer}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => reopenClinicQuestion(q.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-sm hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <RotateCcw className="h-3 w-3" /> Mở lại
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 sm:flex-row pt-0.5">
                    <input
                      value={answerDrafts[q.id] || ""}
                      onChange={(e) =>
                        setAnswerDrafts((prev) => ({
                          ...prev,
                          [q.id]: e.target.value,
                        }))
                      }
                      placeholder="Sau khi hỏi thầy/cô, ghi đáp án chốt vào đây..."
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const ans = answerDrafts[q.id] || "";
                        if (!ans.trim()) return;
                        resolveClinicQuestion(q.id, ans);
                      }}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Chốt đáp án
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

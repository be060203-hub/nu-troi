"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  MessageCircleQuestion,
  Plus,
  RotateCcw,
  Trash2,
  UserCheck,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { cn, formatDateVN, topicHref } from "@/lib/utils";

export function ClinicQAPanel({
  hideHeader = false,
  defaultFilter = "all",
  collapsibleAdd = false,
}: {
  hideHeader?: boolean;
  defaultFilter?: "all" | "pending" | "resolved" | "mine";
  collapsibleAdd?: boolean;
}) {
  const {
    state,
    activeMember,
    trackMembers,
    mySubjects,
    myTopics,
    visibleClinicQuestions,
    addClinicQuestion,
    updateClinicQuestionAssignee,
    resolveClinicQuestion,
    reopenClinicQuestion,
    deleteClinicQuestion,
  } = useStore();

  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "resolved" | "mine"
  >(defaultFilter);
  const [showAddForm, setShowAddForm] = useState(!collapsibleAdd);
  const [question, setQuestion] = useState("");
  const [targetLecturer, setTargetLecturer] = useState("");
  const [assignedTo, setAssignedTo] = useState<string>(activeMember?.id || "");
  const [topicId, setTopicId] = useState<string>("");
  const [subjectId, setSubjectId] = useState<string>(
    mySubjects[0]?.id || "sub_ngoai"
  );
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});

  const memberOptions = trackMembers.length > 0 ? trackMembers : state.members;

  const counts = useMemo(() => {
    const pending = visibleClinicQuestions.filter(
      (q) => q.status === "pending"
    ).length;
    const resolved = visibleClinicQuestions.length - pending;
    const mine = visibleClinicQuestions.filter(
      (q) => q.status === "pending" && q.assignedTo === activeMember?.id
    ).length;
    return { all: visibleClinicQuestions.length, pending, resolved, mine };
  }, [visibleClinicQuestions, activeMember?.id]);

  const filtered = useMemo(() => {
    return visibleClinicQuestions.filter((q) => {
      if (statusFilter === "mine") {
        return q.status === "pending" && q.assignedTo === activeMember?.id;
      }
      return statusFilter === "all" ? true : q.status === statusFilter;
    });
  }, [visibleClinicQuestions, statusFilter, activeMember?.id]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    addClinicQuestion({
      topicId: topicId || null,
      subjectId: subjectId || null,
      question,
      targetLecturer: targetLecturer.trim() || "Giảng viên lâm sàng",
      assignedTo: assignedTo || null,
    });
    setQuestion("");
    setTargetLecturer("");
    setTopicId("");
    if (collapsibleAdd) setShowAddForm(false);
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

      {/* Filter Tabs + Optional Quick Add Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["pending", "Chờ hỏi", counts.pending],
              ["mine", "Phân công cho tôi", counts.mine],
              ["resolved", "Đã chốt", counts.resolved],
              ["all", "Tất cả", counts.all],
            ] as const
          ).map(([k, label, count]) => (
            <button
              key={k}
              type="button"
              onClick={() => setStatusFilter(k)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition",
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

        {collapsibleAdd && (
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-surgical-800"
          >
            <Plus className="h-3.5 w-3.5" />
            {showAddForm ? "Đóng form" : "Thêm câu hỏi"}
          </button>
        )}
      </div>

      {/* Add Question Form */}
      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-2.5 text-xs"
        >
          <p className="font-bold text-slate-800 dark:text-slate-100">
            + Ghi nhận câu hỏi cần hỏi thầy/cô
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <input
              value={targetLecturer}
              onChange={(e) => setTargetLecturer(e.target.value)}
              placeholder="Hỏi ai / Ở đâu? (VD: Thầy Khoa · BV 115)"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <select
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              title="Phân công người sẽ hỏi"
            >
              <option value="">-- Người sẽ hỏi (chưa chọn) --</option>
              {memberOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  Phân công: {m.shortName}
                </option>
              ))}
            </select>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            >
              {mySubjects.map((s) => (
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
              {myTopics.map((t) => (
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
      )}

      {/* Question List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900">
          {statusFilter === "pending"
            ? "Không có câu hỏi nào đang chờ hỏi thầy/cô."
            : statusFilter === "mine"
              ? "Chưa có câu hỏi nào được phân công cho bạn."
              : "Chưa có câu hỏi nào trong mục này."}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((q) => {
            const asker = state.members.find((m) => m.id === q.askedBy);
            const assignee = q.assignedTo
              ? state.members.find((m) => m.id === q.assignedTo)
              : null;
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

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Assignee Selector */}
                    <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 dark:border-slate-700 dark:bg-slate-800">
                      {assignee ? (
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: assignee.avatarColor }}
                        />
                      ) : (
                        <UserCheck className="h-3 w-3 text-slate-400 shrink-0" />
                      )}
                      <select
                        value={q.assignedTo || ""}
                        onChange={(e) =>
                          updateClinicQuestionAssignee(
                            q.id,
                            e.target.value || null
                          )
                        }
                        title="Phân công người sẽ hỏi"
                        className="bg-transparent text-[11px] font-semibold text-slate-700 focus:outline-none dark:text-slate-200"
                      >
                        <option value="">Chưa phân công</option>
                        {memberOptions.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.shortName} hỏi
                          </option>
                        ))}
                      </select>
                    </div>

                    <span className="text-[11px] text-slate-400">
                      {asker?.shortName} · {formatDateVN(q.createdAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteClinicQuestion(q.id)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                      title="Xóa câu hỏi"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="whitespace-pre-line text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                  {q.question}
                </p>

                {q.status === "resolved" ? (
                  <div className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
                    <div>
                      <p className="font-bold text-emerald-800 dark:text-emerald-300">
                        Đáp án đã chốt ({formatDateVN(q.resolvedAt)}):
                      </p>
                      <p className="mt-1 whitespace-pre-line text-emerald-950 dark:text-emerald-100 leading-relaxed">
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
                        setAnswerDrafts((prev) => ({ ...prev, [q.id]: "" }));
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

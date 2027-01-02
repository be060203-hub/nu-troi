"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  MessageCircleQuestion,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { cn, formatDateVN, topicHref } from "@/lib/utils";
import type { ClinicQuestion } from "@/types";

const getIssueText = (raw?: string | null) => {
  const trimmed = (raw || "").trim();
  if (!trimmed || trimmed === "Giảng viên lâm sàng") return "";
  return trimmed;
};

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
    updateClinicQuestion,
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
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQuestion, setEditQuestion] = useState("");
  const [editTargetLecturer, setEditTargetLecturer] = useState("");
  const [editAssignedTo, setEditAssignedTo] = useState("");
  const [editSubjectId, setEditSubjectId] = useState("");
  const [editTopicId, setEditTopicId] = useState("");
  const [editAnswer, setEditAnswer] = useState("");

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const startEdit = (q: ClinicQuestion) => {
    setEditingId(q.id);
    setEditQuestion(q.question);
    setEditTargetLecturer(getIssueText(q.targetLecturer));
    setEditAssignedTo(q.assignedTo || "");
    setEditSubjectId(q.subjectId || mySubjects[0]?.id || "");
    setEditTopicId(q.topicId || "");
    setEditAnswer(q.answer || "");
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const handleSaveEdit = (e: React.FormEvent, q: ClinicQuestion) => {
    e.preventDefault();
    if (!editQuestion.trim()) return;
    updateClinicQuestion(q.id, {
      question: editQuestion,
      targetLecturer: editTargetLecturer,
      assignedTo: editAssignedTo || null,
      subjectId: editSubjectId || null,
      topicId: editTopicId || null,
      answer: q.status === "resolved" ? editAnswer : undefined,
    });
    setEditingId(null);
  };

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
      targetLecturer: targetLecturer.trim(),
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
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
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

          <input
            value={targetLecturer}
            onChange={(e) => setTargetLecturer(e.target.value)}
            placeholder="Vấn đề cần hỏi (VD: Phân vân giữa B và D, chưa rõ cơ chế/tiêu chuẩn...)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
          />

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
            const isEditing = editingId === q.id;

            if (isEditing) {
              return (
                <form
                  key={q.id}
                  onSubmit={(e) => handleSaveEdit(e, q)}
                  className="rounded-2xl border border-surgical-400 bg-white p-4 dark:border-surgical-600 dark:bg-slate-900 space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                      <Pencil className="h-3.5 w-3.5 text-surgical-500" />
                      Chỉnh sửa câu hỏi
                    </p>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      title="Hủy chỉnh sửa"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <select
                      value={editAssignedTo}
                      onChange={(e) => setEditAssignedTo(e.target.value)}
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
                      value={editSubjectId}
                      onChange={(e) => setEditSubjectId(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                    >
                      {mySubjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={editTopicId}
                      onChange={(e) => setEditTopicId(e.target.value)}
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

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Vấn đề cần hỏi
                    </label>
                    <input
                      value={editTargetLecturer}
                      onChange={(e) => setEditTargetLecturer(e.target.value)}
                      placeholder="VD: Phân vân giữa B và D, chưa rõ cơ chế/tiêu chuẩn..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Nội dung câu hỏi
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={editQuestion}
                      onChange={(e) => setEditQuestion(e.target.value)}
                      placeholder="Nội dung câu hỏi / tình huống lâm sàng..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-sm leading-relaxed dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>

                  {q.status === "resolved" && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        Đáp án đã chốt
                      </label>
                      <textarea
                        rows={2}
                        value={editAnswer}
                        onChange={(e) => setEditAnswer(e.target.value)}
                        placeholder="Đáp án chốt từ thầy/cô..."
                        className="w-full rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5 text-sm leading-relaxed dark:border-emerald-800 dark:bg-emerald-950/30"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={cancelEdit}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                      Hủy
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-700 px-3.5 py-1.5 font-semibold text-white hover:bg-surgical-800"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Lưu thay đổi
                    </button>
                  </div>
                </form>
              );
            }

            const isExpanded = Boolean(expandedIds[q.id]);
            const issueText = getIssueText(q.targetLecturer);
            const previewText = q.question.replace(/\s*\n+\s*/g, " · ").trim();

            return (
              <div
                key={q.id}
                className={cn(
                  "rounded-2xl border bg-white dark:bg-slate-900 text-xs transition",
                  isExpanded
                    ? "border-surgical-300 dark:border-surgical-700"
                    : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                )}
              >
                {/* Compact clickable header */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleExpand(q.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleExpand(q.id);
                    }
                  }}
                  className="cursor-pointer px-3.5 py-2.5 select-none"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-surgical-500" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          q.status === "resolved"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                        )}
                      >
                        {q.status === "resolved" ? "Đã chốt" : "Chờ hỏi"}
                      </span>
                      {subject && (
                        <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {subject.name}
                        </span>
                      )}
                      {issueText && (
                        <span className="max-w-[260px] sm:max-w-[420px] truncate rounded-md bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                          {issueText}
                        </span>
                      )}
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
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
                        onClick={() => startEdit(q)}
                        className="rounded p-1 text-slate-400 hover:bg-surgical-50 hover:text-surgical-600 dark:hover:bg-surgical-950/50 dark:hover:text-surgical-300"
                        title="Chỉnh sửa câu hỏi"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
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

                  {!isExpanded && (
                    <p className="mt-1 pl-5.5 line-clamp-1 text-[13px] text-slate-700 dark:text-slate-200">
                      {previewText}
                    </p>
                  )}
                </div>

                {/* Expanded full question + answer */}
                {isExpanded && (
                  <div className="border-t border-slate-100 px-3.5 pb-3.5 pt-2.5 dark:border-slate-800 space-y-2.5">
                    {issueText && (
                      <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
                        <span className="font-bold">Vấn đề cần hỏi: </span>
                        <span className="whitespace-pre-line">{issueText}</span>
                      </div>
                    )}

                    {topic && (
                      <div>
                        <Link
                          href={topicHref(topic.id)}
                          className="text-xs font-medium text-surgical-700 hover:underline dark:text-surgical-400"
                        >
                          Bài: {topic.title}
                        </Link>
                      </div>
                    )}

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
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

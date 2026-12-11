"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Lightbulb,
  MessageCircleQuestion,
  NotebookPen,
  Pencil,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import type { ProgressStatus, TopicPriority } from "@/types";
import {
  cn,
  formatDateVN,
  PROGRESS_STATUS_META,
  SUBJECT_COLOR_HEX,
  TRACK_META,
} from "@/lib/utils";
import {
  PriorityBadge,
  ProgressPill,
  ResourceTypeBadge,
} from "@/components/StatusBadge";
import { StudyNoteWorkspace } from "@/components/StudyNoteWorkspace";
import { Tooltip } from "@/components/Tooltip";

const STATUS_KEYS: ProgressStatus[] = [
  "not_started",
  "in_progress",
  "round_1",
  "round_2",
  "mastered",
  "needs_review",
];

function TopicDetailContent({ id }: { id: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab =
    searchParams.get("tab") === "personal" ? "personal" : "note";
  const [activeTab, setActiveTab] = useState<"note" | "personal">(initialTab);

  useEffect(() => {
    const t = searchParams.get("tab");
    if (t === "note" || t === "personal") {
      setActiveTab(t);
    }
  }, [searchParams]);

  const {
    state,
    activeMember,
    activeTrack,
    myTopics,
    mySections,
    visibleResources,
    getProgress,
    updateTopicStatus,
    markTopicReviewed,
    updatePersonalNote,
    updateTopic,
    deleteTopic,
    linkResourceToTopic,
    unlinkResourceFromTopic,
    setPreviewResource,
    addClinicQuestion,
  } = useStore();

  const [attachResId, setAttachResId] = useState(
    visibleResources[0]?.id || ""
  );
  const [attachPageHint, setAttachPageHint] = useState("");
  const [newClinicQ, setNewClinicQ] = useState("");
  const [newClinicLecturer, setNewClinicLecturer] = useState("");

  const topic =
    myTopics.find((t) => t.id === id) || state.topics.find((t) => t.id === id);
  const section =
    mySections.find((s) => s.id === topic?.sectionId) ||
    state.sections.find((s) => s.id === topic?.sectionId);
  const subject = state.subjects.find((su) => su.id === section?.subjectId);
  const myProg = topic ? getProgress(activeMember.id, topic.id) : null;

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(topic?.title || "");
  const [editSectionId, setEditSectionId] = useState(topic?.sectionId || "");
  const [editPriority, setEditPriority] = useState<TopicPriority>(
    topic?.priority || "medium"
  );
  const [editLecturer, setEditLecturer] = useState(topic?.lecturerTag || "");
  const [editTip, setEditTip] = useState(topic?.studyTip || "");
  const [localNote, setLocalNote] = useState(myProg?.personalNote || "");

  useEffect(() => {
    if (myProg) {
      setLocalNote(myProg.personalNote || "");
    }
  }, [activeMember.id, topic?.id]);

  const attachedResources = useMemo(() => {
    return state.topicResources
      .filter((tr) => tr.topicId === id)
      .map((tr) => ({
        link: tr,
        resource:
          visibleResources.find((r) => r.id === tr.resourceId) ||
          state.resources.find((r) => r.id === tr.resourceId),
      }))
      .filter((item) => item.resource);
  }, [state.topicResources, visibleResources, state.resources, id]);

  const topicClinicQuestions = useMemo(() => {
    return state.clinicQuestions.filter((cq) => cq.topicId === id);
  }, [state.clinicQuestions, id]);

  if (!topic || !myProg) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Không tìm thấy bài học này trong đề cương.
        </p>
        <Link
          href="/syllabus"
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-surgical-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Quay lại Đề cương
        </Link>
      </div>
    );
  }

  const startEditing = () => {
    setEditTitle(topic.title);
    setEditSectionId(topic.sectionId);
    setEditPriority(topic.priority);
    setEditLecturer(topic.lecturerTag || "");
    setEditTip(topic.studyTip || "");
    setEditing((v) => !v);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTitle.trim()) return;
    updateTopic(topic.id, {
      title: editTitle.trim(),
      sectionId: editSectionId,
      priority: editPriority,
      lecturerTag: editLecturer.trim() || undefined,
      studyTip: editTip.trim() || undefined,
    });
    setEditing(false);
  };

  return (
    <div className="space-y-5">
      {/* Compact Header */}
      <div className="glass-card rounded-2xl border border-slate-200 bg-white/90 p-4 dark:border-slate-800 dark:bg-slate-900/90 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={subject ? `/syllabus?subject=${subject.id}` : "/syllabus"}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-surgical-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {subject && (
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: SUBJECT_COLOR_HEX[subject.id] || "#2350C6",
                }}
              />
            )}
            {subject?.name} / {section?.name}
          </Link>
          <div className="flex items-center gap-2">
            <PriorityBadge priority={topic.priority} />
            {topic.lecturerTag && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {topic.lecturerTag}
              </span>
            )}
            <button
              type="button"
              onClick={startEditing}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition",
                editing
                  ? "border-surgical-600 bg-surgical-50 text-surgical-700 dark:bg-surgical-900/40 dark:text-surgical-300"
                  : "border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
              )}
            >
              <Pencil className="h-3 w-3" />
              {editing ? "Đóng sửa" : "Sửa bài"}
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
            {topic.title}
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={myProg.status}
              onChange={(e) =>
                updateTopicStatus(topic.id, e.target.value as ProgressStatus)
              }
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {STATUS_KEYS.map((st) => (
                <option key={st} value={st}>
                  {activeMember.shortName}: {PROGRESS_STATUS_META[st].label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => markTopicReviewed(topic.id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-700 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-surgical-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Đã ôn xong hôm nay
            </button>
          </div>
        </div>

        {/* Inline Edit Topic Form */}
        {editing && (
          <form
            onSubmit={handleSaveEdit}
            className="mt-4 space-y-3 rounded-xl border border-surgical-200 bg-surgical-50/40 p-4 text-xs dark:border-surgical-800 dark:bg-surgical-950/20"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Tên bài học
                </label>
                <input
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Chương / Phân môn
                </label>
                <select
                  value={editSectionId}
                  onChange={(e) => setEditSectionId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                >
                  {mySections.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      {sec.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Mức độ trọng tâm
                </label>
                <select
                  value={editPriority}
                  onChange={(e) =>
                    setEditPriority(e.target.value as TopicPriority)
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="high">High-yield</option>
                  <option value="medium">Đề cương</option>
                  <option value="low">Ngoài ĐC hay ra</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Thầy/Cô · Bệnh viện
                </label>
                <input
                  value={editLecturer}
                  onChange={(e) => setEditLecturer(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Lưu ý ôn &amp; Bẫy đề
                </label>
                <input
                  value={editTip}
                  onChange={(e) => setEditTip(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Xóa bài "${topic.title}" khỏi đề cương?`)) {
                    deleteTopic(topic.id);
                    router.push("/syllabus");
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Xóa bài này
              </button>
              <button
                type="submit"
                className="rounded-lg bg-surgical-700 px-4 py-1.5 font-semibold text-white hover:bg-surgical-800"
              >
                Lưu thay đổi
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 2 Clean Tabs */}
      <div className="glass-card flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white/85 p-1.5 dark:border-slate-800 dark:bg-slate-900/85">
        <button
          type="button"
          onClick={() => setActiveTab("note")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition",
            activeTab === "note"
              ? "bg-surgical-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          )}
        >
          <FileText className="h-3.5 w-3.5" />
          Bài soạn chung ({TRACK_META[activeTrack].shortLabel})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("personal")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition",
            activeTab === "personal"
              ? "bg-surgical-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          )}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Tiến độ, Ghi chú cá nhân &amp; Tài liệu ({attachedResources.length})
        </button>
      </div>

      {activeTab === "note" ? (
        <StudyNoteWorkspace topicId={topic.id} topicTitle={topic.title} />
      ) : (
        /* 2-Column Compact Layout */
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Column: Prominent Personal Note + Study Tip + Attached Resources */}
          <div className="space-y-4 lg:col-span-7">
            {/* Personal Note */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <NotebookPen className="h-4 w-4 text-surgical-600" />
                  Ghi chú cá nhân của tôi ({activeMember.shortName})
                </h3>
                <span className="text-[11px] text-slate-400">
                  Riêng tư · Tự động lưu
                </span>
              </div>
              <textarea
                rows={7}
                value={localNote}
                onChange={(e) => {
                  const val = e.target.value;
                  setLocalNote(val);
                  updatePersonalNote(topic.id, val);
                }}
                onBlur={() => updatePersonalNote(topic.id, localNote)}
                placeholder="Ghi chú riêng của bạn: điểm hay quên, mốc số liệu, bẫy trắc nghiệm..."
                className="mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed focus:border-surgical-500 focus:outline-none focus:ring-2 focus:ring-surgical-500/20 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            {topic.studyTip && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  <Lightbulb className="h-4 w-4" />
                  Lưu ý ôn &amp; Bẫy đề
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-amber-950 dark:text-amber-100">
                  {topic.studyTip}
                </p>
              </div>
            )}

            {/* Attached Books & Resources */}
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <FolderOpen className="h-4 w-4 text-surgical-600" />
                  Sách &amp; Tài liệu gắn kèm ({attachedResources.length})
                </h3>
                <Link
                  href="/library"
                  className="text-xs font-semibold text-surgical-700 hover:underline dark:text-surgical-400"
                >
                  Mở Thư viện →
                </Link>
              </div>

              {attachedResources.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-800">
                  Chưa có sách hoặc tài liệu nào gắn vào bài này. Chọn từ Thư
                  viện bên dưới để gắn kèm số trang.
                </div>
              ) : (
                <div className="space-y-2">
                  {attachedResources.map(({ link, resource }) => {
                    if (!resource) return null;
                    return (
                      <div
                        key={resource.id}
                        className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center dark:border-slate-800"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <ResourceTypeBadge type={resource.resourceType} />
                            {link.pageHint && (
                              <span className="rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                {link.pageHint}
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                            {resource.title}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {resource.sourceLabel}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewResource(resource)}
                            className="inline-flex items-center gap-1 rounded-lg bg-surgical-50 px-2.5 py-1.5 text-[11px] font-semibold text-surgical-700 hover:bg-surgical-100 dark:bg-surgical-900/50 dark:text-surgical-300"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Xem nhanh
                          </button>
                          <Tooltip label="Mở tài liệu ở tab mới">
                            <a
                              href={resource.driveUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </Tooltip>
                          <Tooltip label="Gỡ tài liệu khỏi bài học">
                            <button
                              type="button"
                              onClick={() =>
                                unlinkResourceFromTopic(topic.id, resource.id)
                              }
                              className="rounded-lg border border-slate-200 p-1.5 text-rose-500 hover:bg-rose-50 dark:border-slate-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </Tooltip>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Attach from Library */}
              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-12">
                  <select
                    value={attachResId}
                    onChange={(e) => setAttachResId(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 sm:col-span-6 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {visibleResources.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                      </option>
                    ))}
                  </select>
                  <input
                    value={attachPageHint}
                    onChange={(e) => setAttachPageHint(e.target.value)}
                    placeholder="Trang / slide (VD: Tr. 112)"
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 sm:col-span-4 dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!attachResId) return;
                      linkResourceToTopic(topic.id, attachResId, attachPageHint);
                      setAttachPageHint("");
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-surgical-700 px-3 py-2 font-semibold text-white hover:bg-surgical-800 sm:col-span-2"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Gắn
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Personal SR Schedule + Clinic Q&A */}
          <div className="space-y-4 lg:col-span-5">
            {/* Spaced Repetition */}
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <RefreshCw className="h-4 w-4 text-surgical-600" />
                  Lịch ôn Spaced Repetition
                </h3>
                <ProgressPill status={myProg.status} compact />
              </div>

              <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
                <div className="flex justify-between">
                  <span className="text-slate-500">Số lượt đã ôn:</span>
                  <span className="font-mono font-semibold">
                    {myProg.reviewCount} lượt
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Ôn gần nhất:</span>
                  <span className="font-mono">
                    {formatDateVN(myProg.lastReviewedAt)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Lịch ôn kế tiếp:</span>
                  <span className="font-mono font-semibold text-surgical-700 dark:text-surgical-300">
                    {formatDateVN(myProg.nextReviewAt)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] text-slate-500">
                  Đặt lịch tiếp:
                </span>
                {[1, 3, 7, 14, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => markTopicReviewed(topic.id, d)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] font-medium transition hover:border-surgical-500 hover:bg-surgical-50 dark:border-slate-700 dark:bg-slate-800"
                  >
                    +{d}d
                  </button>
                ))}
              </div>
            </div>

            {/* Clinic Q&A */}
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <MessageCircleQuestion className="h-4 w-4 text-amber-600" />
                  Câu hỏi Thầy/Cô ({topicClinicQuestions.length})
                </h3>
                <Link
                  href="/clinic-qa"
                  className="text-xs font-semibold text-surgical-700 hover:underline dark:text-surgical-400"
                >
                  Sổ hỏi chung →
                </Link>
              </div>

              {topicClinicQuestions.length > 0 && (
                <div className="space-y-2">
                  {topicClinicQuestions.map((cq) => (
                    <div
                      key={cq.id}
                      className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-surgical-700 dark:text-surgical-300">
                          {cq.targetLecturer}
                        </span>
                        <span
                          className={cn(
                            "rounded px-2 py-0.5 text-[10px] font-semibold",
                            cq.status === "resolved"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                          )}
                        >
                          {cq.status === "resolved" ? "Đã chốt" : "Chờ hỏi"}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-800 dark:text-slate-200">
                        {cq.question}
                      </p>
                      {cq.answer && (
                        <p className="mt-1.5 rounded-lg bg-emerald-50/70 p-2 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                          <strong>Đáp án:</strong> {cq.answer}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <input
                  value={newClinicLecturer}
                  onChange={(e) => setNewClinicLecturer(e.target.value)}
                  placeholder="Hỏi ai? (VD: Thầy Cương · BV Bình Dân)"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                />
                <textarea
                  rows={2}
                  value={newClinicQ}
                  onChange={(e) => setNewClinicQ(e.target.value)}
                  placeholder="Nhập câu hỏi cần hỏi khi đi lâm sàng / giảng đường..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newClinicQ.trim()) return;
                    addClinicQuestion({
                      topicId: topic.id,
                      subjectId: subject?.id || null,
                      question: newClinicQ,
                      targetLecturer:
                        newClinicLecturer ||
                        topic.lecturerTag ||
                        "Giảng viên bộ môn",
                    });
                    setNewClinicQ("");
                    setNewClinicLecturer("");
                  }}
                  className="rounded-xl bg-amber-600 px-3.5 py-1.5 font-semibold text-white hover:bg-amber-700"
                >
                  + Thêm câu hỏi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function TopicDetailView({ id }: { id: string }) {
  return (
    <Suspense
      fallback={
        <div className="glass-card rounded-2xl border border-slate-200 bg-white/80 p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/80">
          Đang tải chi tiết bài học...
        </div>
      }
    >
      <TopicDetailContent id={id} />
    </Suspense>
  );
}

"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Download,
  ExternalLink,
  FileUp,
  Pencil,
  Presentation,
  Sparkles,
  StickyNote,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import type { ProgressStatus, TopicPriority } from "@/types";
import {
  cn,
  PROGRESS_STATUS_META,
  SUBJECT_COLOR_HEX,
} from "@/lib/utils";
import { PriorityBadge } from "@/components/StatusBadge";
import { StudyNoteWorkspace } from "@/components/StudyNoteWorkspace";
import {
  AI_SKILL_SOAN_BAI_MD,
  downloadTextFile,
  parseStudyNoteTxt,
  STUDY_NOTE_TXT_TEMPLATE,
} from "@/lib/txtTemplatesAndSkills";

const STATUS_CYCLE: ProgressStatus[] = [
  "not_started",
  "in_progress",
  "round_1",
  "round_2",
  "mastered",
];

function TopicDetailContent({ id }: { id: string }) {
  const {
    state,
    activeMember,
    myTopics,
    mySections,
    visibleResources,
    getProgress,
    updateTopicStatus,
    updatePersonalNote,
    updateTopic,
    replaceStudyNoteSections,
    setPreviewResource,
  } = useStore();

  const topic =
    myTopics.find((t) => t.id === id) || state.topics.find((t) => t.id === id);
  const section =
    mySections.find((s) => s.id === topic?.sectionId) ||
    state.sections.find((s) => s.id === topic?.sectionId);
  const subject = state.subjects.find((su) => su.id === section?.subjectId);
  const myProg = topic ? getProgress(activeMember.id, topic.id) : null;

  // Compact modals: Personal Note, Import .txt, Edit Topic
  const [personalNoteOpen, setPersonalNoteOpen] = useState(false);
  const [localNote, setLocalNote] = useState(myProg?.personalNote || "");

  const [importOpen, setImportOpen] = useState(false);
  const [importTxt, setImportTxt] = useState("");
  const [importErr, setImportErr] = useState<string | null>(null);
  const importFileRef = useRef<HTMLInputElement>(null);

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(topic?.title || "");
  const [editPriority, setEditPriority] = useState<TopicPriority>(
    topic?.priority || "medium"
  );
  const [editTip, setEditTip] = useState(topic?.studyTip || "");

  useEffect(() => {
    if (myProg) {
      setLocalNote(myProg.personalNote || "");
    }
  }, [activeMember.id, topic?.id, myProg?.personalNote]);

  const attachedSlides = useMemo(() => {
    return state.topicResources
      .filter((tr) => tr.topicId === id)
      .map((tr) =>
        visibleResources.find((r) => r.id === tr.resourceId) ||
        state.resources.find((r) => r.id === tr.resourceId)
      )
      .filter((r): r is NonNullable<typeof r> => Boolean(r));
  }, [state.topicResources, visibleResources, state.resources, id]);

  if (!topic || !myProg) {
    return (
      <div className="glass-card p-8 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Không tìm thấy bài học này trong Tài liệu.
        </p>
        <Link
          href="/syllabus"
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-surgical-600 hover:underline dark:text-sky-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Quay lại Tài liệu
        </Link>
      </div>
    );
  }

  const stMeta = PROGRESS_STATUS_META[myProg.status];
  const hasPersonalNote = Boolean((myProg.personalNote || "").trim());

  const cycleStatus = () => {
    const idx = STATUS_CYCLE.indexOf(myProg.status);
    const next = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
    updateTopicStatus(topic.id, next);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportErr(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      setImportTxt(txt);
    } catch {
      setImportErr("Không đọc được file .txt đã chọn.");
    }
    e.target.value = "";
  };

  const handleApplyImport = () => {
    setImportErr(null);
    const parsed = parseStudyNoteTxt(importTxt);
    if (parsed.length === 0) {
      setImportErr("Chưa nhận diện được nội dung hợp lệ từ file .txt.");
      return;
    }
    replaceStudyNoteSections(topic.id, parsed);
    setImportOpen(false);
    setImportTxt("");
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTitle.trim()) return;
    updateTopic(topic.id, {
      title: editTitle.trim(),
      priority: editPriority,
      studyTip: editTip.trim() || undefined,
    });
    setEditing(false);
  };

  return (
    <div className="space-y-4">
      {/* Ultra-Clean Top Header Bar */}
      <div className="glass-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={subject ? `/syllabus?subject=${subject.id}` : "/syllabus"}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-surgical-600 dark:text-slate-400 dark:hover:text-sky-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {subject && (
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: SUBJECT_COLOR_HEX[subject.id] || "#0284c7",
                }}
              />
            )}
            <span>
              {subject?.name} / {section?.name}
            </span>
          </Link>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Quick status cycle */}
            <button
              type="button"
              onClick={cycleStatus}
              title="Bấm để đổi trạng thái học"
              className={cn(
                "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition",
                stMeta.bgClass,
                stMeta.textClass
              )}
            >
              {stMeta.label}
            </button>

            {/* Compact Personal Note button */}
            <button
              type="button"
              onClick={() => setPersonalNoteOpen(true)}
              className={cn(
                "relative inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition",
                hasPersonalNote
                  ? "border-amber-400/50 bg-amber-500/15 text-amber-800 hover:bg-amber-500/25 dark:text-amber-200"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              )}
            >
              <StickyNote className="h-3.5 w-3.5" />
              Ghi chú riêng
              {hasPersonalNote && (
                <span className="h-2 w-2 rounded-full bg-amber-400" />
              )}
            </button>

            {/* Import .txt for Study Note */}
            <button
              type="button"
              onClick={() => {
                setImportErr(null);
                setImportTxt("");
                setImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-2.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
            >
              <FileUp className="h-3.5 w-3.5" />
              Import .txt
            </button>

            {/* Edit topic metadata */}
            <button
              type="button"
              onClick={() => {
                setEditTitle(topic.title);
                setEditPriority(topic.priority);
                setEditTip(topic.studyTip || "");
                setEditing((v) => !v);
              }}
              title="Sửa tên bài / bẫy đề"
              className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            {topic.title}
          </h1>
          <PriorityBadge priority={topic.priority} />
        </div>

        {/* Attached Slides Strip (if any) */}
        {attachedSlides.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {attachedSlides.map((sl) => (
              <span
                key={sl.id}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200"
              >
                <Presentation className="h-3 w-3 shrink-0" />
                <button
                  type="button"
                  onClick={() => setPreviewResource(sl)}
                  className="max-w-[240px] truncate hover:underline"
                >
                  {sl.title}
                </button>
                <a
                  href={sl.driveUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-emerald-600 hover:text-emerald-900 dark:text-emerald-300 dark:hover:text-white"
                >
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              </span>
            ))}
          </div>
        )}

        {/* Inline Edit Form (only when toggled) */}
        {editing && (
          <form
            onSubmit={handleSaveEdit}
            className="mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-200 pt-3 dark:border-slate-800 sm:grid-cols-3"
          >
            <input
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="Tên bài học..."
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:col-span-2"
            />
            <select
              value={editPriority}
              onChange={(e) => setEditPriority(e.target.value as TopicPriority)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="high">High-yield</option>
              <option value="medium">Đề cương</option>
              <option value="low">Ngoài ĐC</option>
            </select>
            <input
              value={editTip}
              onChange={(e) => setEditTip(e.target.value)}
              placeholder="Lưu ý bẫy đề (tuỳ chọn)..."
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:col-span-2"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-surgical-600 px-3.5 py-1.5 text-xs font-semibold text-white dark:bg-sky-600"
              >
                Lưu
              </button>
            </div>
          </form>
        )}
      </div>

      {/* FULL-WIDTH BÀI SOẠN CHUNG (No Right Sidebar!) */}
      <StudyNoteWorkspace topicId={topic.id} topicTitle={topic.title} />

      {/* COMPACT PERSONAL NOTE MODAL */}
      {personalNoteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <StickyNote className="h-4 w-4 text-amber-500" />
                Ghi chú riêng của {activeMember.shortName}
              </h3>
              <button
                type="button"
                onClick={() => setPersonalNoteOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">
              Ghi chú này chỉ hiển thị cho riêng bạn và tự động lưu khi gõ.
            </p>
            <textarea
              rows={7}
              autoFocus
              value={localNote}
              onChange={(e) => {
                setLocalNote(e.target.value);
                updatePersonalNote(topic.id, e.target.value);
              }}
              placeholder="Ghi mẹo nhớ nhanh, bẫy trắc nghiệm, liều thuốc hay quên..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-900 outline-none focus:border-amber-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => setPersonalNoteOpen(false)}
                className="rounded-xl bg-surgical-600 px-4 py-2 text-xs font-semibold text-white dark:bg-sky-600"
              >
                Xong
              </button>
            </div>
          </div>
        </div>
      )}

      {/* IMPORT BÀI SOẠN (.TXT) + SKILL AI MODAL */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Import Bài soạn chung từ file .txt
              </h3>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/60">
              <input
                ref={importFileRef}
                type="file"
                accept=".txt,.md"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => importFileRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg bg-surgical-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-surgical-700 dark:bg-sky-600"
              >
                <FileUp className="h-3.5 w-3.5" />
                Chọn file .txt
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile("form-mau-bai-soan.txt", STUDY_NOTE_TXT_TEMPLATE)
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                Tải form mẫu (.txt)
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile("nu-troi-soan-bai-skill.md", AI_SKILL_SOAN_BAI_MD)
                }
                title="Tải file Skill để nạp vào AI soạn bài đúng chuẩn import .txt"
                className="inline-flex items-center gap-1 rounded-lg border border-purple-400/50 bg-purple-500/15 px-2.5 py-1.5 text-xs font-semibold text-purple-700 hover:bg-purple-500/25 dark:text-purple-300"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Tải Skill AI (.md)
              </button>
            </div>

            <textarea
              rows={9}
              value={importTxt}
              onChange={(e) => {
                setImportTxt(e.target.value);
                setImportErr(null);
              }}
              placeholder={`# 1. Đại cương & Định nghĩa\n- ...\n\n# 2. Nguyên nhân & Bệnh sinh\n- ...`}
              className="w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />

            {importErr && (
              <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                {importErr}
              </p>
            )}

            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleApplyImport}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Nạp vào Bài soạn chung
              </button>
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
        <div className="glass-card p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          Đang tải Bài soạn...
        </div>
      }
    >
      <TopicDetailContent id={id} />
    </Suspense>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CalendarClock,
  FileCheck2,
  FileText,
  FolderOpen,
  MessageCircleQuestion,
  NotebookPen,
  Search,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatDateVN, TIMELINE_EVENT_META, topicHref } from "@/lib/utils";

export function CommandSearch() {
  const {
    state,
    activeMember,
    mySubjects,
    mySections,
    myTopics,
    visibleExamPapers,
    visibleTimelineEvents,
    visibleResources,
    trackStudyNotes,
    getProgress,
    commandOpen,
    setCommandOpen,
    setPreviewResource,
  } = useStore();
  const [query, setQuery] = useState("");
  const router = useRouter();

  useEffect(() => {
    if (!commandOpen) setQuery("");
  }, [commandOpen]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return {
        topics: myTopics.slice(0, 4),
        studyNotes: trackStudyNotes.slice(0, 3),
        examPapers: visibleExamPapers.slice(0, 3),
        timelineEvents: visibleTimelineEvents.slice(0, 3),
        resources: visibleResources.slice(0, 3),
        questions: state.clinicQuestions.slice(0, 2),
      };
    }

    const topics = myTopics
      .filter((t) => {
        const p = getProgress(activeMember.id, t.id);
        return (
          t.title.toLowerCase().includes(q) ||
          (t.lecturerTag || "").toLowerCase().includes(q) ||
          (t.studyTip || "").toLowerCase().includes(q) ||
          (p.personalNote || "").toLowerCase().includes(q)
        );
      })
      .slice(0, 6);

    const studyNotes = trackStudyNotes
      .filter((sn) => {
        const topic = myTopics.find((t) => t.id === sn.topicId);
        const topicMatch = topic?.title.toLowerCase().includes(q);
        const sectionMatch = sn.sections.some(
          (sec) =>
            sec.title.toLowerCase().includes(q) ||
            sec.contentHtml
              .replace(/<[^>]*>/g, " ")
              .toLowerCase()
              .includes(q)
        );
        return Boolean(topicMatch || sectionMatch);
      })
      .slice(0, 4);

    const examPapers = visibleExamPapers
      .filter(
        (ep) =>
          ep.title.toLowerCase().includes(q) ||
          (ep.notes || "").toLowerCase().includes(q)
      )
      .slice(0, 4);

    const timelineEvents = visibleTimelineEvents
      .filter(
        (ev) =>
          ev.title.toLowerCase().includes(q) ||
          (ev.note || "").toLowerCase().includes(q)
      )
      .slice(0, 4);

    const resources = visibleResources
      .filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.sourceLabel.toLowerCase().includes(q)
      )
      .slice(0, 4);

    const questions = state.clinicQuestions
      .filter(
        (c) =>
          c.question.toLowerCase().includes(q) ||
          c.targetLecturer.toLowerCase().includes(q) ||
          c.answer.toLowerCase().includes(q)
      )
      .slice(0, 4);

    return {
      topics,
      studyNotes,
      examPapers,
      timelineEvents,
      resources,
      questions,
    };
  }, [
    query,
    myTopics,
    trackStudyNotes,
    visibleExamPapers,
    visibleTimelineEvents,
    visibleResources,
    state.clinicQuestions,
    getProgress,
    activeMember.id,
  ]);

  if (!commandOpen) return null;

  const hasAny =
    results.topics.length > 0 ||
    results.studyNotes.length > 0 ||
    results.examPapers.length > 0 ||
    results.timelineEvents.length > 0 ||
    results.resources.length > 0 ||
    results.questions.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/55 px-4 pt-20 backdrop-blur-sm"
      onClick={() => setCommandOpen(false)}
    >
      <div
        className="glass-card w-full max-w-2xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm bài học, bài soạn Notion, đề thi, lịch trình, sách Drive..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => setCommandOpen(false)}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] space-y-4 overflow-y-auto p-3">
          {results.topics.length > 0 && (
            <div>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Bài học &amp; Ghi chú cá nhân
              </p>
              <div className="space-y-1">
                {results.topics.map((t) => {
                  const sec = mySections.find((s) => s.id === t.sectionId);
                  const sub = mySubjects.find(
                    (su) => su.id === sec?.subjectId
                  );
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setCommandOpen(false);
                        router.push(topicHref(t.id));
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <BookOpen className="h-4 w-4 shrink-0 text-surgical-600" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {t.title}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {sub?.name} · {sec?.name}
                            {t.lecturerTag ? ` · ${t.lecturerTag}` : ""}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {results.studyNotes.length > 0 && (
            <div>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Bài soạn chung (Notion)
              </p>
              <div className="space-y-1">
                {results.studyNotes.map((sn) => {
                  const topic = myTopics.find((t) => t.id === sn.topicId);
                  return (
                    <button
                      key={sn.id}
                      type="button"
                      onClick={() => {
                        setCommandOpen(false);
                        router.push(topicHref(sn.topicId, "note"));
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <NotebookPen className="h-4 w-4 shrink-0 text-emerald-600" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {topic?.title || sn.topicId}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {sn.sections.length} mục Toggle · Cập nhật{" "}
                            {formatDateVN(sn.updatedAt)}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {results.examPapers.length > 0 && (
            <div>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Đề thi &amp; Họp sửa đề
              </p>
              <div className="space-y-1">
                {results.examPapers.map((ep) => (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => {
                      setCommandOpen(false);
                      router.push("/exams");
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileCheck2 className="h-4 w-4 shrink-0 text-rose-500" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {ep.title}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {ep.reviewDate
                            ? `Sửa đề: ${formatDateVN(ep.reviewDate)}`
                            : "Chưa xếp lịch sửa"}
                        </p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.timelineEvents.length > 0 && (
            <div>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Lịch trình &amp; Sự kiện
              </p>
              <div className="space-y-1">
                {results.timelineEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      setCommandOpen(false);
                      router.push("/timeline");
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <CalendarClock className="h-4 w-4 shrink-0 text-sky-500" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {ev.title}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {TIMELINE_EVENT_META[ev.category].label} ·{" "}
                          {formatDateVN(ev.startDate)}
                        </p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.resources.length > 0 && (
            <div>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Thư viện Sách &amp; Đề cương
              </p>
              <div className="space-y-1">
                {results.resources.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setCommandOpen(false);
                      setPreviewResource(r);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FolderOpen className="h-4 w-4 shrink-0 text-indigo-500" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {r.title}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {r.sourceLabel}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.questions.length > 0 && (
            <div>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Sổ Hỏi Thầy/Cô
              </p>
              <div className="space-y-1">
                {results.questions.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setCommandOpen(false);
                      router.push("/clinic-qa");
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <MessageCircleQuestion className="h-4 w-4 shrink-0 text-amber-500" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {q.question}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {q.targetLecturer}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!hasAny && (
            <div className="py-10 text-center text-sm text-slate-500">
              <FileText className="mx-auto mb-2 h-6 w-6 text-slate-300" />
              Không tìm thấy kết quả phù hợp cho &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  Check,
  Lock,
  MapPin,
  MessageCircleQuestion,
  Pencil,
  Users,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import {
  addDaysISO,
  cn,
  daysBetween,
  formatDateVN,
  getTodayISO,
  isPersonalTimelineEvent,
  parseMeetingDetails,
  topicHref,
} from "@/lib/utils";
import { ClinicQAPanel } from "@/components/ClinicQAPanel";
import type { StudyNote } from "@/types";

function hasStudyNoteContent(note?: StudyNote | null): boolean {
  if (!note?.sections?.length) return false;
  return note.sections.some((sec) => {
    const html = (sec.contentHtml || "").trim();
    if (!html) return false;
    if (/<(img|table|svg|iframe|video|audio)\b/i.test(html)) return true;
    const plain = html
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .trim();
    return plain.length > 0;
  });
}

type DeadlineItem = {
  id: string;
  title: string;
  dueDate: string;
  daysRemaining: number;
  kind: "exam" | "note" | "event";
  badgeLabel: string;
  isPersonal: boolean;
  href: string;
  meetingTime?: string;
  meetingLocation?: string;
};

export default function DashboardPage() {
  const {
    state,
    activeMember,
    activeTrack,
    myTopics,
    visibleTimelineEvents,
    visibleExamPapers,
    visibleSessions,
    visibleClinicQuestions,
    quizBank,
    mobileMode,
    getStudyNote,
    getStudyNoteDeadline,
    getExamDeadline,
    updateSettings,
  } = useStore();

  const today = getTodayISO();
  const activeExamDate =
    activeTrack === "noi"
      ? state.settings.examDateNoi || state.settings.examDate
      : state.settings.examDate;
  const daysLeft = Math.max(0, daysBetween(today, activeExamDate));

  const [editingExamDate, setEditingExamDate] = useState(false);
  const [draftExamDate, setDraftExamDate] = useState(activeExamDate);

  const { personalDeadlines, groupMeetings } = useMemo(() => {
    const personal: DeadlineItem[] = [];
    const group: DeadlineItem[] = [];
    const seenTopicNoteIds = new Set<string>();
    const seenTopicExamIds = new Set<string>();
    const seenExamIds = new Set<string>();

    // Map topicId -> first ready exam paper & track which topics already have uploaded exam questions
    const topicExamPaperMap = new Map<string, string>();
    const topicsWithUploadedExam = new Set<string>();
    for (const p of visibleExamPapers) {
      if (p.examScope === "topic" && p.topicId) {
        if (!topicExamPaperMap.has(p.topicId)) {
          topicExamPaperMap.set(p.topicId, p.id);
        }
        if ((quizBank[p.id]?.questions?.length || 0) > 0) {
          topicsWithUploadedExam.add(p.topicId);
        }
      }
    }

    // 1. Personal study note deadlines + auto-synced exam deadlines (-3 ngày)
    // Khi đã up bài soạn hoặc đã nạp đề thi lên rồi thì tự động ẩn khỏi Tổng quan cá nhân
    for (const t of myTopics) {
      const note = getStudyNote(t.id, activeTrack);
      if (note?.assigneeId !== activeMember.id) continue;
      const noteDueDate = getStudyNoteDeadline(t.id);
      if (!noteDueDate) continue;

      seenTopicNoteIds.add(t.id);
      seenTopicExamIds.add(t.id);

      const noteDiff = daysBetween(today, noteDueDate);
      if (noteDiff >= 0 && !hasStudyNoteContent(note)) {
        personal.push({
          id: `personal_note_${t.id}`,
          title: t.title,
          dueDate: noteDueDate,
          daysRemaining: noteDiff,
          kind: "note",
          badgeLabel: "Bài soạn",
          isPersonal: true,
          href: topicHref(t.id),
        });
      }

      const examDueDate = addDaysISO(noteDueDate, -3);
      const examDiff = daysBetween(today, examDueDate);
      if (noteDiff >= 0 && !topicsWithUploadedExam.has(t.id)) {
        const linkedPaperId = topicExamPaperMap.get(t.id);
        personal.push({
          id: `personal_topic_exam_${t.id}`,
          title: t.title,
          dueDate: examDueDate,
          daysRemaining: examDiff,
          kind: "exam",
          badgeLabel: "Đề thi",
          isPersonal: true,
          href:
            linkedPaperId && quizBank[linkedPaperId]
              ? `/exams?open=${linkedPaperId}`
              : "/exams",
        });
      }
    }

    // 2. Standalone personal exam deadlines (full subject exam papers)
    for (const p of visibleExamPapers) {
      if (p.topicId && seenTopicExamIds.has(p.topicId)) continue;
      const dueDate = getExamDeadline(p.id);
      if (!dueDate) continue;
      seenExamIds.add(p.id);
      if ((quizBank[p.id]?.questions?.length || 0) > 0) continue;
      const diff = daysBetween(today, dueDate);
      if (diff < 0) continue;
      personal.push({
        id: `personal_exam_${p.id}`,
        title: p.title,
        dueDate,
        daysRemaining: diff,
        kind: "exam",
        badgeLabel: "Đề thi",
        isPersonal: true,
        href: "/exams",
      });
    }

    // 3. Timeline events: personal (study/exam) vs group (Buổi họp sửa đề)
    for (const ev of visibleTimelineEvents) {
      const targetDate = ev.endDate || ev.startDate;
      if (!targetDate) continue;
      const diff = daysBetween(today, targetDate);
      if (diff < 0) continue;

      if (ev.id.startsWith("te_dl_note_")) {
        const topicId = ev.note.startsWith("topic:")
          ? ev.note.replace("topic:", "").trim()
          : "";
        if (
          topicId &&
          (seenTopicNoteIds.has(topicId) ||
            hasStudyNoteContent(getStudyNote(topicId, activeTrack)))
        ) {
          continue;
        }
        personal.push({
          id: ev.id,
          title: ev.title,
          dueDate: targetDate,
          daysRemaining: diff,
          kind: "note",
          badgeLabel: "Bài soạn",
          isPersonal: true,
          href: topicId ? topicHref(topicId) : "/syllabus",
        });
        continue;
      }

      if (ev.id.startsWith("te_auto_exam_dl_")) {
        const topicId = ev.note.startsWith("topic:")
          ? ev.note.replace("topic:", "").trim()
          : "";
        if (
          topicId &&
          (seenTopicExamIds.has(topicId) || topicsWithUploadedExam.has(topicId))
        ) {
          continue;
        }
        personal.push({
          id: ev.id,
          title: ev.title,
          dueDate: targetDate,
          daysRemaining: diff,
          kind: "exam",
          badgeLabel: "Đề thi",
          isPersonal: true,
          href: "/exams",
        });
        continue;
      }

      if (ev.id.startsWith("te_dl_exam_")) {
        const paperId = ev.note.startsWith("exam:")
          ? ev.note.replace("exam:", "").trim()
          : "";
        if (
          paperId &&
          (seenExamIds.has(paperId) ||
            (quizBank[paperId]?.questions?.length || 0) > 0)
        ) {
          continue;
        }
        personal.push({
          id: ev.id,
          title: ev.title,
          dueDate: targetDate,
          daysRemaining: diff,
          kind: "exam",
          badgeLabel: "Đề thi",
          isPersonal: true,
          href: paperId && quizBank[paperId] ? `/exams?open=${paperId}` : "/exams",
        });
        continue;
      }

      const isPersonal = isPersonalTimelineEvent(ev);
      if (isPersonal && (ev.category === "study" || ev.category === "exam")) {
        personal.push({
          id: ev.id,
          title: ev.title,
          dueDate: targetDate,
          daysRemaining: diff,
          kind: ev.category === "exam" ? "exam" : "note",
          badgeLabel: ev.category === "exam" ? "Đề thi" : "Bài soạn",
          isPersonal: true,
          href: "/timeline",
        });
      } else if (!isPersonal && ev.category === "meeting") {
        const meta = parseMeetingDetails(ev.note);
        group.push({
          id: ev.id,
          title: ev.title,
          dueDate: targetDate,
          daysRemaining: diff,
          kind: "event",
          badgeLabel: "Họp sửa đề",
          isPersonal: false,
          href: "/timeline",
          meetingTime: meta.time || undefined,
          meetingLocation: meta.location || undefined,
        });
      }
    }

    // 4. Group sessions -> Họp sửa đề
    for (const ses of visibleSessions) {
      const targetDate = ses.scheduledAt.slice(0, 10);
      if (!targetDate) continue;
      const diff = daysBetween(today, targetDate);
      if (diff < 0) continue;
      group.push({
        id: `ses_${ses.id}`,
        title: ses.title,
        dueDate: targetDate,
        daysRemaining: diff,
        kind: "event",
        badgeLabel: "Họp sửa đề",
        isPersonal: false,
        href: "/timeline",
      });
    }

    personal.sort((a, b) => b.dueDate.localeCompare(a.dueDate));
    group.sort((a, b) => b.dueDate.localeCompare(a.dueDate));
    return {
      personalDeadlines: personal.slice(0, 16),
      groupMeetings: group.slice(0, 10),
    };
  }, [
    myTopics,
    activeTrack,
    activeMember.id,
    visibleExamPapers,
    visibleTimelineEvents,
    visibleSessions,
    quizBank,
    today,
    getStudyNote,
    getStudyNoteDeadline,
    getExamDeadline,
  ]);

  const pendingClinicCount = useMemo(
    () => visibleClinicQuestions.filter((q) => q.status === "pending").length,
    [visibleClinicQuestions]
  );

  const handleSaveExamDate = () => {
    if (!draftExamDate) return;
    if (activeTrack === "noi") {
      updateSettings({ ...state.settings, examDateNoi: draftExamDate });
    } else {
      updateSettings({ ...state.settings, examDate: draftExamDate });
    }
    setEditingExamDate(false);
  };

  return (
    <div className="space-y-5">
      {/* Compact Top Countdown Bar */}
      <section className="glass-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
            Chào {activeMember.shortName}
          </h1>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-surgical-600 px-3 py-1 text-xs font-bold text-white shadow-xs">
            <CalendarDays className="h-3.5 w-3.5" />
            Còn {daysLeft} ngày tới ngày thi
          </span>

          {editingExamDate ? (
            <div className="inline-flex items-center gap-1">
              <input
                type="date"
                value={draftExamDate}
                onChange={(e) => setDraftExamDate(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="button"
                onClick={handleSaveExamDate}
                className="rounded-md bg-emerald-600 p-1 text-white hover:bg-emerald-700"
                title="Lưu ngày thi"
              >
                <Check className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setEditingExamDate(false)}
                className="rounded-md bg-slate-200 p-1 text-slate-600 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-200"
                title="Hủy"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraftExamDate(activeExamDate);
                setEditingExamDate(true);
              }}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              title="Đổi ngày thi"
            >
              <span>({formatDateVN(activeExamDate)})</span>
              <Pencil className="h-3 w-3" />
            </button>
          )}
        </div>

        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Hôm nay: {formatDateVN(today)}
        </span>
      </section>

      {/* Block 1: Personal Deadlines (Bài soạn & Đề thi soạn của cá nhân) */}
      <section className="glass-card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white sm:text-base">
            <CalendarClock className="h-4 w-4 text-rose-500" />
            Deadline cá nhân ({activeMember.shortName})
            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {personalDeadlines.length}
            </span>
          </h2>
          <Link
            href="/syllabus"
            className="inline-flex items-center gap-1 text-xs font-semibold text-surgical-700 hover:underline dark:text-surgical-300"
          >
            Tài liệu
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {personalDeadlines.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-400 dark:border-slate-800">
            Bạn chưa có deadline Bài soạn hay Đề thi soạn nào sắp tới.
          </p>
        ) : (
          <div
            className={cn(
              "grid grid-cols-1 gap-2",
              !mobileMode && "sm:grid-cols-2"
            )}
          >
            {personalDeadlines.map((item) => {
              const isOverdue = item.daysRemaining < 0;
              const isToday = item.daysRemaining === 0;
              const isUrgent = item.daysRemaining > 0 && item.daysRemaining <= 3;

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition hover:shadow-xs",
                    isOverdue
                      ? "border-rose-200 bg-rose-50/60 hover:border-rose-300 dark:border-rose-900/60 dark:bg-rose-950/25"
                      : isToday || isUrgent
                        ? "border-amber-200 bg-amber-50/50 hover:border-amber-300 dark:border-amber-900/60 dark:bg-amber-950/25"
                        : "border-slate-200/80 bg-slate-50/50 hover:border-surgical-300 dark:border-slate-800 dark:bg-slate-900/50"
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[10px] font-bold uppercase",
                          item.kind === "exam"
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-200"
                            : "bg-teal-100 text-teal-700 dark:bg-teal-900/60 dark:text-teal-200"
                        )}
                      >
                        {item.badgeLabel}
                      </span>
                      <span
                        className="inline-flex items-center gap-0.5 rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        title="Deadline cá nhân — chỉ hiện trên tài khoản của bạn"
                      >
                        <Lock className="h-2.5 w-2.5" />
                        Cá nhân
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {formatDateVN(item.dueDate)}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </p>
                  </div>

                  <span
                    className={cn(
                      "shrink-0 rounded-lg px-2.5 py-1 font-mono text-[11px] font-bold",
                      isOverdue
                        ? "bg-amber-500 text-white"
                        : isToday
                          ? "bg-amber-500 text-white"
                          : isUrgent
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200"
                            : "bg-white text-slate-700 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    )}
                  >
                    {isOverdue
                      ? "Hôm nay sửa đề"
                      : isToday
                        ? "Hôm nay"
                        : `Còn ${item.daysRemaining} ngày`}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Block 1B: Group Meetings (Buổi họp sửa đề — đồng bộ từ deadline bài soạn) */}
      <section className="glass-card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white sm:text-base">
            <Users className="h-4 w-4 text-sky-500" />
            Buổi họp sửa đề (cả nhóm)
            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {groupMeetings.length}
            </span>
          </h2>
          <Link
            href="/timeline"
            className="inline-flex items-center gap-1 text-xs font-semibold text-surgical-700 hover:underline dark:text-surgical-300"
          >
            Xem Lộ trình
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {groupMeetings.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 py-4 text-center text-xs text-slate-400 dark:border-slate-800">
            Chưa có buổi họp sửa đề nào. Hãy đặt deadline bài soạn trong mục Tài liệu để tự động đồng bộ.
          </p>
        ) : (
          <div
            className={cn(
              "grid grid-cols-1 gap-2",
              !mobileMode && "sm:grid-cols-2"
            )}
          >
            {groupMeetings.map((item) => {
              const isOverdue = item.daysRemaining < 0;
              const isToday = item.daysRemaining === 0;
              const isUrgent = item.daysRemaining > 0 && item.daysRemaining <= 3;

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition hover:shadow-xs",
                    isOverdue
                      ? "border-rose-200 bg-rose-50/60 hover:border-rose-300 dark:border-rose-900/60 dark:bg-rose-950/25"
                      : isToday || isUrgent
                        ? "border-sky-200 bg-sky-50/50 hover:border-sky-300 dark:border-sky-900/60 dark:bg-sky-950/25"
                        : "border-slate-200/80 bg-slate-50/50 hover:border-surgical-300 dark:border-slate-800 dark:bg-slate-900/50"
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky-700 dark:bg-sky-900/60 dark:text-sky-200">
                        Họp sửa đề
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {formatDateVN(item.dueDate)}
                        {item.meetingTime ? ` · ${item.meetingTime}` : ""}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </p>
                    {item.meetingLocation && (
                      <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] font-medium text-sky-700 dark:text-sky-300">
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span className="truncate">{item.meetingLocation}</span>
                      </p>
                    )}
                  </div>

                  <span
                    className={cn(
                      "shrink-0 rounded-lg px-2.5 py-1 font-mono text-[11px] font-bold",
                      isOverdue
                        ? "bg-slate-500 text-white"
                        : isToday
                          ? "bg-sky-600 text-white"
                          : isUrgent
                            ? "bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200"
                            : "bg-white text-slate-700 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    )}
                  >
                    {isToday
                      ? "Hôm nay"
                      : `Còn ${Math.max(0, item.daysRemaining)} ngày`}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Block 2: Clinical Q&A (Right on the First Page) */}
      <section className="glass-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white sm:text-base">
            <MessageCircleQuestion className="h-4 w-4 text-amber-500" />
            Câu hỏi thầy/cô khi đi lâm sàng
            {pendingClinicCount > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                {pendingClinicCount} chờ hỏi
              </span>
            )}
          </h2>
          <Link
            href="/guide?tab=clinic_qa"
            className="inline-flex items-center gap-1 text-xs font-semibold text-surgical-700 hover:underline dark:text-surgical-300"
          >
            Mở toàn màn hình
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <ClinicQAPanel hideHeader defaultFilter="pending" collapsibleAdd />
      </section>
    </div>
  );
}

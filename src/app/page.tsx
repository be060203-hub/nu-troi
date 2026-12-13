"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  Check,
  Lock,
  MessageCircleQuestion,
  Pencil,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import {
  cn,
  daysBetween,
  formatDateVN,
  getTodayISO,
  isPersonalTimelineEvent,
  topicHref,
} from "@/lib/utils";
import { ClinicQAPanel } from "@/components/ClinicQAPanel";

type DeadlineItem = {
  id: string;
  title: string;
  dueDate: string;
  daysRemaining: number;
  kind: "exam" | "note" | "event";
  badgeLabel: string;
  isPersonal: boolean;
  href: string;
};

export default function DashboardPage() {
  const {
    state,
    activeMember,
    activeTrack,
    visibleTimelineEvents,
    visibleClinicQuestions,
    quizBank,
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

  const upcomingDeadlines = useMemo<DeadlineItem[]>(() => {
    const items: DeadlineItem[] = [];

    for (const ev of visibleTimelineEvents) {
      const targetDate = ev.endDate || ev.startDate;
      if (!targetDate) continue;
      const diff = daysBetween(today, targetDate);
      // Show overdue up to 7 days ago and upcoming deadlines
      if (diff < -7) continue;

      let kind: DeadlineItem["kind"] = "event";
      let badgeLabel =
        ev.category === "exam"
          ? "Lịch thi"
          : ev.category === "study"
            ? "Bài soạn"
            : ev.category === "meeting"
              ? "Họp nhóm"
              : ev.category === "school"
                ? "Lịch trường"
                : "Cột mốc";
      let href = "/timeline";

      if (ev.id.startsWith("te_dl_exam_")) {
        const paperId = ev.note.startsWith("exam:")
          ? ev.note.replace("exam:", "").trim()
          : ev.id.replace("te_dl_exam_", "");
        kind = "exam";
        badgeLabel = "Đề thi";
        href = quizBank[paperId] ? `/exams?open=${paperId}` : "/exams";
      } else if (ev.id.startsWith("te_dl_note_") && ev.note.startsWith("topic:")) {
        const topicId = ev.note.replace("topic:", "").trim();
        kind = "note";
        badgeLabel = "Bài soạn";
        href = topicHref(topicId);
      }

      items.push({
        id: ev.id,
        title: ev.title,
        dueDate: targetDate,
        daysRemaining: diff,
        kind,
        badgeLabel,
        isPersonal: isPersonalTimelineEvent(ev),
        href,
      });
    }

    items.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    return items.slice(0, 12);
  }, [visibleTimelineEvents, quizBank, today]);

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

      {/* Block 1: Upcoming Deadlines */}
      <section className="glass-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white sm:text-base">
            <CalendarClock className="h-4 w-4 text-rose-500" />
            Deadline sắp tới hạn
            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {upcomingDeadlines.length}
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

        {upcomingDeadlines.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-400 dark:border-slate-800">
            Chưa có deadline nào sắp tới. Bạn có thể đặt deadline trực tiếp ở mục Đề thi, Bài soạn hoặc Lộ trình.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {upcomingDeadlines.map((item) => {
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
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[10px] font-bold uppercase",
                          item.kind === "exam"
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-200"
                            : item.kind === "note"
                              ? "bg-teal-100 text-teal-700 dark:bg-teal-900/60 dark:text-teal-200"
                              : "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-200"
                        )}
                      >
                        {item.badgeLabel}
                      </span>
                      {item.isPersonal && (
                        <span
                          className="inline-flex items-center gap-0.5 rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          title="Deadline cá nhân — chỉ hiện trên tài khoản của bạn"
                        >
                          <Lock className="h-2.5 w-2.5" />
                          Cá nhân
                        </span>
                      )}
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
                        ? "bg-rose-600 text-white"
                        : isToday
                          ? "bg-amber-500 text-white"
                          : isUrgent
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200"
                            : "bg-white text-slate-700 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    )}
                  >
                    {isOverdue
                      ? `Quá hạn ${Math.abs(item.daysRemaining)} ngày`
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

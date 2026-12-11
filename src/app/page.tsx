"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpenCheck,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  FileCheck2,
  NotebookPen,
  Pencil,
  RefreshCw,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import {
  cn,
  daysBetween,
  EXAM_PAPER_STATUS_META,
  formatDateTimeVN,
  formatDateVN,
  getTodayISO,
  isProgressCompleted,
  SUBJECT_COLOR_HEX,
  TIMELINE_EVENT_META,
  topicHref,
} from "@/lib/utils";
import { ProgressPill } from "@/components/StatusBadge";

export default function DashboardPage() {
  const {
    state,
    activeMember,
    activeTrack,
    mySubjects,
    mySections,
    myTopics,
    visibleExamPapers,
    visibleTimelineEvents,
    visibleSessions,
    visiblePhases,
    trackStudyNotes,
    getProgress,
    markTopicReviewed,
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

  const currentPhase = useMemo(() => {
    return (
      visiblePhases.find((p) => p.startDate <= today && today <= p.endDate) ||
      visiblePhases[0]
    );
  }, [visiblePhases, today]);

  // Upcoming timelineEvents + examPapers with reviewDate + sessions sorted by date
  const upcomingItems = useMemo(() => {
    type UpcomingItem = {
      id: string;
      date: string;
      title: string;
      badgeLabel: string;
      badgeClass: string;
      href: string;
      sublabel?: string;
    };

    const items: UpcomingItem[] = [];

    for (const ev of visibleTimelineEvents) {
      if (ev.endDate >= today) {
        const meta = TIMELINE_EVENT_META[ev.category];
        items.push({
          id: `ev-${ev.id}`,
          date: ev.startDate,
          title: ev.title,
          badgeLabel: meta.label,
          badgeClass: meta.badgeClass,
          href: "/timeline",
          sublabel:
            ev.endDate !== ev.startDate
              ? `${formatDateVN(ev.startDate)} – ${formatDateVN(ev.endDate)}`
              : formatDateVN(ev.startDate),
        });
      }
    }

    for (const paper of visibleExamPapers) {
      if (paper.reviewDate && paper.reviewDate >= today) {
        const meta = EXAM_PAPER_STATUS_META[paper.status];
        items.push({
          id: `paper-${paper.id}`,
          date: paper.reviewDate,
          title: `Sửa đề: ${paper.title}`,
          badgeLabel: meta.label,
          badgeClass: meta.badgeClass,
          href: "/exams",
          sublabel: `${formatDateVN(paper.reviewDate)}${
            paper.reviewTime ? ` · ${paper.reviewTime}` : ""
          }`,
        });
      }
    }

    for (const ses of visibleSessions) {
      const sesDate = ses.scheduledAt.slice(0, 10);
      if (sesDate >= today) {
        items.push({
          id: `ses-${ses.id}`,
          date: sesDate,
          title: ses.title,
          badgeLabel: "Họp nhóm",
          badgeClass:
            "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
          href: "/timeline",
          sublabel: formatDateTimeVN(ses.scheduledAt),
        });
      }
    }

    return items.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  }, [visibleTimelineEvents, visibleExamPapers, visibleSessions, today]);

  // Spaced repetition due or overdue + currently in_progress for activeMember
  const srDueTopics = useMemo(() => {
    return myTopics
      .map((topic) => ({
        topic,
        prog: getProgress(activeMember.id, topic.id),
      }))
      .filter(({ prog }) => prog.nextReviewAt && prog.nextReviewAt <= today)
      .sort((a, b) =>
        (a.prog.nextReviewAt || "").localeCompare(b.prog.nextReviewAt || "")
      );
  }, [myTopics, getProgress, activeMember.id, today]);

  const inProgressTopics = useMemo(() => {
    const dueIds = new Set(srDueTopics.map((x) => x.topic.id));
    return myTopics
      .map((topic) => ({
        topic,
        prog: getProgress(activeMember.id, topic.id),
      }))
      .filter(
        ({ topic, prog }) =>
          !dueIds.has(topic.id) &&
          (prog.status === "in_progress" || prog.status === "needs_review")
      )
      .slice(0, 4);
  }, [myTopics, getProgress, activeMember.id, srDueTopics]);

  // Subject progress for activeMember
  const subjectStats = useMemo(() => {
    return mySubjects.map((sub) => {
      const subSections = mySections
        .filter((s) => s.subjectId === sub.id)
        .map((s) => s.id);
      const subTopics = myTopics.filter((t) =>
        subSections.includes(t.sectionId)
      );
      const total = subTopics.length || 1;
      const done = subTopics.filter((t) =>
        isProgressCompleted(getProgress(activeMember.id, t.id).status)
      ).length;
      return {
        subject: sub,
        total: subTopics.length,
        done,
        percent: subTopics.length === 0 ? 0 : Math.round((done / total) * 100),
      };
    });
  }, [mySubjects, mySections, myTopics, getProgress, activeMember.id]);

  const totalDone = useMemo(() => {
    return myTopics.filter((t) =>
      isProgressCompleted(getProgress(activeMember.id, t.id).status)
    ).length;
  }, [myTopics, getProgress, activeMember.id]);

  const recentStudyNotes = useMemo(() => {
    return [...trackStudyNotes]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 5)
      .map((sn) => ({
        note: sn,
        topic: myTopics.find((t) => t.id === sn.topicId),
        editor: state.members.find((m) => m.id === sn.updatedBy),
        assignee: state.members.find((m) => m.id === sn.assigneeId),
      }))
      .filter((x) => x.topic);
  }, [trackStudyNotes, myTopics, state.members]);

  const saveExamDate = () => {
    if (draftExamDate) {
      updateSettings(
        activeTrack === "noi"
          ? { ...state.settings, examDateNoi: draftExamDate }
          : { ...state.settings, examDate: draftExamDate }
      );
    }
    setEditingExamDate(false);
  };

  const trackTitle = activeTrack === "noi" ? "KHỐI NỘI" : "KHỐI NGOẠI";

  return (
    <div className="space-y-5">
      {/* Hero Glass Card: Sắp diễn ra & Đếm ngược kỳ thi */}
      <section className="glass-card p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-crimson-600/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-crimson-600 dark:bg-crimson-500/20 dark:text-crimson-500">
                <span className="h-2 w-2 animate-pulse rounded-full bg-crimson-600" />
                ĐẾM NGƯỢC BSNT · {trackTitle}
              </span>
              {currentPhase && (
                <span className="rounded-full bg-surgical-50 px-2.5 py-0.5 text-[11px] font-semibold text-surgical-700 dark:bg-surgical-900/50 dark:text-surgical-200">
                  {currentPhase.name}
                </span>
              )}
            </div>

            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
              Sắp diễn ra &amp; Đếm ngược kỳ thi — {activeMember.shortName}
            </h2>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              {editingExamDate ? (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800">
                  <input
                    type="date"
                    value={draftExamDate}
                    onChange={(e) => setDraftExamDate(e.target.value)}
                    className="bg-transparent text-xs font-medium text-slate-900 focus:outline-none dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={saveExamDate}
                    className="rounded p-0.5 text-emerald-600 hover:bg-emerald-50"
                    title="Lưu ngày thi"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftExamDate(activeExamDate);
                      setEditingExamDate(false);
                    }}
                    className="rounded p-0.5 text-rose-600 hover:bg-rose-50"
                    title="Hủy"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDraftExamDate(activeExamDate);
                    setEditingExamDate(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 transition hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Bấm để sửa ngày thi dự kiến"
                >
                  <CalendarDays className="h-3.5 w-3.5 text-surgical-600" />
                  <span>Mốc thi: {formatDateVN(activeExamDate)}</span>
                  <Pencil className="h-3 w-3 opacity-70" />
                </button>
              )}
            </div>
          </div>

          {/* 4 Barlow Condensed Tabular KPI Boxes */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:shrink-0">
            <div className="rounded-2xl border border-crimson-600/20 bg-crimson-600/5 px-4 py-2.5 text-center dark:bg-crimson-600/10">
              <p className="font-cond text-3xl font-extrabold tabular-nums text-crimson-600 dark:text-crimson-500">
                {daysLeft}
              </p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                NGÀY TỚI THI
              </p>
            </div>
            <div className="rounded-2xl border border-surgical-600/20 bg-surgical-50/70 px-4 py-2.5 text-center dark:bg-surgical-900/30">
              <p className="font-cond text-3xl font-extrabold tabular-nums text-surgical-700 dark:text-surgical-300">
                {totalDone}/{myTopics.length}
              </p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                ĐÃ XONG
              </p>
            </div>
            <div className="rounded-2xl border border-amber-500/25 bg-amber-50/70 px-4 py-2.5 text-center dark:bg-amber-950/30">
              <p className="font-cond text-3xl font-extrabold tabular-nums text-amber-600 dark:text-amber-400">
                {srDueTopics.length}
              </p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                ĐẾN HẠN SR
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white/70 px-4 py-2.5 text-center dark:border-slate-700 dark:bg-slate-800/50">
              <p className="font-cond text-3xl font-extrabold tabular-nums text-slate-800 dark:text-slate-100">
                {visibleExamPapers.length}
              </p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                ĐỀ THI
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2-Column Focus Grid */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Left: Upcoming Schedule & Exam Review Meetings */}
        <div className="glass-card flex flex-col p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-surgical-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Lịch sắp tới &amp; Họp sửa đề
              </h3>
            </div>
            <span className="rounded-full bg-surgical-50 px-2 py-0.5 font-mono text-xs font-semibold text-surgical-700 dark:bg-surgical-900/50 dark:text-surgical-300">
              {upcomingItems.length}
            </span>
          </div>

          <div className="mt-3 flex-1 space-y-2">
            {upcomingItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-700">
                Chưa có lịch thi, lịch trường hay lịch sửa đề sắp tới.
              </div>
            ) : (
              upcomingItems.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/70 px-3 py-2 transition hover:border-surgical-400 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {item.sublabel}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold",
                      item.badgeClass
                    )}
                  >
                    {item.badgeLabel}
                  </span>
                </Link>
              ))
            )}
          </div>

          <div className="mt-3 flex items-center gap-4 text-xs font-semibold text-surgical-700 dark:text-surgical-300">
            <Link
              href="/exams"
              className="inline-flex items-center gap-1 hover:underline"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              Đề thi &amp; Sửa đề <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/timeline"
              className="inline-flex items-center gap-1 hover:underline"
            >
              Mở Timeline <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Right: My SR Due Today & Currently Studying */}
        <div className="glass-card flex flex-col p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-surgical-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Cần ôn hôm nay (SR) &amp; Đang học
              </h3>
            </div>
            <span className="rounded-full bg-crimson-600/10 px-2 py-0.5 font-mono text-xs font-semibold text-crimson-600 dark:bg-crimson-500/20 dark:text-crimson-400">
              {srDueTopics.length} đến hạn
            </span>
          </div>

          <div className="mt-3 flex-1 space-y-2">
            {srDueTopics.length === 0 && inProgressTopics.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-700">
                Tuyệt vời! Bạn không còn bài nào đến hạn ôn hoặc đang dở dang
                hôm nay.
              </div>
            ) : (
              <>
                {srDueTopics.slice(0, 4).map(({ topic, prog }) => {
                  const overdue = prog.nextReviewAt && prog.nextReviewAt < today;
                  return (
                    <div
                      key={topic.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60"
                    >
                      <div className="min-w-0">
                        <Link
                          href={topicHref(topic.id)}
                          className="block truncate text-xs font-semibold text-slate-900 hover:text-surgical-700 dark:text-slate-100"
                        >
                          {topic.title}
                        </Link>
                        <p
                          className={cn(
                            "mt-0.5 text-[11px]",
                            overdue
                              ? "font-medium text-crimson-600"
                              : "text-slate-500"
                          )}
                        >
                          {overdue
                            ? `Quá hạn (${formatDateVN(prog.nextReviewAt)})`
                            : "Đến hạn hôm nay"}
                          {" · "}Lượt #{prog.reviewCount}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => markTopicReviewed(topic.id)}
                        className="shrink-0 rounded-lg bg-surgical-50 px-2.5 py-1 text-[11px] font-semibold text-surgical-700 transition hover:bg-surgical-100 dark:bg-surgical-900/50 dark:text-surgical-300"
                      >
                        Đã ôn
                      </button>
                    </div>
                  );
                })}

                {inProgressTopics.map(({ topic, prog }) => (
                  <Link
                    key={topic.id}
                    href={topicHref(topic.id)}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/60 bg-slate-50/70 px-3 py-2 transition hover:border-surgical-400 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {topic.title}
                    </p>
                    <ProgressPill status={prog.status} compact />
                  </Link>
                ))}
              </>
            )}
          </div>

          <Link
            href="/syllabus"
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-surgical-700 hover:underline dark:text-surgical-300"
          >
            Mở Đề cương học tiếp <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      {/* Personal Progress across Track Subjects + Recent Shared Study Notes */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 4 Subjects with SUBJECT_COLOR_HEX dots */}
        <div className="glass-card p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-surgical-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Tiến độ {mySubjects.length} môn thi ({activeMember.shortName})
              </h3>
            </div>
            <Link
              href="/syllabus"
              className="text-xs font-semibold text-surgical-700 hover:underline dark:text-surgical-300"
            >
              Xem đề cương →
            </Link>
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {subjectStats.map(({ subject, total, done, percent }) => {
              const dotHex = SUBJECT_COLOR_HEX[subject.id] || "#2350C6";
              return (
                <Link
                  key={subject.id}
                  href={`/syllabus?subject=${subject.id}`}
                  className="rounded-xl border border-slate-200/80 bg-white/75 p-3.5 transition hover:border-surgical-400 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: dotHex }}
                    />
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                      {subject.name}
                    </p>
                  </div>
                  <div className="mt-2 flex items-center justify-between font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <span>
                      {done}/{total} bài
                    </span>
                    <span>{percent}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${percent}%`,
                        backgroundColor: dotHex,
                      }}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Compact "Bài soạn mới cập nhật trong khối" */}
        <div className="glass-card flex flex-col p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <NotebookPen className="h-4 w-4 text-surgical-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Bài soạn mới cập nhật trong khối
              </h3>
            </div>
            <span className="rounded-full bg-surgical-50 px-2 py-0.5 font-mono text-xs font-semibold text-surgical-700 dark:bg-surgical-900/50 dark:text-surgical-300">
              {trackStudyNotes.length}
            </span>
          </div>

          <div className="mt-3 flex-1 space-y-2">
            {recentStudyNotes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-700">
                Chưa có bài soạn Notion nào trong {trackTitle}. Mở một bài
                trong Đề cương để bắt đầu soạn chung!
              </div>
            ) : (
              recentStudyNotes.map(({ note, topic, editor, assignee }) => (
                <Link
                  key={note.id}
                  href={topicHref(note.topicId, "note")}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/75 px-3 py-2 transition hover:border-surgical-400 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {topic?.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {note.sections.length} mục Toggle ·{" "}
                      {editor
                        ? `Sửa bởi ${editor.shortName}`
                        : assignee
                        ? `Phụ trách: ${assignee.shortName}`
                        : "Bài soạn chung"}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-slate-400">
                    {formatDateVN(note.updatedAt)}
                  </span>
                </Link>
              ))
            )}
          </div>

          <Link
            href="/guide"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 hover:underline dark:text-amber-300"
          >
            <BookOpenCheck className="h-3.5 w-3.5" />
            Mở Cẩm nang ôn thi BSNT <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
}

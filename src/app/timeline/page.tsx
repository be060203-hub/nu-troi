"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import type {
  ExamPaper,
  GroupSession,
  StudyPhase,
  TimelineEvent,
  TimelineEventCategory,
  TimelineTimeSlot,
  WeeklySprint,
} from "@/types";
import {
  addDaysISO,
  cn,
  formatDateTimeVN,
  formatDateVN,
  getTodayISO,
  TIME_SLOT_META,
  TIMELINE_EVENT_META,
  topicHref,
} from "@/lib/utils";
import { PriorityBadge, ProgressPill } from "@/components/StatusBadge";
import { TimelineChart } from "@/components/TimelineChart";

const TIME_SLOTS: TimelineTimeSlot[] = ["morning", "afternoon", "all_day"];

export default function TimelinePage() {
  const {
    activeMember,
    mySubjects,
    myTopics,
    visiblePhases,
    visibleSprints,
    visibleSessions,
    getProgress,
    assignTopicToSprint,
    markTopicReviewed,
    addPhase,
    updatePhase,
    deletePhase,
    addSprint,
    updateSprint,
    deleteSprint,
    upsertSession,
    deleteSession,
    addTimelineEvent,
    updateTimelineEvent,
    deleteTimelineEvent,
    updateExamPaper,
  } = useStore();

  const today = getTodayISO();
  const [selectedSprintId, setSelectedSprintId] = useState<string>(
    visibleSprints[0]?.id || ""
  );
  const [secondaryOpen, setSecondaryOpen] = useState(false);

  // Assign topics modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);

  // Event modal (add/edit with timeSlot pills)
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<TimelineEvent | null>(null);
  const [evTitle, setEvTitle] = useState("");
  const [evCategory, setEvCategory] = useState<TimelineEventCategory>("school");
  const [evTimeSlot, setEvTimeSlot] = useState<TimelineTimeSlot>("morning");
  const [evStartDate, setEvStartDate] = useState(today);
  const [evEndDate, setEvEndDate] = useState(today);
  const [evNote, setEvNote] = useState("");
  const [evSubjectId, setEvSubjectId] = useState<string>("none");

  // Phase modal (add/edit)
  const [phaseModalOpen, setPhaseModalOpen] = useState(false);
  const [editingPhase, setEditingPhase] = useState<StudyPhase | null>(null);
  const [phName, setPhName] = useState("");
  const [phStart, setPhStart] = useState(today);
  const [phEnd, setPhEnd] = useState(addDaysISO(today, 30));
  const [phDesc, setPhDesc] = useState("");

  // Sprint modal (add/edit)
  const [sprintModalOpen, setSprintModalOpen] = useState(false);
  const [editingSprint, setEditingSprint] = useState<WeeklySprint | null>(null);
  const [spPhaseId, setSpPhaseId] = useState(visiblePhases[0]?.id || "ph_1");
  const [spTitle, setSpTitle] = useState("");
  const [spStart, setSpStart] = useState(today);
  const [spEnd, setSpEnd] = useState(addDaysISO(today, 6));
  const [spGoal, setSpGoal] = useState("");

  // Session modal (edit)
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [editingSessionId, setEditingSessionId] = useState<string | undefined>(
    undefined
  );
  const [sesTitle, setSesTitle] = useState("");
  const [sesDateTime, setSesDateTime] = useState(`${today}T20:00`);
  const [sesAgenda, setSesAgenda] = useState("");
  const [sesNotes, setSesNotes] = useState("");

  // Quick ExamPaper review modal
  const [editingExamPaper, setEditingExamPaper] = useState<ExamPaper | null>(
    null
  );
  const [epReviewDate, setEpReviewDate] = useState("");
  const [epReviewTime, setEpReviewTime] = useState("");

  const activePhase = useMemo(
    () =>
      visiblePhases.find((p) => p.startDate <= today && today <= p.endDate) ||
      visiblePhases[0],
    [visiblePhases, today]
  );

  const selectedSprint = useMemo(
    () =>
      visibleSprints.find((s) => s.id === selectedSprintId) ||
      visibleSprints[0],
    [visibleSprints, selectedSprintId]
  );

  const sprintTopics = useMemo(() => {
    if (!selectedSprint) return [];
    return myTopics.filter((t) => t.sprintId === selectedSprint.id);
  }, [myTopics, selectedSprint]);

  const sprintSession = useMemo(() => {
    if (!selectedSprint) return null;
    return (
      visibleSessions.find((ses) => ses.sprintId === selectedSprint.id) || null
    );
  }, [visibleSessions, selectedSprint]);

  // Personal Spaced Repetition queue
  const srQueue = useMemo(() => {
    const overdue: Array<{ id: string; title: string; next: string; count: number }> = [];
    const dueToday: Array<{ id: string; title: string; next: string; count: number }> = [];
    const upcoming: Array<{ id: string; title: string; next: string; count: number }> = [];

    for (const t of myTopics) {
      const p = getProgress(activeMember.id, t.id);
      if (!p.nextReviewAt) continue;
      const item = {
        id: t.id,
        title: t.title,
        next: p.nextReviewAt,
        count: p.reviewCount,
      };
      if (p.nextReviewAt < today) overdue.push(item);
      else if (p.nextReviewAt === today) dueToday.push(item);
      else upcoming.push(item);
    }
    upcoming.sort((a, b) => a.next.localeCompare(b.next));
    return { overdue, dueToday, upcoming: upcoming.slice(0, 6) };
  }, [myTopics, getProgress, activeMember.id, today]);

  // Open helpers
  const openAddForDate = (dateISO: string, timeSlot: TimelineTimeSlot) => {
    setEditingEvent(null);
    setEvTitle("");
    setEvCategory("school");
    setEvTimeSlot(timeSlot);
    setEvStartDate(dateISO);
    setEvEndDate(dateISO);
    setEvNote("");
    setEvSubjectId("none");
    setEventModalOpen(true);
  };

  const openEditEvent = (ev: TimelineEvent) => {
    setEditingEvent(ev);
    setEvTitle(ev.title);
    setEvCategory(ev.category);
    setEvTimeSlot(ev.timeSlot || "all_day");
    setEvStartDate(ev.startDate);
    setEvEndDate(ev.endDate);
    setEvNote(ev.note);
    setEvSubjectId(ev.subjectId || "none");
    setEventModalOpen(true);
  };

  const openAddPhase = () => {
    setEditingPhase(null);
    setPhName("");
    setPhStart(today);
    setPhEnd(addDaysISO(today, 30));
    setPhDesc("");
    setPhaseModalOpen(true);
  };

  const openEditPhase = (phase: StudyPhase) => {
    setEditingPhase(phase);
    setPhName(phase.name);
    setPhStart(phase.startDate);
    setPhEnd(phase.endDate);
    setPhDesc(phase.description);
    setPhaseModalOpen(true);
  };

  const openAddSprint = () => {
    setEditingSprint(null);
    setSpPhaseId(visiblePhases[0]?.id || "ph_1");
    setSpTitle("");
    setSpStart(today);
    setSpEnd(addDaysISO(today, 6));
    setSpGoal("");
    setSprintModalOpen(true);
  };

  const openEditSprint = (sprint: WeeklySprint) => {
    setEditingSprint(sprint);
    setSpPhaseId(sprint.phaseId);
    setSpTitle(sprint.title);
    setSpStart(sprint.startDate);
    setSpEnd(sprint.endDate);
    setSpGoal(sprint.goal);
    setSprintModalOpen(true);
  };

  const openEditSession = (ses?: GroupSession | null) => {
    if (!selectedSprint && !ses) return;
    setEditingSessionId(ses?.id);
    setSesTitle(ses?.title || `Họp bình đề ${selectedSprint?.title || ""}`);
    setSesDateTime(
      ses?.scheduledAt
        ? ses.scheduledAt.slice(0, 16)
        : `${selectedSprint?.endDate || today}T20:00`
    );
    setSesAgenda(
      ses?.agenda ||
        "1. Tự đánh đề trước ở nhà.\n2. Thảo luận các câu lệch đáp án.\n3. Chốt câu hỏi gửi Thầy/Cô."
    );
    setSesNotes(ses?.meetingNotes || "");
    setSessionModalOpen(true);
  };

  const openEditExamPaper = (paper: ExamPaper) => {
    setEditingExamPaper(paper);
    setEpReviewDate(paper.reviewDate || "");
    setEpReviewTime(paper.reviewTime || "20:00");
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-surgical-600" />
            Lịch ôn thi BSNT &amp; Kế hoạch Tuần
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Bấm trực tiếp vào bất kỳ ngày hoặc buổi Sáng/Chiều trên lịch để thêm
            nhanh lịch thi, lịch trường, họp sửa đề.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openAddForDate(today, "morning")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-700 px-3 py-2 text-xs font-semibold text-white hover:bg-surgical-800"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            Thêm lịch mới
          </button>
          <button
            type="button"
            onClick={openAddPhase}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm chặng
          </button>
          <button
            type="button"
            onClick={openAddSprint}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm tuần
          </button>
        </div>
      </div>

      {/* Hero Centerpiece: Notion Calendar */}
      <TimelineChart
        onAddForDate={openAddForDate}
        onEditEvent={openEditEvent}
        onEditExamPaper={openEditExamPaper}
        onEditSession={(ses) => openEditSession(ses)}
        onEditPhase={openEditPhase}
      />

      {/* Compact Collapsible Secondary Section: 3 Chặng + Tuần học & Họp + SR */}
      <div className="glass-card overflow-hidden">
        <button
          type="button"
          onClick={() => setSecondaryOpen((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/50"
        >
          <span>
            3 Chặng ôn thi, Tuần học &amp; Hàng đợi Ôn lặp lại (SR)
          </span>
          {secondaryOpen ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {secondaryOpen && (
          <div className="border-t border-slate-100 p-4 space-y-5 dark:border-slate-800">
            {/* 3 Phases */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              {visiblePhases.map((phase, idx) => {
                const isCurrent = activePhase?.id === phase.id;
                const accentColors = [
                  "border-l-teal-500",
                  "border-l-sky-500",
                  "border-l-amber-500",
                ];
                return (
                  <div
                    key={phase.id}
                    className={cn(
                      "rounded-xl border border-l-4 px-3.5 py-2.5 transition",
                      accentColors[idx % accentColors.length],
                      isCurrent
                        ? "border-surgical-400 bg-surgical-50/50 dark:border-surgical-700 dark:bg-surgical-950/30"
                        : "border-slate-200 bg-slate-50/40 dark:border-slate-800 dark:bg-slate-950/30"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-semibold text-slate-500">
                        {formatDateVN(phase.startDate)} →{" "}
                        {formatDateVN(phase.endDate)}
                      </span>
                      <div className="flex items-center gap-1">
                        {isCurrent && (
                          <span className="rounded-full bg-surgical-700 px-2 py-0.5 text-[10px] font-semibold text-white">
                            Đang chạy
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditPhase(phase)}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800"
                          title="Sửa chặng"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <h4 className="mt-1 text-xs font-bold text-slate-900 dark:text-white">
                      {phase.name}
                    </h4>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600 dark:text-slate-300">
                      {phase.description}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Sprint & Session + SR Queue */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left: Sprint + Topics */}
              <div className="lg:col-span-7 space-y-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedSprint?.id || ""}
                      onChange={(e) => setSelectedSprintId(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {visibleSprints.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                    {selectedSprint && (
                      <button
                        type="button"
                        onClick={() => openEditSprint(selectedSprint)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                        title="Sửa tuần học"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setAssignModalOpen(true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Gán bài
                  </button>
                </div>

                {selectedSprint && (
                  <p className="text-[11px] text-slate-500">
                    <span className="font-mono">
                      {formatDateVN(selectedSprint.startDate)} →{" "}
                      {formatDateVN(selectedSprint.endDate)}
                    </span>{" "}
                    · {selectedSprint.goal || "Chưa đặt mục tiêu"}
                  </p>
                )}

                <div className="space-y-1.5">
                  {sprintTopics.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-400">
                      Chưa có bài học nào gán vào tuần này.
                    </p>
                  ) : (
                    sprintTopics.map((topic) => {
                      const myStatus = getProgress(
                        activeMember.id,
                        topic.id
                      ).status;
                      return (
                        <div
                          key={topic.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-1.5 text-xs dark:border-slate-800"
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <Link
                              href={topicHref(topic.id)}
                              className="truncate font-semibold text-slate-800 hover:text-surgical-700 dark:text-slate-100"
                            >
                              {topic.title}
                            </Link>
                            <PriorityBadge priority={topic.priority} />
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <ProgressPill status={myStatus} compact />
                            <button
                              type="button"
                              onClick={() =>
                                assignTopicToSprint(topic.id, null)
                              }
                              className="rounded p-1 text-slate-400 hover:text-rose-600"
                              title="Gỡ khỏi tuần"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right: Session + Personal SR Queue */}
              <div className="lg:col-span-5 space-y-3">
                {/* Session */}
                <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold">
                      <Users className="h-3.5 w-3.5 text-surgical-600" />
                      Buổi họp bình đề
                    </h4>
                    {sprintSession ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditSession(sprintSession)}
                          className="rounded p-1 text-slate-400 hover:text-slate-700"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSession(sprintSession.id)}
                          className="rounded p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      selectedSprint && (
                        <button
                          type="button"
                          onClick={() => openEditSession(null)}
                          className="text-[11px] font-semibold text-surgical-700 hover:underline dark:text-surgical-300"
                        >
                          + Tạo lịch họp
                        </button>
                      )
                    )}
                  </div>
                  {sprintSession ? (
                    <div className="text-xs space-y-1">
                      <p className="font-semibold text-slate-800 dark:text-slate-100">
                        {sprintSession.title} ·{" "}
                        <span className="font-mono text-[11px] text-sky-600">
                          {formatDateTimeVN(sprintSession.scheduledAt)}
                        </span>
                      </p>
                      <p className="whitespace-pre-wrap text-[11px] text-slate-500">
                        {sprintSession.agenda}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      Chưa có lịch họp cho tuần này.
                    </p>
                  )}
                </div>

                {/* Personal SR Queue */}
                <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800 space-y-2">
                  <h4 className="flex items-center gap-1.5 text-xs font-bold">
                    <RefreshCw className="h-3.5 w-3.5 text-surgical-600" />
                    Ôn lặp lại của tôi ({activeMember.shortName})
                  </h4>
                  {[
                    { label: "Quá hạn", items: srQueue.overdue, tone: "text-rose-600" },
                    { label: "Hôm nay", items: srQueue.dueToday, tone: "text-amber-600" },
                    { label: "Sắp tới", items: srQueue.upcoming, tone: "text-slate-500" },
                  ].map((group) => (
                    <div key={group.label} className="space-y-1">
                      <p className={cn("text-[10px] font-bold uppercase", group.tone)}>
                        {group.label} ({group.items.length})
                      </p>
                      {group.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 px-2.5 py-1 text-xs dark:border-slate-800"
                        >
                          <Link
                            href={topicHref(item.id)}
                            className="truncate font-medium hover:text-surgical-700"
                          >
                            {item.title}
                          </Link>
                          <button
                            type="button"
                            onClick={() => markTopicReviewed(item.id)}
                            className="shrink-0 rounded bg-surgical-50 p-1 text-surgical-700 hover:bg-surgical-100 dark:bg-surgical-900/50 dark:text-surgical-300"
                            title="Đánh dấu đã ôn"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal: Assign topics to sprint */}
      {assignModalOpen && selectedSprint && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setAssignModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                Chọn bài gán vào: {selectedSprint.title}
              </h3>
              <button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto space-y-1.5">
              {myTopics.map((t) => {
                const inSprint = t.sprintId === selectedSprint.id;
                return (
                  <label
                    key={t.id}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-xs hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
                  >
                    <span className="font-medium">{t.title}</span>
                    <input
                      type="checkbox"
                      checked={inSprint}
                      onChange={() =>
                        assignTopicToSprint(
                          t.id,
                          inSprint ? null : selectedSprint.id
                        )
                      }
                      className="h-4 w-4 accent-surgical-700"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add / Edit TimelineEvent (with Sáng / Chiều / Cả ngày pill buttons) */}
      {eventModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setEventModalOpen(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!evTitle.trim()) return;
              const payload = {
                title: evTitle.trim(),
                category: evCategory,
                timeSlot: evTimeSlot,
                startDate: evStartDate || today,
                endDate: evEndDate >= evStartDate ? evEndDate : evStartDate,
                note: evNote.trim(),
                subjectId: evSubjectId === "none" ? null : evSubjectId,
              };
              if (editingEvent) {
                updateTimelineEvent({ ...editingEvent, ...payload });
              } else {
                addTimelineEvent(payload);
              }
              setEventModalOpen(false);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingEvent ? "Sửa lịch trên biểu đồ" : "Thêm lịch mới"}
              </h3>
              <button
                type="button"
                onClick={() => setEventModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <input
              required
              autoFocus
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="Tên lịch (VD: Ôn Toán XSTK / Thi giữa kỳ / Lâm sàng)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />

            {/* TimeSlot Pill Selector */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-500">
                Buổi
              </label>
              <div className="grid grid-cols-3 gap-2">
                {TIME_SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setEvTimeSlot(slot)}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-semibold transition",
                      evTimeSlot === slot
                        ? "border-surgical-600 bg-surgical-700 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    )}
                  >
                    {TIME_SLOT_META[slot].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={evCategory}
                onChange={(e) =>
                  setEvCategory(e.target.value as TimelineEventCategory)
                }
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                {(
                  Object.keys(TIMELINE_EVENT_META) as TimelineEventCategory[]
                ).map((k) => (
                  <option key={k} value={k}>
                    {TIMELINE_EVENT_META[k].label}
                  </option>
                ))}
              </select>

              <select
                value={evSubjectId}
                onChange={(e) => setEvSubjectId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="none">Chung</option>
                {mySubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-500">
                  Từ ngày
                </label>
                <input
                  required
                  type="date"
                  value={evStartDate}
                  onChange={(e) => {
                    const next = e.target.value;
                    setEvStartDate(next);
                    if (evEndDate < next) setEvEndDate(next);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-500">
                  Đến ngày
                </label>
                <input
                  required
                  type="date"
                  min={evStartDate}
                  value={evEndDate}
                  onChange={(e) => setEvEndDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <textarea
              rows={2}
              value={evNote}
              onChange={(e) => setEvNote(e.target.value)}
              placeholder="Ghi chú thêm..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800"
            />

            <div className="flex items-center justify-between pt-1">
              {editingEvent ? (
                <button
                  type="button"
                  onClick={() => {
                    deleteTimelineEvent(editingEvent.id);
                    setEventModalOpen(false);
                  }}
                  className="rounded-xl px-3 py-2 font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  Xóa
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEventModalOpen(false)}
                  className="rounded-xl px-3 py-2 text-slate-600 dark:text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-surgical-700 px-4 py-2 font-semibold text-white hover:bg-surgical-800"
                >
                  Lưu lịch
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add / Edit Phase */}
      {phaseModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setPhaseModalOpen(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!phName.trim()) return;
              const safeEnd = phEnd >= phStart ? phEnd : phStart;
              if (editingPhase) {
                updatePhase({
                  ...editingPhase,
                  name: phName.trim(),
                  startDate: phStart,
                  endDate: safeEnd,
                  description: phDesc.trim(),
                });
              } else {
                addPhase({
                  name: phName.trim(),
                  startDate: phStart,
                  endDate: safeEnd,
                  description: phDesc.trim(),
                });
              }
              setPhaseModalOpen(false);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingPhase ? "Chỉnh sửa Chặng ôn" : "Thêm Chặng ôn mới"}
              </h3>
              <button
                type="button"
                onClick={() => setPhaseModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <input
              required
              value={phName}
              onChange={(e) => setPhName(e.target.value)}
              placeholder="Tên chặng (VD: Chặng 1: Quét lý thuyết)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                required
                type="date"
                value={phStart}
                onChange={(e) => setPhStart(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                required
                type="date"
                min={phStart}
                value={phEnd}
                onChange={(e) => setPhEnd(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <textarea
              rows={2}
              value={phDesc}
              onChange={(e) => setPhDesc(e.target.value)}
              placeholder="Mô tả trọng tâm của chặng..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800"
            />

            <div className="flex items-center justify-between pt-1">
              {editingPhase ? (
                <button
                  type="button"
                  onClick={() => {
                    deletePhase(editingPhase.id);
                    setPhaseModalOpen(false);
                  }}
                  className="rounded-xl px-3 py-2 font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  Xóa chặng
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPhaseModalOpen(false)}
                  className="rounded-xl px-3 py-2 text-slate-600 dark:text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-surgical-700 px-4 py-2 font-semibold text-white hover:bg-surgical-800"
                >
                  Lưu
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add / Edit Sprint */}
      {sprintModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setSprintModalOpen(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!spTitle.trim()) return;
              const safeStart = spStart || today;
              const safeEnd =
                spEnd && spEnd >= safeStart ? spEnd : addDaysISO(safeStart, 6);
              if (editingSprint) {
                updateSprint({
                  ...editingSprint,
                  phaseId: spPhaseId,
                  title: spTitle.trim(),
                  startDate: safeStart,
                  endDate: safeEnd,
                  goal: spGoal.trim(),
                });
              } else {
                const created = addSprint({
                  phaseId: spPhaseId,
                  weekNumber: visibleSprints.length + 1,
                  title: spTitle.trim(),
                  startDate: safeStart,
                  endDate: safeEnd,
                  goal: spGoal.trim(),
                });
                setSelectedSprintId(created.id);
              }
              setSprintModalOpen(false);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingSprint ? "Chỉnh sửa Tuần học" : "Tạo tuần học mới"}
              </h3>
              <button
                type="button"
                onClick={() => setSprintModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <select
              value={spPhaseId}
              onChange={(e) => setSpPhaseId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            >
              {visiblePhases.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <input
              required
              value={spTitle}
              onChange={(e) => setSpTitle(e.target.value)}
              placeholder="VD: Tuần 7: Đánh nguyên đề Ngoại 2022–2024"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />

            <div className="grid grid-cols-2 gap-3">
              <input
                required
                type="date"
                value={spStart}
                onChange={(e) => {
                  const next = e.target.value;
                  setSpStart(next);
                  if (spEnd < next) setSpEnd(addDaysISO(next, 6));
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                required
                type="date"
                min={spStart}
                value={spEnd}
                onChange={(e) => setSpEnd(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <textarea
              rows={2}
              value={spGoal}
              onChange={(e) => setSpGoal(e.target.value)}
              placeholder="Mục tiêu tuần..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800"
            />

            <div className="flex items-center justify-between pt-1">
              {editingSprint ? (
                <button
                  type="button"
                  onClick={() => {
                    deleteSprint(editingSprint.id);
                    setSprintModalOpen(false);
                  }}
                  className="rounded-xl px-3 py-2 font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  Xóa tuần
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSprintModalOpen(false)}
                  className="rounded-xl px-3 py-2 text-slate-600 dark:text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-surgical-700 px-4 py-2 font-semibold text-white hover:bg-surgical-800"
                >
                  Lưu
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Edit Group Session */}
      {sessionModalOpen && selectedSprint && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setSessionModalOpen(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!sesTitle.trim()) return;
              upsertSession({
                id: editingSessionId,
                sprintId: selectedSprint.id,
                title: sesTitle.trim(),
                scheduledAt:
                  sesDateTime.length === 16
                    ? `${sesDateTime}:00`
                    : sesDateTime,
                hostId: activeMember.id,
                agenda: sesAgenda,
                meetingNotes: sesNotes,
              });
              setSessionModalOpen(false);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Lịch họp bình đề</h3>
              <button
                type="button"
                onClick={() => setSessionModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <input
              required
              value={sesTitle}
              onChange={(e) => setSesTitle(e.target.value)}
              placeholder="Tiêu đề buổi họp"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />

            <input
              required
              type="datetime-local"
              value={sesDateTime}
              onChange={(e) => setSesDateTime(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />

            <textarea
              rows={3}
              value={sesAgenda}
              onChange={(e) => setSesAgenda(e.target.value)}
              placeholder="Nội dung / Agenda buổi họp..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800"
            />

            <textarea
              rows={2}
              value={sesNotes}
              onChange={(e) => setSesNotes(e.target.value)}
              placeholder="Ghi chú chốt sau họp..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800"
            />

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSessionModalOpen(false)}
                className="rounded-xl px-3 py-2 text-slate-600 dark:text-slate-300"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-surgical-700 px-4 py-2 font-semibold text-white hover:bg-surgical-800"
              >
                Lưu lịch họp
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Modal: Edit ExamPaper reviewDate/Time */}
      {editingExamPaper && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setEditingExamPaper(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateExamPaper({
                ...editingExamPaper,
                reviewDate: epReviewDate || null,
                reviewTime: epReviewTime || null,
              });
              setEditingExamPaper(null);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Đặt lịch họp sửa đề</h3>
              <button
                type="button"
                onClick={() => setEditingExamPaper(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="font-semibold text-slate-800 dark:text-slate-100">
              {editingExamPaper.title}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={epReviewDate}
                onChange={(e) => setEpReviewDate(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                type="time"
                value={epReviewTime}
                onChange={(e) => setEpReviewTime(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="flex items-center justify-between pt-1">
              <Link
                href="/exams"
                className="text-surgical-700 font-semibold hover:underline dark:text-surgical-300"
              >
                Mở trang Đề thi →
              </Link>
              <button
                type="submit"
                className="rounded-xl bg-surgical-700 px-4 py-2 font-semibold text-white hover:bg-surgical-800"
              >
                Lưu lịch
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Flag,
  Plus,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import type {
  ExamPaper,
  GroupSession,
  StudyPhase,
  TimelineEvent,
  TimelineTimeSlot,
} from "@/types";
import {
  cn,
  formatDateVN,
  getTodayISO,
  isPersonalTimelineEvent,
  isProgressCompleted,
  parseMeetingDetails,
  SUBJECT_COLOR_HEX,
  TIME_SLOT_META,
  TRACK_META,
} from "@/lib/utils";
import { loadViewState, saveViewState } from "@/lib/viewState";

interface TimelineChartViewState {
  viewMode: "month" | "week";
  cursorDateISO: string;
  filters: Record<LayerFilterKey, boolean>;
}

interface TimelineChartProps {
  onAddForDate: (dateISO: string, timeSlot: TimelineTimeSlot) => void;
  onEditEvent: (event: TimelineEvent) => void;
  onEditExamPaper: (paper: ExamPaper) => void;
  onEditSession: (session: GroupSession) => void;
  onEditPhase?: (phase: StudyPhase) => void;
}

type LayerFilterKey = "meetings" | "study" | "exam";

const LAYER_OPTIONS: Array<{
  key: LayerFilterKey;
  label: string;
  colorClass: string;
}> = [
  { key: "meetings", label: "Họp sửa đề", colorClass: "bg-sky-500" },
  { key: "study", label: "Bài soạn", colorClass: "bg-teal-500" },
  { key: "exam", label: "Đề thi", colorClass: "bg-rose-500" },
];

const WEEKDAY_LABELS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function parseISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

function getMondayOfWeek(d: Date): Date {
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(d, diff);
}

function getMonthGridDays(year: number, monthIndex: number): Date[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const start = getMondayOfWeek(firstOfMonth);
  const lastOfMonth = new Date(year, monthIndex + 1, 0);
  const end = addDays(getMondayOfWeek(lastOfMonth), 6);

  const days: Date[] = [];
  let cur = start;
  while (cur <= end) {
    days.push(cur);
    cur = addDays(cur, 1);
  }
  return days;
}

type DayItem = {
  id: string;
  title: string;
  slot: TimelineTimeSlot;
  accentClass: string;
  badgeText: string;
  location?: string;
  onClick?: () => void;
};

const SLOT_ORDER: Record<TimelineTimeSlot, number> = {
  all_day: 0,
  morning: 1,
  afternoon: 2,
};

const EVENT_CHIP_STYLE: Record<string, string> = {
  exam: "border-l-rose-500 bg-rose-50/90 text-rose-950 hover:bg-rose-100/80 dark:bg-rose-500/20 dark:text-rose-100 dark:hover:bg-rose-500/30",
  school:
    "border-l-indigo-500 bg-indigo-50/90 text-indigo-950 hover:bg-indigo-100/80 dark:bg-indigo-500/20 dark:text-indigo-100 dark:hover:bg-indigo-500/30",
  study:
    "border-l-teal-500 bg-teal-50/90 text-teal-950 hover:bg-teal-100/80 dark:bg-teal-500/20 dark:text-teal-100 dark:hover:bg-teal-500/30",
  meeting:
    "border-l-sky-500 bg-sky-50/90 text-sky-950 hover:bg-sky-100/80 dark:bg-sky-500/20 dark:text-sky-100 dark:hover:bg-sky-500/30",
  milestone:
    "border-l-amber-500 bg-amber-50/90 text-amber-950 hover:bg-amber-100/80 dark:bg-amber-500/20 dark:text-amber-100 dark:hover:bg-amber-500/30",
};

export function TimelineChart({
  onAddForDate,
  onEditEvent,
  onEditExamPaper,
  onEditSession,
  onEditPhase,
}: TimelineChartProps) {
  const {
    state,
    activeMember,
    activeTrack,
    mySubjects,
    mySections,
    myTopics,
    visiblePhases,
    visibleTimelineEvents,
    visibleExamPapers,
    visibleSessions,
    getProgress,
  } = useStore();

  const today = getTodayISO();
  const todayDate = parseISO(today);

  const trackExamDate =
    activeTrack === "noi"
      ? state.settings.examDateNoi || state.settings.examDate
      : state.settings.examDate;

  const chartStateKey = `timeline-chart:${activeTrack}`;
  const chartHydratedKeyRef = useRef<string | null>(null);

  const [viewMode, setViewMode] = useState<"month" | "week">("month");
  const [cursorDate, setCursorDate] = useState<Date>(todayDate);
  const [dayModalISO, setDayModalISO] = useState<string | null>(null);

  const [filters, setFilters] = useState<Record<LayerFilterKey, boolean>>({
    meetings: true,
    study: true,
    exam: true,
  });

  useEffect(() => {
    const saved = loadViewState<TimelineChartViewState>(chartStateKey);
    chartHydratedKeyRef.current = chartStateKey;
    if (saved) {
      if (saved.viewMode) setViewMode(saved.viewMode);
      if (saved.cursorDateISO) setCursorDate(parseISO(saved.cursorDateISO));
      if (saved.filters) {
        setFilters({
          meetings: saved.filters.meetings ?? true,
          study: saved.filters.study ?? true,
          exam: saved.filters.exam ?? true,
        });
      }
    }
  }, [chartStateKey]);

  useEffect(() => {
    if (chartHydratedKeyRef.current !== chartStateKey) return;
    saveViewState<TimelineChartViewState>(chartStateKey, {
      viewMode,
      cursorDateISO: toISO(cursorDate),
      filters,
    });
  }, [chartStateKey, viewMode, cursorDate, filters]);

  const toggleFilter = (key: LayerFilterKey) =>
    setFilters((prev) => ({ ...prev, [key]: !prev[key] }));

  const activePhase = useMemo(
    () =>
      visiblePhases.find((p) => p.startDate <= today && today <= p.endDate) ||
      visiblePhases[0] ||
      null,
    [visiblePhases, today]
  );

  const monthDays = useMemo(
    () => getMonthGridDays(cursorDate.getFullYear(), cursorDate.getMonth()),
    [cursorDate]
  );

  const weekDays = useMemo(() => {
    const mon = getMondayOfWeek(cursorDate);
    return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  }, [cursorDate]);

  const getItemsForDate = useMemo(() => {
    return (dateISO: string): DayItem[] => {
      const items: DayItem[] = [];

      if (trackExamDate === dateISO) {
        items.push({
          id: "exam_date_pin",
          title: `🏁 Ngày thi BSNT · ${TRACK_META[activeTrack].shortLabel}`,
          slot: "all_day",
          accentClass:
            "border-l-rose-600 bg-amber-100/90 text-amber-950 font-bold dark:bg-amber-900/60 dark:text-amber-100",
          badgeText: "Cả ngày",
        });
      }

      for (const ev of visibleTimelineEvents) {
        const end = ev.endDate || ev.startDate;
        if (ev.startDate <= dateISO && dateISO <= end) {
          const filterKey: LayerFilterKey | null =
            ev.category === "meeting"
              ? "meetings"
              : ev.category === "study"
                ? "study"
                : ev.category === "exam"
                  ? "exam"
                  : null;
          if (!filterKey || !filters[filterKey]) continue;
          const meetingMeta =
            ev.category === "meeting" ? parseMeetingDetails(ev.note) : null;
          const slot: TimelineTimeSlot =
            meetingMeta?.time
              ? meetingMeta.time < "12:00"
                ? "morning"
                : "afternoon"
              : ev.timeSlot || "all_day";
          const personal = isPersonalTimelineEvent(ev);
          const slotText = meetingMeta?.time
            ? meetingMeta.time
            : TIME_SLOT_META[slot].shortLabel;
          items.push({
            id: `ev_${ev.id}`,
            title: ev.title,
            slot,
            accentClass:
              EVENT_CHIP_STYLE[ev.category] || EVENT_CHIP_STYLE.meeting,
            badgeText: personal ? `Cá nhân · ${slotText}` : slotText,
            location: meetingMeta?.location || undefined,
            onClick: () => onEditEvent(ev),
          });
        }
      }

      if (filters.meetings) {
        for (const ep of visibleExamPapers) {
          if (ep.examScope === "topic") continue;
          if (
            ep.reviewDate === dateISO &&
            !state.timelineEvents.some(
              (ev) =>
                ev.id === `te_dl_exam_${ep.id}` ||
                ev.id.startsWith(`te_dl_exam_${ep.id}_`)
            )
          ) {
            const slot: TimelineTimeSlot = ep.reviewTime
              ? ep.reviewTime < "12:00"
                ? "morning"
                : "afternoon"
              : "afternoon";
            items.push({
              id: `ep_${ep.id}`,
              title: `Sửa đề: ${ep.title}`,
              slot,
              accentClass: EVENT_CHIP_STYLE.meeting,
              badgeText: ep.reviewTime ? `Sửa đề · ${ep.reviewTime}` : "Sửa đề",
              onClick: () => onEditExamPaper(ep),
            });
          }
        }

        for (const ses of visibleSessions) {
          if (ses.scheduledAt.slice(0, 10) === dateISO) {
            const hhmm = ses.scheduledAt.slice(11, 16);
            const slot: TimelineTimeSlot =
              hhmm && hhmm < "12:00" ? "morning" : "afternoon";
            items.push({
              id: `ses_${ses.id}`,
              title: ses.title,
              slot,
              accentClass: EVENT_CHIP_STYLE.meeting,
              badgeText: hhmm ? `Họp · ${hhmm}` : "Họp nhóm",
              onClick: () => onEditSession(ses),
            });
          }
        }
      }

      items.sort((a, b) => SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot]);
      return items;
    };
  }, [
    trackExamDate,
    activeTrack,
    state.timelineEvents,
    visibleTimelineEvents,
    visibleExamPapers,
    visibleSessions,
    filters,
    onEditEvent,
    onEditExamPaper,
    onEditSession,
  ]);

  const goPrev = () => {
    if (viewMode === "month") {
      setCursorDate(
        (d) => new Date(d.getFullYear(), d.getMonth() - 1, 1)
      );
    } else {
      setCursorDate((d) => addDays(d, -7));
    }
  };

  const goNext = () => {
    if (viewMode === "month") {
      setCursorDate(
        (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1)
      );
    } else {
      setCursorDate((d) => addDays(d, 7));
    }
  };

  const jumpToDate = (iso: string) => {
    setCursorDate(parseISO(iso));
  };

  const headerTitle =
    viewMode === "month"
      ? `Tháng ${cursorDate.getMonth() + 1}, ${cursorDate.getFullYear()}`
      : `${formatDateVN(toISO(weekDays[0]))} – ${formatDateVN(
          toISO(weekDays[6])
        )}`;

  const mySubjectProgress = useMemo(() => {
    const sorted = [...mySubjects].sort((a, b) => a.sortOrder - b.sortOrder);
    return sorted.map((sub) => {
      const secIds = new Set(
        mySections.filter((s) => s.subjectId === sub.id).map((s) => s.id)
      );
      const topics = myTopics.filter((t) => secIds.has(t.sectionId));
      const done = topics.filter((t) =>
        isProgressCompleted(getProgress(activeMember.id, t.id).status)
      ).length;
      const total = topics.length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      return { sub, done, total, pct };
    });
  }, [mySubjects, mySections, myTopics, activeMember.id, getProgress]);

  const dayModalItems = useMemo(
    () => (dayModalISO ? getItemsForDate(dayModalISO) : []),
    [dayModalISO, getItemsForDate]
  );

  return (
    <section className="glass-card overflow-hidden">
      {/* Single Compact Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 px-4 py-3 dark:border-slate-800">
        {/* Left: < Hôm nay > + Title */}
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white/90 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={goPrev}
              className="p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 rounded-l-lg"
              aria-label="Trước"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => jumpToDate(today)}
              className="border-x border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={goNext}
              className="p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 rounded-r-lg"
              aria-label="Sau"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <CalendarIcon className="h-4 w-4 text-surgical-600 hidden sm:inline" />
            {headerTitle}
          </h3>

          <button
            type="button"
            onClick={() => jumpToDate(trackExamDate)}
            className="hidden md:inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50/90 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25"
            title="Nhảy tới Ngày thi BSNT"
          >
            <Flag className="h-3 w-3" />
            Ngày thi
          </button>
        </div>

        {/* Center: Segmented Switch Tháng <-> Tuần */}
        <div className="inline-flex rounded-xl bg-slate-100/90 p-0.5 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setViewMode("month")}
            className={cn(
              "rounded-lg px-3 py-1 text-xs font-semibold transition",
              viewMode === "month"
                ? "bg-white text-surgical-700 shadow-sm dark:bg-slate-900 dark:text-white"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-300"
            )}
          >
            Tháng
          </button>
          <button
            type="button"
            onClick={() => setViewMode("week")}
            className={cn(
              "rounded-lg px-3 py-1 text-xs font-semibold transition",
              viewMode === "week"
                ? "bg-white text-surgical-700 shadow-sm dark:bg-slate-900 dark:text-white"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-300"
            )}
          >
            Tuần (Sáng/Chiều)
          </button>
        </div>

        {/* Right: Category Filter Chips + Add */}
        <div className="flex flex-wrap items-center gap-1.5">
          {LAYER_OPTIONS.map((opt) => {
            const active = filters[opt.key];
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => toggleFilter(opt.key)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition",
                  active
                    ? "border-slate-300 bg-white text-slate-800 shadow-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                    : "border-transparent bg-slate-100/70 text-slate-400 dark:bg-slate-800/40"
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    active ? opt.colorClass : "bg-slate-300"
                  )}
                />
                {opt.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onAddForDate(toISO(cursorDate), "morning")}
            className="ml-1 inline-flex items-center gap-1 rounded-xl bg-surgical-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-surgical-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm lịch
          </button>
        </div>
      </div>

      {/* Subtle Active Phase Banner */}
      {activePhase && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-surgical-50/50 px-4 py-1.5 text-[11px] dark:border-slate-800 dark:bg-surgical-950/25">
          <div className="flex items-center gap-2 min-w-0">
            <span className="rounded bg-surgical-700 px-2 py-0.5 text-[10px] font-bold text-white shrink-0">
              Chặng hiện tại
            </span>
            <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
              {activePhase.name}
            </span>
            <span className="hidden sm:inline font-mono text-[10px] text-slate-500">
              ({formatDateVN(activePhase.startDate)} →{" "}
              {formatDateVN(activePhase.endDate)})
            </span>
          </div>
          {onEditPhase && (
            <button
              type="button"
              onClick={() => onEditPhase(activePhase)}
              className="text-[11px] font-semibold text-surgical-700 hover:underline dark:text-surgical-300 shrink-0"
            >
              Sửa chặng
            </button>
          )}
        </div>
      )}

      {/* Full-Width Calendar Body */}
      {viewMode === "month" ? (
        <div>
          <div className="grid grid-cols-7 border-b border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/30">
            {WEEKDAY_LABELS.map((dayName) => (
              <div
                key={dayName}
                className="py-2 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500 border-r last:border-r-0 border-slate-200/80 dark:border-slate-800"
              >
                {dayName}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {monthDays.map((d) => {
              const iso = toISO(d);
              const inMonth = d.getMonth() === cursorDate.getMonth();
              const isToday = iso === today;
              const items = getItemsForDate(iso);
              const visibleItems = items.slice(0, 4);
              const hiddenCount = items.length - visibleItems.length;

              return (
                <div
                  key={iso}
                  onClick={() => onAddForDate(iso, "morning")}
                  className={cn(
                    "group relative min-h-[46px] border-b border-r border-slate-200/80 p-1.5 transition cursor-pointer hover:bg-slate-50/80 dark:border-slate-800 dark:hover:bg-slate-800/30 [&:nth-child(7n)]:border-r-0",
                    items.length > 0 && "pb-2",
                    !inMonth && "bg-slate-50/40 dark:bg-slate-950/30"
                  )}
                >
                  <div className={cn("flex items-center justify-between", items.length > 0 && "mb-1")}>
                    <span
                      className={cn(
                        "inline-flex h-6 min-w-[24px] items-center justify-center rounded-full px-1.5 text-xs font-semibold",
                        isToday
                          ? "bg-rose-500 font-bold text-white"
                          : inMonth
                            ? "text-slate-800 dark:text-slate-200"
                            : "text-slate-400 dark:text-slate-600"
                      )}
                    >
                      {d.getDate() === 1
                        ? `${d.getDate()}/${d.getMonth() + 1}`
                        : d.getDate()}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddForDate(iso, "morning");
                      }}
                      className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 transition"
                      title={`Thêm lịch ngày ${formatDateVN(iso)}`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {items.length > 0 && (
                    <div className="space-y-1">
                      {visibleItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            item.onClick?.();
                          }}
                          className={cn(
                            "w-full rounded-md border-l-[3px] px-1.5 py-1 text-left text-[11px] leading-snug transition",
                            item.accentClass
                          )}
                        >
                          <span className="mr-1 inline-block rounded bg-white/75 px-1 py-0 text-[9px] font-bold uppercase tracking-tight text-slate-600 dark:bg-slate-900/70 dark:text-slate-300">
                            {item.badgeText}
                          </span>
                          <span className="line-clamp-2 font-medium break-words">
                            {item.title}
                          </span>
                          {item.location && (
                            <span className="mt-0.5 block truncate text-[10px] opacity-80">
                              📍 {item.location}
                            </span>
                          )}
                        </button>
                      ))}

                      {hiddenCount > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDayModalISO(iso);
                          }}
                          className="w-full rounded-md px-1.5 py-0.5 text-left text-[11px] font-bold text-surgical-700 hover:bg-surgical-50 dark:text-sky-300 dark:hover:bg-sky-500/15"
                        >
                          +{hiddenCount} mục nữa
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Week View (Cả ngày / Buổi Sáng / Buổi Chiều) */
        <div className="overflow-x-auto">
          <div className="min-w-[720px]">
            <div className="grid grid-cols-[110px_repeat(7,1fr)] border-b border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/30">
              <div className="border-r border-slate-200/80 p-2 text-[10px] font-bold uppercase text-slate-400 dark:border-slate-800 flex items-center">
                Buổi
              </div>
              {weekDays.map((d, i) => {
                const iso = toISO(d);
                const isToday = iso === today;
                return (
                  <div
                    key={iso}
                    className="border-r last:border-r-0 border-slate-200/80 p-2 text-center dark:border-slate-800"
                  >
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      {WEEKDAY_LABELS[i]}
                    </p>
                    <span
                      className={cn(
                        "mt-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold",
                        isToday
                          ? "bg-rose-500 text-white"
                          : "text-slate-800 dark:text-slate-100"
                      )}
                    >
                      {d.getDate()}
                    </span>
                  </div>
                );
              })}
            </div>

            {(
              [
                {
                  slot: "all_day" as TimelineTimeSlot,
                  label: "Cả ngày / Nhiều ngày",
                  minH: "min-h-[44px]",
                  hint: "+ Thêm cả ngày",
                },
                {
                  slot: "morning" as TimelineTimeSlot,
                  label: "Buổi Sáng",
                  minH: "min-h-[56px]",
                  hint: "+ Thêm buổi sáng",
                },
                {
                  slot: "afternoon" as TimelineTimeSlot,
                  label: "Buổi Chiều",
                  minH: "min-h-[56px]",
                  hint: "+ Thêm buổi chiều",
                },
              ] as const
            ).map((band) => (
              <div
                key={band.slot}
                className="grid grid-cols-[110px_repeat(7,1fr)] border-b last:border-b-0 border-slate-200/80 dark:border-slate-800"
              >
                <div className="border-r border-slate-200/80 bg-slate-50/40 p-2.5 text-xs font-bold text-slate-600 dark:border-slate-800 dark:bg-slate-950/20 dark:text-slate-300 flex items-start">
                  {band.label}
                </div>
                {weekDays.map((d) => {
                  const iso = toISO(d);
                  const slotItems = getItemsForDate(iso).filter(
                    (item) => item.slot === band.slot
                  );
                  return (
                    <div
                      key={`${band.slot}_${iso}`}
                      onClick={() => onAddForDate(iso, band.slot)}
                      className={cn(
                        "group border-r last:border-r-0 border-slate-200/80 p-1.5 cursor-pointer hover:bg-slate-50/80 dark:border-slate-800 dark:hover:bg-slate-800/30 flex flex-col justify-between gap-1",
                        band.minH
                      )}
                    >
                      <div className="space-y-1">
                        {slotItems.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              item.onClick?.();
                            }}
                            className={cn(
                              "w-full rounded-md border-l-[3px] px-1.5 py-1 text-left text-[11px] leading-snug transition",
                              item.accentClass
                            )}
                          >
                            <span className="line-clamp-2 font-medium break-words">
                              {item.title}
                            </span>
                            {item.location && (
                              <span className="mt-0.5 block truncate text-[10px] opacity-80">
                                📍 {item.location}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                      <span className="opacity-0 group-hover:opacity-100 text-[10px] font-semibold text-surgical-600 dark:text-surgical-300 transition">
                        {band.hint}
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Compact Personal 4-Subject Progress Strip */}
      <div className="border-t border-slate-200/80 bg-slate-50/50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/30">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Tiến độ cá nhân {mySubjects.length} môn ({TRACK_META[activeTrack].shortLabel} · {activeMember.shortName})
        </p>
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {mySubjectProgress.map(({ sub, done, total, pct }) => {
            const hex = SUBJECT_COLOR_HEX[sub.id] || "#2350C6";
            return (
              <Link
                key={sub.id}
                href={`/syllabus?subject=${sub.id}`}
                className="rounded-xl border border-slate-200/80 bg-white/90 p-2.5 transition hover:border-surgical-300 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1.5 truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: hex }}
                    />
                    <span className="truncate">{sub.name}</span>
                  </span>
                  <span className="font-mono text-[11px] font-bold text-surgical-700 dark:text-surgical-300">
                    {pct}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: hex }}
                  />
                </div>
                <p className="mt-1 font-mono text-[10px] text-slate-400">
                  {done}/{total} bài đã xong
                </p>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Day Overview Modal (+N mục nữa) */}
      {dayModalISO && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setDayModalISO(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Lịch ngày {formatDateVN(dayModalISO)} ({dayModalItems.length} mục)
              </h4>
              <button
                type="button"
                onClick={() => setDayModalISO(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-1.5">
              {dayModalItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setDayModalISO(null);
                    item.onClick?.();
                  }}
                  className={cn(
                    "w-full rounded-lg border-l-[3px] px-3 py-2 text-left text-xs transition",
                    item.accentClass
                  )}
                >
                  <span className="mr-1.5 inline-block rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-900/70 dark:text-slate-300">
                    {item.badgeText}
                  </span>
                  <span className="font-semibold">{item.title}</span>
                  {item.location && (
                    <span className="mt-0.5 block truncate text-[11px] opacity-80">
                      📍 {item.location}
                    </span>
                  )}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                const target = dayModalISO;
                setDayModalISO(null);
                onAddForDate(target, "morning");
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-surgical-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-surgical-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm vào ngày này
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  Flag,
  Layers,
  Lock,
  MapPin,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { TimelineChart } from "@/components/TimelineChart";
import { RoadmapPanel } from "@/components/RoadmapPanel";
import { SearchableSelect } from "@/components/SearchableSelect";
import type {
  StudyPhase,
  TimelineEvent,
  TimelineEventCategory,
  TimelineTimeSlot,
} from "@/types";
import {
  cn,
  daysBetween,
  encodeMeetingDetails,
  encodePersonalEventNote,
  formatDateVN,
  getDisplayEventNote,
  getTodayISO,
  isPersonalTimelineEvent,
  normalizeVN,
  parseMeetingDetails,
  TIME_SLOT_META,
  TIMELINE_EVENT_META,
  TRACK_META,
} from "@/lib/utils";
import {
  loadViewState,
  saveViewState,
  useScrollRestoration,
} from "@/lib/viewState";

interface TimelineViewState {
  query: string;
  catFilter: TimelineEventCategory | "all";
  showPast: boolean;
  showPhases: boolean;
}

const CATEGORIES: TimelineEventCategory[] = [
  "meeting",
  "study",
  "exam",
];

const TIME_SLOTS: TimelineTimeSlot[] = ["all_day", "morning", "afternoon"];

const CAT_PILL_STYLE: Record<TimelineEventCategory, string> = {
  exam: "bg-rose-500/15 text-rose-700 border-rose-500/30 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/40",
  school:
    "bg-indigo-500/15 text-indigo-700 border-indigo-500/30 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/40",
  study:
    "bg-teal-500/15 text-teal-700 border-teal-500/30 dark:bg-teal-500/20 dark:text-teal-300 dark:border-teal-500/40",
  meeting:
    "bg-sky-500/15 text-sky-700 border-sky-500/30 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/40",
  milestone:
    "bg-amber-500/15 text-amber-700 border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40",
};

export default function TimelinePage() {
  const router = useRouter();
  const {
    state,
    activeTrack,
    mySubjects,
    visiblePhases,
    visibleTimelineEvents,
    addTimelineEvent,
    updateTimelineEvent,
    deleteTimelineEvent,
    addPhase,
    updatePhase,
    deletePhase,
  } = useStore();

  const today = getTodayISO();
  const trackExamDate =
    activeTrack === "noi"
      ? state.settings.examDateNoi || state.settings.examDate
      : state.settings.examDate;
  const remainingDays = daysBetween(today, trackExamDate);

  const timelineStateKey = `timeline:${activeTrack}`;
  const timelineHydratedKeyRef = useRef<string | null>(null);

  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState<TimelineEventCategory | "all">(
    "all"
  );
  const [showPast, setShowPast] = useState(false);
  const [showPhases, setShowPhases] = useState(false);
  const [activeView, setActiveView] = useState<"upcoming" | "roadmap">("upcoming");
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    const saved = loadViewState<TimelineViewState>(timelineStateKey);
    timelineHydratedKeyRef.current = timelineStateKey;
    if (saved) {
      if (typeof saved.query === "string") setQuery(saved.query);
      if (saved.catFilter) setCatFilter(saved.catFilter);
      if (typeof saved.showPast === "boolean") setShowPast(saved.showPast);
      if (typeof saved.showPhases === "boolean") setShowPhases(saved.showPhases);
    }
  }, [timelineStateKey]);

  useEffect(() => {
    if (timelineHydratedKeyRef.current !== timelineStateKey) return;
    saveViewState<TimelineViewState>(timelineStateKey, {
      query,
      catFilter,
      showPast,
      showPhases,
    });
  }, [timelineStateKey, query, catFilter, showPast, showPhases]);

  useScrollRestoration(timelineStateKey, true);

  // Event modal state
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<TimelineEvent | null>(null);
  const [evTitle, setEvTitle] = useState("");
  const [evCategory, setEvCategory] = useState<TimelineEventCategory>("study");
  const [evStartDate, setEvStartDate] = useState(today);
  const [evEndDate, setEvEndDate] = useState("");
  const [evTimeSlot, setEvTimeSlot] = useState<TimelineTimeSlot>("all_day");
  const [evSubjectId, setEvSubjectId] = useState<string>("");
  const [evNotes, setEvNotes] = useState("");
  const [evMeetingTime, setEvMeetingTime] = useState("");
  const [evMeetingLocation, setEvMeetingLocation] = useState("");
  const [evIsPersonal, setEvIsPersonal] = useState(false);

  // Phase modal state (compact optional)
  const [phaseModalOpen, setPhaseModalOpen] = useState(false);
  const [editingPhase, setEditingPhase] = useState<StudyPhase | null>(null);
  const [phName, setPhName] = useState("");
  const [phStart, setPhStart] = useState(today);
  const [phEnd, setPhEnd] = useState(today);
  const [phGoal, setPhGoal] = useState("");

  const flashSaved = (msg: string) => {
    setSaveNotice(msg);
    setTimeout(() => setSaveNotice(null), 2200);
  };

  const subjectMap = useMemo(
    () => new Map(mySubjects.map((s) => [s.id, s])),
    [mySubjects]
  );

  const subjectOptions = useMemo(
    () => [
      { value: "", label: "Chung cả khối (không gắn môn riêng)" },
      ...mySubjects.map((s) => ({
        value: s.id,
        label: s.name,
        
      })),
    ],
    [mySubjects]
  );

  const openAddEvent = (
    dateISO?: string,
    slot: TimelineTimeSlot = "all_day"
  ) => {
    setEditingEvent(null);
    setEvTitle("");
    setEvCategory("meeting");
    setEvStartDate(dateISO || today);
    setEvEndDate("");
    setEvTimeSlot(slot);
    setEvSubjectId("");
    setEvNotes("");
    setEvMeetingTime("");
    setEvMeetingLocation("");
    setEvIsPersonal(false);
    setEventModalOpen(true);
  };

  const openEditEvent = (ev: TimelineEvent) => {
    if (ev.id.startsWith("te_auto_exam_dl_")) {
      router.push("/exams");
      return;
    }
    const meetingMeta =
      ev.category === "meeting" ? parseMeetingDetails(ev.note) : null;
    setEditingEvent(ev);
    setEvTitle(ev.title);
    setEvCategory(ev.category);
    setEvStartDate(ev.startDate);
    setEvEndDate(ev.endDate && ev.endDate !== ev.startDate ? ev.endDate : "");
    setEvTimeSlot(ev.timeSlot || "all_day");
    setEvSubjectId(ev.subjectId || "");
    setEvNotes(meetingMeta ? meetingMeta.note : getDisplayEventNote(ev.note));
    setEvMeetingTime(meetingMeta?.time || "");
    setEvMeetingLocation(meetingMeta?.location || "");
    setEvIsPersonal(isPersonalTimelineEvent(ev));
    setEventModalOpen(true);
  };

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim() || !evStartDate) return;

    const cleanEnd =
      evEndDate && evEndDate >= evStartDate ? evEndDate : evStartDate;

    const isAutoLinkedDeadline =
      editingEvent &&
      (editingEvent.id.startsWith("te_dl_exam_") ||
        editingEvent.id.startsWith("te_dl_note_"));
    const isAutoGroupMeeting = Boolean(
      editingEvent && editingEvent.id.startsWith("te_auto_group_meeting_")
    );

    const encodedNote =
      evCategory === "meeting"
        ? encodeMeetingDetails({
            time: evMeetingTime,
            location: evMeetingLocation,
            note: evNotes,
          })
        : evNotes;

    const resolvedSlot: TimelineTimeSlot =
      evCategory === "meeting" && evMeetingTime
        ? evMeetingTime < "12:00"
          ? "morning"
          : "afternoon"
        : evTimeSlot;

    const finalNote = isAutoLinkedDeadline
      ? editingEvent.note
      : isAutoGroupMeeting
        ? encodedNote
        : encodePersonalEventNote(encodedNote, evIsPersonal);

    if (editingEvent) {
      updateTimelineEvent({
        ...editingEvent,
        title: evTitle.trim(),
        category: evCategory,
        startDate: evStartDate,
        endDate: cleanEnd,
        timeSlot: resolvedSlot,
        subjectId: evSubjectId || null,
        note: finalNote,
      });
      flashSaved(
        isAutoGroupMeeting
          ? "Đã cập nhật giờ & địa điểm buổi họp sửa đề"
          : "Đã tự động cập nhật sự kiện"
      );
    } else {
      addTimelineEvent({
        title: evTitle.trim(),
        category: evCategory,
        startDate: evStartDate,
        endDate: cleanEnd,
        timeSlot: resolvedSlot,
        subjectId: evSubjectId || null,
        note: finalNote,
        track: activeTrack,
      });
      flashSaved(
        evIsPersonal
          ? "Đã thêm deadline cá nhân (chỉ hiện trên tài khoản của bạn)"
          : "Đã thêm & đồng bộ vào Timeline nhóm"
      );
    }
    setEventModalOpen(false);
  };

  const handleDeleteEvent = (id: string) => {
    deleteTimelineEvent(id);
    setEventModalOpen(false);
    flashSaved("Đã xóa sự kiện (bấm Ctrl+Z để hoàn tác)");
  };

  const openAddPhase = () => {
    setEditingPhase(null);
    setPhName("");
    setPhStart(today);
    setPhEnd(today);
    setPhGoal("");
    setPhaseModalOpen(true);
  };

  const openEditPhase = (ph: StudyPhase) => {
    setEditingPhase(ph);
    setPhName(ph.name);
    setPhStart(ph.startDate);
    setPhEnd(ph.endDate);
    setPhGoal(ph.description);
    setPhaseModalOpen(true);
  };

  const handleSavePhase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!phName.trim() || !phStart || !phEnd) return;
    if (editingPhase) {
      updatePhase({
        ...editingPhase,
        name: phName.trim(),
        startDate: phStart,
        endDate: phEnd >= phStart ? phEnd : phStart,
        description: phGoal.trim(),
      });
      flashSaved("Đã cập nhật giai đoạn");
    } else {
      addPhase({
        name: phName.trim(),
        startDate: phStart,
        endDate: phEnd >= phStart ? phEnd : phStart,
        description: phGoal.trim(),
        track: activeTrack,
      });
      flashSaved("Đã thêm giai đoạn");
    }
    setPhaseModalOpen(false);
  };

  // Filtered & grouped events
  const { todayEvents, upcomingEvents, pastEvents } = useMemo(() => {
    const q = normalizeVN(query.trim());
    const filtered = visibleTimelineEvents.filter((ev) => {
      if (catFilter !== "all" && ev.category !== catFilter) return false;
      if (q) {
        const subName = ev.subjectId
          ? normalizeVN(subjectMap.get(ev.subjectId)?.name || "")
          : "";
        return (
          normalizeVN(ev.title).includes(q) ||
          normalizeVN(ev.note).includes(q) ||
          subName.includes(q)
        );
      }
      return true;
    });

    const tList: TimelineEvent[] = [];
    const uList: TimelineEvent[] = [];
    const pList: TimelineEvent[] = [];

    for (const ev of filtered) {
      const end = ev.endDate || ev.startDate;
      if (ev.startDate <= today && today <= end) {
        tList.push(ev);
      } else if (ev.startDate > today) {
        uList.push(ev);
      } else {
        pList.push(ev);
      }
    }

    tList.sort((a, b) => a.startDate.localeCompare(b.startDate));
    uList.sort((a, b) => a.startDate.localeCompare(b.startDate));
    pList.sort((a, b) => b.startDate.localeCompare(a.startDate));

    return { todayEvents: tList, upcomingEvents: uList, pastEvents: pList };
  }, [visibleTimelineEvents, catFilter, query, today, subjectMap]);

  const renderEventRow = (ev: TimelineEvent, isPast = false) => {
    const sub = ev.subjectId ? subjectMap.get(ev.subjectId) : null;
    const slot = ev.timeSlot || "all_day";
    const diff = daysBetween(today, ev.startDate);
    const isPersonal = isPersonalTimelineEvent(ev);
    const isAutoGroupMeeting = ev.id.startsWith("te_auto_group_meeting_");
    const meetingMeta =
      ev.category === "meeting" ? parseMeetingDetails(ev.note) : null;
    const displayNote = meetingMeta
      ? meetingMeta.note
      : getDisplayEventNote(ev.note);
    const timeLabel = meetingMeta?.time || TIME_SLOT_META[slot].shortLabel;
    const rangeText =
      ev.endDate && ev.endDate !== ev.startDate
        ? `${formatDateVN(ev.startDate)} → ${formatDateVN(ev.endDate)}`
        : formatDateVN(ev.startDate);

    return (
      <div
        key={ev.id}
        onClick={() => openEditEvent(ev)}
        className={cn(
          "group flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 transition hover:border-surgical-400 hover:shadow-xs dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-sky-500/60",
          isPast && "opacity-70 hover:opacity-100"
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                "rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                CAT_PILL_STYLE[ev.category]
              )}
            >
              {TIMELINE_EVENT_META[ev.category]?.label || ev.category}
            </span>
            {isPersonal && (
              <span
                className="inline-flex items-center gap-0.5 rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                title="Chỉ hiện trên tài khoản cá nhân của bạn"
              >
                <Lock className="h-2.5 w-2.5" />
                Cá nhân
              </span>
            )}
            {sub && (
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {sub.name}
              </span>
            )}
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {rangeText} · {timeLabel}
            </span>
          </div>
          <p className="mt-1 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
            {ev.title}
          </p>
          {meetingMeta?.location && (
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs font-medium text-sky-700 dark:text-sky-300">
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="truncate">{meetingMeta.location}</span>
            </p>
          )}
          {displayNote && (
            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
              {displayNote}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!isPast && diff > 0 && (
            <span className="hidden rounded-lg bg-sky-500/15 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:text-sky-300 sm:inline-block">
              Còn {diff} ngày
            </span>
          )}
          {isAutoGroupMeeting ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openEditEvent(ev);
              }}
              title="Sửa giờ & địa điểm buổi họp"
              className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition hover:bg-sky-500/25 dark:bg-sky-500/20 dark:text-sky-300 dark:hover:bg-sky-500/30"
            >
              <Edit3 className="h-3 w-3" />
              <span className="hidden sm:inline">Sửa giờ/địa điểm</span>
            </button>
          ) : ev.id.startsWith("te_auto_") ? (
            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              Tự đồng bộ
            </span>
          ) : (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openEditEvent(ev);
                }}
                title="Sửa sự kiện"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteEvent(ev.id);
                }}
                title="Xóa sự kiện"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white">
            <CalendarClock className="h-5 w-5 text-surgical-600 dark:text-sky-400" />
            Timeline Lộ trình · {TRACK_META[activeTrack].shortLabel}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Bấm trực tiếp vào ngày hoặc sự kiện để thêm/sửa — mọi thay đổi tự
            động lưu &amp; đồng bộ ngay (hỗ trợ Ctrl+Z).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {saveNotice && (
            <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {saveNotice}
            </span>
          )}
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
            <Flag className="h-3.5 w-3.5" />
            <span>
              Thi BSNT: {remainingDays > 0 ? `còn ${remainingDays} ngày` : formatDateVN(trackExamDate)}
            </span>
          </div>
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setActiveView("upcoming")}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                activeView === "upcoming"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-sky-600 dark:text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              )}
            >
              Lịch sắp tới
            </button>
            <button
              type="button"
              onClick={() => setActiveView("roadmap")}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                activeView === "roadmap"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-sky-600 dark:text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              )}
            >
              Lộ trình đầy đủ
            </button>
          </div>
          {activeView === "upcoming" && (
            <>
              <button
                type="button"
                onClick={() => setShowPhases((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Layers className="h-3.5 w-3.5" />
                Giai đoạn ({visiblePhases.length})
              </button>
              <button
                type="button"
                onClick={() => openAddEvent()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-surgical-700 dark:bg-sky-600 dark:hover:bg-sky-500"
              >
                <Plus className="h-4 w-4" />
                Thêm sự kiện
              </button>
            </>
          )}
        </div>
      </div>

      {activeView === "roadmap" ? (
        <RoadmapPanel />
      ) : (
        <>

      {/* Collapsible Phases Bar */}
      {showPhases && (
        <div className="glass-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Các giai đoạn ôn thi
            </h2>
            <button
              type="button"
              onClick={openAddPhase}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm giai đoạn
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {visiblePhases.map((ph) => (
              <div
                key={ph.id}
                onClick={() => openEditPhase(ph)}
                className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50/70 p-3 transition hover:border-surgical-400 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-sky-500/60"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {ph.name}
                  </p>
                  <Edit3 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </div>
                <p className="mt-1 text-[11px] font-medium text-sky-600 dark:text-sky-400">
                  {formatDateVN(ph.startDate)} → {formatDateVN(ph.endDate)}
                </p>
                {ph.description && (
                  <p className="mt-1 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                    {ph.description}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Calendar */}
      <TimelineChart
        onAddForDate={(dateISO, slot) => openAddEvent(dateISO, slot)}
        onEditEvent={(ev) => openEditEvent(ev)}
        onEditExamPaper={() => router.push("/exams")}
        onEditSession={() => openAddEvent()}
        onEditPhase={(ph) => openEditPhase(ph)}
      />

      {/* Scientific Grouped Schedule List */}
      <div className="glass-card p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative min-w-[200px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm sự kiện, môn học..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCatFilter("all")}
              className={cn(
                "rounded-lg px-2.5 py-1 text-xs font-semibold transition",
                catFilter === "all"
                  ? "bg-surgical-600 text-white dark:bg-sky-600"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              )}
            >
              Tất cả ({visibleTimelineEvents.length})
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-semibold transition",
                  catFilter === cat
                    ? "bg-surgical-600 text-white dark:bg-sky-600"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                )}
              >
                {TIMELINE_EVENT_META[cat].label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-5">
          {/* Today */}
          {todayEvents.length > 0 && (
            <section>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                <Clock className="h-3.5 w-3.5" />
                Hôm nay ({todayEvents.length})
              </h3>
              <div className="space-y-2">
                {todayEvents.map((ev) => renderEventRow(ev, false))}
              </div>
            </section>
          )}

          {/* Upcoming */}
          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Sắp tới ({upcomingEvents.length})
            </h3>
            {upcomingEvents.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Chưa có sự kiện sắp tới. Bấm &ldquo;Thêm sự kiện&rdquo; hoặc bấm
                vào 1 ô ngày trên lịch để tạo nhanh.
              </p>
            ) : (
              <div className="space-y-2">
                {upcomingEvents.map((ev) => renderEventRow(ev, false))}
              </div>
            )}
          </section>

          {/* Past (Collapsible) */}
          {pastEvents.length > 0 && (
            <section>
              <button
                type="button"
                onClick={() => setShowPast((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
              >
                {showPast ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
                Đã qua ({pastEvents.length})
              </button>
              {showPast && (
                <div className="mt-2 space-y-2">
                  {pastEvents.map((ev) => renderEventRow(ev, true))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
        </>
      )}

      {/* Unified Add/Edit Event Modal */}
      {eventModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingEvent ? "Chỉnh sửa sự kiện" : "Thêm sự kiện vào Timeline"}
              </h3>
              <button
                type="button"
                onClick={() => setEventModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Tên sự kiện *
                </label>
                <input
                  required
                  autoFocus
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="VD: Ôn Ngoại Tiêu Hóa, Thi thử Sản, Sửa đề 2024..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Phạm vi hiển thị
                </label>
                {editingEvent &&
                (editingEvent.id.startsWith("te_dl_exam_") ||
                  editingEvent.id.startsWith("te_dl_note_")) ? (
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                    <Lock className="h-3.5 w-3.5 text-sky-500" />
                    Deadline cá nhân — chỉ hiện trên tài khoản của bạn
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEvIsPersonal(false)}
                      className={cn(
                        "inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition",
                        !evIsPersonal
                          ? "border-surgical-600 bg-surgical-600 text-white dark:border-sky-500 dark:bg-sky-600"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      )}
                    >
                      <Users className="h-3.5 w-3.5" />
                      Chung cả nhóm
                    </button>
                    <button
                      type="button"
                      onClick={() => setEvIsPersonal(true)}
                      className={cn(
                        "inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition",
                        evIsPersonal
                          ? "border-surgical-600 bg-surgical-600 text-white dark:border-sky-500 dark:bg-sky-600"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      )}
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Cá nhân (chỉ mình tôi)
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Phân loại
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setEvCategory(cat);
                        if (cat === "meeting") {
                          setEvIsPersonal(false);
                        } else if (cat === "study" || cat === "exam") {
                          setEvIsPersonal(true);
                        }
                      }}
                      className={cn(
                        "rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition",
                        evCategory === cat
                          ? "border-surgical-600 bg-surgical-600 text-white dark:border-sky-500 dark:bg-sky-600"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      )}
                    >
                      {TIMELINE_EVENT_META[cat].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Từ ngày *
                  </label>
                  <input
                    type="date"
                    required
                    value={evStartDate}
                    onChange={(e) => setEvStartDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Đến ngày (tuỳ chọn)
                  </label>
                  <input
                    type="date"
                    value={evEndDate}
                    min={evStartDate}
                    onChange={(e) => setEvEndDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Khung giờ
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {TIME_SLOTS.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setEvTimeSlot(slot)}
                        className={cn(
                          "rounded-lg border py-2 text-[11px] font-semibold transition",
                          evTimeSlot === slot
                            ? "border-surgical-600 bg-surgical-600 text-white dark:border-sky-500 dark:bg-sky-600"
                            : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        )}
                      >
                        {TIME_SLOT_META[slot].shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {evCategory === "meeting" && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 rounded-xl border border-sky-200/80 bg-sky-50/50 p-3 dark:border-sky-800/60 dark:bg-sky-950/30">
                  <div>
                    <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-sky-900 dark:text-sky-200">
                      <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                      Giờ họp
                    </label>
                    <input
                      type="time"
                      value={evMeetingTime}
                      onChange={(e) => {
                        const t = e.target.value;
                        setEvMeetingTime(t);
                        if (t) {
                          setEvTimeSlot(t < "12:00" ? "morning" : "afternoon");
                        }
                      }}
                      className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs outline-none focus:border-sky-500 dark:border-sky-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-sky-900 dark:text-sky-200">
                      <MapPin className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                      Địa điểm họp / Link
                    </label>
                    <input
                      type="text"
                      value={evMeetingLocation}
                      onChange={(e) => setEvMeetingLocation(e.target.value)}
                      placeholder="VD: Thư viện YDS, Google Meet, Café..."
                      className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs outline-none focus:border-sky-500 dark:border-sky-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Môn học liên quan
                </label>
                <SearchableSelect
                  value={evSubjectId}
                  onChange={setEvSubjectId}
                  options={subjectOptions}
                  placeholder="Chọn môn học..."
                  searchPlaceholder="Gõ tên môn học..."
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Ghi chú ngắn
                </label>
                <input
                  value={evNotes}
                  onChange={(e) => setEvNotes(e.target.value)}
                  placeholder={
                    evCategory === "meeting"
                      ? "Nội dung cần bàn, người chủ trì..."
                      : "Link họp, địa điểm, chương mục cần ôn..."
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {editingEvent &&
                editingEvent.id.startsWith("te_auto_group_meeting_") ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEventModalOpen(false);
                        router.push("/syllabus");
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Xem bài soạn
                    </button>
                    {state.timelineEvents.some((e) => e.id === editingEvent.id) && (
                      <button
                        type="button"
                        onClick={() => handleDeleteEvent(editingEvent.id)}
                        className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      >
                        Đặt lại mặc định
                      </button>
                    )}
                  </div>
                ) : editingEvent ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteEvent(editingEvent.id)}
                    className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEventModalOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-surgical-600 px-4 py-2 text-xs font-semibold text-white hover:bg-surgical-700 dark:bg-sky-600 dark:hover:bg-sky-500"
                  >
                    {editingEvent ? "Lưu thay đổi" : "Thêm ngay"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Compact Phase Modal */}
      {phaseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingPhase ? "Chỉnh sửa giai đoạn" : "Thêm giai đoạn ôn thi"}
              </h3>
              <button
                type="button"
                onClick={() => setPhaseModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSavePhase} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Tên giai đoạn *
                </label>
                <input
                  required
                  value={phName}
                  onChange={(e) => setPhName(e.target.value)}
                  placeholder="VD: Giai đoạn 1 — Tổng ôn nền tảng"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Từ ngày
                  </label>
                  <input
                    type="date"
                    required
                    value={phStart}
                    onChange={(e) => setPhStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Đến ngày
                  </label>
                  <input
                    type="date"
                    required
                    value={phEnd}
                    min={phStart}
                    onChange={(e) => setPhEnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Mục tiêu chính
                </label>
                <input
                  value={phGoal}
                  onChange={(e) => setPhGoal(e.target.value)}
                  placeholder="VD: Hoàn thành 100% bài Ngoại + Sản"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div className="flex items-center justify-between pt-2">
                {editingPhase ? (
                  <button
                    type="button"
                    onClick={() => {
                      deletePhase(editingPhase.id);
                      setPhaseModalOpen(false);
                      flashSaved("Đã xóa giai đoạn");
                    }}
                    className="text-xs font-semibold text-rose-500 hover:underline"
                  >
                    Xóa giai đoạn
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPhaseModalOpen(false)}
                    className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-surgical-600 px-4 py-2 text-xs font-semibold text-white dark:bg-sky-600"
                  >
                    Lưu
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

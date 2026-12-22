"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { cn, formatDateVN, getTodayISO } from "@/lib/utils";

export type GanttBarColor =
  | "slate"
  | "sky"
  | "rose"
  | "purple"
  | "emerald"
  | "amber";

export interface RoadmapGanttItem {
  id: string;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  color: GanttBarColor;
  note?: string;
}

export const DEFAULT_GANTT_BARS: RoadmapGanttItem[] = [
  {
    id: "g_first_review",
    title: "Sửa đề đầu tiên · Block 1 Sản Y6 (6 bài · 29/12)",
    startDate: "2026-12-21",
    endDate: "2026-12-29",
    color: "amber",
    note: "Block 1 (Sản Y6): THA thai kỳ, ĐTĐ thai kỳ, Bệnh tim, Cường giáp, VRT, COVID-19 và thai kỳ.",
  },
  {
    id: "g_gd1a",
    title: "GĐ1a · Block 2–8 Sản + 10 bài Ngoại (2 Sản – 1 Ngoại)",
    startDate: "2026-12-30",
    endDate: "2027-03-16",
    color: "sky",
    note: "Hết 10 bài Ngoại Tổng Quát + Block 1–8 Sản (27 bài Sản).",
  },
  {
    id: "g_gd1b",
    title: "GĐ1b · Dứt điểm Block 9–21 Sản (39 bài · 13 tuần)",
    startDate: "2027-03-17",
    endDate: "2027-06-15",
    color: "rose",
    note: "Block 9–12 Sản Y4, Block 13–18 Phụ khoa, Block 19 KHHGĐ, Block 20–21 Sơ sinh + đề Ngoại định kỳ.",
  },
  {
    id: "g_hoasinh",
    title: "Hóa sinh",
    startDate: "2027-06-16",
    endDate: "2027-07-06",
    color: "purple",
    note: "Chuyển hóa, enzym, xét nghiệm.",
  },
  {
    id: "g_sinhly",
    title: "Sinh lý",
    startDate: "2027-07-07",
    endDate: "2027-07-27",
    color: "purple",
    note: "Cơ chế bệnh sinh & điều hòa.",
  },
  {
    id: "g_toan",
    title: "Toán XSTK",
    startDate: "2027-07-28",
    endDate: "2027-08-17",
    color: "amber",
    note: "Xác suất, kiểm định & công thức.",
  },
  {
    id: "g_ditruyen",
    title: "Di truyền",
    startDate: "2027-08-18",
    endDate: "2027-09-07",
    color: "purple",
    note: "Quy luật, phả hệ & bất thường NST.",
  },
  {
    id: "g_giaiphau",
    title: "Giải phẫu",
    startDate: "2027-09-08",
    endDate: "2027-09-28",
    color: "purple",
    note: "Chi tiết vùng, mạch máu, thần kinh.",
  },
  {
    id: "g_gd3",
    title: "GĐ3 · Quét Vòng 2 & Tổng ôn luyện đề",
    startDate: "2027-09-29",
    endDate: "2028-10-15",
    color: "emerald",
    note: "Bẫy đề, phân độ, phác đồ & luyện đề tổng hợp hướng tới 10/2028.",
  },
  {
    id: "g_parallel",
    title: "NGOẠI + SẢN / NỘI + NHI (xuyên suốt)",
    startDate: "2026-12-21",
    endDate: "2028-10-15",
    color: "slate",
    note: "Đánh đề Ngoại–Sản định kỳ xuyên suốt toàn bộ lộ trình.",
  },
];

type ZoomKey = "year" | "half" | "quarter" | "month";

const ZOOM_CONFIG: Record<ZoomKey, { label: string; pxPerDay: number; stepDays: number }> = {
  year: { label: "Năm", pxPerDay: 3.4, stepDays: 90 },
  half: { label: "6 tháng", pxPerDay: 6.2, stepDays: 60 },
  quarter: { label: "Quý", pxPerDay: 11, stepDays: 30 },
  month: { label: "Tháng", pxPerDay: 22, stepDays: 14 },
};

const BAR_COLOR_STYLE: Record<
  GanttBarColor,
  { bar: string; dot: string; label: string }
> = {
  slate: {
    bar: "bg-slate-800/90 border-slate-600/80 text-slate-100 hover:bg-slate-700/95 dark:bg-slate-800/95 dark:border-slate-600/70 dark:text-slate-100",
    dot: "bg-slate-500",
    label: "Xám đậm",
  },
  sky: {
    bar: "bg-sky-600/90 border-sky-400/70 text-white hover:bg-sky-500 dark:bg-sky-900/80 dark:border-sky-500/60 dark:text-sky-100",
    dot: "bg-sky-400",
    label: "Xanh dương",
  },
  rose: {
    bar: "bg-rose-600/90 border-rose-400/70 text-white hover:bg-rose-500 dark:bg-rose-900/75 dark:border-rose-500/60 dark:text-rose-100",
    dot: "bg-rose-400",
    label: "Hồng / Đỏ",
  },
  purple: {
    bar: "bg-purple-600/90 border-purple-400/70 text-white hover:bg-purple-500 dark:bg-purple-900/75 dark:border-purple-500/60 dark:text-purple-100",
    dot: "bg-purple-400",
    label: "Tím",
  },
  emerald: {
    bar: "bg-emerald-600/90 border-emerald-400/70 text-white hover:bg-emerald-500 dark:bg-emerald-900/75 dark:border-emerald-500/60 dark:text-emerald-100",
    dot: "bg-emerald-400",
    label: "Xanh lá",
  },
  amber: {
    bar: "bg-amber-600/90 border-amber-400/70 text-white hover:bg-amber-500 dark:bg-amber-900/75 dark:border-amber-500/60 dark:text-amber-100",
    dot: "bg-amber-400",
    label: "Vàng cam",
  },
};

const COLOR_KEYS: GanttBarColor[] = [
  "slate",
  "sky",
  "rose",
  "purple",
  "emerald",
  "amber",
];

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

function diffDays(startISO: string, endISO: string): number {
  const a = parseISO(startISO);
  const b = parseISO(endISO);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

interface DragState {
  id: string;
  mode: "move" | "resize-start" | "resize-end";
  startX: number;
  origStart: string;
  origEnd: string;
  curStart: string;
  curEnd: string;
  moved: boolean;
}

interface NotionRoadmapTimelineProps {
  items: RoadmapGanttItem[];
  onChange: (next: RoadmapGanttItem[]) => void;
  onNotify?: (msg: string) => void;
}

export function NotionRoadmapTimeline({
  items,
  onChange,
  onNotify,
}: NotionRoadmapTimelineProps) {
  const today = getTodayISO();
  const [zoom, setZoom] = useState<ZoomKey>("year");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const didInitialScrollRef = useRef(false);

  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftStart, setDraftStart] = useState(today);
  const [draftEnd, setDraftEnd] = useState(toISO(addDays(parseISO(today), 30)));
  const [draftColor, setDraftColor] = useState<GanttBarColor>("sky");
  const [draftNote, setDraftNote] = useState("");

  const pxPerDay = ZOOM_CONFIG[zoom].pxPerDay;

  // Compute timeline range covering all items + today with generous padding
  const { rangeStartISO, totalDays, months, dayTicks } = useMemo(() => {
    let minISO = today;
    let maxISO = today;
    for (const it of items) {
      if (it.startDate && it.startDate < minISO) minISO = it.startDate;
      if (it.endDate && it.endDate > maxISO) maxISO = it.endDate;
    }
    const minDate = parseISO(minISO);
    const maxDate = parseISO(maxISO);
    const startDate = new Date(minDate.getFullYear(), minDate.getMonth() - 1, 1);
    const endDate = new Date(maxDate.getFullYear(), maxDate.getMonth() + 3, 0);
    const rStart = toISO(startDate);
    const rEnd = toISO(endDate);
    const tDays = Math.max(90, diffDays(rStart, rEnd) + 1);

    const monthList: Array<{
      key: string;
      label: string;
      leftPx: number;
      widthPx: number;
    }> = [];
    let curM = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    while (curM <= endDate) {
      const mStartISO = toISO(curM);
      const nextM = new Date(curM.getFullYear(), curM.getMonth() + 1, 1);
      const daysInM = diffDays(mStartISO, toISO(nextM));
      const offsetDays = diffDays(rStart, mStartISO);
      monthList.push({
        key: `${curM.getFullYear()}-${curM.getMonth() + 1}`,
        label: `Th${curM.getMonth() + 1} ${curM.getFullYear()}`,
        leftPx: offsetDays * pxPerDay,
        widthPx: daysInM * pxPerDay,
      });
      curM = nextM;
    }

    const tickList: Array<{ key: string; label: string; leftPx: number; isMonthStart: boolean }> = [];
    const tickInterval = zoom === "year" ? 14 : zoom === "half" ? 7 : zoom === "quarter" ? 7 : 2;
    let dCursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    while (dCursor <= endDate) {
      const dISO = toISO(dCursor);
      const off = diffDays(rStart, dISO);
      const dom = dCursor.getDate();
      const show =
        zoom === "month"
          ? dom === 1 || dom % 2 === 1
          : dom === 1 || (tickInterval === 7 ? dom === 8 || dom === 15 || dom === 22 : dom === 15);
      if (show) {
        tickList.push({
          key: dISO,
          label: String(dom),
          leftPx: off * pxPerDay,
          isMonthStart: dom === 1,
        });
      }
      dCursor = addDays(dCursor, 1);
    }

    return {
      rangeStartISO: rStart,
      totalDays: tDays,
      months: monthList,
      dayTicks: tickList,
    };
  }, [items, today, pxPerDay, zoom]);

  const totalWidthPx = Math.max(720, Math.round(totalDays * pxPerDay));
  const todayOffsetPx = diffDays(rangeStartISO, today) * pxPerDay;

  const scrollToToday = (smooth = true) => {
    const el = scrollRef.current;
    if (!el) return;
    const target = Math.max(0, todayOffsetPx - Math.min(180, el.clientWidth * 0.2));
    el.scrollTo({ left: target, behavior: smooth ? "smooth" : "auto" });
  };

  useEffect(() => {
    if (!didInitialScrollRef.current && scrollRef.current) {
      didInitialScrollRef.current = true;
      scrollToToday(false);
    }
  });

  // Pointer drag & resize handling
  useEffect(() => {
    if (!drag) return;
    dragRef.current = drag;

    const handleMove = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      const dx = e.clientX - cur.startX;
      if (!cur.moved && Math.abs(dx) < 4) return;
      const deltaDays = Math.round(dx / pxPerDay);
      let nextStart = cur.origStart;
      let nextEnd = cur.origEnd;

      if (cur.mode === "move") {
        nextStart = toISO(addDays(parseISO(cur.origStart), deltaDays));
        nextEnd = toISO(addDays(parseISO(cur.origEnd), deltaDays));
      } else if (cur.mode === "resize-start") {
        const cand = toISO(addDays(parseISO(cur.origStart), deltaDays));
        nextStart = cand <= cur.origEnd ? cand : cur.origEnd;
      } else if (cur.mode === "resize-end") {
        const cand = toISO(addDays(parseISO(cur.origEnd), deltaDays));
        nextEnd = cand >= cur.origStart ? cand : cur.origStart;
      }

      const updated: DragState = {
        ...cur,
        curStart: nextStart,
        curEnd: nextEnd,
        moved: true,
      };
      dragRef.current = updated;
      setDrag(updated);
    };

    const handleUp = () => {
      const finalDrag = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!finalDrag) return;
      if (!finalDrag.moved) {
        const clicked = itemsRef.current.find((x) => x.id === finalDrag.id);
        if (clicked) openEditModal(clicked);
        return;
      }
      if (
        finalDrag.curStart !== finalDrag.origStart ||
        finalDrag.curEnd !== finalDrag.origEnd
      ) {
        onChange(
          itemsRef.current.map((x) =>
            x.id === finalDrag.id
              ? { ...x, startDate: finalDrag.curStart, endDate: finalDrag.curEnd }
              : x
          )
        );
        onNotify?.("Đã cập nhật thời gian trên sơ đồ");
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [drag !== null, pxPerDay, onChange, onNotify]);

  const openAddModal = () => {
    setEditingId(null);
    setDraftTitle("");
    setDraftStart(today);
    setDraftEnd(toISO(addDays(parseISO(today), 30)));
    setDraftColor("sky");
    setDraftNote("");
    setModalOpen(true);
  };

  const openEditModal = (it: RoadmapGanttItem) => {
    setEditingId(it.id);
    setDraftTitle(it.title);
    setDraftStart(it.startDate);
    setDraftEnd(it.endDate);
    setDraftColor(it.color);
    setDraftNote(it.note || "");
    setModalOpen(true);
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim() || !draftStart) return;
    const cleanEnd = draftEnd && draftEnd >= draftStart ? draftEnd : draftStart;
    if (editingId) {
      onChange(
        items.map((x) =>
          x.id === editingId
            ? {
                ...x,
                title: draftTitle.trim(),
                startDate: draftStart,
                endDate: cleanEnd,
                color: draftColor,
                note: draftNote.trim(),
              }
            : x
        )
      );
      onNotify?.("Đã lưu thanh lộ trình");
    } else {
      onChange([
        ...items,
        {
          id: `g_${Date.now()}`,
          title: draftTitle.trim(),
          startDate: draftStart,
          endDate: cleanEnd,
          color: draftColor,
          note: draftNote.trim(),
        },
      ]);
      onNotify?.("Đã thêm mục mới vào sơ đồ");
    }
    setModalOpen(false);
  };

  const handleDelete = (id: string) => {
    onChange(items.filter((x) => x.id !== id));
    setModalOpen(false);
    onNotify?.("Đã xóa mục khỏi sơ đồ");
  };

  const moveRow = (id: string, dir: -1 | 1) => {
    const idx = items.findIndex((x) => x.id === id);
    if (idx < 0) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    const copy = [...items];
    const [removed] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, removed);
    onChange(copy);
  };

  const scrollByStep = (dir: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({
      left: dir * ZOOM_CONFIG[zoom].stepDays * pxPerDay,
      behavior: "smooth",
    });
  };

  return (
    <section className="glass-card overflow-hidden p-0">
      {/* Notion-style Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 px-4 py-3 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white sm:text-base">
            Sơ đồ Lộ trình trực quan (Timeline)
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Kéo thanh để dời ngày · Kéo 2 đầu thanh để co giãn · Bấm vào thanh để sửa tên &amp; màu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Scale selector */}
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-900">
            {(Object.keys(ZOOM_CONFIG) as ZoomKey[]).map((zk) => (
              <button
                key={zk}
                type="button"
                onClick={() => setZoom(zk)}
                className={cn(
                  "rounded-md px-2 py-1 transition",
                  zoom === zk
                    ? "bg-white text-slate-900 shadow-xs dark:bg-sky-600 dark:text-white"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                )}
              >
                {ZOOM_CONFIG[zk].label}
              </button>
            ))}
          </div>

          {/* < Hôm nay > */}
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => scrollByStep(-1)}
              className="rounded-l-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Cuộn về trước"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => scrollToToday(true)}
              className="border-x border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={() => scrollByStep(1)}
              className="rounded-r-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Cuộn về sau"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm mục
          </button>
        </div>
      </div>

      {/* Horizontal Scrollable Gantt Canvas */}
      <div
        ref={scrollRef}
        className="relative overflow-x-auto select-none bg-slate-50/40 dark:bg-[#0d182b]"
      >
        <div
          className="relative"
          style={{ width: `${totalWidthPx}px` }}
        >
          {/* Month & Day Header */}
          <div className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/95 backdrop-blur-xs dark:border-slate-800 dark:bg-[#111f36]/95">
            {/* Months row */}
            <div className="relative h-7">
              {months.map((m) => (
                <div
                  key={m.key}
                  style={{ left: `${m.leftPx}px`, width: `${m.widthPx}px` }}
                  className="absolute top-0 bottom-0 flex items-center border-l border-slate-200/70 px-2 text-xs font-bold text-slate-800 dark:border-slate-800/90 dark:text-slate-100"
                >
                  <span className="truncate">{m.label}</span>
                </div>
              ))}
            </div>
            {/* Day numbers row */}
            <div className="relative h-6 border-t border-slate-100 dark:border-slate-800/70">
              {dayTicks.map((tk) => (
                <div
                  key={tk.key}
                  style={{ left: `${tk.leftPx}px` }}
                  className="absolute top-0 bottom-0 flex items-center pl-1 text-[10px] font-medium text-slate-400 dark:text-slate-500"
                >
                  {tk.label}
                </div>
              ))}
              {/* Today pill in header */}
              <div
                style={{ left: `${todayOffsetPx}px` }}
                className="pointer-events-none absolute top-1/2 z-30 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500 px-1.5 py-0.2 text-[9px] font-bold text-white shadow-xs"
              >
                {formatDateVN(today).slice(0, 5)}
              </div>
            </div>
          </div>

          {/* Vertical Grid Lines + Today Red Line + Bars */}
          <div className="relative py-3">
            {/* Month vertical grid lines */}
            {months.map((m) => (
              <div
                key={`grid_${m.key}`}
                style={{ left: `${m.leftPx}px` }}
                className="pointer-events-none absolute top-0 bottom-0 border-l border-slate-200/60 dark:border-slate-800/70"
              />
            ))}

            {/* Today vertical red line */}
            <div
              style={{ left: `${todayOffsetPx}px` }}
              className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] bg-rose-500/80"
            />

            {/* Rows */}
            <div className="relative z-10 space-y-2">
              {items.map((it) => {
                const isDraggingThis = drag?.id === it.id;
                const effStart = isDraggingThis ? drag.curStart : it.startDate;
                const effEnd = isDraggingThis ? drag.curEnd : it.endDate;
                const leftPx = diffDays(rangeStartISO, effStart) * pxPerDay;
                const spanDays = Math.max(1, diffDays(effStart, effEnd) + 1);
                const widthPx = Math.max(48, spanDays * pxPerDay);
                const style = BAR_COLOR_STYLE[it.color] || BAR_COLOR_STYLE.slate;

                return (
                  <div key={it.id} className="relative h-10">
                    <div
                      style={{
                        left: `${leftPx}px`,
                        width: `${widthPx}px`,
                      }}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.stopPropagation();
                        setDrag({
                          id: it.id,
                          mode: "move",
                          startX: e.clientX,
                          origStart: it.startDate,
                          origEnd: it.endDate,
                          curStart: it.startDate,
                          curEnd: it.endDate,
                          moved: false,
                        });
                      }}
                      title={`${it.title}\n${formatDateVN(effStart)} → ${formatDateVN(effEnd)}${it.note ? `\n${it.note}` : ""}`}
                      className={cn(
                        "group/bar absolute top-0.5 bottom-0.5 flex items-center rounded-lg border px-2.5 text-xs font-semibold shadow-xs transition-shadow cursor-grab active:cursor-grabbing",
                        style.bar,
                        isDraggingThis && "z-30 ring-2 ring-sky-400 shadow-lg opacity-95"
                      )}
                    >
                      {/* Left resize handle */}
                      <div
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.stopPropagation();
                          setDrag({
                            id: it.id,
                            mode: "resize-start",
                            startX: e.clientX,
                            origStart: it.startDate,
                            origEnd: it.endDate,
                            curStart: it.startDate,
                            curEnd: it.endDate,
                            moved: false,
                          });
                        }}
                        className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize rounded-l-lg hover:bg-white/25"
                        title="Kéo để đổi ngày bắt đầu"
                      />

                      <span className="truncate pointer-events-none">
                        {it.title}
                      </span>

                      {/* Right resize handle */}
                      <div
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.stopPropagation();
                          setDrag({
                            id: it.id,
                            mode: "resize-end",
                            startX: e.clientX,
                            origStart: it.startDate,
                            origEnd: it.endDate,
                            curStart: it.startDate,
                            curEnd: it.endDate,
                            moved: false,
                          });
                        }}
                        className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize rounded-r-lg hover:bg-white/25"
                        title="Kéo để đổi ngày kết thúc"
                      />

                      {/* Live floating date tooltip while dragging */}
                      {isDraggingThis && drag.moved && (
                        <div className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-950 px-2 py-0.5 font-mono text-[10px] font-bold text-white shadow-lg">
                          {formatDateVN(effStart)} → {formatDateVN(effEnd)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Footer quick add row */}
      <div className="flex items-center justify-between border-t border-slate-200/80 bg-white/60 px-4 py-2 dark:border-slate-800 dark:bg-slate-900/40">
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-sky-600 dark:text-slate-400 dark:hover:text-sky-400"
        >
          <Plus className="h-3.5 w-3.5" />
          Thêm thanh mới vào sơ đồ
        </button>
        <span className="text-[11px] text-slate-400">
          {items.length} mục trên sơ đồ
        </span>
      </div>

      {/* Add / Edit Bar Modal */}
      {modalOpen && (
        <div
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="mb-4 flex items-center justify-between">
              <h4 className="text-base font-bold text-slate-900 dark:text-white">
                {editingId ? "Chỉnh sửa mục lộ trình" : "Thêm mục vào sơ đồ"}
              </h4>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Tên mục *
                </label>
                <input
                  required
                  autoFocus
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="VD: Hóa sinh, Giải phẫu, Ôn VSTEP..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Từ ngày *
                  </label>
                  <input
                    type="date"
                    required
                    value={draftStart}
                    onChange={(e) => setDraftStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Đến ngày *
                  </label>
                  <input
                    type="date"
                    required
                    min={draftStart}
                    value={draftEnd}
                    onChange={(e) => setDraftEnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Màu sắc
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {COLOR_KEYS.map((ck) => (
                    <button
                      key={ck}
                      type="button"
                      onClick={() => setDraftColor(ck)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition",
                        draftColor === ck
                          ? "border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-200"
                          : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      )}
                    >
                      <span className={cn("h-2.5 w-2.5 rounded-full", BAR_COLOR_STYLE[ck].dot)} />
                      {BAR_COLOR_STYLE[ck].label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Ghi chú ngắn
                </label>
                <input
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Mục tiêu hoặc lưu ý của giai đoạn này..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {editingId ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveRow(editingId, -1)}
                      title="Đưa lên trên"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveRow(editingId, 1)}
                      title="Đưa xuống dưới"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(editingId)}
                      className="ml-1 inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Xóa
                    </button>
                  </div>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
                  >
                    {editingId ? "Lưu" : "Thêm"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

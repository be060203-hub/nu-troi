"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Edit3,
  Plus,
  RotateCcw,
  Trash2,
  Undo2,
  X,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DEFAULT_GANTT_BARS,
  NotionRoadmapTimeline,
  type RoadmapGanttItem,
} from "./NotionRoadmapTimeline";

type WeekType = "san" | "ngoai" | "combo";
type PhaseId = "gd1a" | "gd1b";
type RoadmapFilter =
  | "all"
  | "gd1a"
  | "gd1b"
  | "gd2"
  | "gd3"
  | "schedule"
  | "materials";

interface RoadmapWeek {
  id: string;
  label: string;
  dates: string;
  type: WeekType;
  phase: PhaseId;
  content: string;
  remain: string;
  done?: boolean;
}

interface RoadmapOverviewPhase {
  id: "gd1a" | "gd1b" | "gd2" | "gd3";
  badge: string;
  duration: string;
  title: string;
  dateRange: string;
  desc: string;
}

interface RoadmapMaterialGroup {
  id: string;
  title: string;
  badge: string;
  accent: "rose" | "sky" | "emerald";
  items: string[];
}

interface RoadmapSubjectItem {
  id: string;
  name: string;
  desc: string;
  accent: "purple" | "sky";
}

interface RoadmapGd3Card {
  id: string;
  title: string;
  desc: string;
}

interface RoadmapData {
  statusBadge: string;
  title: string;
  subtitle: string;
  kpi1Label: string;
  kpi1Value: string;
  kpi1Unit: string;
  kpi1Sub: string;
  kpi2Label: string;
  kpi2Value: string;
  kpi2Unit: string;
  kpi2Sub: string;
  kpi3Label: string;
  kpi3Value: string;
  kpi3Sub: string;
  kpi4Label: string;
  kpi4Value: string;
  kpi4Sub: string;
  overviewPhases: RoadmapOverviewPhase[];
  weeks: RoadmapWeek[];
  materials: RoadmapMaterialGroup[];
  gd2DateRange: string;
  gd2Title: string;
  gd2Intro: string;
  gd2Subjects: RoadmapSubjectItem[];
  gd2Reminder: string;
  gd3DateRange: string;
  gd3Title: string;
  gd3Cards: RoadmapGd3Card[];
  ganttBars?: RoadmapGanttItem[];
}

const ROADMAP_STORAGE_KEY = "nu_troi_bsnt_roadmap_v1";
const LEGACY_DONE_KEY = "nu_troi_bsnt_25weeks_done";

const DEFAULT_ROADMAP: RoadmapData = {
  statusBadge: "Đã thống nhất nhịp độ song song 2 tuần Sản – 1 tuần Ngoại",
  title: "Lộ trình Ôn thi BSNT 2026–2028",
  subtitle: "Nhóm Nụ Trối · ĐHYK Phạm Ngọc Thạch · Mục tiêu kỳ thi 10/2028",
  kpi1Label: "75 bài GĐ1",
  kpi1Value: "75",
  kpi1Unit: "bài",
  kpi1Sub: "65 Sản + 10 Ngoại",
  kpi2Label: "25 tuần GĐ1",
  kpi2Value: "25",
  kpi2Unit: "tuần (3 bài/tuần)",
  kpi2Sub: "21/12/2026 – 13/06/2027",
  kpi3Label: "5 môn GĐ2",
  kpi3Value: "Hóa sinh → Sinh lý → Toán XSTK → Di truyền → Giải phẫu",
  kpi3Sub: "+ Đánh đề Ngoại–Sản hàng tuần",
  kpi4Label: "Quy tắc soạn đề",
  kpi4Value: "Quét hết các năm",
  kpi4Sub: "Không chừa đề nào → Gửi Dương up web",
  overviewPhases: [
    {
      id: "gd1a",
      badge: "GĐ1a",
      duration: "12 tuần",
      title: "Chu kỳ 2 Sản – 1 Ngoại",
      dateRange: "21/12/2026 – 14/03/2027",
      desc: "Hết 10 bài Ngoại + 26 bài Sản (3 bài/tuần).",
    },
    {
      id: "gd1b",
      badge: "GĐ1b",
      duration: "13 tuần",
      title: "Dứt điểm 39 bài Sản",
      dateRange: "15/03/2027 – 13/06/2027",
      desc: "3 bài Sản/tuần + đánh đề Ngoại định kỳ.",
    },
    {
      id: "gd2",
      badge: "GĐ2",
      duration: "~14 tuần",
      title: "5 Môn Cơ sở & Toán",
      dateRange: "14/06/2027 – 09/2027",
      desc: "Hóa sinh → Sinh lý → Toán → Di truyền → Giải phẫu.",
    },
    {
      id: "gd3",
      badge: "GĐ3",
      duration: "~13 tháng",
      title: "Quét Vòng 2 & Tổng ôn",
      dateRange: "09/2027 – 10/2028",
      desc: "Bẫy đề, phân độ, phác đồ & luyện đề t��ng hợp.",
    },
  ],
  weeks: [
    { id: "T1", label: "T1", dates: "21/12 – 27/12/2026", type: "san", phase: "gd1a", content: "Sản (3 bài)", remain: "10 / 62" },
    { id: "T2", label: "T2", dates: "28/12 – 03/01/2027", type: "san", phase: "gd1a", content: "Sản (3 bài)", remain: "10 / 59" },
    { id: "T3", label: "T3", dates: "04/01 – 10/01/2027", type: "ngoai", phase: "gd1a", content: "Ngoại (3 bài)", remain: "7 / 59" },
    { id: "T4", label: "T4", dates: "11/01 – 17/01/2027", type: "san", phase: "gd1a", content: "Sản (3 bài)", remain: "7 / 56" },
    { id: "T5", label: "T5", dates: "18/01 – 24/01/2027", type: "san", phase: "gd1a", content: "Sản (3 bài)", remain: "7 / 53" },
    { id: "T6", label: "T6", dates: "25/01 – 31/01/2027", type: "ngoai", phase: "gd1a", content: "Ngoại (3 bài)", remain: "4 / 53" },
    { id: "T7", label: "T7", dates: "01/02 – 07/02/2027", type: "san", phase: "gd1a", content: "Sản (3 bài)", remain: "4 / 50" },
    { id: "T8", label: "T8", dates: "08/02 – 14/02/2027", type: "san", phase: "gd1a", content: "Sản (3 bài)", remain: "4 / 47" },
    { id: "T9", label: "T9", dates: "15/02 – 21/02/2027", type: "ngoai", phase: "gd1a", content: "Ngoại (3 bài)", remain: "1 / 47" },
    { id: "T10", label: "T10", dates: "22/02 – 28/02/2027", type: "san", phase: "gd1a", content: "Sản (3 bài)", remain: "1 / 44" },
    { id: "T11", label: "T11", dates: "01/03 – 07/03/2027", type: "san", phase: "gd1a", content: "Sản (3 bài)", remain: "1 / 41" },
    { id: "T12", label: "T12", dates: "08/03 – 14/03/2027", type: "combo", phase: "gd1a", content: "1 Ngoại (hết 10/10) + 2 Sản", remain: "0 / 39" },
    { id: "T13", label: "T13", dates: "15/03 – 21/03/2027", type: "san", phase: "gd1b", content: "Sản (3 bài) + đề Ngoại định kỳ", remain: "0 / 36" },
    { id: "T14", label: "T14", dates: "22/03 – 28/03/2027", type: "san", phase: "gd1b", content: "Sản (3 bài) + đề Ngoại định kỳ", remain: "0 / 33" },
    { id: "T15", label: "T15", dates: "29/03 – 04/04/2027", type: "san", phase: "gd1b", content: "Sản (3 bài) + đề Ngoại định kỳ", remain: "0 / 30" },
    { id: "T16", label: "T16", dates: "05/04 – 11/04/2027", type: "san", phase: "gd1b", content: "Sản (3 bài) + đề Ngoại định kỳ", remain: "0 / 27" },
    { id: "T17", label: "T17", dates: "12/04 – 18/04/2027", type: "san", phase: "gd1b", content: "Sản (3 bài) + đề Ngoại định kỳ", remain: "0 / 24" },
    { id: "T18", label: "T18", dates: "19/04 – 25/04/2027", type: "san", phase: "gd1b", content: "Sản (3 bài) + đề Ngoại định kỳ", remain: "0 / 21" },
    { id: "T19", label: "T19", dates: "26/04 – 02/05/2027", type: "san", phase: "gd1b", content: "Sản (3 bài) + đề Ngoại định kỳ", remain: "0 / 18" },
    { id: "T20", label: "T20", dates: "03/05 – 09/05/2027", type: "san", phase: "gd1b", content: "Sản (3 bài) + đề Ngoại định kỳ", remain: "0 / 15" },
    { id: "T21", label: "T21", dates: "10/05 – 16/05/2027", type: "san", phase: "gd1b", content: "Sản (3 bài) + đề Ngoại định kỳ", remain: "0 / 12" },
    { id: "T22", label: "T22", dates: "17/05 – 23/05/2027", type: "san", phase: "gd1b", content: "Sản (3 bài) + đề Ngoại định kỳ", remain: "0 / 9" },
    { id: "T23", label: "T23", dates: "24/05 – 30/05/2027", type: "san", phase: "gd1b", content: "Sản (3 bài) + đề Ngoại định kỳ", remain: "0 / 6" },
    { id: "T24", label: "T24", dates: "31/05 – 06/06/2027", type: "san", phase: "gd1b", content: "Sản (3 bài) + đề Ngoại định kỳ", remain: "0 / 3" },
    { id: "T25", label: "T25", dates: "07/06 – 13/06/2027", type: "san", phase: "gd1b", content: "Sản (3 bài) — Xong GĐ1!", remain: "0 / 0" },
  ],
  materials: [
    {
      id: "mat_san",
      title: "Sản Phụ Khoa",
      badge: "65 bài",
      accent: "rose",
      items: [
        "Sách giáo trình Sản PNT",
        "Slide trường",
        "Phác đồ BV Hùng Vương",
        "Phác đồ BV Từ Dũ",
      ],
    },
    {
      id: "mat_ngoai",
      title: "Ngoại Tổng Quát",
      badge: "10 bài còn lại",
      accent: "sky",
      items: [
        "Điều trị Ngoại PNT 2023",
        "Bệnh học Ngoại PNT 2023",
        "Sách Ngoại khoa Tiêu hóa YDS",
        "Slide trường",
      ],
    },
    {
      id: "mat_rules",
      title: "Quy tắc tổng hợp đề",
      badge: "Bắt buộc",
      accent: "emerald",
      items: [
        "Quét và soạn HẾT các năm, không chừa đề nào.",
        "Ghi rõ đề và nguồn đề (tên đề, số câu/vị trí, link Drive).",
        "Hoàn thiện gửi cho Dương upload lên web Nụ Trối.",
      ],
    },
  ],
  gd2DateRange: "14/06/2027 – 09/2027",
  gd2Title: "GĐ2: 5 Môn Cơ sở & Toán XSTK + Đánh đề Ngoại–Sản định kỳ",
  gd2Intro: "Học lần lượt theo đúng thứ tự 5 môn dưới đây để xây nền vững trước khi bước vào vòng 2:",
  gd2Subjects: [
    { id: "s1", name: "Hóa sinh", desc: "Chuyển hóa, enzym, xét nghiệm", accent: "purple" },
    { id: "s2", name: "Sinh lý", desc: "Cơ chế bệnh sinh & điều hòa", accent: "purple" },
    { id: "s3", name: "Toán XSTK", desc: "Xác suất, kiểm định & công thức", accent: "sky" },
    { id: "s4", name: "Di truyền", desc: "Quy luật, phả hệ & bất thường NST", accent: "purple" },
    { id: "s5", name: "Giải phẫu", desc: "Chi tiết vùng, mạch máu, thần kinh", accent: "purple" },
  ],
  gd2Reminder:
    "Song song suốt GĐ2, cả nhóm duy trì đánh định kỳ 1–2 đề Ngoại–Sản mỗi tuần để không quên kiến thức và giữ phản xạ làm bài.",
  gd3DateRange: "09/2027 – 10/2028",
  gd3Title: "GĐ3: Quét Vòng 2 Ngoại–Sản & Tổng ôn luyện đề",
  gd3Cards: [
    {
      id: "c1",
      title: "Quét Vòng 2 Ngoại–Sản",
      desc: "Tổng hợp bẫy đề, phân độ bệnh lý, chỉ định phẫu thuật & phác đồ điều trị chuẩn theo BV Hùng Vương, Từ Dũ, PNT.",
    },
    {
      id: "c2",
      title: "Sửa đề & Phản biện nhóm",
      desc: "Thảo luận các câu hỏi tranh cãi từ bộ đề tất cả các năm đã upload lên web Nụ Trối.",
    },
    {
      id: "c3",
      title: "Luyện đề tổng hợp nước rút",
      desc: "Bấm giờ sát cấu trúc đề thi thật BSNT, rà soát sổ tay lỗi sai hướng tới mục tiêu 10/2028.",
    },
  ],
  ganttBars: DEFAULT_GANTT_BARS,
};

function loadInitialRoadmap(): RoadmapData {
  try {
    const raw = localStorage.getItem(ROADMAP_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RoadmapData>;
      if (parsed && Array.isArray(parsed.weeks) && Array.isArray(parsed.materials)) {
        return { ...DEFAULT_ROADMAP, ...parsed };
      }
    }
    // Migrate completion checkboxes if user already used the standalone HTML roadmap
    const legacyRaw = localStorage.getItem(LEGACY_DONE_KEY);
    if (legacyRaw) {
      const doneMap = JSON.parse(legacyRaw) as Record<string, boolean>;
      return {
        ...DEFAULT_ROADMAP,
        weeks: DEFAULT_ROADMAP.weeks.map((w) => ({
          ...w,
          done: Boolean(doneMap[w.id]),
        })),
      };
    }
  } catch {
    // ignore storage errors
  }
  return JSON.parse(JSON.stringify(DEFAULT_ROADMAP)) as RoadmapData;
}

const FILTER_TABS: Array<{ id: RoadmapFilter; label: string }> = [
  { id: "all", label: "Tất cả" },
  { id: "gd1a", label: "GĐ1a (Song song)" },
  { id: "gd1b", label: "GĐ1b (Dứt điểm Sản)" },
  { id: "gd2", label: "GĐ2 (Cơ sở & Toán)" },
  { id: "gd3", label: "GĐ3 (Vòng 2)" },
  { id: "schedule", label: "Lịch 25 tuần chi tiết" },
  { id: "materials", label: "Tài liệu & Quy tắc" },
];

const OVERVIEW_COLOR: Record<
  "gd1a" | "gd1b" | "gd2" | "gd3",
  { border: string; badge: string; bar: string }
> = {
  gd1a: {
    border: "border-sky-400/40 hover:border-sky-400",
    badge: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
    bar: "bg-sky-400",
  },
  gd1b: {
    border: "border-rose-400/40 hover:border-rose-400",
    badge: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
    bar: "bg-rose-400",
  },
  gd2: {
    border: "border-purple-400/40 hover:border-purple-400",
    badge: "bg-purple-500/15 text-purple-700 dark:text-purple-300",
    bar: "bg-purple-400",
  },
  gd3: {
    border: "border-emerald-400/40 hover:border-emerald-400",
    badge: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    bar: "bg-emerald-400",
  },
};

const MAT_COLOR: Record<
  "rose" | "sky" | "emerald",
  { border: string; title: string; badge: string; dot: string }
> = {
  rose: {
    border: "border-rose-500/35",
    title: "text-rose-600 dark:text-rose-400",
    badge: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
    dot: "text-rose-500 dark:text-rose-400",
  },
  sky: {
    border: "border-sky-500/35",
    title: "text-sky-600 dark:text-sky-400",
    badge: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
    dot: "text-sky-500 dark:text-sky-400",
  },
  emerald: {
    border: "border-emerald-500/35",
    title: "text-emerald-600 dark:text-emerald-400",
    badge: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    dot: "text-emerald-500 dark:text-emerald-400",
  },
};

export function RoadmapPanel() {
  const [data, setData] = useState<RoadmapData>(() =>
    JSON.parse(JSON.stringify(DEFAULT_ROADMAP))
  );
  const [hydrated, setHydrated] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [filter, setFilter] = useState<RoadmapFilter>("all");
  const [gd2Open, setGd2Open] = useState(true);
  const [gd3Open, setGd3Open] = useState(true);
  const [history, setHistory] = useState<RoadmapData[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [newMatItems, setNewMatItems] = useState<Record<string, string>>({});
  const scheduleRef = useRef<HTMLElement | null>(null);
  const gd2Ref = useRef<HTMLElement | null>(null);
  const gd3Ref = useRef<HTMLElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2000);
  };

  useEffect(() => {
    setData(loadInitialRoadmap());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(ROADMAP_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore storage errors
    }
  }, [data, hydrated]);

  const commitChange = (updater: (prev: RoadmapData) => RoadmapData) => {
    setData((prev) => {
      const snapshot = JSON.parse(JSON.stringify(prev)) as RoadmapData;
      setHistory((h) => [...h.slice(-29), snapshot]);
      return updater(prev);
    });
  };

  const handleUndo = () => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const last = h[h.length - 1];
      setData(last);
      flash("Đã hoàn tác thay đổi gần nhất");
      return h.slice(0, -1);
    });
  };

  const handleResetDefault = () => {
    if (
      !window.confirm(
        "Khôi phục toàn bộ lộ trình về bản gốc mặc định? (Bấm Hoàn tác để quay lại nếu nhầm.)"
      )
    ) {
      return;
    }
    commitChange(() => JSON.parse(JSON.stringify(DEFAULT_ROADMAP)) as RoadmapData);
    flash("Đã khôi phục lộ trình mặc định");
  };

  const doneCount = useMemo(
    () => data.weeks.filter((w) => Boolean(w.done)).length,
    [data.weeks]
  );
  const totalWeeks = data.weeks.length;
  const pct = totalWeeks > 0 ? Math.round((doneCount / totalWeeks) * 100) : 0;

  const visibleWeeks = useMemo(() => {
    if (filter === "gd1a" || filter === "gd1b") {
      return data.weeks.filter((w) => w.phase === filter);
    }
    return data.weeks;
  }, [data.weeks, filter]);

  const showSchedule = ["all", "gd1a", "gd1b", "schedule"].includes(filter);
  const showMaterials = ["all", "materials"].includes(filter);
  const showGd2 = ["all", "gd2"].includes(filter);
  const showGd3 = ["all", "gd3"].includes(filter);

  const selectOverviewPhase = (id: RoadmapOverviewPhase["id"]) => {
    setFilter(id);
    if (id === "gd2") setGd2Open(true);
    if (id === "gd3") setGd3Open(true);
    setTimeout(() => {
      const target =
        id === "gd2" ? gd2Ref.current : id === "gd3" ? gd3Ref.current : scheduleRef.current;
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 40);
  };

  const addWeek = () => {
    const nextIdx = data.weeks.length + 1;
    const id = `T${nextIdx}_${Date.now()}`;
    commitChange((prev) => ({
      ...prev,
      weeks: [
        ...prev.weeks,
        {
          id,
          label: `T${nextIdx}`,
          dates: "Chọn thời gian...",
          type: "san",
          phase: filter === "gd1b" ? "gd1b" : "gd1a",
          content: "Nội dung tuần mới",
          remain: "0 / 0",
          done: false,
        },
      ],
    }));
    flash("Đã thêm 1 tuần mới");
  };

  const inputCls =
    "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0 flex-1 space-y-1">
          {isEditing ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                value={data.title}
                onChange={(e) =>
                  commitChange((prev) => ({ ...prev, title: e.target.value }))
                }
                className={cn(inputCls, "text-sm font-bold")}
                placeholder="Tiêu đề lộ trình"
              />
              <input
                value={data.statusBadge}
                onChange={(e) =>
                  commitChange((prev) => ({ ...prev, statusBadge: e.target.value }))
                }
                className={inputCls}
                placeholder="Nhãn trạng thái"
              />
              <input
                value={data.subtitle}
                onChange={(e) =>
                  commitChange((prev) => ({ ...prev, subtitle: e.target.value }))
                }
                className={cn(inputCls, "sm:col-span-2")}
                placeholder="Mô tả ngắn"
              />
            </div>
          ) : (
            <>
              <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                {data.statusBadge}
              </div>
              <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                {data.title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 sm:text-sm">
                {data.subtitle}
              </p>
            </>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {toast && (
            <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {toast}
            </span>
          )}
          <button
            type="button"
            disabled={history.length === 0}
            onClick={handleUndo}
            title="Hoàn tác thao tác chỉnh sửa gần nhất"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Hoàn tác
          </button>
          <button
            type="button"
            onClick={handleResetDefault}
            title="Khôi phục bản lộ trình mặc định"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Mặc định
          </button>
          <button
            type="button"
            onClick={() => {
              setIsEditing((v) => !v);
              flash(
                !isEditing
                  ? "Đã bật chế độ chỉnh sửa trực tiếp"
                  : "Đã lưu tự động toàn bộ lộ trình"
              );
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition",
              isEditing
                ? "bg-emerald-600 text-white hover:bg-emerald-500"
                : "bg-sky-600 text-white hover:bg-sky-500"
            )}
          >
            {isEditing ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Xong chỉnh sửa
              </>
            ) : (
              <>
                <Edit3 className="h-3.5 w-3.5" />
                Chỉnh sửa lộ trình
              </>
            )}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-card p-4">
          {isEditing ? (
            <div className="space-y-1.5">
              <input value={data.kpi1Label} onChange={(e) => commitChange((p) => ({ ...p, kpi1Label: e.target.value }))} className={inputCls} />
              <div className="flex gap-1.5">
                <input value={data.kpi1Value} onChange={(e) => commitChange((p) => ({ ...p, kpi1Value: e.target.value }))} className={inputCls} />
                <input value={data.kpi1Unit} onChange={(e) => commitChange((p) => ({ ...p, kpi1Unit: e.target.value }))} className={inputCls} />
              </div>
              <input value={data.kpi1Sub} onChange={(e) => commitChange((p) => ({ ...p, kpi1Sub: e.target.value }))} className={inputCls} />
            </div>
          ) : (
            <>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {data.kpi1Label}
              </div>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <span className="text-2xl font-extrabold text-sky-600 dark:text-sky-400">
                  {data.kpi1Value}
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {data.kpi1Unit}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {data.kpi1Sub}
              </p>
            </>
          )}
        </div>

        <div className="glass-card p-4">
          {isEditing ? (
            <div className="space-y-1.5">
              <input value={data.kpi2Label} onChange={(e) => commitChange((p) => ({ ...p, kpi2Label: e.target.value }))} className={inputCls} />
              <div className="flex gap-1.5">
                <input value={data.kpi2Value} onChange={(e) => commitChange((p) => ({ ...p, kpi2Value: e.target.value }))} className={inputCls} />
                <input value={data.kpi2Unit} onChange={(e) => commitChange((p) => ({ ...p, kpi2Unit: e.target.value }))} className={inputCls} />
              </div>
              <input value={data.kpi2Sub} onChange={(e) => commitChange((p) => ({ ...p, kpi2Sub: e.target.value }))} className={inputCls} />
            </div>
          ) : (
            <>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {data.kpi2Label}
              </div>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <span className="text-2xl font-extrabold text-purple-600 dark:text-purple-400">
                  {data.kpi2Value}
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {data.kpi2Unit}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {data.kpi2Sub}
              </p>
            </>
          )}
        </div>

        <div className="glass-card p-4">
          {isEditing ? (
            <div className="space-y-1.5">
              <input value={data.kpi3Label} onChange={(e) => commitChange((p) => ({ ...p, kpi3Label: e.target.value }))} className={inputCls} />
              <input value={data.kpi3Value} onChange={(e) => commitChange((p) => ({ ...p, kpi3Value: e.target.value }))} className={inputCls} />
              <input value={data.kpi3Sub} onChange={(e) => commitChange((p) => ({ ...p, kpi3Sub: e.target.value }))} className={inputCls} />
            </div>
          ) : (
            <>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {data.kpi3Label}
              </div>
              <div className="mt-1.5 text-sm font-extrabold leading-snug text-orange-600 dark:text-orange-400">
                {data.kpi3Value}
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {data.kpi3Sub}
              </p>
            </>
          )}
        </div>

        <div className="glass-card p-4">
          {isEditing ? (
            <div className="space-y-1.5">
              <input value={data.kpi4Label} onChange={(e) => commitChange((p) => ({ ...p, kpi4Label: e.target.value }))} className={inputCls} />
              <input value={data.kpi4Value} onChange={(e) => commitChange((p) => ({ ...p, kpi4Value: e.target.value }))} className={inputCls} />
              <input value={data.kpi4Sub} onChange={(e) => commitChange((p) => ({ ...p, kpi4Sub: e.target.value }))} className={inputCls} />
            </div>
          ) : (
            <>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {data.kpi4Label}
              </div>
              <div className="mt-1.5 text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {data.kpi4Value}
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {data.kpi4Sub}
              </p>
            </>
          )}
        </div>
      </div>

      {/* Notion-style Interactive Gantt Timeline */}
      <NotionRoadmapTimeline
        items={
          Array.isArray(data.ganttBars) && data.ganttBars.length > 0
            ? data.ganttBars
            : DEFAULT_GANTT_BARS
        }
        onChange={(nextBars) =>
          commitChange((prev) => ({ ...prev, ganttBars: nextBars }))
        }
        onNotify={flash}
      />

      {/* Overview Phases Flowchart */}
      <section className="glass-card space-y-4 p-4 sm:p-5">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Sơ đồ khối tổng quan (bấm để lọc / nhảy nhanh)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            GĐ1a → GĐ1b → GĐ2 → GĐ3 đến kỳ thi BSNT tháng 10/2028.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          {data.overviewPhases.map((ph) => {
            const st = OVERVIEW_COLOR[ph.id];
            return (
              <div
                key={ph.id}
                onClick={() => !isEditing && selectOverviewPhase(ph.id)}
                className={cn(
                  "rounded-2xl border-2 bg-slate-50 p-4 transition dark:bg-slate-900/70",
                  st.border,
                  !isEditing && "cursor-pointer"
                )}
              >
                {isEditing ? (
                  <div className="space-y-1.5">
                    <div className="flex gap-1.5">
                      <input
                        value={ph.badge}
                        onChange={(e) =>
                          commitChange((prev) => ({
                            ...prev,
                            overviewPhases: prev.overviewPhases.map((x) =>
                              x.id === ph.id ? { ...x, badge: e.target.value } : x
                            ),
                          }))
                        }
                        className={inputCls}
                      />
                      <input
                        value={ph.duration}
                        onChange={(e) =>
                          commitChange((prev) => ({
                            ...prev,
                            overviewPhases: prev.overviewPhases.map((x) =>
                              x.id === ph.id
                                ? { ...x, duration: e.target.value }
                                : x
                            ),
                          }))
                        }
                        className={inputCls}
                      />
                    </div>
                    <input
                      value={ph.title}
                      onChange={(e) =>
                        commitChange((prev) => ({
                          ...prev,
                          overviewPhases: prev.overviewPhases.map((x) =>
                            x.id === ph.id ? { ...x, title: e.target.value } : x
                          ),
                        }))
                      }
                      className={cn(inputCls, "font-semibold")}
                    />
                    <input
                      value={ph.dateRange}
                      onChange={(e) =>
                        commitChange((prev) => ({
                          ...prev,
                          overviewPhases: prev.overviewPhases.map((x) =>
                            x.id === ph.id
                              ? { ...x, dateRange: e.target.value }
                              : x
                          ),
                        }))
                      }
                      className={inputCls}
                    />
                    <textarea
                      rows={2}
                      value={ph.desc}
                      onChange={(e) =>
                        commitChange((prev) => ({
                          ...prev,
                          overviewPhases: prev.overviewPhases.map((x) =>
                            x.id === ph.id ? { ...x, desc: e.target.value } : x
                          ),
                        }))
                      }
                      className={inputCls}
                    />
                  </div>
                ) : (
                  <>
                    <div className="mb-2 flex items-center justify-between">
                      <span
                        className={cn(
                          "rounded-md px-2 py-0.5 text-xs font-bold",
                          st.badge
                        )}
                      >
                        {ph.badge}
                      </span>
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {ph.duration}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {ph.title}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {ph.dateRange}
                    </div>
                    <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-300">
                      {ph.desc}
                    </p>
                    <div className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      {ph.id === "gd1a" ? (
                        <>
                          <div className="h-full w-2/3 bg-rose-400" />
                          <div className="h-full w-1/3 bg-sky-400" />
                        </>
                      ) : (
                        <div className={cn("h-full w-full", st.bar)} />
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={cn(
              "rounded-xl px-3 py-1.5 text-xs font-semibold transition",
              filter === tab.id
                ? "bg-sky-500 text-slate-950 shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 25-week Schedule Table */}
      {showSchedule && (
        <section
          ref={scheduleRef}
          className="glass-card space-y-4 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Calendar className="h-4 w-4 text-orange-400" />
                Lịch chi tiết {totalWeeks} tuần GĐ1
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Tích chọn &ldquo;Đã xong&rdquo; để lưu tiến độ; bật{" "}
                <strong>Chỉnh sửa lộ trình</strong> để thêm, xóa hoặc sửa bất kỳ tuần nào.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                <span className="h-2 w-2 rounded-full bg-rose-400" /> Sản
                <span className="ml-1 h-2 w-2 rounded-full bg-sky-400" /> Ngoại
                <span className="ml-1 h-2 w-2 rounded-full bg-purple-400" /> Kết hợp
              </div>
              <span className="rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                {doneCount} / {totalWeeks} tuần ({pct}%)
              </span>
              {doneCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    commitChange((prev) => ({
                      ...prev,
                      weeks: prev.weeks.map((w) => ({ ...w, done: false })),
                    }));
                    flash("Đã đặt lại dấu hoàn thành");
                  }}
                  className="text-xs font-medium text-slate-500 underline underline-offset-2 hover:text-rose-500 dark:text-slate-400"
                >
                  Đặt lại tích
                </button>
              )}
              {isEditing && (
                <button
                  type="button"
                  onClick={addWeek}
                  className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm tuần
                </button>
              )}
            </div>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-rose-400 via-sky-400 to-emerald-400 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
            <table className="w-full min-w-[660px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                  <th className="w-28 px-3 py-3">Tuần</th>
                  <th className="w-44 px-3 py-3">Thời gian</th>
                  <th className="px-3 py-3">Nội dung</th>
                  <th className="w-32 px-3 py-3 text-center">Còn lại</th>
                  <th className="w-24 px-3 py-3 text-center">
                    {isEditing ? "Xóa" : "Đã xong"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {visibleWeeks.map((week) => {
                  const rowBg =
                    week.type === "ngoai"
                      ? "bg-sky-500/5 hover:bg-sky-500/10"
                      : week.type === "combo"
                      ? "bg-purple-500/10 hover:bg-purple-500/15"
                      : "hover:bg-rose-500/5";
                  const badgeCls =
                    week.type === "ngoai"
                      ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                      : week.type === "combo"
                      ? "bg-purple-500/20 text-purple-700 dark:text-purple-300"
                      : "bg-rose-500/15 text-rose-700 dark:text-rose-300";
                  const typeLabel =
                    week.type === "ngoai"
                      ? "Ngoại"
                      : week.type === "combo"
                      ? "Kết hợp"
                      : "Sản";

                  return (
                    <tr
                      key={week.id}
                      className={cn(
                        rowBg,
                        "transition-colors",
                        !isEditing && week.done && "opacity-60"
                      )}
                    >
                      <td className="px-3 py-2.5 font-bold text-slate-900 dark:text-white">
                        {isEditing ? (
                          <div className="flex flex-col gap-1">
                            <input
                              value={week.label}
                              onChange={(e) =>
                                commitChange((prev) => ({
                                  ...prev,
                                  weeks: prev.weeks.map((w) =>
                                    w.id === week.id
                                      ? { ...w, label: e.target.value }
                                      : w
                                  ),
                                }))
                              }
                              className={inputCls}
                            />
                            <select
                              value={week.phase}
                              onChange={(e) =>
                                commitChange((prev) => ({
                                  ...prev,
                                  weeks: prev.weeks.map((w) =>
                                    w.id === week.id
                                      ? {
                                          ...w,
                                          phase: e.target.value as PhaseId,
                                        }
                                      : w
                                  ),
                                }))
                              }
                              className={inputCls}
                            >
                              <option value="gd1a">GĐ 1a</option>
                              <option value="gd1b">GĐ 1b</option>
                            </select>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 whitespace-nowrap">
                            <span>{week.label}</span>
                            <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              {week.phase === "gd1a" ? "1a" : "1b"}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                        {isEditing ? (
                          <input
                            value={week.dates}
                            onChange={(e) =>
                              commitChange((prev) => ({
                                ...prev,
                                weeks: prev.weeks.map((w) =>
                                  w.id === week.id
                                    ? { ...w, dates: e.target.value }
                                    : w
                                ),
                              }))
                            }
                            className={inputCls}
                          />
                        ) : (
                          <span className="whitespace-nowrap">{week.dates}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {isEditing ? (
                          <div className="flex items-center gap-2">
                            <select
                              value={week.type}
                              onChange={(e) =>
                                commitChange((prev) => ({
                                  ...prev,
                                  weeks: prev.weeks.map((w) =>
                                    w.id === week.id
                                      ? {
                                          ...w,
                                          type: e.target.value as WeekType,
                                        }
                                      : w
                                  ),
                                }))
                              }
                              className={cn(inputCls, "w-28 shrink-0")}
                            >
                              <option value="san">Sản</option>
                              <option value="ngoai">Ngoại</option>
                              <option value="combo">Kết hợp</option>
                            </select>
                            <input
                              value={week.content}
                              onChange={(e) =>
                                commitChange((prev) => ({
                                  ...prev,
                                  weeks: prev.weeks.map((w) =>
                                    w.id === week.id
                                      ? { ...w, content: e.target.value }
                                      : w
                                  ),
                                }))
                              }
                              className={inputCls}
                            />
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                "rounded-md px-2 py-0.5 text-xs font-semibold",
                                badgeCls
                              )}
                            >
                              {typeLabel}
                            </span>
                            <span
                              className={cn(
                                "font-medium text-slate-900 dark:text-slate-100",
                                week.done && "line-through"
                              )}
                            >
                              {week.content}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {isEditing ? (
                          <input
                            value={week.remain}
                            onChange={(e) =>
                              commitChange((prev) => ({
                                ...prev,
                                weeks: prev.weeks.map((w) =>
                                  w.id === week.id
                                    ? { ...w, remain: e.target.value }
                                    : w
                                ),
                              }))
                            }
                            className={cn(inputCls, "text-center font-mono")}
                          />
                        ) : (
                          week.remain
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {isEditing ? (
                          <button
                            type="button"
                            onClick={() =>
                              commitChange((prev) => ({
                                ...prev,
                                weeks: prev.weeks.filter((w) => w.id !== week.id),
                              }))
                            }
                            title="Xóa tuần này"
                            className="inline-flex rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/15"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ) : (
                          <input
                            type="checkbox"
                            checked={Boolean(week.done)}
                            onChange={(e) =>
                              commitChange((prev) => ({
                                ...prev,
                                weeks: prev.weeks.map((w) =>
                                  w.id === week.id
                                    ? { ...w, done: e.target.checked }
                                    : w
                                ),
                              }))
                            }
                            className="h-4 w-4 cursor-pointer rounded accent-emerald-500"
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Materials & Rules Section */}
      {showMaterials && (
        <section className="glass-card space-y-4 p-4 sm:p-5">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <BookOpen className="h-4 w-4 text-emerald-400" />
              Thống nhất Tài liệu &amp; Quy tắc soạn đề
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Toàn nhóm bám sát đúng bộ nguồn tài liệu chuẩn (đã gồm{" "}
              <strong>Sách Ngoại khoa Tiêu hóa YDS</strong>).
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {data.materials.map((grp) => {
              const st = MAT_COLOR[grp.accent];
              return (
                <div
                  key={grp.id}
                  className={cn(
                    "space-y-3 rounded-2xl border bg-slate-50 p-4 dark:bg-slate-900/70",
                    st.border
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    {isEditing ? (
                      <>
                        <input
                          value={grp.title}
                          onChange={(e) =>
                            commitChange((prev) => ({
                              ...prev,
                              materials: prev.materials.map((m) =>
                                m.id === grp.id
                                  ? { ...m, title: e.target.value }
                                  : m
                              ),
                            }))
                          }
                          className={cn(inputCls, "font-bold")}
                        />
                        <input
                          value={grp.badge}
                          onChange={(e) =>
                            commitChange((prev) => ({
                              ...prev,
                              materials: prev.materials.map((m) =>
                                m.id === grp.id
                                  ? { ...m, badge: e.target.value }
                                  : m
                              ),
                            }))
                          }
                          className={cn(inputCls, "w-24 shrink-0")}
                        />
                      </>
                    ) : (
                      <>
                        <h4 className={cn("text-sm font-bold", st.title)}>
                          {grp.title}
                        </h4>
                        <span
                          className={cn(
                            "shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold",
                            st.badge
                          )}
                        >
                          {grp.badge}
                        </span>
                      </>
                    )}
                  </div>

                  <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200 sm:text-sm">
                    {grp.items.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        {isEditing ? (
                          <>
                            <input
                              value={item}
                              onChange={(e) =>
                                commitChange((prev) => ({
                                  ...prev,
                                  materials: prev.materials.map((m) =>
                                    m.id === grp.id
                                      ? {
                                          ...m,
                                          items: m.items.map((it, i) =>
                                            i === idx ? e.target.value : it
                                          ),
                                        }
                                      : m
                                  ),
                                }))
                              }
                              className={inputCls}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                commitChange((prev) => ({
                                  ...prev,
                                  materials: prev.materials.map((m) =>
                                    m.id === grp.id
                                      ? {
                                          ...m,
                                          items: m.items.filter(
                                            (_, i) => i !== idx
                                          ),
                                        }
                                      : m
                                  ),
                                }))
                              }
                              className="shrink-0 rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/15"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            <span className={cn("font-bold", st.dot)}>
                              {grp.id === "mat_rules" ? `${idx + 1}.` : "•"}
                            </span>
                            <span>{item}</span>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>

                  {isEditing && (
                    <div className="flex gap-1.5 pt-1">
                      <input
                        value={newMatItems[grp.id] || ""}
                        onChange={(e) =>
                          setNewMatItems((prev) => ({
                            ...prev,
                            [grp.id]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const val = (newMatItems[grp.id] || "").trim();
                            if (!val) return;
                            commitChange((prev) => ({
                              ...prev,
                              materials: prev.materials.map((m) =>
                                m.id === grp.id
                                  ? { ...m, items: [...m.items, val] }
                                  : m
                              ),
                            }));
                            setNewMatItems((prev) => ({
                              ...prev,
                              [grp.id]: "",
                            }));
                          }
                        }}
                        placeholder="Thêm sách / quy tắc..."
                        className={inputCls}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = (newMatItems[grp.id] || "").trim();
                          if (!val) return;
                          commitChange((prev) => ({
                            ...prev,
                            materials: prev.materials.map((m) =>
                              m.id === grp.id
                                ? { ...m, items: [...m.items, val] }
                                : m
                            ),
                          }));
                          setNewMatItems((prev) => ({ ...prev, [grp.id]: "" }));
                        }}
                        className="inline-flex shrink-0 items-center rounded-lg bg-slate-800 px-2.5 text-white hover:bg-slate-700 dark:bg-sky-600 dark:hover:bg-sky-500"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Phase 2 & 3 Accordions */}
      {(showGd2 || showGd3) && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Zap className="h-4 w-4 text-purple-400" />
              Chi tiết Giai đoạn 2 &amp; Giai đoạn 3 (2027–2028)
            </h3>
            <button
              type="button"
              onClick={() => {
                const next = !(gd2Open && gd3Open);
                setGd2Open(next);
                setGd3Open(next);
              }}
              className="text-xs font-medium text-slate-500 underline underline-offset-4 hover:text-sky-400 dark:text-slate-400"
            >
              {gd2Open && gd3Open ? "Thu gọn tất cả" : "Mở tất cả"}
            </button>
          </div>

          {showGd2 && (
            <article
              ref={gd2Ref}
              className="glass-card overflow-hidden p-0"
            >
              <button
                type="button"
                onClick={() => setGd2Open((v) => !v)}
                className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-slate-50/60 dark:hover:bg-slate-800/40 sm:p-5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-purple-500/20 px-2 py-0.5 text-[11px] font-bold text-purple-700 dark:text-purple-300">
                      GIAI ĐOẠN 2
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {data.gd2DateRange}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white sm:text-base">
                    {data.gd2Title}
                  </h4>
                </div>
                <ChevronDown
                  className={cn(
                    "h-5 w-5 shrink-0 text-slate-400 transition-transform",
                    gd2Open && "rotate-180"
                  )}
                />
              </button>

              {gd2Open && (
                <div className="space-y-4 border-t border-slate-200 px-4 pb-5 pt-4 dark:border-slate-800 sm:px-5">
                  {isEditing ? (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        value={data.gd2Title}
                        onChange={(e) =>
                          commitChange((p) => ({
                            ...p,
                            gd2Title: e.target.value,
                          }))
                        }
                        className={inputCls}
                      />
                      <input
                        value={data.gd2DateRange}
                        onChange={(e) =>
                          commitChange((p) => ({
                            ...p,
                            gd2DateRange: e.target.value,
                          }))
                        }
                        className={inputCls}
                      />
                      <input
                        value={data.gd2Intro}
                        onChange={(e) =>
                          commitChange((p) => ({
                            ...p,
                            gd2Intro: e.target.value,
                          }))
                        }
                        className={cn(inputCls, "sm:col-span-2")}
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600 dark:text-slate-300 sm:text-sm">
                      {data.gd2Intro}
                    </p>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    {data.gd2Subjects.map((s, idx) => (
                      <div
                        key={s.id}
                        className={cn(
                          "rounded-2xl border bg-slate-50 p-3.5 dark:bg-slate-900/70",
                          s.accent === "sky"
                            ? "border-sky-400/40"
                            : "border-purple-400/40"
                        )}
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span
                            className={cn(
                              "flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold",
                              s.accent === "sky"
                                ? "bg-sky-500/20 text-sky-700 dark:text-sky-300"
                                : "bg-purple-500/20 text-purple-700 dark:text-purple-300"
                            )}
                          >
                            {idx + 1}
                          </span>
                          {isEditing && (
                            <button
                              type="button"
                              onClick={() =>
                                commitChange((p) => ({
                                  ...p,
                                  gd2Subjects: p.gd2Subjects.filter(
                                    (x) => x.id !== s.id
                                  ),
                                }))
                              }
                              className="text-rose-500 hover:opacity-80"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <input
                              value={s.name}
                              onChange={(e) =>
                                commitChange((p) => ({
                                  ...p,
                                  gd2Subjects: p.gd2Subjects.map((x) =>
                                    x.id === s.id
                                      ? { ...x, name: e.target.value }
                                      : x
                                  ),
                                }))
                              }
                              className={cn(inputCls, "font-bold")}
                            />
                            <input
                              value={s.desc}
                              onChange={(e) =>
                                commitChange((p) => ({
                                  ...p,
                                  gd2Subjects: p.gd2Subjects.map((x) =>
                                    x.id === s.id
                                      ? { ...x, desc: e.target.value }
                                      : x
                                  ),
                                }))
                              }
                              className={inputCls}
                            />
                          </div>
                        ) : (
                          <>
                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                              {s.name}
                            </div>
                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {s.desc}
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>

                  {isEditing ? (
                    <textarea
                      rows={2}
                      value={data.gd2Reminder}
                      onChange={(e) =>
                        commitChange((p) => ({
                          ...p,
                          gd2Reminder: e.target.value,
                        }))
                      }
                      className={inputCls}
                    />
                  ) : (
                    <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-slate-800 dark:text-slate-200 sm:text-sm">
                      <strong>Lưu ý giữ nhịp:</strong> {data.gd2Reminder}
                    </div>
                  )}
                </div>
              )}
            </article>
          )}

          {showGd3 && (
            <article
              ref={gd3Ref}
              className="glass-card overflow-hidden p-0"
            >
              <button
                type="button"
                onClick={() => setGd3Open((v) => !v)}
                className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-slate-50/60 dark:hover:bg-slate-800/40 sm:p-5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      GIAI ĐOẠN 3
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {data.gd3DateRange}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white sm:text-base">
                    {data.gd3Title}
                  </h4>
                </div>
                <ChevronDown
                  className={cn(
                    "h-5 w-5 shrink-0 text-slate-400 transition-transform",
                    gd3Open && "rotate-180"
                  )}
                />
              </button>

              {gd3Open && (
                <div className="space-y-3 border-t border-slate-200 px-4 pb-5 pt-4 dark:border-slate-800 sm:px-5">
                  {isEditing && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        value={data.gd3Title}
                        onChange={(e) =>
                          commitChange((p) => ({
                            ...p,
                            gd3Title: e.target.value,
                          }))
                        }
                        className={inputCls}
                      />
                      <input
                        value={data.gd3DateRange}
                        onChange={(e) =>
                          commitChange((p) => ({
                            ...p,
                            gd3DateRange: e.target.value,
                          }))
                        }
                        className={inputCls}
                      />
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    {data.gd3Cards.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-2xl border border-emerald-500/30 bg-slate-50 p-4 dark:bg-slate-900/70"
                      >
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <input
                              value={c.title}
                              onChange={(e) =>
                                commitChange((p) => ({
                                  ...p,
                                  gd3Cards: p.gd3Cards.map((x) =>
                                    x.id === c.id
                                      ? { ...x, title: e.target.value }
                                      : x
                                  ),
                                }))
                              }
                              className={cn(inputCls, "font-bold")}
                            />
                            <textarea
                              rows={3}
                              value={c.desc}
                              onChange={(e) =>
                                commitChange((p) => ({
                                  ...p,
                                  gd3Cards: p.gd3Cards.map((x) =>
                                    x.id === c.id
                                      ? { ...x, desc: e.target.value }
                                      : x
                                  ),
                                }))
                              }
                              className={inputCls}
                            />
                          </div>
                        ) : (
                          <>
                            <div className="mb-1 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                              {c.title}
                            </div>
                            <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 sm:text-sm">
                              {c.desc}
                            </p>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </article>
          )}
        </div>
      )}
    </div>
  );
}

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
import {
  addDaysISO,
  cn,
  formatDateVN,
  normalizeVN,
  stripLeadingTopicNumber,
} from "@/lib/utils";
import { useStore } from "@/context/StoreContext";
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
  lessons?: string[];
  remain: string;
  done?: boolean;
}

interface DisplayRoadmapWeek extends RoadmapWeek {
  syncedFromDeadline?: boolean;
  shifted?: boolean;
  deadlineDate?: string;
  customTypeLabel?: string;
  syncedTopics?: Array<{ id: string; title: string; done: boolean }>;
}

function parseRoadmapDateRange(
  datesStr: string
): { startISO: string; endISO: string } | null {
  const m = datesStr.match(
    /(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\s*[–-]\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/
  );
  if (!m) return null;
  const sd = parseInt(m[1], 10);
  const sm = parseInt(m[2], 10);
  const ed = parseInt(m[4], 10);
  const em = parseInt(m[5], 10);
  const ey = parseInt(m[6], 10);
  const sy = m[3] ? parseInt(m[3], 10) : sm > em ? ey - 1 : ey;
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    startISO: `${sy}-${pad(sm)}-${pad(sd)}`,
    endISO: `${ey}-${pad(em)}-${pad(ed)}`,
  };
}

function formatRoadmapDateRange(startISO: string, endISO: string): string {
  const [, sm, sd] = startISO.split("-");
  const [ey, em, ed] = endISO.split("-");
  return `${sd}/${sm} – ${ed}/${em}/${ey}`;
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

const ROADMAP_STORAGE_KEY = "nu_troi_bsnt_roadmap_v3";
const LEGACY_V2_KEY = "nu_troi_bsnt_roadmap_v2";
const LEGACY_V1_KEY = "nu_troi_bsnt_roadmap_v1";
const LEGACY_DONE_KEY = "nu_troi_bsnt_25weeks_done";

const DEFAULT_ROADMAP: RoadmapData = {
  statusBadge: "Chia theo 21 Block Sản (66 bài) + 10 bài Ngoại · Sửa đề đầu 29/12",
  title: "Lộ trình Ôn thi BSNT 2026–2028",
  subtitle: "Nhóm Nụ Trối · ĐHYK Phạm Ngọc Thạch · Mục tiêu kỳ thi 10/2028",
  kpi1Label: "76 bài GĐ1",
  kpi1Value: "76",
  kpi1Unit: "bài",
  kpi1Sub: "66 Sản (21 Block) + 10 Ngoại",
  kpi2Label: "25 tuần GĐ1",
  kpi2Value: "25",
  kpi2Unit: "tuần (21 Block Sản + 4 tuần Ngoại)",
  kpi2Sub: "Sửa đề đầu 29/12/2026 – 15/06/2027",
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
    {
      id: "T1",
      label: "T1",
      dates: "21/12 – 29/12/2026",
      type: "san",
      phase: "gd1a",
      content: "Block 1 · Sản khoa Y6 (6 bài — Sửa đề đầu tiên 29/12)",
      lessons: [
        "Rối loạn tăng huyết áp thai kỳ",
        "Đái tháo đường thai kỳ",
        "Bệnh tim và thai kỳ",
        "Cường giáp và thai kỳ",
        "Viêm ruột thừa và thai kỳ",
        "COVID-19 và thai kỳ",
      ],
      remain: "10 / 60",
    },
    {
      id: "T2",
      label: "T2",
      dates: "30/12 – 05/01/2027",
      type: "san",
      phase: "gd1a",
      content: "Block 2 · Sản khoa Y6 (3 bài)",
      lessons: ["Nhau tiền đạo", "Vỡ tử cung", "Nhau bong non"],
      remain: "10 / 57",
    },
    {
      id: "T3",
      label: "T3",
      dates: "06/01 – 12/01/2027",
      type: "ngoai",
      phase: "gd1a",
      content: "Ngoại · Gan – Mật (3 bài)",
      lessons: [
        "Áp xe gan",
        "Viêm túi mật do sỏi",
        "Nhiễm trùng đường mật do sỏi",
      ],
      remain: "7 / 57",
    },
    {
      id: "T4",
      label: "T4",
      dates: "13/01 – 19/01/2027",
      type: "san",
      phase: "gd1a",
      content: "Block 3 · Sản khoa Y6 (3 bài)",
      lessons: [
        "Thiếu máu và thai kỳ",
        "HIV và thai kỳ",
        "Vô cảm trong sản khoa",
      ],
      remain: "7 / 54",
    },
    {
      id: "T5",
      label: "T5",
      dates: "20/01 – 26/01/2027",
      type: "san",
      phase: "gd1a",
      content: "Block 4 · Sản khoa Y6 (3 bài)",
      lessons: [
        "Rối loạn đông máu trong sản khoa",
        "Xử trí giai đoạn 3 chuyển dạ",
        "Chăm sóc thiết yếu bà mẹ và trẻ sơ sinh trong và sau khi đẻ",
      ],
      remain: "7 / 51",
    },
    {
      id: "T6",
      label: "T6",
      dates: "27/01 – 02/02/2027",
      type: "ngoai",
      phase: "gd1a",
      content: "Ngoại · Ống tiêu hóa (3 bài)",
      lessons: [
        "Ung thư đại tràng",
        "Ung thư trực tràng",
        "Viêm ruột thừa cấp",
      ],
      remain: "4 / 51",
    },
    {
      id: "T7",
      label: "T7",
      dates: "03/02 – 09/02/2027",
      type: "san",
      phase: "gd1a",
      content: "Block 5 · Sản khoa Y6 (3 bài)",
      lessons: ["Băng huyết sau sanh", "Hậu sản thường", "Hậu sản bệnh lý"],
      remain: "4 / 48",
    },
    {
      id: "T8",
      label: "T8",
      dates: "10/02 – 16/02/2027",
      type: "san",
      phase: "gd1a",
      content: "Block 6 · Sản khoa Y6 (3 bài)",
      lessons: [
        "Chương trình chăm sóc sức khỏe sinh sản và làm mẹ an toàn",
        "Các công cụ chẩn đoán tiền sản",
        "Thai chậm tăng trưởng trong tử cung",
      ],
      remain: "4 / 45",
    },
    {
      id: "T9",
      label: "T9",
      dates: "17/02 – 23/02/2027",
      type: "ngoai",
      phase: "gd1a",
      content: "Ngoại · Cấp cứu bụng & Chấn thương (3 bài)",
      lessons: [
        "Viêm phúc mạc",
        "Cấp cứu bụng ngoại khoa",
        "Chấn thương và vết thương bụng",
      ],
      remain: "1 / 45",
    },
    {
      id: "T10",
      label: "T10",
      dates: "24/02 – 02/03/2027",
      type: "san",
      phase: "gd1a",
      content: "Block 7 · Sản khoa Y4 (3 bài)",
      lessons: [
        "Những thay đổi sinh lý của bà mẹ khi có thai",
        "Sự phát triển của thai và phần phụ của thai",
        "Sinh lý chuyển dạ",
      ],
      remain: "1 / 42",
    },
    {
      id: "T11",
      label: "T11",
      dates: "03/03 – 09/03/2027",
      type: "san",
      phase: "gd1a",
      content: "Block 8 · Sản khoa Y4 (3 bài)",
      lessons: [
        "Khung chậu về phương diện sản khoa",
        "Ngôi - thế - kiểu thế",
        "Cơ chế và cách đỡ sanh thường ngôi chỏm",
      ],
      remain: "1 / 39",
    },
    {
      id: "T12",
      label: "T12",
      dates: "10/03 – 16/03/2027",
      type: "ngoai",
      phase: "gd1a",
      content: "Ngoại · Bài cuối (hết 10/10) + Tổng ôn Ngoại",
      lessons: [
        "Chấn thương và vết thương ngực",
        "Tổng ôn & sửa đề tổng hợp 10 bài Ngoại Tổng Quát",
      ],
      remain: "0 / 39",
    },
    {
      id: "T13",
      label: "T13",
      dates: "17/03 – 23/03/2027",
      type: "san",
      phase: "gd1b",
      content: "Block 9 · Sản khoa Y4 (4 bài) + đề Ngoại định kỳ",
      lessons: [
        "Chẩn đoán thai nghén",
        "Các phương pháp định tuổi thai",
        "Quản lý thai nghén",
        "Vệ sinh và dinh dưỡng trong thai kỳ",
      ],
      remain: "0 / 35",
    },
    {
      id: "T14",
      label: "T14",
      dates: "24/03 – 30/03/2027",
      type: "san",
      phase: "gd1b",
      content: "Block 10 · Sản khoa Y4 (3 bài) + đề Ngoại định kỳ",
      lessons: [
        "Monitor trong sản khoa",
        "Đẻ khó do khung chậu - do cơn gò - do thai to",
        "Suy thai cấp trong chuyển dạ",
      ],
      remain: "0 / 32",
    },
    {
      id: "T15",
      label: "T15",
      dates: "31/03 – 06/04/2027",
      type: "san",
      phase: "gd1b",
      content: "Block 11 · Sản khoa Y4 (3 bài) + đề Ngoại định kỳ",
      lessons: ["Sanh non", "Thai quá ngày", "Thai lưu"],
      remain: "0 / 29",
    },
    {
      id: "T16",
      label: "T16",
      dates: "07/04 – 13/04/2027",
      type: "san",
      phase: "gd1b",
      content: "Block 12 · Sản khoa Y4 (2 bài) + đề Ngoại định kỳ",
      lessons: ["Rối loạn thể tích nước ối", "Ối vỡ non"],
      remain: "0 / 27",
    },
    {
      id: "T17",
      label: "T17",
      dates: "14/04 – 20/04/2027",
      type: "san",
      phase: "gd1b",
      content: "Block 13 · Phụ khoa Y4 (3 bài) + đề Ngoại định kỳ",
      lessons: [
        "Sinh lý chu kỳ kinh nguyệt",
        "Rối loạn kinh nguyệt",
        "CTC bình thường - Các tổn thương lành tính CTC",
      ],
      remain: "0 / 24",
    },
    {
      id: "T18",
      label: "T18",
      dates: "21/04 – 27/04/2027",
      type: "san",
      phase: "gd1b",
      content: "Block 14 · Phụ khoa Y4 (3 bài) + đề Ngoại định kỳ",
      lessons: ["U buồng trứng", "U xơ tử cung", "Sẩy thai"],
      remain: "0 / 21",
    },
    {
      id: "T19",
      label: "T19",
      dates: "28/04 – 04/05/2027",
      type: "san",
      phase: "gd1b",
      content: "Block 15 · Phụ khoa Y4 (2 bài) + đề Ngoại định kỳ",
      lessons: ["Thai ngoài tử cung", "Viêm sinh dục"],
      remain: "0 / 19",
    },
    {
      id: "T20",
      label: "T20",
      dates: "05/05 – 11/05/2027",
      type: "san",
      phase: "gd1b",
      content: "Block 16 · Phụ khoa Y6 (4 bài) + đề Ngoại định kỳ",
      lessons: [
        "Tuổi dậy thì",
        "Giáo dục giới tính - Vị thành niên",
        "Tình dục vị thành niên",
        "Mãn kinh",
      ],
      remain: "0 / 15",
    },
    {
      id: "T21",
      label: "T21",
      dates: "12/05 – 18/05/2027",
      type: "san",
      phase: "gd1b",
      content: "Block 17 · Phụ khoa Y6 (3 bài) + đề Ngoại định kỳ",
      lessons: [
        "Tầm soát ung thư CTC",
        "Tân sinh trong biểu mô CTC",
        "Tăng sinh nội mạc tử cung",
      ],
      remain: "0 / 12",
    },
    {
      id: "T22",
      label: "T22",
      dates: "19/05 – 25/05/2027",
      type: "san",
      phase: "gd1b",
      content: "Block 18 · Phụ khoa Y6 (2 bài) + đề Ngoại định kỳ",
      lessons: ["Thai trứng", "Bệnh lý nguyên bào nuôi tân sinh"],
      remain: "0 / 10",
    },
    {
      id: "T23",
      label: "T23",
      dates: "26/05 – 01/06/2027",
      type: "san",
      phase: "gd1b",
      content: "Block 19 · Kế hoạch hóa gia đình (4 bài) + đề Ngoại định kỳ",
      lessons: [
        "Các biện pháp tránh thai",
        "Lựa chọn biện pháp tránh thai",
        "Các phương pháp phá thai ngoài ý muốn",
        "Công tác tư vấn KHHGĐ",
      ],
      remain: "0 / 6",
    },
    {
      id: "T24",
      label: "T24",
      dates: "02/06 – 08/06/2027",
      type: "san",
      phase: "gd1b",
      content: "Block 20 · Sơ sinh (3 bài) + đề Ngoại định kỳ",
      lessons: [
        "Hồi sức trẻ ngạt sau sinh",
        "Trẻ sơ sinh non tháng, đủ tháng, già tháng, suy dinh dưỡng trong tử cung, quá to",
        "Sang chấn sản khoa ở trẻ sơ sinh",
      ],
      remain: "0 / 3",
    },
    {
      id: "T25",
      label: "T25",
      dates: "09/06 – 15/06/2027",
      type: "san",
      phase: "gd1b",
      content: "Block 21 · Sơ sinh (3 bài) — Xong GĐ1!",
      lessons: ["Trẻ dị tật bẩm sinh", "Nhiễm trùng sơ sinh", "Uốn ván rốn"],
      remain: "0 / 0",
    },
  ],
  materials: [
    {
      id: "mat_san",
      title: "Sản Phụ Khoa",
      badge: "66 bài · 21 Block",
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
    // Migrate completion checkboxes & custom Gantt bars from v2 if present
    const v2Raw = localStorage.getItem(LEGACY_V2_KEY);
    if (v2Raw) {
      const parsedV2 = JSON.parse(v2Raw) as Partial<RoadmapData>;
      if (parsedV2 && Array.isArray(parsedV2.weeks)) {
        const doneMap = new Map(parsedV2.weeks.map((w) => [w.id, Boolean(w.done)]));
        return {
          ...DEFAULT_ROADMAP,
          ganttBars:
            Array.isArray(parsedV2.ganttBars) && parsedV2.ganttBars.length > 0
              ? parsedV2.ganttBars
              : DEFAULT_ROADMAP.ganttBars,
          weeks: DEFAULT_ROADMAP.weeks.map((w) => ({
            ...w,
            done: doneMap.get(w.id) || false,
          })),
        };
      }
    }
    // Migrate completion checkboxes from v1 if present
    const v1Raw = localStorage.getItem(LEGACY_V1_KEY);
    if (v1Raw) {
      const parsedV1 = JSON.parse(v1Raw) as Partial<RoadmapData>;
      if (parsedV1 && Array.isArray(parsedV1.weeks)) {
        const doneMap = new Map(parsedV1.weeks.map((w) => [w.id, Boolean(w.done)]));
        return {
          ...DEFAULT_ROADMAP,
          weeks: DEFAULT_ROADMAP.weeks.map((w) => ({
            ...w,
            done: doneMap.get(w.id) || false,
          })),
        };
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
  const {
    activeMember,
    myTopics,
    mySections,
    mySubjects,
    getStudyNoteDeadline,
    getProgress,
    updateTopicStatus,
  } = useStore();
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
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2000);
  };

  const skipNextRoadmapBroadcastRef = useRef(true);

  useEffect(() => {
    skipNextRoadmapBroadcastRef.current = true;
    setData(loadInitialRoadmap());
    setHydrated(true);

    const onCloudHydrated = (e: Event) => {
      const domains = (e as CustomEvent<{ domains?: string[] }>).detail?.domains || [];
      if (domains.length === 0 || domains.includes("roadmap")) {
        skipNextRoadmapBroadcastRef.current = true;
        setData(loadInitialRoadmap());
      }
    };
    window.addEventListener("nu-troi:account-data-hydrated", onCloudHydrated);
    return () => {
      window.removeEventListener("nu-troi:account-data-hydrated", onCloudHydrated);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (skipNextRoadmapBroadcastRef.current) {
      skipNextRoadmapBroadcastRef.current = false;
      return;
    }
    try {
      localStorage.setItem(ROADMAP_STORAGE_KEY, JSON.stringify(data));
      window.dispatchEvent(
        new CustomEvent("nu-troi:account-data-changed", {
          detail: { domain: "roadmap" },
        })
      );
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

  const displayWeeks = useMemo<DisplayRoadmapWeek[]>(() => {
    if (isEditing) return data.weeks;

    const sectionById = new Map(mySections.map((sec) => [sec.id, sec]));
    const subjectById = new Map(mySubjects.map((sub) => [sub.id, sub]));

    type ScheduledItem = {
      id: string;
      title: string;
      normTitle: string;
      subjectName: string;
      isNgoai: boolean;
      isSan: boolean;
      done: boolean;
    };

    const byDeadline = new Map<string, ScheduledItem[]>();
    const scheduledTitleSet = new Set<string>();

    for (const topic of myTopics) {
      const dl = getStudyNoteDeadline(topic.id);
      if (!dl) continue;
      const sec = sectionById.get(topic.sectionId);
      const sub = sec ? subjectById.get(sec.subjectId) : undefined;
      const subName = sub?.name || "Bài học";
      const normSub = normalizeVN(subName);
      const isNgoai = normSub.includes("ngoai");
      const isSan = normSub.includes("san");
      const prog = activeMember ? getProgress(activeMember.id, topic.id) : null;
      const isDone =
        prog?.status === "round_1" ||
        prog?.status === "round_2" ||
        prog?.status === "mastered";
      const normTitle = normalizeVN(stripLeadingTopicNumber(topic.title));
      scheduledTitleSet.add(normTitle);
      const list = byDeadline.get(dl) || [];
      list.push({
        id: topic.id,
        title: topic.title,
        normTitle,
        subjectName: subName,
        isNgoai,
        isSan,
        done: isDone,
      });
      byDeadline.set(dl, list);
    }

    if (byDeadline.size === 0) {
      return data.weeks;
    }

    const sortedDates = Array.from(byDeadline.keys()).sort();
    const syncedRows: DisplayRoadmapWeek[] = [];
    let prevEndISO: string | null = null;

    for (let i = 0; i < sortedDates.length; i += 1) {
      const dateISO = sortedDates[i];
      const items = byDeadline.get(dateISO) || [];
      let startISO =
        prevEndISO && prevEndISO < dateISO
          ? addDaysISO(prevEndISO, 1)
          : addDaysISO(dateISO, -6);
      if (startISO > dateISO) startISO = dateISO;
      prevEndISO = dateISO;

      const hasNgoai = items.some((it) => it.isNgoai);
      const hasSan = items.some((it) => it.isSan);
      const uniqueSubjects = Array.from(new Set(items.map((it) => it.subjectName)));

      let type: WeekType = "san";
      let customTypeLabel: string | undefined;
      if (hasNgoai && hasSan) {
        type = "combo";
      } else if (hasNgoai) {
        type = "ngoai";
      } else if (hasSan) {
        type = "san";
      } else {
        type = uniqueSubjects.length > 1 ? "combo" : "san";
        customTypeLabel =
          uniqueSubjects.length === 1 ? uniqueSubjects[0] : "Tổng hợp";
      }

      const allTopicsDone = items.length > 0 && items.every((it) => it.done);
      const doneCountInRow = items.filter((it) => it.done).length;
      const subSummary = uniqueSubjects.join(" + ");
      const progressSuffix =
        doneCountInRow > 0 && !allTopicsDone
          ? ` · xong ${doneCountInRow}/${items.length}`
          : "";

      syncedRows.push({
        id: `synced_dl_${dateISO}`,
        label: `T${i + 1}`,
        dates: formatRoadmapDateRange(startISO, dateISO),
        type,
        phase: "gd1a",
        content: `Deadline ${formatDateVN(dateISO)} (${items.length} bài · ${subSummary}${progressSuffix})`,
        lessons: items.map((it) => it.title),
        remain: "",
        done: allTopicsDone,
        syncedFromDeadline: true,
        deadlineDate: dateISO,
        customTypeLabel,
        syncedTopics: items.map((it) => ({
          id: it.id,
          title: it.title,
          done: it.done,
        })),
      });
    }

    // Filter unscheduled lessons from planned weeks & auto-shift colliding weeks
    let cursorEndISO = sortedDates[sortedDates.length - 1];
    const upcomingRows: DisplayRoadmapWeek[] = [];

    for (const week of data.weeks) {
      const origLessons = week.lessons || [];
      let nextLessons = origLessons;
      let nextContent = week.content;

      if (origLessons.length > 0) {
        const remaining = origLessons.filter(
          (l) => !scheduledTitleSet.has(normalizeVN(stripLeadingTopicNumber(l)))
        );
        if (remaining.length === 0) {
          continue;
        }
        nextLessons = remaining;
        if (remaining.length < origLessons.length) {
          const baseTitle = week.content.replace(/\s*\([^)]*\)\s*$/, "");
          nextContent = `${baseTitle} (còn ${remaining.length} bài chưa xếp lịch)`;
        }
      }

      const parsed = parseRoadmapDateRange(week.dates);
      let nextDates = week.dates;
      let shifted = false;

      if (parsed) {
        if (parsed.startISO <= cursorEndISO) {
          const newStart = addDaysISO(cursorEndISO, 1);
          const newEnd = addDaysISO(newStart, 6);
          nextDates = formatRoadmapDateRange(newStart, newEnd);
          cursorEndISO = newEnd;
          shifted = true;
        } else {
          cursorEndISO = parsed.endISO;
        }
      } else {
        const newStart = addDaysISO(cursorEndISO, 1);
        const newEnd = addDaysISO(newStart, 6);
        nextDates = formatRoadmapDateRange(newStart, newEnd);
        cursorEndISO = newEnd;
        shifted = true;
      }

      upcomingRows.push({
        ...week,
        dates: nextDates,
        content: nextContent,
        lessons: nextLessons,
        shifted,
      });
    }

    const combined: DisplayRoadmapWeek[] = [...syncedRows, ...upcomingRows];

    // Re-number T1..TN and compute dynamic Remaining (Ngoại / Sản)
    let totalNgoai = 0;
    let totalSan = 0;
    const rowCounts = combined.map((w) => {
      if (w.syncedFromDeadline && w.deadlineDate) {
        const items = byDeadline.get(w.deadlineDate) || [];
        const n = items.filter((it) => it.isNgoai).length;
        const sa = items.filter((it) => it.isSan).length;
        totalNgoai += n;
        totalSan += sa;
        return { n, sa };
      }
      const cnt = w.lessons?.length || 0;
      if (w.type === "ngoai") {
        const realN = (w.lessons || []).filter(
          (l) => !normalizeVN(l).startsWith("tong on")
        ).length;
        totalNgoai += realN;
        return { n: realN, sa: 0 };
      }
      if (w.type === "san") {
        totalSan += cnt;
        return { n: 0, sa: cnt };
      }
      totalSan += cnt;
      return { n: 0, sa: cnt };
    });

    let remN = totalNgoai;
    let remS = totalSan;
    return combined.map((w, idx) => {
      remN = Math.max(0, remN - rowCounts[idx].n);
      remS = Math.max(0, remS - rowCounts[idx].sa);
      return {
        ...w,
        label: `T${idx + 1}`,
        phase: remN > 0 || rowCounts[idx].n > 0 ? "gd1a" : "gd1b",
        remain: `${remN} / ${remS}`,
      };
    });
  }, [
    isEditing,
    data.weeks,
    myTopics,
    mySections,
    mySubjects,
    getStudyNoteDeadline,
    getProgress,
    activeMember,
  ]);

  const doneCount = useMemo(
    () => displayWeeks.filter((w) => Boolean(w.done)).length,
    [displayWeeks]
  );
  const totalWeeks = displayWeeks.length;
  const pct = totalWeeks > 0 ? Math.round((doneCount / totalWeeks) * 100) : 0;

  const visibleWeeks = useMemo(() => {
    if (filter === "gd1a" || filter === "gd1b") {
      return displayWeeks.filter((w) => w.phase === filter);
    }
    return displayWeeks;
  }, [displayWeeks, filter]);

  const showSchedule = ["all", "gd1a", "gd1b", "schedule"].includes(filter);
  const showMaterials = ["all", "materials"].includes(filter);
  const showGd2 = ["all", "gd2"].includes(filter);
  const showGd3 = ["all", "gd3"].includes(filter);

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
          {history.length > 0 && (
            <button
              type="button"
              onClick={handleUndo}
              title="Hoàn tác thao tác chỉnh sửa gần nhất"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Hoàn tác
            </button>
          )}
          {isEditing && (
            <button
              type="button"
              onClick={handleResetDefault}
              title="Khôi phục bản lộ trình mặc định"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Mặc định
            </button>
          )}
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
        <section className="glass-card space-y-4 p-4 sm:p-5">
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
                    week.customTypeLabel ||
                    (week.type === "ngoai"
                      ? "Ngoại"
                      : week.type === "combo"
                      ? "Kết hợp"
                      : "Sản");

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
                          <div className="flex flex-col gap-0.5">
                            <span className="whitespace-nowrap">{week.dates}</span>
                            {week.syncedFromDeadline && (
                              <span className="inline-flex w-fit items-center rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                Đồng bộ deadline
                              </span>
                            )}
                            {week.shifted && !week.syncedFromDeadline && (
                              <span className="inline-flex w-fit items-center rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                                Tự dời lịch
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        {isEditing ? (
                          <div className="space-y-1.5">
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
                            <textarea
                              rows={Math.max(2, (week.lessons?.length || 0) + 1)}
                              value={(week.lessons || []).join("\n")}
                              onChange={(e) => {
                                const lines = e.target.value
                                  .split(/\r?\n/)
                                  .map((s) => s.trim())
                                  .filter(Boolean);
                                commitChange((prev) => ({
                                  ...prev,
                                  weeks: prev.weeks.map((w) =>
                                    w.id === week.id
                                      ? { ...w, lessons: lines }
                                      : w
                                  ),
                                }));
                              }}
                              placeholder="Mỗi dòng 1 tên bài học..."
                              className={cn(inputCls, "text-[11px] leading-relaxed")}
                            />
                          </div>
                        ) : (
                          <div className="space-y-1.5">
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
                                  "font-semibold text-slate-900 dark:text-slate-100",
                                  week.done && "line-through"
                                )}
                              >
                                {week.content}
                              </span>
                            </div>
                            {week.lessons && week.lessons.length > 0 && (
                              <ul
                                className={cn(
                                  "space-y-0.5 pl-1 text-[11.5px] leading-snug text-slate-600 dark:text-slate-300",
                                  week.done && "line-through opacity-75"
                                )}
                              >
                                {week.lessons.map((lesson, lIdx) => {
                                  const syncedTopic = week.syncedTopics?.[lIdx];
                                  return (
                                    <li key={lIdx} className="flex items-start gap-1.5">
                                      {syncedTopic?.done ? (
                                        <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                                      ) : (
                                        <span
                                          className={cn(
                                            "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                                            week.type === "ngoai"
                                              ? "bg-sky-400"
                                              : week.type === "combo"
                                              ? "bg-purple-400"
                                              : "bg-rose-400"
                                          )}
                                        />
                                      )}
                                      <span
                                        className={cn(
                                          syncedTopic?.done &&
                                            !week.done &&
                                            "text-emerald-700 line-through dark:text-emerald-400"
                                        )}
                                      >
                                        {lesson}
                                      </span>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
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
                            onChange={(e) => {
                              const nextChecked = e.target.checked;
                              if (week.syncedFromDeadline && week.syncedTopics) {
                                week.syncedTopics.forEach((st) => {
                                  const curStatus = activeMember
                                    ? getProgress(activeMember.id, st.id)?.status
                                    : "not_started";
                                  if (nextChecked) {
                                    if (
                                      !curStatus ||
                                      curStatus === "not_started" ||
                                      curStatus === "in_progress"
                                    ) {
                                      updateTopicStatus(st.id, "round_1");
                                    }
                                  } else if (
                                    curStatus === "round_1" ||
                                    curStatus === "round_2" ||
                                    curStatus === "mastered"
                                  ) {
                                    updateTopicStatus(st.id, "not_started");
                                  }
                                });
                                flash(
                                  nextChecked
                                    ? "Đã đánh dấu hoàn thành & đồng bộ sang Tài liệu"
                                    : "Đã bỏ tích hoàn thành & đồng bộ sang Tài liệu"
                                );
                                return;
                              }
                              commitChange((prev) => ({
                                ...prev,
                                weeks: prev.weeks.map((w) =>
                                  w.id === week.id
                                    ? { ...w, done: nextChecked }
                                    : w
                                ),
                              }));
                            }}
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
            <article className="glass-card overflow-hidden p-0">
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
            <article className="glass-card overflow-hidden p-0">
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

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type {
  ExamPaperStatus,
  ExamScope,
  MemberRole,
  MemberSyllabusPrefs,
  MemberSyncPrefs,
  ProgressStatus,
  ReferenceTier,
  ResourceType,
  StudyTrack,
  SubjectCategory,
  TimelineEventCategory,
  TimelineTimeSlot,
  TopicPriority,
} from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function normalizeVN(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

export function formatDateVN(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatShortDateVN(dateStr?: string | null): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  });
}

export function formatDateTimeVN(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseDateStr: string, days: number): string {
  const base = new Date(`${baseDateStr}T00:00:00`);
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, "0");
  const d = String(base.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function daysBetween(fromISO: string, toISO: string): number {
  const a = new Date(`${fromISO}T00:00:00`).getTime();
  const b = new Date(`${toISO}T00:00:00`).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export function calculateNextReview(
  reviewCount: number,
  intervals: number[],
  manualDays?: number
): string {
  const today = getTodayISO();
  if (typeof manualDays === "number" && manualDays > 0) {
    return addDaysISO(today, manualDays);
  }
  const safeIntervals = intervals.length > 0 ? intervals : [3, 7, 14, 30];
  const idx = Math.min(Math.max(reviewCount, 0), safeIntervals.length - 1);
  return addDaysISO(today, safeIntervals[idx]);
}

export function isProgressCompleted(status: ProgressStatus): boolean {
  return status === "round_1" || status === "round_2" || status === "mastered";
}

export function sanitizeExternalUrl(rawUrl?: string | null): string | undefined {
  if (!rawUrl || typeof rawUrl !== "string") return undefined;
  let s = rawUrl
    .replace(/[\uFEFF\u200B\u200C\u200D\u00A0]/g, "")
    .trim();
  if (!s) return undefined;

  // Strip wrapping markdown angle brackets, quotes, or backticks
  s = s.replace(/^[<"'`]+|[>"'`]+$/g, "").trim();
  // Strip trailing sentence punctuation
  s = s.replace(/[.,;]+$/, "").trim();
  // Strip unmatched trailing ')'
  while (s.endsWith(")")) {
    const opens = (s.match(/\(/g) || []).length;
    const closes = (s.match(/\)/g) || []).length;
    if (closes > opens) {
      s = s.slice(0, -1).trim();
    } else {
      break;
    }
  }
  s = s.replace(/[.,;]+$/, "").trim();
  if (!s) return undefined;

  // Remove accidental line-breaks/spaces inside a URL
  if (/^(?:https?:\/\/|www\.|(?:drive|docs|sheets|slides)\.google\.com)/i.test(s)) {
    s = s.replace(/\s+/g, "");
  }

  // Add https:// if user/importer omitted protocol on known Google/www domains
  if (
    !/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s) &&
    /^(?:www\.|(?:drive|docs|sheets|slides)\.google\.com\/)/i.test(s)
  ) {
    s = `https://${s}`;
  }

  // Unwrap Google Search / Google Redirect URLs (e.g. google.com/search?q=https%3A%2F%2Fdocs.google.com...)
  for (let i = 0; i < 3; i++) {
    try {
      const parsed = new URL(s);
      const host = parsed.hostname.toLowerCase();
      const isGoogleHost = /^(?:www\.)?google\.[a-z.]+$/.test(host);
      if (isGoogleHost && (parsed.pathname === "/search" || parsed.pathname === "/url")) {
        const inner = parsed.searchParams.get("q") || parsed.searchParams.get("url");
        if (inner) {
          let candidate = inner.trim();
          if (
            !/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate) &&
            /^(?:www\.|(?:drive|docs|sheets|slides)\.google\.com\/)/i.test(candidate)
          ) {
            candidate = `https://${candidate}`;
          }
          if (/^https?:\/\//i.test(candidate)) {
            s = candidate;
            continue;
          }
        }
      }
      break;
    } catch {
      break;
    }
  }

  try {
    const finalUrl = new URL(s);
    if (finalUrl.protocol !== "http:" && finalUrl.protocol !== "https:") {
      return undefined;
    }
    return finalUrl.toString();
  } catch {
    return undefined;
  }
}

export function extractYouTubeEmbedUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?(?:[^#]*&)?v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/(?:embed|shorts|live)\/)([a-zA-Z0-9_-]{11})/,
  ];
  let videoId: string | null = null;
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m?.[1]) {
      videoId = m[1];
      break;
    }
  }
  if (!videoId) return null;
  // Optional start timestamp (?t=90s or ?t=1m30s or ?start=90)
  let startSec = 0;
  const tMatch = trimmed.match(/[?&#](?:t|start)=([0-9hms]+)/i);
  if (tMatch?.[1]) {
    const raw = tMatch[1].toLowerCase();
    if (/^\d+s?$/.test(raw)) {
      startSec = parseInt(raw, 10);
    } else {
      const h = raw.match(/(\d+)h/)?.[1];
      const m = raw.match(/(\d+)m/)?.[1];
      const s = raw.match(/(\d+)s/)?.[1];
      startSec =
        (h ? parseInt(h, 10) * 3600 : 0) +
        (m ? parseInt(m, 10) * 60 : 0) +
        (s ? parseInt(s, 10) : 0);
    }
  }
  return `https://www.youtube.com/embed/${videoId}${startSec > 0 ? `?start=${startSec}` : ""}`;
}

export function toDrivePreviewUrl(url: string): {
  canEmbed: boolean;
  embedUrl: string;
  isFolder: boolean;
  isYouTube?: boolean;
} {
  const trimmed = sanitizeExternalUrl(url) || url.trim();

  // 1. YouTube video / record URL
  const ytEmbed = extractYouTubeEmbedUrl(trimmed);
  if (ytEmbed) {
    return {
      canEmbed: true,
      embedUrl: ytEmbed,
      isFolder: false,
      isYouTube: true,
    };
  }

  // 2. Google Drive folder URL (embed via embeddedfolderview)
  const folderMatch = trimmed.match(
    /drive\.google\.com\/(?:drive\/(?:u\/\d+\/)?folders\/|folderview\?(?:[^#]*&)?id=)([a-zA-Z0-9_-]+)/
  );
  if (folderMatch?.[1]) {
    return {
      canEmbed: true,
      embedUrl: `https://drive.google.com/embeddedfolderview?id=${folderMatch[1]}#list`,
      isFolder: true,
    };
  }

  // 3. Google Drive file URL (supports /file/d/{id}, /file/u/0/d/{id}, /open?id={id}, /uc?id={id})
  const fileMatch =
    trimmed.match(/drive\.google\.com\/file\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/) ||
    trimmed.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/);
  if (fileMatch?.[1]) {
    return {
      canEmbed: true,
      embedUrl: `https://drive.google.com/file/d/${fileMatch[1]}/preview`,
      isFolder: false,
    };
  }

  // 4. Google Slides published URL (/presentation/d/e/{id}/pub)
  const publishedSlidesMatch = trimmed.match(
    /docs\.google\.com\/presentation\/(?:u\/\d+\/)?d\/e\/([a-zA-Z0-9_-]+)/
  );
  if (publishedSlidesMatch?.[1]) {
    return {
      canEmbed: true,
      embedUrl: `https://docs.google.com/presentation/d/e/${publishedSlidesMatch[1]}/embed`,
      isFolder: false,
    };
  }

  // 5. Google Docs / Sheets / Slides (supports /u/0/ multi-account URLs)
  const docsMatch = trimmed.match(
    /docs\.google\.com\/(document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/
  );
  if (docsMatch?.[1] && docsMatch?.[2]) {
    return {
      canEmbed: true,
      embedUrl: `https://docs.google.com/${docsMatch[1]}/d/${docsMatch[2]}/preview`,
      isFolder: false,
    };
  }

  // 6. Direct PDF URL
  if (/\.pdf(\?|$)/i.test(trimmed)) {
    return {
      canEmbed: true,
      embedUrl: trimmed,
      isFolder: false,
    };
  }

  // 7. Direct Office file URL (.ppt/.pptx/.doc/.docx/.xls/.xlsx) via Google Docs Viewer
  if (/\.(pptx?|docx?|xlsx?)(\?|$)/i.test(trimmed)) {
    return {
      canEmbed: true,
      embedUrl: `https://docs.google.com/gview?url=${encodeURIComponent(trimmed)}&embedded=true`,
      isFolder: false,
    };
  }

  return { canEmbed: false, embedUrl: trimmed, isFolder: false };
}

export function stripLeadingTopicNumber(title: string): string {
  const cleaned = title.replace(/^\s*\d+\.\s+/, "").trim();
  return cleaned || title.trim();
}

export function parseSyllabusImport(
  rawText: string
): Array<{ title: string; priority: TopicPriority; lecturerTag?: string }> {
  return rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      // Format supported: "Tên bài | high/medium/low | Thầy/Cô - BV"
      const parts = line.split(/[|,;\t]/).map((p) => p.trim());
      const title = stripLeadingTopicNumber(parts[0] || line);
      const rawPrio = (parts[1] || "").toLowerCase();
      let priority: TopicPriority = "medium";
      if (rawPrio === "high" || rawPrio === "cao" || rawPrio === "hy") {
        priority = "high";
      } else if (rawPrio === "low" || rawPrio === "thap" || rawPrio === "ngoai") {
        priority = "low";
      }
      const lecturerTag = parts[2] || undefined;
      return { title, priority, lecturerTag };
    });
}

export const PROGRESS_STATUS_META: Record<
  ProgressStatus,
  {
    label: string;
    shortLabel: string;
    bgClass: string;
    textClass: string;
    dotClass: string;
  }
> = {
  not_started: {
    label: "Chưa học",
    shortLabel: "Chưa",
    bgClass: "bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700",
    textClass: "text-slate-600 dark:text-slate-400",
    dotClass: "bg-slate-400",
  },
  in_progress: {
    label: "Đang học",
    shortLabel: "Đang học",
    bgClass: "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800",
    textClass: "text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  round_1: {
    label: "Đã xong V1",
    shortLabel: "Xong V1",
    bgClass: "bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800",
    textClass: "text-sky-700 dark:text-sky-300",
    dotClass: "bg-sky-500",
  },
  round_2: {
    label: "Đã xong V2",
    shortLabel: "Xong V2",
    bgClass: "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800",
    textClass: "text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  mastered: {
    label: "Vững kiến thức",
    shortLabel: "Vững",
    bgClass: "bg-teal-100 dark:bg-teal-950/70 border-teal-300 dark:border-teal-700",
    textClass: "text-teal-800 dark:text-teal-200",
    dotClass: "bg-teal-600",
  },
  needs_review: {
    label: "Cần xem lại",
    shortLabel: "Xem lại",
    bgClass: "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800",
    textClass: "text-rose-700 dark:text-rose-300",
    dotClass: "bg-rose-500",
  },
};

export const PRIORITY_META: Record<
  TopicPriority,
  { label: string; badgeClass: string }
> = {
  high: {
    label: "High-yield",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  },
  medium: {
    label: "Đề cương",
    badgeClass:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
  low: {
    label: "Ngoài ĐC hay ra",
    badgeClass:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  },
};

export const RESOURCE_TYPE_META: Record<
  ResourceType,
  { label: string; badgeClass: string }
> = {
  book: {
    label: "Sách & Giáo trình",
    badgeClass:
      "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
  },
  slide: {
    label: "Slide",
    badgeClass:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
  },
  senior_note: {
    label: "Ghi chú khóa trước",
    badgeClass:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  },
  guideline: {
    label: "Phác đồ & Đề cương",
    badgeClass:
      "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800",
  },
  video: {
    label: "Record / Video",
    badgeClass:
      "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800",
  },
  past_exam: {
    label: "Đề thi tham khảo",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  },
};

export const RESOURCE_TYPE_ORDER: ResourceType[] = [
  "book",
  "slide",
  "senior_note",
  "guideline",
  "video",
  "past_exam",
];

export const EXAM_SCOPE_META: Record<
  ExamScope,
  { label: string; badgeClass: string }
> = {
  full: {
    label: "Đề thi Full",
    badgeClass:
      "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
  },
  topic: {
    label: "Đề theo bài",
    badgeClass:
      "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800",
  },
};

export const SUBJECT_PRESETS = {
  ngoai: {
    label: "Khối Ngoại",
    subjectIds: ["sub_ngoai", "sub_san", "sub_toan", "sub_tonghop"],
  },
  noi: {
    label: "Khối Nội",
    subjectIds: ["sub_noi", "sub_nhi", "sub_toan", "sub_tonghop"],
  },
  y5: {
    label: "Y5 · Học kỳ 2",
    subjectIds: [
      "sub_y5_lao",
      "sub_y5_tmh",
      "sub_y5_lao_khoa",
      "sub_y5_dalieu",
      "sub_y5_tamthan",
      "sub_y5_huyethoc",
      "sub_y5_mat",
      "sub_y5_ngoaitk",
      "sub_y5_noitk",
    ],
  },
  all: {
    label: "Tất cả môn",
    subjectIds: [
      "sub_ngoai",
      "sub_san",
      "sub_noi",
      "sub_nhi",
      "sub_toan",
      "sub_tonghop",
      "sub_y5_lao",
      "sub_y5_tmh",
      "sub_y5_lao_khoa",
      "sub_y5_dalieu",
      "sub_y5_tamthan",
      "sub_y5_huyethoc",
      "sub_y5_mat",
      "sub_y5_ngoaitk",
      "sub_y5_noitk",
    ],
  },
} as const;

export const DEFAULT_SYLLABUS_PREFS: MemberSyllabusPrefs = {
  selectedSubjectIds: [...SUBJECT_PRESETS.ngoai.subjectIds],
  hiddenSectionIds: [],
  hiddenTopicIds: [],
  topicOverrides: {},
  sectionOverrides: {},
};

export const DEFAULT_SYNC_PREFS: MemberSyncPrefs = {
  syncExams: true,
  syncTimeline: true,
  syncLibrary: true,
  syncAllMembers: true,
  syncedMemberIds: [],
};

export function normalizeSyllabusPrefs(
  raw?: Partial<MemberSyllabusPrefs> | null
): MemberSyllabusPrefs {
  const selected = Array.isArray(raw?.selectedSubjectIds)
    ? raw.selectedSubjectIds.filter((x) => typeof x === "string")
    : [];
  return {
    selectedSubjectIds:
      selected.length > 0 ? selected : [...DEFAULT_SYLLABUS_PREFS.selectedSubjectIds],
    hiddenSectionIds: Array.isArray(raw?.hiddenSectionIds)
      ? raw.hiddenSectionIds.filter((x) => typeof x === "string")
      : [],
    hiddenTopicIds: Array.isArray(raw?.hiddenTopicIds)
      ? raw.hiddenTopicIds.filter((x) => typeof x === "string")
      : [],
    topicOverrides:
      raw?.topicOverrides && typeof raw.topicOverrides === "object"
        ? raw.topicOverrides
        : {},
    sectionOverrides:
      raw?.sectionOverrides && typeof raw.sectionOverrides === "object"
        ? raw.sectionOverrides
        : {},
  };
}

export function normalizeSyncPrefs(
  raw?: Partial<MemberSyncPrefs> | null
): MemberSyncPrefs {
  return {
    syncExams: raw?.syncExams ?? true,
    syncTimeline: raw?.syncTimeline ?? true,
    syncLibrary: raw?.syncLibrary ?? true,
    syncAllMembers: raw?.syncAllMembers ?? true,
    syncedMemberIds: Array.isArray(raw?.syncedMemberIds)
      ? raw.syncedMemberIds.filter((x) => typeof x === "string")
      : [],
    ...(raw?.accountSync && typeof raw.accountSync === "object"
      ? { accountSync: raw.accountSync }
      : {}),
  };
}

export const TRACK_META: Record<
  StudyTrack,
  {
    label: string;
    shortLabel: string;
    description: string;
    badgeClass: string;
  }
> = {
  ngoai: {
    label: "Khối Ngoại (Ngoại – Sản)",
    shortLabel: "Khối Ngoại",
    description:
      "Ngoại Tổng Quát, Sản Phụ Khoa, Toán XSTK & Môn Tổng Hợp Cơ Sở",
    badgeClass:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  },
  noi: {
    label: "Khối Nội (Nội – Nhi)",
    shortLabel: "Khối Nội",
    description: "Nội Tổng Quát, Nhi Khoa, Toán XSTK & Môn Tổng Hợp Cơ Sở",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  },
  y5: {
    label: "Y5 · Học kỳ 2 (9 môn)",
    shortLabel: "Y5",
    description:
      "Lao, Tai Mũi Họng, Lão khoa, Da Liễu, Tâm Thần, Huyết Học, Mắt, Ngoại TK & Nội TK",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  },
};

export const REFERENCE_TIER_META: Record<
  ReferenceTier,
  {
    label: string;
    shortLabel: string;
    description: string;
    badgeClass: string;
  }
> = {
  primary: {
    label: "Tài liệu chính thống (PNT)",
    shortLabel: "Chính thống",
    description:
      "Sách giáo trình, slide, đề cương chính thức của ĐHYK Phạm Ngọc Thạch & Phác đồ BV thực hành chính",
    badgeClass:
      "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800",
  },
  secondary: {
    label: "Tài liệu tham khảo thêm",
    shortLabel: "Tham khảo thêm",
    description:
      "Sách YDS/UMP/YHN, filescan, bài giảng ngoài, review/note tham khảo",
    badgeClass:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
};

export const DEFAULT_MEDICAL_NOTE_SECTIONS: Array<{
  id: string;
  title: string;
}> = [
  { id: "sec_1_daicuong", title: "1. Đại cương & Định nghĩa" },
  { id: "sec_2_nguyennhan", title: "2. Nguyên nhân & Bệnh sinh" },
  { id: "sec_3_lamsang", title: "3. Lâm sàng & Cận lâm sàng" },
  { id: "sec_4_chandoan", title: "4. Chẩn đoán & Phân độ" },
  { id: "sec_5_dieutri", title: "5. Điều trị & Phác đồ" },
  { id: "sec_6_bienchung", title: "6. Biến chứng, Tiên lượng & Bẫy đề" },
];

export const ROLE_LABEL: Record<MemberRole, string> = {
  super_admin: "Quản trị tối cao (Super Admin)",
  track_admin: "Trưởng khối (Admin)",
  member: "Thành viên",
};

export const SUBJECT_COLOR_HEX: Record<string, string> = {
  sub_ngoai: "#2350C6",
  sub_san: "#C03A7B",
  sub_noi: "#D0313E",
  sub_nhi: "#0D927E",
  sub_toan: "#7A49C3",
  sub_tonghop: "#B97C06",
  sub_y5_lao: "#0F766E",
  sub_y5_tmh: "#0284C7",
  sub_y5_lao_khoa: "#B45309",
  sub_y5_dalieu: "#DB2777",
  sub_y5_tamthan: "#7C3AED",
  sub_y5_huyethoc: "#DC2626",
  sub_y5_mat: "#2563EB",
  sub_y5_ngoaitk: "#4F46E5",
  sub_y5_noitk: "#059669",
};

export const SUBJECT_CATEGORY_LABEL: Record<SubjectCategory, string> = {
  chuyen_nganh: "Chuyên ngành (Ngoại / Sản / Nội / Nhi)",
  co_so: "Môn Tổng Hợp (4 môn Cơ sở kết hợp)",
  toan: "Toán XSTK (Thống kê & Xác suất)",
};

export const EXAM_PAPER_STATUS_META: Record<
  ExamPaperStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  upcoming: {
    label: "Chưa giải",
    badgeClass:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    dotClass: "bg-slate-400",
  },
  in_progress: {
    label: "Đang giải / Bình đề",
    badgeClass:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
    dotClass: "bg-amber-500",
  },
  reviewed: {
    label: "Đã chốt đáp án",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
    dotClass: "bg-emerald-500",
  },
};

export const TIMELINE_EVENT_META: Record<
  TimelineEventCategory,
  { label: string; badgeClass: string; barClass: string }
> = {
  exam: {
    label: "Đề thi",
    badgeClass:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
    barClass: "bg-rose-500",
  },
  school: {
    label: "Khác",
    badgeClass:
      "bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-900/50 dark:text-slate-300 dark:border-slate-700",
    barClass: "bg-slate-500",
  },
  meeting: {
    label: "Họp sửa đề",
    badgeClass:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
    barClass: "bg-sky-500",
  },
  study: {
    label: "Bài soạn",
    badgeClass:
      "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800",
    barClass: "bg-teal-600",
  },
  milestone: {
    label: "Cột mốc",
    badgeClass:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
    barClass: "bg-amber-500",
  },
};

export const TIME_SLOT_META: Record<
  TimelineTimeSlot,
  { label: string; shortLabel: string }
> = {
  all_day: { label: "Cả ngày", shortLabel: "Cả ngày" },
  morning: { label: "Buổi sáng", shortLabel: "Sáng" },
  afternoon: { label: "Buổi chiều", shortLabel: "Chiều" },
};

export function parseExamImport(rawText: string): Array<{
  title: string;
  subjectId: string | null;
  year: number | null;
  fileUrl: string;
  reviewDate: string | null;
  examScope: ExamScope;
  topicLabel: string;
}> {
  const mapSubject = (raw?: string): string | null => {
    const val = (raw || "").trim().toLowerCase();
    if (!val) return null;
    if (val.includes("ngoai than kinh") || val.includes("ngoại thần kinh") || val.includes("ngoai tk") || val.includes("ngoại tk")) {
      return "sub_y5_ngoaitk";
    }
    if (val.includes("noi than kinh") || val.includes("nội thần kinh") || val.includes("noi tk") || val.includes("nội tk")) {
      return "sub_y5_noitk";
    }
    if (val.includes("lão") || val.includes("lao khoa")) return "sub_y5_lao_khoa";
    if (val === "lao" || val.includes("bệnh lao")) return "sub_y5_lao";
    if (val.includes("tmh") || val.includes("tai mũi họng") || val.includes("tai mui hong")) {
      return "sub_y5_tmh";
    }
    if (val.includes("da liễu") || val.includes("da lieu")) return "sub_y5_dalieu";
    if (val.includes("tâm thần") || val.includes("tam than")) return "sub_y5_tamthan";
    if (val.includes("huyết học") || val.includes("huyet hoc")) return "sub_y5_huyethoc";
    if (val === "mắt" || val === "mat" || val.includes("nhãn khoa") || val.includes("nhan khoa")) {
      return "sub_y5_mat";
    }
    if (val.includes("ngoai") || val.includes("ngoại")) return "sub_ngoai";
    if (val.includes("san") || val.includes("sản")) return "sub_san";
    if (val.includes("noi") || val.includes("nội")) return "sub_noi";
    if (val.includes("nhi")) return "sub_nhi";
    if (val.includes("toan") || val.includes("toán") || val.includes("xstk")) {
      return "sub_toan";
    }
    if (
      val.includes("tonghop") ||
      val.includes("tổng hợp") ||
      val.includes("co_so") ||
      val.includes("cơ sở")
    ) {
      return "sub_tonghop";
    }
    return null;
  };

  return rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(/[|;\t]/).map((p) => p.trim());
      const title = parts[0] || line;
      const subjectId = mapSubject(parts[1]);
      const parsedYear = parts[2] ? Number.parseInt(parts[2], 10) : NaN;
      const year = Number.isFinite(parsedYear) ? parsedYear : null;
      const fileUrl = parts[3] || "";
      const dateStr = parts[4] || "";
      const reviewDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : null;
      const rawScope = (parts[5] || "").toLowerCase();
      const examScope: ExamScope =
        rawScope === "topic" ||
        rawScope === "bai" ||
        rawScope === "bài" ||
        Boolean(parts[6])
          ? "topic"
          : "full";
      const topicLabel = parts[6] || "";
      return {
        title,
        subjectId,
        year,
        fileUrl,
        reviewDate,
        examScope,
        topicLabel,
      };
    });
}

export function topicHref(topicId: string, tab?: "note" | "personal"): string {
  const params = new URLSearchParams({ id: topicId });
  if (tab) params.set("tab", tab);
  return `/topics?${params.toString()}`;
}

export const PERSONAL_EVENT_PREFIX = "[personal]";

export function isPersonalTimelineEvent(ev: {
  id: string;
  note?: string | null;
}): boolean {
  return (
    ev.id.startsWith("te_dl_exam_") ||
    ev.id.startsWith("te_dl_note_") ||
    ev.id.startsWith("te_auto_exam_dl_") ||
    ev.id.startsWith("te_personal_") ||
    (ev.note || "").trimStart().startsWith(PERSONAL_EVENT_PREFIX)
  );
}

export function stripPersonalEventTag(note?: string | null): string {
  return (note || "").replace(/^\[personal\]\s*/i, "").trim();
}

export function encodePersonalEventNote(
  note: string,
  isPersonal: boolean
): string {
  const clean = stripPersonalEventTag(note);
  if (!isPersonal) return clean;
  return clean ? `${PERSONAL_EVENT_PREFIX} ${clean}` : PERSONAL_EVENT_PREFIX;
}

export interface MeetingDetails {
  time: string;
  location: string;
  note: string;
}

const MEETING_META_REGEX = /^\[meeting_meta:(\{.*?\})\]\s*/;

export function parseMeetingDetails(rawNote?: string | null): MeetingDetails {
  const clean = stripPersonalEventTag(rawNote);
  const match = clean.match(MEETING_META_REGEX);
  if (!match) {
    return { time: "", location: "", note: clean };
  }
  const rest = clean.slice(match[0].length).trim();
  let time = "";
  let location = "";
  try {
    const parsed = JSON.parse(match[1]) as { t?: string; l?: string };
    if (typeof parsed.t === "string") time = parsed.t.trim();
    if (typeof parsed.l === "string") location = parsed.l.trim();
  } catch {
    // ignore malformed meta
  }
  return { time, location, note: rest };
}

export function encodeMeetingDetails(details: {
  time?: string;
  location?: string;
  note?: string;
}): string {
  const time = (details.time || "").trim();
  const location = (details.location || "").trim();
  const note = (details.note || "").trim();
  if (!time && !location) return note;
  const meta = JSON.stringify({
    ...(time ? { t: time } : {}),
    ...(location ? { l: location } : {}),
  });
  return note ? `[meeting_meta:${meta}] ${note}` : `[meeting_meta:${meta}]`;
}

export function getDisplayEventNote(note?: string | null): string {
  const clean = stripPersonalEventTag(note);
  if (clean.startsWith("exam:") || clean.startsWith("topic:")) {
    return "";
  }
  return parseMeetingDetails(clean).note;
}

import type { StudyTrack } from "@/types";
import { sanitizeExternalUrl } from "@/lib/utils";

export type QuizOptionKey = "A" | "B" | "C" | "D" | "E";

export type QuizOptionsMap = Record<"A" | "B" | "C" | "D", string> & {
  E?: string;
};

export type HighlightColor = "yellow" | "green" | "pink" | "blue" | "red";

export interface TextHighlight {
  text: string;
  color: HighlightColor;
}

export interface QuizQuestion {
  id: string;
  number: number;
  stem: string;
  options: QuizOptionsMap;
  correctAnswer: QuizOptionKey | null;
  explanation: string;
  questionSource: string; // VD: Câu 12 (Trang 2) - Đề Y20B Ca 1
  referenceSource: string; // VD: Sách Ngoại Tiêu Hóa PNT 2024, Trang 114-118
  sectionLabel?: string;
  editedAt?: string;
  originalCorrectAnswer?: QuizOptionKey | null;
}

export interface QuizSourceExam {
  name: string;
  url?: string;
}

export interface QuizBankItem {
  examPaperId: string;
  title: string;
  subjectId: string | null;
  sourceDocUrl?: string;
  sourceExams?: QuizSourceExam[];
  importedAt: string;
  questions: QuizQuestion[];
}

export function mergeQuizSourceExams(
  lists: Array<QuizSourceExam[] | undefined>
): QuizSourceExam[] {
  const byKey = new Map<string, QuizSourceExam>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const name = (item?.name || "").trim();
      const url = sanitizeExternalUrl(item?.url) || "";
      if (!name && !url) continue;
      const key = (name || url).toLowerCase();
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, { name: name || url, ...(url ? { url } : {}) });
      } else if (!existing.url && url) {
        byKey.set(key, { ...existing, url });
      }
    }
  }
  return Array.from(byKey.values());
}

export interface QuizAttempt {
  examPaperId: string;
  /** Phương án người dùng tô sáng đánh dấu là "ans của tôi" (không chấm đúng/sai tự động) */
  selectedAnswers: Record<string, QuizOptionKey>;
  /** Ghi chú cá nhân cho từng câu hỏi */
  notes?: Record<string, string>;
  /** Các đoạn chữ highlight theo vùng ("stem" | "A" | "B" | "C" | "D") cho từng câu */
  textHighlights?: Record<string, Record<string, TextHighlight[]>>;
  /** Giữ tương thích ngược với dữ liệu cũ */
  struckOptions: Record<string, QuizOptionKey[]>;
  flaggedQuestionIds: string[];
  highlightedPhrases: Record<string, string[]>;
  revealedQuestionIds: string[];
  gradedQuestionIds?: string[];
  mode: "practice" | "exam";
  autoReveal: boolean;
  submitted: boolean;
  updatedAt: string;
}

export interface SharedMemberQuizAttempt {
  examPaperId: string;
  memberId: string;
  memberName: string;
  track: StudyTrack;
  highlightColor: HighlightColor;
  selectedAnswers: Record<string, QuizOptionKey>;
  textHighlights: Record<string, Record<string, TextHighlight[]>>;
  notes: Record<string, string>;
  flaggedQuestionIds: string[];
  updatedAt: string;
}

const QUIZ_BANK_STORAGE_KEY = "nu-troi-quiz-bank-v1";
const QUIZ_ATTEMPTS_STORAGE_KEY = "nu-troi-quiz-attempts-v1";
const MEMBER_COLOR_STORAGE_KEY = "nu-troi-member-highlight-colors-v1";

export function loadMemberHighlightColor(memberId: string): HighlightColor {
  if (typeof window === "undefined") return "yellow";
  try {
    const raw = window.localStorage.getItem(MEMBER_COLOR_STORAGE_KEY);
    if (!raw) return "yellow";
    const map = JSON.parse(raw);
    const val = map?.[memberId];
    if (
      val === "yellow" ||
      val === "green" ||
      val === "pink" ||
      val === "blue" ||
      val === "red"
    ) {
      return val;
    }
    return "yellow";
  } catch {
    return "yellow";
  }
}

export function saveMemberHighlightColor(
  memberId: string,
  color: HighlightColor
): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(MEMBER_COLOR_STORAGE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    const next = { ...(map && typeof map === "object" ? map : {}), [memberId]: color };
    window.localStorage.setItem(MEMBER_COLOR_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function loadQuizBank(): Record<string, QuizBankItem> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(QUIZ_BANK_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveQuizBankItem(item: QuizBankItem): Record<string, QuizBankItem> {
  const bank = loadQuizBank();
  const next = { ...bank, [item.examPaperId]: item };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(QUIZ_BANK_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export function deleteQuizBankItem(examPaperId: string): Record<string, QuizBankItem> {
  const bank = loadQuizBank();
  const next = { ...bank };
  delete next[examPaperId];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(QUIZ_BANK_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function loadQuizAttempt(examPaperId: string): QuizAttempt {
  const fallback: QuizAttempt = {
    examPaperId,
    selectedAnswers: {},
    notes: {},
    textHighlights: {},
    struckOptions: {},
    flaggedQuestionIds: [],
    highlightedPhrases: {},
    revealedQuestionIds: [],
    gradedQuestionIds: [],
    mode: "practice",
    autoReveal: false,
    submitted: false,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(QUIZ_ATTEMPTS_STORAGE_KEY);
    if (!raw) return fallback;
    const all = JSON.parse(raw);
    const saved = all?.[examPaperId];
    if (!saved || typeof saved !== "object") return fallback;

    const mergedTextHighlights: Record<string, Record<string, TextHighlight[]>> = {
      ...(saved.textHighlights || {}),
    };
    if (saved.highlightedPhrases && typeof saved.highlightedPhrases === "object") {
      for (const [qId, phrases] of Object.entries(saved.highlightedPhrases)) {
        if (!Array.isArray(phrases) || phrases.length === 0) continue;
        const existingStem = mergedTextHighlights[qId]?.stem || [];
        const existingSet = new Set(existingStem.map((h) => h.text));
        const additions: TextHighlight[] = (phrases as string[])
          .filter((p) => typeof p === "string" && p.trim() && !existingSet.has(p))
          .map((p) => ({ text: p, color: "yellow" }));
        if (additions.length > 0) {
          mergedTextHighlights[qId] = {
            ...(mergedTextHighlights[qId] || {}),
            stem: [...existingStem, ...additions],
          };
        }
      }
    }

    return {
      ...fallback,
      ...saved,
      notes: saved.notes || {},
      textHighlights: mergedTextHighlights,
      examPaperId,
    };
  } catch {
    return fallback;
  }
}

export function saveQuizAttempt(attempt: QuizAttempt): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(QUIZ_ATTEMPTS_STORAGE_KEY);
    const all = raw ? JSON.parse(raw) : {};
    const next = {
      ...(all && typeof all === "object" ? all : {}),
      [attempt.examPaperId]: {
        ...attempt,
        updatedAt: new Date().toISOString(),
      },
    };
    window.localStorage.setItem(QUIZ_ATTEMPTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

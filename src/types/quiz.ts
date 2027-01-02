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
  groupAttempt?: QuizAttempt;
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

export const ACCOUNT_DATA_CHANGED_EVENT = "nu-troi:account-data-changed";
export const ACCOUNT_DATA_HYDRATED_EVENT = "nu-troi:account-data-hydrated";
export const QUIZ_ATTEMPTS_HYDRATED_EVENT = "nu-troi:quiz-attempts-hydrated";
const ATTEMPT_META_HIGHLIGHT_KEY = "__meta_state__";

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

export function loadAllMemberHighlightColors(): Record<string, HighlightColor> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(MEMBER_COLOR_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const result: Record<string, HighlightColor> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (v === "yellow" || v === "green" || v === "pink" || v === "blue" || v === "red") {
        result[k] = v;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function saveAllMemberHighlightColors(
  colors: Record<string, string>,
  silent = false
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MEMBER_COLOR_STORAGE_KEY, JSON.stringify(colors));
    if (!silent) {
      window.dispatchEvent(
        new CustomEvent(ACCOUNT_DATA_CHANGED_EVENT, {
          detail: { domain: "memberHighlightColors" },
        })
      );
    }
  } catch {
    // ignore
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
    window.dispatchEvent(
      new CustomEvent(ACCOUNT_DATA_CHANGED_EVENT, {
        detail: { domain: "memberHighlightColors" },
      })
    );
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
    updatedAt: "",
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

export function saveQuizAttempt(
  attempt: QuizAttempt,
  options?: { preserveUpdatedAt?: boolean; silent?: boolean }
): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(QUIZ_ATTEMPTS_STORAGE_KEY);
    const all = raw ? JSON.parse(raw) : {};
    const nextUpdatedAt =
      options?.preserveUpdatedAt && attempt.updatedAt
        ? attempt.updatedAt
        : new Date().toISOString();
    const next = {
      ...(all && typeof all === "object" ? all : {}),
      [attempt.examPaperId]: {
        ...attempt,
        updatedAt: nextUpdatedAt,
      },
    };
    window.localStorage.setItem(QUIZ_ATTEMPTS_STORAGE_KEY, JSON.stringify(next));
    if (!options?.silent && !attempt.examPaperId.endsWith("__group")) {
      window.dispatchEvent(
        new CustomEvent(ACCOUNT_DATA_CHANGED_EVENT, {
          detail: { domain: "quizAttempts", examPaperId: attempt.examPaperId },
        })
      );
    }
  } catch {
    // ignore
  }
}

export function normalizeCloudQuizAttempt(
  raw: unknown,
  examPaperId: string
): QuizAttempt | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Partial<QuizAttempt>;
  return {
    examPaperId,
    selectedAnswers:
      obj.selectedAnswers && typeof obj.selectedAnswers === "object"
        ? (obj.selectedAnswers as Record<string, QuizOptionKey>)
        : {},
    notes:
      obj.notes && typeof obj.notes === "object"
        ? (obj.notes as Record<string, string>)
        : {},
    textHighlights:
      obj.textHighlights && typeof obj.textHighlights === "object"
        ? (obj.textHighlights as Record<string, Record<string, TextHighlight[]>>)
        : {},
    struckOptions:
      obj.struckOptions && typeof obj.struckOptions === "object"
        ? (obj.struckOptions as Record<string, QuizOptionKey[]>)
        : {},
    flaggedQuestionIds: Array.isArray(obj.flaggedQuestionIds)
      ? obj.flaggedQuestionIds.filter((x): x is string => typeof x === "string")
      : [],
    highlightedPhrases:
      obj.highlightedPhrases && typeof obj.highlightedPhrases === "object"
        ? (obj.highlightedPhrases as Record<string, string[]>)
        : {},
    revealedQuestionIds: Array.isArray(obj.revealedQuestionIds)
      ? obj.revealedQuestionIds.filter((x): x is string => typeof x === "string")
      : [],
    gradedQuestionIds: Array.isArray(obj.gradedQuestionIds)
      ? obj.gradedQuestionIds.filter((x): x is string => typeof x === "string")
      : [],
    mode: obj.mode === "exam" ? "exam" : "practice",
    autoReveal: Boolean(obj.autoReveal),
    submitted: Boolean(obj.submitted),
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : "",
  };
}

export function normalizeCloudQuizAttemptMap(
  raw: unknown
): Record<string, QuizAttempt> {
  if (!raw || typeof raw !== "object") return {};
  const result: Record<string, QuizAttempt> = {};
  for (const [paperId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!paperId || paperId.endsWith("__group")) continue;
    const normalized = normalizeCloudQuizAttempt(value, paperId);
    if (normalized) {
      result[paperId] = normalized;
    }
  }
  return result;
}

export function areQuizAttemptsEquivalent(
  a?: QuizAttempt | null,
  b?: QuizAttempt | null
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    JSON.stringify({
      selectedAnswers: a.selectedAnswers || {},
      notes: a.notes || {},
      textHighlights: a.textHighlights || {},
      struckOptions: a.struckOptions || {},
      flaggedQuestionIds: a.flaggedQuestionIds || [],
      revealedQuestionIds: a.revealedQuestionIds || [],
      gradedQuestionIds: a.gradedQuestionIds || [],
      mode: a.mode || "practice",
      autoReveal: Boolean(a.autoReveal),
      submitted: Boolean(a.submitted),
    }) ===
    JSON.stringify({
      selectedAnswers: b.selectedAnswers || {},
      notes: b.notes || {},
      textHighlights: b.textHighlights || {},
      struckOptions: b.struckOptions || {},
      flaggedQuestionIds: b.flaggedQuestionIds || [],
      revealedQuestionIds: b.revealedQuestionIds || [],
      gradedQuestionIds: b.gradedQuestionIds || [],
      mode: b.mode || "practice",
      autoReveal: Boolean(b.autoReveal),
      submitted: Boolean(b.submitted),
    })
  );
}

export function mergeQuizAttemptMaps(
  localMap: Record<string, QuizAttempt>,
  cloudMap: Record<string, QuizAttempt>
): {
  merged: Record<string, QuizAttempt>;
  localChanged: boolean;
  cloudNeedsUpdate: boolean;
  changedPaperIds: string[];
} {
  const merged: Record<string, QuizAttempt> = { ...localMap };
  let localChanged = false;
  let cloudNeedsUpdate = false;
  const changedPaperIds: string[] = [];

  const allPaperIds = new Set([
    ...Object.keys(localMap),
    ...Object.keys(cloudMap),
  ]);

  for (const paperId of allPaperIds) {
    if (!paperId || paperId.endsWith("__group")) continue;
    const local = localMap[paperId];
    const cloud = cloudMap[paperId];
    const localTs = Date.parse(local?.updatedAt || "") || 0;
    const cloudTs = Date.parse(cloud?.updatedAt || "") || 0;
    const localMeaningful = isQuizAttemptMeaningful(local);
    const cloudMeaningful = isQuizAttemptMeaningful(cloud);

    if (!local && cloud) {
      if (cloudMeaningful || cloudTs > 0) {
        merged[paperId] = cloud;
        localChanged = true;
        changedPaperIds.push(paperId);
      }
      continue;
    }

    if (local && !cloud) {
      if (localMeaningful) {
        cloudNeedsUpdate = true;
      }
      continue;
    }

    if (!local || !cloud) continue;

    // Both exist
    if (cloudTs > localTs) {
      if (!areQuizAttemptsEquivalent(local, cloud) || local.updatedAt !== cloud.updatedAt) {
        merged[paperId] = cloud;
        localChanged = true;
        changedPaperIds.push(paperId);
      }
    } else if (localTs > cloudTs) {
      if (!areQuizAttemptsEquivalent(local, cloud)) {
        cloudNeedsUpdate = true;
      }
    } else {
      // Equal timestamps (including both 0)
      if (!localMeaningful && cloudMeaningful) {
        merged[paperId] = cloud;
        localChanged = true;
        changedPaperIds.push(paperId);
      } else if (localMeaningful && !cloudMeaningful) {
        cloudNeedsUpdate = true;
      }
    }
  }

  return { merged, localChanged, cloudNeedsUpdate, changedPaperIds };
}

export function loadAllQuizAttempts(): Record<string, QuizAttempt> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(QUIZ_ATTEMPTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const result: Record<string, QuizAttempt> = {};
    for (const key of Object.keys(parsed as Record<string, unknown>)) {
      result[key] = loadQuizAttempt(key);
    }
    return result;
  } catch {
    return {};
  }
}

export function saveAllQuizAttempts(attempts: Record<string, QuizAttempt>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(QUIZ_ATTEMPTS_STORAGE_KEY, JSON.stringify(attempts));
  } catch {
    // ignore
  }
}

export function isQuizAttemptMeaningful(attempt?: QuizAttempt | null): boolean {
  if (!attempt) return false;
  if (Object.keys(attempt.selectedAnswers || {}).length > 0) return true;
  if (Object.keys(attempt.notes || {}).some((k) => Boolean(attempt.notes?.[k]?.trim()))) {
    return true;
  }
  if ((attempt.flaggedQuestionIds || []).length > 0) return true;
  if ((attempt.gradedQuestionIds || []).length > 0) return true;
  if ((attempt.revealedQuestionIds || []).length > 0) return true;
  if (Object.keys(attempt.struckOptions || {}).some((k) => (attempt.struckOptions?.[k]?.length || 0) > 0)) {
    return true;
  }
  if (
    Object.entries(attempt.textHighlights || {}).some(
      ([qId, regions]) =>
        qId !== ATTEMPT_META_HIGHLIGHT_KEY &&
        Object.values(regions || {}).some((arr) => Array.isArray(arr) && arr.length > 0)
    )
  ) {
    return true;
  }
  return Boolean(attempt.submitted);
}

export function packAttemptTextHighlightsForCloud(
  attempt: QuizAttempt
): Record<string, Record<string, Array<{ text: string; color: string }>>> {
  const packed: Record<string, Record<string, Array<{ text: string; color: string }>>> = {};
  for (const [qId, regions] of Object.entries(attempt.textHighlights || {})) {
    if (qId === ATTEMPT_META_HIGHLIGHT_KEY) continue;
    packed[qId] = regions;
  }
  const metaPayload = {
    gradedQuestionIds: attempt.gradedQuestionIds || [],
    revealedQuestionIds: attempt.revealedQuestionIds || [],
    struckOptions: attempt.struckOptions || {},
    mode: attempt.mode || "practice",
    autoReveal: Boolean(attempt.autoReveal),
    submitted: Boolean(attempt.submitted),
  };
  packed[ATTEMPT_META_HIGHLIGHT_KEY] = {
    meta: [{ text: JSON.stringify(metaPayload), color: "yellow" }],
  };
  return packed;
}

export function unpackAttemptFromCloudRow(row: {
  exam_paper_id: string;
  selected_answers?: Record<string, string> | null;
  text_highlights?: Record<string, Record<string, Array<{ text: string; color: string }>>> | null;
  notes?: Record<string, string> | null;
  flagged_question_ids?: string[] | null;
  updated_at?: string | null;
}): QuizAttempt {
  const rawHighlights = row.text_highlights && typeof row.text_highlights === "object"
    ? row.text_highlights
    : {};
  const cleanHighlights: Record<string, Record<string, TextHighlight[]>> = {};
  let meta: {
    gradedQuestionIds?: string[];
    revealedQuestionIds?: string[];
    struckOptions?: Record<string, QuizOptionKey[]>;
    mode?: "practice" | "exam";
    autoReveal?: boolean;
    submitted?: boolean;
  } = {};

  for (const [qId, regions] of Object.entries(rawHighlights)) {
    if (qId === ATTEMPT_META_HIGHLIGHT_KEY) {
      const metaText = regions?.meta?.[0]?.text;
      if (typeof metaText === "string") {
        try {
          const parsed = JSON.parse(metaText);
          if (parsed && typeof parsed === "object") {
            meta = parsed;
          }
        } catch {
          // ignore malformed meta
        }
      }
      continue;
    }
    cleanHighlights[qId] = regions as Record<string, TextHighlight[]>;
  }

  return {
    examPaperId: row.exam_paper_id,
    selectedAnswers: (row.selected_answers || {}) as Record<string, QuizOptionKey>,
    notes: (row.notes || {}) as Record<string, string>,
    textHighlights: cleanHighlights,
    struckOptions: meta.struckOptions || {},
    flaggedQuestionIds: Array.isArray(row.flagged_question_ids)
      ? row.flagged_question_ids
      : [],
    highlightedPhrases: {},
    revealedQuestionIds: Array.isArray(meta.revealedQuestionIds)
      ? meta.revealedQuestionIds
      : [],
    gradedQuestionIds: Array.isArray(meta.gradedQuestionIds)
      ? meta.gradedQuestionIds
      : [],
    mode: meta.mode === "exam" ? "exam" : "practice",
    autoReveal: Boolean(meta.autoReveal),
    submitted: Boolean(meta.submitted),
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

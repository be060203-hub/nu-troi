export type QuizOptionKey = "A" | "B" | "C" | "D";

export interface QuizQuestion {
  id: string;
  number: number;
  stem: string;
  options: Record<QuizOptionKey, string>;
  correctAnswer: QuizOptionKey | null;
  explanation: string;
  questionSource: string; // VD: Câu 12 (Trang 2) - Đề Y20B Ca 1
  referenceSource: string; // VD: Sách Ngoại Tiêu Hóa PNT 2024, Trang 114-118
  sectionLabel?: string;
}

export interface QuizBankItem {
  examPaperId: string;
  title: string;
  subjectId: string | null;
  sourceDocUrl?: string;
  importedAt: string;
  questions: QuizQuestion[];
}

export interface QuizAttempt {
  examPaperId: string;
  selectedAnswers: Record<string, QuizOptionKey>;
  struckOptions: Record<string, QuizOptionKey[]>;
  flaggedQuestionIds: string[];
  highlightedPhrases: Record<string, string[]>;
  revealedQuestionIds: string[];
  mode: "practice" | "exam";
  autoReveal: boolean;
  submitted: boolean;
  updatedAt: string;
}

const QUIZ_BANK_STORAGE_KEY = "nu-troi-quiz-bank-v1";
const QUIZ_ATTEMPTS_STORAGE_KEY = "nu-troi-quiz-attempts-v1";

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
    struckOptions: {},
    flaggedQuestionIds: [],
    highlightedPhrases: {},
    revealedQuestionIds: [],
    mode: "practice",
    autoReveal: true,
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
    return { ...fallback, ...saved, examPaperId };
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

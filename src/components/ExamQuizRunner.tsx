"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  Flag,
  FolderOpen,
  ImagePlus,
  Link2,
  Loader2,
  Maximize2,
  MessageCircleQuestion,
  Minimize2,
  PanelTopClose,
  Lock,
  PanelTopOpen,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  Undo2,
  User,
  Users,
  X,
  XCircle,
} from "lucide-react";
import {
  exportQuizToGoogleDoc,
} from "@/lib/examQuizExporter";
import {
  parseQuizFromText,
  SAMPLE_GOOGLE_DOC_TEMPLATE,
  SAMPLE_MULTI_LESSON_TEMPLATE,
} from "@/lib/examQuizParser";
import {
  AI_SKILL_THEM_DE_FILENAME,
  AI_SKILL_THEM_DE_MD,
  copyTextToClipboard,
  downloadTextFile,
} from "@/lib/txtTemplatesAndSkills";
import { useStore } from "@/context/StoreContext";
import { normalizeVN, sanitizeExternalUrl } from "@/lib/utils";
import { RICH_NOTE_PROSE_CLASS } from "@/lib/noteStyles";
import { RichNoteRenderer } from "@/components/RichNoteRenderer";
import { InlineSplitNoteEditor } from "@/components/InlineSplitNoteEditor";
import { getSupabaseClient } from "@/lib/supabase";
import {
  fetchExamQuizGroupAttemptFromCloud,
  fetchQuizAttemptsFromCloud,
  subscribeExamQuizRowRealtime,
  subscribeQuizAttemptsRealtime,
  uploadNoteImage,
  upsertExamQuizGroupAttempt,
  upsertQuizAttemptRow,
} from "@/lib/supabaseSync";
import {
  QUIZ_ATTEMPTS_HYDRATED_EVENT,
  areQuizAttemptsEquivalent,
  isQuizAttemptMeaningful,
  loadMemberHighlightColor,
  loadQuizAttempt,
  mergeQuizSourceExams,
  packAttemptTextHighlightsForCloud,
  saveQuizAttempt,
  saveQuizBankItem,
  unpackAttemptFromCloudRow,
  type HighlightColor,
  type QuizAttempt,
  type QuizBankItem,
  type QuizOptionKey,
  type QuizOptionsMap,
  type QuizQuestion,
  type QuizSourceExam,
} from "@/types/quiz";

interface ExamQuizRunnerProps {
  quiz: QuizBankItem;
  onClose: () => void;
  onUpdateQuiz?: (updated: QuizBankItem) => void;
}

interface HistorySnapshot {
  quiz: QuizBankItem;
  attempt: QuizAttempt;
}

const OPTION_KEYS: QuizOptionKey[] = ["A", "B", "C", "D"];
const ALL_OPTION_KEYS: QuizOptionKey[] = ["A", "B", "C", "D", "E"];
const MAX_HISTORY = 60;
const GROUP_ATTEMPT_MEMBER_ID = "__group_shared__";

const HIGHLIGHT_STYLES: Record<
  HighlightColor,
  {
    label: string;
    markClass: string;
    dotClass: string;
    rowClass: string;
    btnClass: string;
    pillClass: string;
  }
> = {
  yellow: {
    label: "Vàng",
    markClass: "bg-amber-200/90 text-slate-900 dark:bg-amber-400/35 dark:text-amber-100",
    dotClass: "bg-amber-400 border-amber-500",
    rowClass: "bg-amber-50/90 border-l-4 border-amber-400 dark:bg-amber-500/15 dark:border-amber-400",
    btnClass: "bg-amber-400 text-slate-950 shadow-sm",
    pillClass: "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/25 dark:text-amber-200 dark:border-amber-400/50",
  },
  green: {
    label: "Xanh lá",
    markClass: "bg-emerald-200/90 text-slate-900 dark:bg-emerald-400/35 dark:text-emerald-100",
    dotClass: "bg-emerald-400 border-emerald-500",
    rowClass: "bg-emerald-50/85 border-l-4 border-emerald-400 dark:bg-emerald-500/15 dark:border-emerald-400",
    btnClass: "bg-emerald-500 text-white shadow-sm",
    pillClass: "bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-500/25 dark:text-emerald-200 dark:border-emerald-400/50",
  },
  pink: {
    label: "Hồng",
    markClass: "bg-pink-200/90 text-slate-900 dark:bg-pink-400/35 dark:text-pink-100",
    dotClass: "bg-pink-400 border-pink-500",
    rowClass: "bg-pink-50/85 border-l-4 border-pink-400 dark:bg-pink-500/15 dark:border-pink-400",
    btnClass: "bg-pink-500 text-white shadow-sm",
    pillClass: "bg-pink-100 text-pink-900 border-pink-300 dark:bg-pink-500/25 dark:text-pink-200 dark:border-pink-400/50",
  },
  blue: {
    label: "Xanh dương",
    markClass: "bg-sky-200/90 text-slate-900 dark:bg-sky-400/35 dark:text-sky-100",
    dotClass: "bg-sky-400 border-sky-500",
    rowClass: "bg-sky-50/85 border-l-4 border-sky-400 dark:bg-sky-500/15 dark:border-sky-400",
    btnClass: "bg-sky-500 text-white shadow-sm",
    pillClass: "bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-500/25 dark:text-sky-200 dark:border-sky-400/50",
  },
  red: {
    label: "Đỏ",
    markClass: "bg-rose-200/90 text-slate-900 dark:bg-rose-500/35 dark:text-rose-100",
    dotClass: "bg-rose-500 border-rose-600",
    rowClass: "bg-rose-50/85 border-l-4 border-rose-500 dark:bg-rose-500/15 dark:border-rose-500",
    btnClass: "bg-rose-500 text-white shadow-sm",
    pillClass: "bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-500/25 dark:text-rose-200 dark:border-rose-400/50",
  },
};

type FilterMode = "all" | "noted" | "flagged" | "edited" | "marked";

interface QuestionEditDraft {
  stem: string;
  options: QuizOptionsMap;
  correctAnswer: QuizOptionKey | null;
  explanation: string;
  referenceSource: string;
  questionSource: string;
}

function extractExamNameFromQuestionSource(raw: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  // Strip leading "Câu 12 (Trang 2) - " or "Trang 3 - "
  const stripped = trimmed
    .replace(
      /^(?:Câu\s*\d+(?:\s*\([^)]*\))?|Trang\s*\d+)\s*[-–—:|]\s*/i,
      ""
    )
    .trim();
  return stripped || trimmed;
}

function normalizeExamMatchKey(s: string): string {
  return normalizeVN(s || "")
    .replace(/\.(pdf|docx?|txt|md|pptx?|xlsx?)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function deepCloneSnapshot(snap: HistorySnapshot): HistorySnapshot {
  return JSON.parse(JSON.stringify(snap));
}

const MD_IMAGE_REGEX = /!\[([^\]]*)\]\(([^)\s]+)\)/g;

function extractMarkdownImages(text: string): Array<{ raw: string; alt: string; url: string }> {
  const results: Array<{ raw: string; alt: string; url: string }> = [];
  if (!text) return results;
  for (const m of text.matchAll(MD_IMAGE_REGEX)) {
    results.push({ raw: m[0], alt: m[1] || "ảnh", url: m[2] });
  }
  return results;
}

function renderRichQuizContent(
  text: string,
  onZoomImage: (url: string) => void
): React.ReactNode {
  if (!text || !text.includes("![")) {
    return text;
  }
  const nodes: React.ReactNode[] = [];
  let lastIdx = 0;
  let imgIdx = 0;
  for (const match of text.matchAll(MD_IMAGE_REGEX)) {
    const start = match.index ?? 0;
    if (start > lastIdx) {
      nodes.push(
        <React.Fragment key={`txt-${imgIdx}-${lastIdx}`}>
          {text.slice(lastIdx, start)}
        </React.Fragment>
      );
    }
    const alt = match[1] || "Hình minh họa";
    const url = match[2];
    nodes.push(
      <span key={`img-${imgIdx}`} className="my-2 block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={alt}
          loading="lazy"
          onClick={(e) => {
            e.stopPropagation();
            onZoomImage(url);
          }}
          title="Bấm để phóng to ảnh"
          className="max-h-72 max-w-full cursor-zoom-in rounded-xl border border-slate-200/80 bg-white object-contain shadow-xs transition hover:opacity-95 dark:border-sky-300/20 dark:bg-slate-950"
        />
      </span>
    );
    lastIdx = start + match[0].length;
    imgIdx += 1;
  }
  if (lastIdx < text.length) {
    nodes.push(
      <React.Fragment key={`txt-end-${lastIdx}`}>
        {text.slice(lastIdx)}
      </React.Fragment>
    );
  }
  return nodes;
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được file ảnh"));
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          const compressed = canvas.toDataURL("image/jpeg", 0.82);
          resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

async function uploadOrCompressQuizImage(file: File): Promise<string> {
  const client = getSupabaseClient();
  if (client) {
    try {
      const publicUrl = await uploadNoteImage(client, file);
      if (publicUrl) return publicUrl;
    } catch {
      // Fallback to compressed inline data URL if Storage upload fails
    }
  }
  return await compressImageToDataUrl(file);
}

export function ExamQuizRunner({
  quiz: initialQuiz,
  onClose,
  onUpdateQuiz,
}: ExamQuizRunnerProps) {
  const [quiz, setQuiz] = useState<QuizBankItem>(initialQuiz);
  const [viewMode, setViewMode] = useState<"personal" | "group">("personal");
  const [personalAttempt, setPersonalAttempt] = useState<QuizAttempt>(() =>
    loadQuizAttempt(initialQuiz.examPaperId)
  );
  const [groupAttempt, setGroupAttempt] = useState<QuizAttempt>(() =>
    loadQuizAttempt(`${initialQuiz.examPaperId}__group`)
  );
  const skipNextGroupSyncRef = useRef(true);
  const dirtyGroupSyncRef = useRef(false);
  const groupAttemptRef = useRef<QuizAttempt>(groupAttempt);
  groupAttemptRef.current = groupAttempt;
  const [groupSyncStatus, setGroupSyncStatus] = useState<
    "idle" | "syncing" | "synced" | "error"
  >("idle");
  const [groupSyncError, setGroupSyncError] = useState<string | null>(null);
  const loadAttemptsFromCloudRef = useRef<(() => Promise<void>) | null>(null);

  const skipNextPersonalSyncRef = useRef(true);
  const dirtyPersonalSyncRef = useRef(false);
  const personalMountedPaperRef = useRef<string>(initialQuiz.examPaperId);
  const personalAttemptRef = useRef<QuizAttempt>(personalAttempt);
  personalAttemptRef.current = personalAttempt;

  const attempt = viewMode === "group" ? groupAttempt : personalAttempt;
  const setAttempt = useCallback(
    (updater: React.SetStateAction<QuizAttempt>) => {
      if (viewMode === "group") {
        dirtyGroupSyncRef.current = true;
        setGroupAttempt((prev) => {
          const next = typeof updater === "function" ? updater(prev) : updater;
          return {
            ...next,
            examPaperId: prev.examPaperId,
            updatedAt: new Date().toISOString(),
          };
        });
      } else {
        dirtyPersonalSyncRef.current = true;
        setPersonalAttempt((prev) => {
          const next = typeof updater === "function" ? updater(prev) : updater;
          return {
            ...next,
            examPaperId: prev.examPaperId,
            updatedAt: new Date().toISOString(),
          };
        });
      }
    },
    [viewMode]
  );

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);
  const noteUndoCapturedRef = useRef<Record<string, boolean>>({});

  // Toast feedback (undo / redo / reset / grade)
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fullscreen & hideable top header state
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [headerHidden, setHeaderHidden] = useState(false);

  // Side-by-side Study Note panel state
  const [notePanelOpen, setNotePanelOpen] = useState(false);
  const [noteSearchQuery, setNoteSearchQuery] = useState("");
  const [selectedNoteTopicId, setSelectedNoteTopicId] = useState<string | null>(null);
  const [noteContentSearch, setNoteContentSearch] = useState("");
  const [noteExpandedSections, setNoteExpandedSections] = useState<Record<string, boolean>>({});
  const [notePickerOpen, setNotePickerOpen] = useState(false);
  const [noteEditMode, setNoteEditMode] = useState(false);
  const userPickedNoteManuallyRef = useRef(false);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore browser fullscreen denial
    }
  };

  const handleCloseRunner = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    onClose();
  };

  // Store & member state
  const {
    state,
    activeMember,
    activeTrack,
    trackMembers,
    mySubjects,
    mySections,
    myTopics,
    getStudyNote,
    getPrivateStudyNote,
    updateStudyNoteSection,
    replaceStudyNoteSections,
    updatePrivateStudyNoteSection,
    replacePrivateStudyNoteSections,
    isSupabaseReady,
    authUser,
    addClinicQuestion,
    syncPersonalQuizAttemptsFromCloud,
  } = useStore();
  const isAdmin =
    activeMember?.role === "super_admin" ||
    activeMember?.role === "track_admin";
  const [askClinicModal, setAskClinicModal] = useState<{
    questionText: string;
    targetLecturer: string;
    assignedTo: string;
    subjectId: string;
  } | null>(null);
  const [activeColor] = useState<HighlightColor>(() =>
    loadMemberHighlightColor(activeMember.id)
  );

  // Live-update open ExamQuizRunner when StoreContext hydrates newer attempts from cloud (PC <-> Phone)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onHydrated = (e: Event) => {
      const paperIds = (e as CustomEvent<{ paperIds?: string[] }>).detail?.paperIds;
      if (Array.isArray(paperIds) && !paperIds.includes(quiz.examPaperId)) return;
      const hydrated = loadQuizAttempt(quiz.examPaperId);
      const localPersonal = personalAttemptRef.current;
      const hydratedTs = Date.parse(hydrated.updatedAt || "") || 0;
      const localTs = Date.parse(localPersonal.updatedAt || "") || 0;
      const localMeaningful = isQuizAttemptMeaningful(localPersonal);
      const hydratedMeaningful = isQuizAttemptMeaningful(hydrated);

      if (
        ((!localMeaningful && hydratedMeaningful && localTs === 0) || hydratedTs > localTs) &&
        !areQuizAttemptsEquivalent(localPersonal, hydrated)
      ) {
        skipNextPersonalSyncRef.current = true;
        dirtyPersonalSyncRef.current = false;
        setPersonalAttempt(hydrated);
      }
    };
    window.addEventListener(QUIZ_ATTEMPTS_HYDRATED_EVENT, onHydrated);
    return () => window.removeEventListener(QUIZ_ATTEMPTS_HYDRATED_EVENT, onHydrated);
  }, [quiz.examPaperId]);

  // Dual-channel Group attempt writer: writes to BOTH exam_quiz_attempts AND exam_quizzes (_metaGroupAttempt)
  // so group sync works reliably for every member even if exam_quiz_attempts table/RLS/Realtime isn't active.
  const pushGroupAttemptToCloud = useCallback(
    async (attemptToPush: QuizAttempt) => {
      if (!isSupabaseReady || !authUser) return;
      const client = getSupabaseClient();
      if (!client) return;

      const normalized: QuizAttempt = {
        ...attemptToPush,
        examPaperId: `${quiz.examPaperId}__group`,
        updatedAt: attemptToPush.updatedAt || new Date().toISOString(),
      };

      setGroupSyncStatus("syncing");
      setGroupSyncError(null);

      const [tableRes, quizRowRes] = await Promise.all([
        upsertQuizAttemptRow(client, {
          examPaperId: quiz.examPaperId,
          memberId: GROUP_ATTEMPT_MEMBER_ID,
          memberName: "Nhóm",
          track: activeTrack,
          highlightColor: "blue",
          selectedAnswers: normalized.selectedAnswers || {},
          textHighlights: packAttemptTextHighlightsForCloud(normalized),
          notes: normalized.notes || {},
          flaggedQuestionIds: normalized.flaggedQuestionIds || [],
        }),
        upsertExamQuizGroupAttempt(
          client,
          quiz.examPaperId,
          normalized,
          authUser.id
        ),
      ]);

      if (!tableRes.error || !quizRowRes.error) {
        setGroupSyncStatus("synced");
        setGroupSyncError(null);
      } else {
        setGroupSyncStatus("error");
        setGroupSyncError(quizRowRes.error || tableRes.error);
      }
    },
    [isSupabaseReady, authUser, quiz.examPaperId, activeTrack]
  );

  // Load & subscribe to BOTH personal (strictly per-account) and shared GROUP attempts in real time
  useEffect(() => {
    if (!isSupabaseReady || !authUser) return;
    const client = getSupabaseClient();
    if (!client) return;

    const memberTrackForCloud = activeMember.track || activeTrack;

    let cancelled = false;
    const loadAttemptsFromCloud = async () => {
      const [attemptsRes, quizGroupRes] = await Promise.all([
        fetchQuizAttemptsFromCloud(client, quiz.examPaperId),
        fetchExamQuizGroupAttemptFromCloud(client, quiz.examPaperId),
      ]);
      if (cancelled) return;

      const rows = attemptsRes.error ? [] : attemptsRes.rows;

      // 1. Personal attempt for this signed-in account ONLY (never shared with other group members)
      const personalRow = rows.find((r) => r.member_id === authUser.id);
      const localPersonal = personalAttemptRef.current;
      if (personalRow) {
        const cloudPersonal = unpackAttemptFromCloudRow(personalRow);
        const cloudTs = Date.parse(cloudPersonal.updatedAt || "") || 0;
        const localTs = Date.parse(localPersonal.updatedAt || "") || 0;
        const localMeaningful = isQuizAttemptMeaningful(localPersonal);
        const cloudMeaningful = isQuizAttemptMeaningful(cloudPersonal);

        if (
          ((!localMeaningful && cloudMeaningful && localTs === 0) || cloudTs > localTs) &&
          !areQuizAttemptsEquivalent(localPersonal, cloudPersonal)
        ) {
          skipNextPersonalSyncRef.current = true;
          dirtyPersonalSyncRef.current = false;
          saveQuizAttempt(cloudPersonal, { preserveUpdatedAt: true, silent: true });
          setPersonalAttempt(cloudPersonal);
        } else if (localMeaningful && localTs > cloudTs) {
          void upsertQuizAttemptRow(client, {
            examPaperId: quiz.examPaperId,
            memberId: authUser.id,
            memberName: activeMember.fullName || activeMember.shortName || "Thành viên",
            track: memberTrackForCloud,
            highlightColor: activeColor,
            selectedAnswers: localPersonal.selectedAnswers || {},
            textHighlights: packAttemptTextHighlightsForCloud(localPersonal),
            notes: localPersonal.notes || {},
            flaggedQuestionIds: localPersonal.flaggedQuestionIds || [],
          });
        }
      } else if (isQuizAttemptMeaningful(localPersonal)) {
        // First time pushing existing local personal attempt to cloud
        void upsertQuizAttemptRow(client, {
          examPaperId: quiz.examPaperId,
          memberId: authUser.id,
          memberName: activeMember.fullName || activeMember.shortName || "Thành viên",
          track: memberTrackForCloud,
          highlightColor: activeColor,
          selectedAnswers: localPersonal.selectedAnswers || {},
          textHighlights: packAttemptTextHighlightsForCloud(localPersonal),
          notes: localPersonal.notes || {},
          flaggedQuestionIds: localPersonal.flaggedQuestionIds || [],
        });
      }

      // 2. Shared GROUP attempt (used in "Nhóm" mode — synced across all members in the group)
      const sharedRow = rows.find((r) => r.member_id === GROUP_ATTEMPT_MEMBER_ID);
      const tableGroup: QuizAttempt | null = sharedRow
        ? unpackAttemptFromCloudRow({
            ...sharedRow,
            exam_paper_id: `${quiz.examPaperId}__group`,
          })
        : null;
      const quizRowGroup: QuizAttempt | null = quizGroupRes.error
        ? null
        : quizGroupRes.attempt;

      // Pick the freshest cloud group attempt between the two cloud channels
      const tableGroupTs = Date.parse(tableGroup?.updatedAt || "") || 0;
      const quizRowGroupTs = Date.parse(quizRowGroup?.updatedAt || "") || 0;
      const cloudGroup: QuizAttempt | null =
        tableGroup && quizRowGroup
          ? tableGroupTs >= quizRowGroupTs
            ? tableGroup
            : quizRowGroup
          : tableGroup || quizRowGroup;

      const localGroup = groupAttemptRef.current;
      const localGroupTs = Date.parse(localGroup.updatedAt || "") || 0;
      const cloudGroupTs = Date.parse(cloudGroup?.updatedAt || "") || 0;
      const localGroupMeaningful = isQuizAttemptMeaningful(localGroup);
      const cloudGroupMeaningful = isQuizAttemptMeaningful(cloudGroup);

      if (cloudGroup) {
        const cloudIsNewer =
          (!localGroupMeaningful && cloudGroupMeaningful && localGroupTs === 0) ||
          cloudGroupTs > localGroupTs;
        const localIsNewer =
          localGroupTs > cloudGroupTs ||
          (localGroupTs === cloudGroupTs &&
            localGroupMeaningful &&
            !cloudGroupMeaningful);

        if (cloudIsNewer) {
          if (
            !areQuizAttemptsEquivalent(localGroup, cloudGroup) ||
            localGroup.updatedAt !== cloudGroup.updatedAt
          ) {
            skipNextGroupSyncRef.current = true;
            dirtyGroupSyncRef.current = false;
            saveQuizAttempt(cloudGroup, { preserveUpdatedAt: true, silent: true });
            setGroupAttempt(cloudGroup);
          }
          setGroupSyncStatus("synced");
          setGroupSyncError(null);
        } else if (localIsNewer && !areQuizAttemptsEquivalent(localGroup, cloudGroup)) {
          dirtyGroupSyncRef.current = false;
          void pushGroupAttemptToCloud(localGroup);
        } else {
          setGroupSyncStatus("synced");
          setGroupSyncError(null);
        }
      } else if (localGroupMeaningful) {
        // Cloud has no group attempt yet, but this member already has local group work -> push immediately!
        dirtyGroupSyncRef.current = false;
        void pushGroupAttemptToCloud(localGroup);
      } else if (!attemptsRes.error || !quizGroupRes.error) {
        setGroupSyncStatus("synced");
        setGroupSyncError(null);
      }
    };

    loadAttemptsFromCloudRef.current = loadAttemptsFromCloud;
    void loadAttemptsFromCloud();
    void syncPersonalQuizAttemptsFromCloud();
    const unsubAttempts = subscribeQuizAttemptsRealtime(
      client,
      quiz.examPaperId,
      () => {
        void loadAttemptsFromCloud();
      }
    );
    const unsubQuizRow = subscribeExamQuizRowRealtime(
      client,
      quiz.examPaperId,
      () => {
        void loadAttemptsFromCloud();
      }
    );

    return () => {
      cancelled = true;
      loadAttemptsFromCloudRef.current = null;
      unsubAttempts();
      unsubQuizRow();
    };
  }, [
    isSupabaseReady,
    authUser,
    quiz.examPaperId,
    activeMember.fullName,
    activeMember.shortName,
    activeMember.track,
    activeTrack,
    activeColor,
    syncPersonalQuizAttemptsFromCloud,
    pushGroupAttemptToCloud,
  ]);

  // Auto-sync personal attempt to Supabase whenever the user answers, notes, flags, highlights, or grades
  useEffect(() => {
    if (!isSupabaseReady || !authUser) return;
    if (skipNextPersonalSyncRef.current) {
      skipNextPersonalSyncRef.current = false;
      return;
    }
    const client = getSupabaseClient();
    if (!client) return;

    const memberTrackForCloud = activeMember.track || activeTrack;

    const timer = setTimeout(() => {
      dirtyPersonalSyncRef.current = false;
      void upsertQuizAttemptRow(client, {
        examPaperId: quiz.examPaperId,
        memberId: authUser.id,
        memberName: activeMember.fullName || activeMember.shortName || "Thành viên",
        track: memberTrackForCloud,
        highlightColor: activeColor,
        selectedAnswers: personalAttempt.selectedAnswers || {},
        textHighlights: packAttemptTextHighlightsForCloud(personalAttempt),
        notes: personalAttempt.notes || {},
        flaggedQuestionIds: personalAttempt.flaggedQuestionIds || [],
      });
    }, 350);

    return () => clearTimeout(timer);
  }, [
    isSupabaseReady,
    authUser,
    quiz.examPaperId,
    activeMember.fullName,
    activeMember.shortName,
    activeMember.track,
    activeTrack,
    activeColor,
    personalAttempt.selectedAnswers,
    personalAttempt.notes,
    personalAttempt.textHighlights,
    personalAttempt.flaggedQuestionIds,
    personalAttempt.gradedQuestionIds,
    personalAttempt.revealedQuestionIds,
    personalAttempt.struckOptions,
    personalAttempt.mode,
    personalAttempt.autoReveal,
    personalAttempt.submitted,
  ]);

  // Flush any pending personal or group attempt sync immediately on unmount / tab hide
  useEffect(() => {
    const flushDirty = () => {
      if (dirtyPersonalSyncRef.current) {
        dirtyPersonalSyncRef.current = false;
        saveQuizAttempt(personalAttemptRef.current, {
          preserveUpdatedAt: true,
          silent: true,
        });
        void syncPersonalQuizAttemptsFromCloud();
      }
      if (dirtyGroupSyncRef.current) {
        dirtyGroupSyncRef.current = false;
        saveQuizAttempt(groupAttemptRef.current, {
          preserveUpdatedAt: true,
          silent: true,
        });
        void pushGroupAttemptToCloud(groupAttemptRef.current);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        flushDirty();
      }
    };
    window.addEventListener("pagehide", flushDirty);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flushDirty);
      document.removeEventListener("visibilitychange", onVisibility);
      flushDirty();
    };
  }, [syncPersonalQuizAttemptsFromCloud, pushGroupAttemptToCloud]);

  // Auto-sync shared GROUP attempt to Supabase when editing in "Nhóm" mode
  useEffect(() => {
    if (viewMode !== "group" || !isSupabaseReady || !authUser) return;
    if (skipNextGroupSyncRef.current) {
      skipNextGroupSyncRef.current = false;
      return;
    }
    if (!dirtyGroupSyncRef.current) return;

    const timer = setTimeout(() => {
      dirtyGroupSyncRef.current = false;
      void pushGroupAttemptToCloud(groupAttemptRef.current);
    }, 300);

    return () => clearTimeout(timer);
  }, [
    viewMode,
    isSupabaseReady,
    authUser,
    quiz.examPaperId,
    pushGroupAttemptToCloud,
    groupAttempt.selectedAnswers,
    groupAttempt.notes,
    groupAttempt.textHighlights,
    groupAttempt.flaggedQuestionIds,
    groupAttempt.gradedQuestionIds,
    groupAttempt.revealedQuestionIds,
    groupAttempt.struckOptions,
    groupAttempt.mode,
    groupAttempt.autoReveal,
    groupAttempt.submitted,
  ]);

  // When in "Nhóm" mode, refresh immediately on switch/focus/visibility and run a 6s safety-net poll
  // so every member stays in sync even if a browser drops its Realtime WebSocket.
  useEffect(() => {
    if (viewMode !== "group" || !isSupabaseReady || !authUser) return;
    void loadAttemptsFromCloudRef.current?.();
    const onResume = () => {
      if (document.visibilityState === "visible") {
        void loadAttemptsFromCloudRef.current?.();
      }
    };
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible" && !dirtyGroupSyncRef.current) {
        void loadAttemptsFromCloudRef.current?.();
      }
    }, 6000);
    window.addEventListener("focus", onResume);
    document.addEventListener("visibilitychange", onResume);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", onResume);
      document.removeEventListener("visibilitychange", onResume);
    };
  }, [viewMode, isSupabaseReady, authUser, quiz.examPaperId]);

  // Search & filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [selectedLesson, setSelectedLesson] = useState<string>("all");
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);

  // Open note editors
  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>({});

  // Inline full question + answer editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<QuestionEditDraft | null>(null);
  const [uploadingImgField, setUploadingImgField] = useState<string | null>(null);
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);

  // Append-import additional .md questions directly into this active exam
  const [appendImportOpen, setAppendImportOpen] = useState(false);
  const [appendRawText, setAppendRawText] = useState("");
  const [appendLessonLabel, setAppendLessonLabel] = useState("");
  const [appendError, setAppendError] = useState<string | null>(null);
  const [copiedAppendSkill, setCopiedAppendSkill] = useState(false);
  const appendFileRef = useRef<HTMLInputElement | null>(null);

  const appendParsed = useMemo(() => {
    if (!appendRawText.trim()) return null;
    return parseQuizFromText(appendRawText);
  }, [appendRawText]);

  const appendParsedLessonCount = useMemo(() => {
    if (!appendParsed) return 0;
    return new Set(
      appendParsed.questions
        .map((q) => q.sectionLabel?.trim())
        .filter((v): v is string => Boolean(v))
    ).size;
  }, [appendParsed]);

  // Grading dropdown menu state ("Chấm điểm" -> "Chấm điểm các câu đã chọn" | "Mở hết đáp án")
  const [gradeMenuOpen, setGradeMenuOpen] = useState(false);
  const gradeMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!gradeMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        gradeMenuRef.current &&
        !gradeMenuRef.current.contains(e.target as Node)
      ) {
        setGradeMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [gradeMenuOpen]);

  // Collapsible Source Exams panel (top-left header)
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [editingSources, setEditingSources] = useState(false);
  const [sourceDrafts, setSourceDrafts] = useState<QuizSourceExam[]>([]);

  // Display list: explicit quiz.sourceExams (sanitized), or auto-inferred exam names from q.questionSource
  const displayedSources = useMemo<QuizSourceExam[]>(() => {
    if (quiz.sourceExams && quiz.sourceExams.length > 0) {
      return quiz.sourceExams.map((s) => {
        const cleanUrl = sanitizeExternalUrl(s.url);
        return {
          name: s.name,
          ...(cleanUrl ? { url: cleanUrl } : {}),
        };
      });
    }
    const seen = new Set<string>();
    const inferred: QuizSourceExam[] = [];
    for (const q of quiz.questions) {
      const name = extractExamNameFromQuestionSource(q.questionSource || "");
      if (!name) continue;
      const key = normalizeExamMatchKey(name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      inferred.push({ name });
    }
    return inferred;
  }, [quiz.sourceExams, quiz.questions]);

  const linkedSourceCount = useMemo(
    () => displayedSources.filter((s) => Boolean(s.url?.trim())).length,
    [displayedSources]
  );

  const startEditingSources = () => {
    setSourceDrafts(
      displayedSources.length > 0
        ? displayedSources.map((s) => ({ name: s.name, url: s.url || "" }))
        : [{ name: "", url: "" }]
    );
    setEditingSources(true);
    setSourcesOpen(true);
  };

  const saveSourceEdits = () => {
    const cleaned: QuizSourceExam[] = sourceDrafts
      .map((s) => {
        const rawUrl = s.url?.trim() || "";
        const cleanUrl = sanitizeExternalUrl(rawUrl);
        return {
          name: s.name.trim(),
          url: cleanUrl || undefined,
        };
      })
      .filter((s) => Boolean(s.name || s.url))
      .map((s) => ({
        name: s.name || s.url || "",
        ...(s.url ? { url: s.url } : {}),
      }));
    pushUndoSnapshot(quiz, attempt);
    const updatedQuiz: QuizBankItem = {
      ...quiz,
      sourceExams: cleaned.length > 0 ? cleaned : undefined,
    };
    setQuiz(updatedQuiz);
    saveQuizBankItem(updatedQuiz);
    onUpdateQuiz?.(updatedQuiz);
    setEditingSources(false);
    showToast(`Đã lưu ${cleaned.length} nguồn đề gốc`);
  };

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 2200);
  }, []);

  // Sync only when switching to a different examPaperId
  useEffect(() => {
    if (personalMountedPaperRef.current === initialQuiz.examPaperId) return;
    skipNextPersonalSyncRef.current = true;
    dirtyPersonalSyncRef.current = false;
    skipNextGroupSyncRef.current = true;
    dirtyGroupSyncRef.current = false;
    personalMountedPaperRef.current = initialQuiz.examPaperId;
    setQuiz(initialQuiz);
    setPersonalAttempt(loadQuizAttempt(initialQuiz.examPaperId));
    setGroupAttempt(loadQuizAttempt(`${initialQuiz.examPaperId}__group`));
    setUndoStack([]);
    setRedoStack([]);
    setEditingId(null);
    setEditDraft(null);
    setSourcesOpen(false);
    setEditingSources(false);
    setSelectedLesson("all");
  }, [initialQuiz.examPaperId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-persist personal & group attempts locally
  useEffect(() => {
    if (!dirtyPersonalSyncRef.current) {
      if (personalAttempt.updatedAt || isQuizAttemptMeaningful(personalAttempt)) {
        saveQuizAttempt(personalAttempt, { preserveUpdatedAt: true, silent: true });
      }
      return;
    }
    saveQuizAttempt(personalAttempt, { preserveUpdatedAt: true });
  }, [personalAttempt]);

  useEffect(() => {
    if (groupAttempt.updatedAt || isQuizAttemptMeaningful(groupAttempt)) {
      saveQuizAttempt(groupAttempt, { preserveUpdatedAt: true, silent: true });
    }
  }, [groupAttempt]);

  // Searchable topics for side-by-side Study Note panel
  const searchableNoteTopics = useMemo(() => {
    const subjectById = new Map(mySubjects.map((s) => [s.id, s.name]));
    const sectionById = new Map(
      mySections.map((s) => [s.id, { name: s.name, subjectId: s.subjectId }])
    );
    const items = myTopics.map((t) => {
      const sec = sectionById.get(t.sectionId);
      const subjectId = sec?.subjectId || null;
      const subjectName = subjectId ? subjectById.get(subjectId) || "" : "";
      const note = getStudyNote(t.id, activeTrack);
      const nonEmptySections = (note?.sections || []).filter(
        (s) =>
          s.contentHtml &&
          (s.contentHtml.replace(/<[^>]+>/g, "").trim().length > 0 ||
            /<(img|table|details)\b|data-math-|data-html-diagram/i.test(
              s.contentHtml
            ))
      );
      return {
        topic: t,
        subjectId,
        subjectName,
        sectionName: sec?.name || "",
        hasContent: nonEmptySections.length > 0,
        sectionCount: note?.sections?.length || 0,
      };
    });
    const q = normalizeVN(noteSearchQuery.trim());
    const filtered = q
      ? items.filter(
          (it) =>
            normalizeVN(it.topic.title).includes(q) ||
            normalizeVN(it.subjectName).includes(q) ||
            normalizeVN(it.sectionName).includes(q)
        )
      : items;
    return filtered.sort((a, b) => {
      if (a.hasContent !== b.hasContent) return a.hasContent ? -1 : 1;
      const aMatchSub = quiz.subjectId && a.subjectId === quiz.subjectId ? 1 : 0;
      const bMatchSub = quiz.subjectId && b.subjectId === quiz.subjectId ? 1 : 0;
      if (aMatchSub !== bMatchSub) return bMatchSub - aMatchSub;
      return a.topic.title.localeCompare(b.topic.title, "vi");
    });
  }, [myTopics, mySubjects, mySections, getStudyNote, activeTrack, noteSearchQuery, quiz.subjectId]);

  const [noteViewScope, setNoteViewScope] = useState<"shared" | "private">("shared");
  const effectiveNoteViewScope: "shared" | "private" = isAdmin
    ? noteViewScope
    : "shared";

  const activeNoteTopic = useMemo(
    () =>
      selectedNoteTopicId
        ? myTopics.find((t) => t.id === selectedNoteTopicId) || null
        : null,
    [myTopics, selectedNoteTopicId]
  );

  const activePrivateStudyNote = useMemo(
    () =>
      isAdmin && activeNoteTopic
        ? getPrivateStudyNote(activeNoteTopic.id, activeTrack)
        : null,
    [isAdmin, activeNoteTopic, getPrivateStudyNote, activeTrack]
  );

  const activeStudyNote = useMemo(() => {
    if (!activeNoteTopic) return null;
    if (effectiveNoteViewScope === "private") {
      return activePrivateStudyNote || null;
    }
    return getStudyNote(activeNoteTopic.id, activeTrack) || null;
  }, [
    activeNoteTopic,
    effectiveNoteViewScope,
    activePrivateStudyNote,
    getStudyNote,
    activeTrack,
  ]);

  const resolveDefaultNoteTopicId = useCallback((): string | null => {
    const paper = state.examPapers.find((p) => p.id === quiz.examPaperId);
    if (paper?.topicId && myTopics.some((t) => t.id === paper.topicId)) {
      return paper.topicId;
    }

    const cleanCandidate = (raw: string) =>
      normalizeVN(raw)
        .replace(/^(de bai|de thi|de on|de|bai|chuong|phan|on tap)\s*[:.\-]?\s*/g, "")
        .replace(/^\d+\s*[.)\-:]\s*/g, "")
        .replace(/\b(y[1-6]|bsnt|ck[12]|20\d{2}|full|moi|cap nhat)\b/g, " ")
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    const candidates: string[] = [];
    if (selectedLesson && selectedLesson !== "all") {
      candidates.push(selectedLesson);
    }
    if (paper?.topicLabel) candidates.push(paper.topicLabel);
    if (paper?.title) candidates.push(paper.title);
    if (quiz.title) candidates.push(quiz.title);

    const sectionSubjectMap = new Map(mySections.map((s) => [s.id, s.subjectId]));
    const targetSubjectId = paper?.subjectId || quiz.subjectId || null;

    let bestId: string | null = null;
    let bestScore = 0;

    for (const rawCand of candidates) {
      const cand = cleanCandidate(rawCand);
      if (!cand) continue;
      const candTokens = cand.split(" ").filter((w) => w.length >= 2);
      for (const t of myTopics) {
        const titleNorm = cleanCandidate(t.title);
        if (!titleNorm) continue;
        let score = 0;
        if (titleNorm === cand) {
          score = 100;
        } else if (titleNorm.includes(cand) || cand.includes(titleNorm)) {
          score = 75;
        } else if (candTokens.length > 0) {
          const titleTokens = new Set(titleNorm.split(" ").filter((w) => w.length >= 2));
          let hits = 0;
          for (const tk of candTokens) {
            if (titleTokens.has(tk)) hits++;
          }
          const ratio = hits / Math.max(candTokens.length, titleTokens.size);
          if (hits >= 2 && ratio >= 0.45) {
            score = Math.round(ratio * 65);
          }
        }
        if (score > 0 && targetSubjectId && sectionSubjectMap.get(t.sectionId) === targetSubjectId) {
          score += 12;
        }
        if (score > bestScore) {
          bestScore = score;
          bestId = t.id;
        }
      }
      if (bestScore >= 85) break;
    }

    return bestId;
  }, [state.examPapers, quiz.examPaperId, quiz.subjectId, quiz.title, selectedLesson, myTopics, mySections]);

  const toggleNotePanel = useCallback(
    (forceState?: boolean) => {
      const nextOpen =
        typeof forceState === "boolean" ? forceState : !notePanelOpen;

      // Capture currently visible question card + its viewport offset so the exam NEVER jumps on resize
      const scroller = mainScrollRef.current;
      let anchorId: string | null = null;
      let anchorTopDelta = 0;
      if (scroller) {
        const scrollerRect = scroller.getBoundingClientRect();
        const cards = scroller.querySelectorAll<HTMLElement>('article[id^="mcq-card-"]');
        let bestDist = Number.POSITIVE_INFINITY;
        for (const card of Array.from(cards)) {
          const rect = card.getBoundingClientRect();
          if (rect.bottom < scrollerRect.top + 8) continue;
          const dist = Math.abs(rect.top - scrollerRect.top);
          if (dist < bestDist) {
            bestDist = dist;
            anchorId = card.id;
            anchorTopDelta = rect.top - scrollerRect.top;
          }
          if (rect.top >= scrollerRect.top) break;
        }
      }

      if (nextOpen) {
        if (!userPickedNoteManuallyRef.current || !selectedNoteTopicId) {
          const defaultTopicId = resolveDefaultNoteTopicId();
          if (defaultTopicId) {
            setSelectedNoteTopicId(defaultTopicId);
            setNotePickerOpen(false);
            const note =
              effectiveNoteViewScope === "private" && isAdmin
                ? getPrivateStudyNote(defaultTopicId, activeTrack)
                : getStudyNote(defaultTopicId, activeTrack);
            const expanded: Record<string, boolean> = {};
            for (const s of note?.sections || []) {
              expanded[s.id] = true;
            }
            setNoteExpandedSections(expanded);
          } else {
            setNotePickerOpen(true);
          }
        }
      } else {
        setNoteEditMode(false);
      }

      setNotePanelOpen(nextOpen);

      if (anchorId) {
        const restoreScroll = () => {
          const sc = mainScrollRef.current;
          if (!sc || !anchorId) return;
          const el = document.getElementById(anchorId);
          if (!el) return;
          const scRect = sc.getBoundingClientRect();
          const elRect = el.getBoundingClientRect();
          const diff = elRect.top - scRect.top - anchorTopDelta;
          if (Math.abs(diff) > 1) {
            sc.scrollTop += diff;
          }
        };
        requestAnimationFrame(() => {
          restoreScroll();
          requestAnimationFrame(restoreScroll);
        });
      }
    },
    [
      notePanelOpen,
      selectedNoteTopicId,
      resolveDefaultNoteTopicId,
      effectiveNoteViewScope,
      isAdmin,
      getPrivateStudyNote,
      getStudyNote,
      activeTrack,
    ]
  );

  // If user switches lesson in a multi-lesson exam while Note Panel is open (and didn't manually pick another topic), follow it
  useEffect(() => {
    if (!notePanelOpen || userPickedNoteManuallyRef.current) return;
    if (!selectedLesson || selectedLesson === "all") return;
    const matched = resolveDefaultNoteTopicId();
    if (matched && matched !== selectedNoteTopicId) {
      setSelectedNoteTopicId(matched);
      setNotePickerOpen(false);
      setNoteEditMode(false);
    }
  }, [selectedLesson, notePanelOpen, resolveDefaultNoteTopicId, selectedNoteTopicId]);

  const handleSelectNoteTopic = (topicId: string) => {
    userPickedNoteManuallyRef.current = true;
    setSelectedNoteTopicId(topicId);
    setNotePickerOpen(false);
    setNoteEditMode(false);
    setNoteContentSearch("");
    const note =
      effectiveNoteViewScope === "private" && isAdmin
        ? getPrivateStudyNote(topicId, activeTrack)
        : getStudyNote(topicId, activeTrack);
    const expanded: Record<string, boolean> = {};
    for (const s of note?.sections || []) {
      expanded[s.id] = true;
    }
    setNoteExpandedSections(expanded);
  };

  const handleSaveInlineNoteSection = useCallback(
    (sectionId: string, sectionTitle: string, nextHtml: string) => {
      if (!activeNoteTopic) return;
      if (effectiveNoteViewScope === "private" && isAdmin) {
        const existing = getPrivateStudyNote(activeNoteTopic.id, activeTrack);
        if (!existing || existing.sections.length === 0) {
          replacePrivateStudyNoteSections(activeNoteTopic.id, [
            {
              id: sectionId,
              title: sectionTitle || activeNoteTopic.title,
              contentHtml: nextHtml,
              updatedBy: activeMember.id,
              updatedAt: new Date().toISOString(),
              revisions: [],
            },
          ]);
        } else {
          updatePrivateStudyNoteSection(
            activeNoteTopic.id,
            sectionId,
            nextHtml,
            "Chỉnh sửa nhanh khi làm đề",
            sectionTitle,
            { skipRevision: true }
          );
        }
      } else {
        const existing = getStudyNote(activeNoteTopic.id, activeTrack);
        if (!existing || existing.sections.length === 0) {
          replaceStudyNoteSections(activeNoteTopic.id, [
            {
              id: sectionId,
              title: sectionTitle || activeNoteTopic.title,
              contentHtml: nextHtml,
              updatedBy: activeMember.id,
              updatedAt: new Date().toISOString(),
              revisions: [],
            },
          ]);
        } else {
          updateStudyNoteSection(
            activeNoteTopic.id,
            sectionId,
            nextHtml,
            "Chỉnh sửa nhanh khi làm đề",
            sectionTitle,
            { skipRevision: true }
          );
        }
      }
    },
    [
      activeNoteTopic,
      effectiveNoteViewScope,
      isAdmin,
      activeTrack,
      activeMember.id,
      getPrivateStudyNote,
      getStudyNote,
      replacePrivateStudyNoteSections,
      updatePrivateStudyNoteSection,
      replaceStudyNoteSections,
      updateStudyNoteSection,
    ]
  );

  // Push current state to undo stack before mutating
  const pushUndoSnapshot = useCallback(
    (currentQuiz: QuizBankItem, currentAttempt: QuizAttempt) => {
      const snap = deepCloneSnapshot({
        quiz: currentQuiz,
        attempt: currentAttempt,
      });
      setUndoStack((prev) => [...prev.slice(-(MAX_HISTORY - 1)), snap]);
      setRedoStack([]);
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      const currentSnap = deepCloneSnapshot({ quiz, attempt });
      setRedoStack((r) => [...r.slice(-(MAX_HISTORY - 1)), currentSnap]);
      setQuiz(last.quiz);
      setAttempt(last.attempt);
      saveQuizBankItem(last.quiz);
      saveQuizAttempt(last.attempt);
      onUpdateQuiz?.(last.quiz);
      setEditingId(null);
      setEditDraft(null);
      showToast("Đã hoàn tác (Ctrl+Z)");
      return prev.slice(0, -1);
    });
  }, [quiz, attempt, onUpdateQuiz, showToast]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const nextSnap = prev[prev.length - 1];
      const currentSnap = deepCloneSnapshot({ quiz, attempt });
      setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), currentSnap]);
      setQuiz(nextSnap.quiz);
      setAttempt(nextSnap.attempt);
      saveQuizBankItem(nextSnap.quiz);
      saveQuizAttempt(nextSnap.attempt);
      onUpdateQuiz?.(nextSnap.quiz);
      setEditingId(null);
      setEditDraft(null);
      showToast("Đã khôi phục bước vừa hoàn tác");
      return prev.slice(0, -1);
    });
  }, [quiz, attempt, onUpdateQuiz, showToast]);

  // Global Ctrl+F / Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMod = e.ctrlKey || e.metaKey;
      if (!isMod) return;

      const key = e.key.toLowerCase();
      if (key === "f" && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        const sel = window.getSelection()?.toString().trim() || "";
        if (sel && sel.length <= 80 && !sel.includes("\n")) {
          setSearchQuery(sel);
        }
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      // Let native text undo work while actively typing inside an input/textarea
      if (isTextInput) return;

      if (!isAdmin && key === "a" && !e.altKey) {
        e.preventDefault();
        showToast("Chỉ Admin mới có quyền chọn tất cả (Ctrl+A)");
        return;
      }

      if (key === "z" && !e.shiftKey) {
        if (undoStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
      } else if (key === "y" || (key === "z" && e.shiftKey)) {
        if (redoStack.length > 0) {
          e.preventDefault();
          handleRedo();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undoStack.length, redoStack.length, handleUndo, handleRedo, isAdmin, showToast]);

  const gradedSet = useMemo(
    () => new Set(attempt.gradedQuestionIds || []),
    [attempt.gradedQuestionIds]
  );

  const stats = useMemo(() => {
    let marked = 0;
    let noted = 0;
    let edited = 0;
    let gradedCorrect = 0;
    let gradedWrong = 0;
    let gradedTotal = 0;
    for (const q of quiz.questions) {
      const sel = attempt.selectedAnswers[q.id];
      if (sel) marked++;
      if (attempt.notes?.[q.id]?.trim()) noted++;
      if (q.editedAt) edited++;
      if (sel && gradedSet.has(q.id) && q.correctAnswer) {
        gradedTotal++;
        if (sel === q.correctAnswer) gradedCorrect++;
        else gradedWrong++;
      }
    }
    return {
      total: quiz.questions.length,
      marked,
      noted,
      flagged: attempt.flaggedQuestionIds.length,
      edited,
      revealed: attempt.revealedQuestionIds.length,
      gradedCorrect,
      gradedWrong,
      gradedTotal,
    };
  }, [quiz.questions, attempt, gradedSet]);

  const allRevealed =
    quiz.questions.length > 0 &&
    attempt.revealedQuestionIds.length >= quiz.questions.length;

  const lessonGroups = useMemo(() => {
    const hasAnyLesson = quiz.questions.some((q) => Boolean(q.sectionLabel?.trim()));
    if (!hasAnyLesson) return [];
    const groups: Array<{ label: string; questions: QuizQuestion[] }> = [];
    const byLabel = new Map<string, QuizQuestion[]>();
    for (const q of quiz.questions) {
      const label = q.sectionLabel?.trim() || "Phần chung";
      let bucket = byLabel.get(label);
      if (!bucket) {
        bucket = [];
        byLabel.set(label, bucket);
        groups.push({ label, questions: bucket });
      }
      bucket.push(q);
    }
    return groups;
  }, [quiz.questions]);

  const activeLessonIdx = useMemo(() => {
    if (selectedLesson === "all") return -1;
    return lessonGroups.findIndex((g) => g.label === selectedLesson);
  }, [lessonGroups, selectedLesson]);

  const handleSelectLesson = (label: string) => {
    setSelectedLesson(label);
    setActiveMatchIdx(0);
    mainScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const filteredQuestions = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    const qNorm = normalizeVN(qLower);
    return quiz.questions.filter((q) => {
      if (selectedLesson !== "all") {
        const qLesson = q.sectionLabel?.trim() || "Phần chung";
        if (qLesson !== selectedLesson) return false;
      }
      if (filterMode === "noted" && !(attempt.notes?.[q.id] || "").trim()) {
        return false;
      }
      if (
        filterMode === "flagged" &&
        !attempt.flaggedQuestionIds.includes(q.id)
      ) {
        return false;
      }
      if (filterMode === "edited" && !q.editedAt) {
        return false;
      }
      if (filterMode === "marked" && !attempt.selectedAnswers[q.id]) {
        return false;
      }
      if (!qLower) return true;
      const noteText = attempt.notes?.[q.id] || "";
      const haystack = [
        String(q.number),
        q.stem,
        q.options.A,
        q.options.B,
        q.options.C,
        q.options.D,
        q.options.E || "",
        q.explanation,
        q.referenceSource,
        q.questionSource || "",
        q.sectionLabel || "",
        noteText,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(qLower) || (qNorm.length > 0 && normalizeVN(haystack).includes(qNorm));
    });
  }, [quiz.questions, searchQuery, filterMode, selectedLesson, attempt]);

  useEffect(() => {
    setActiveMatchIdx(0);
  }, [searchQuery, filterMode, selectedLesson]);

  const jumpToFilteredMatch = (nextIdx: number) => {
    if (filteredQuestions.length === 0) return;
    const safeIdx =
      ((nextIdx % filteredQuestions.length) + filteredQuestions.length) %
      filteredQuestions.length;
    setActiveMatchIdx(safeIdx);
    const target = filteredQuestions[safeIdx];
    if (target) {
      document
        .getElementById(`mcq-card-${target.id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Explicit "Làm lại đề" button (clear all marked answers & grading, reversible via Ctrl+Z!)
  const handleResetAttempt = () => {
    if (
      !window.confirm(
        "Xóa toàn bộ đáp án bạn đã chọn để làm lại từ đầu? (Các chỉnh sửa đề/lời giải và ghi chú cá nhân vẫn được giữ nguyên; nếu bấm nhầm bạn có thể nhấn Ctrl+Z để hoàn tác)."
      )
    ) {
      return;
    }
    pushUndoSnapshot(quiz, attempt);
    setAttempt((prev) => ({
      ...prev,
      selectedAnswers: {},
      textHighlights: {},
      highlightedPhrases: {},
      struckOptions: {},
      flaggedQuestionIds: [],
      revealedQuestionIds: [],
      gradedQuestionIds: [],
      updatedAt: new Date().toISOString(),
    }));
    showToast("Đã xóa đáp án đã chọn — sẵn sàng làm lại (Ctrl+Z để hoàn tác)");
  };

  // Toggle marking an option as "Ans của tôi"
  const toggleMarkedOption = (qId: string, opt: QuizOptionKey) => {
    pushUndoSnapshot(quiz, attempt);
    setAttempt((prev) => {
      const next = { ...prev.selectedAnswers };
      let nextGraded = prev.gradedQuestionIds || [];
      if (next[qId] === opt) {
        delete next[qId];
        nextGraded = nextGraded.filter((id) => id !== qId);
      } else {
        next[qId] = opt;
      }
      return { ...prev, selectedAnswers: next, gradedQuestionIds: nextGraded };
    });
  };

  const updateNote = (qId: string, value: string) => {
    if (!noteUndoCapturedRef.current[qId]) {
      pushUndoSnapshot(quiz, attempt);
      noteUndoCapturedRef.current[qId] = true;
    }
    setAttempt((prev) => ({
      ...prev,
      notes: {
        ...(prev.notes || {}),
        [qId]: value,
      },
    }));
  };

  const toggleFlag = (qId: string) => {
    pushUndoSnapshot(quiz, attempt);
    setAttempt((prev) => {
      const exists = prev.flaggedQuestionIds.includes(qId);
      return {
        ...prev,
        flaggedQuestionIds: exists
          ? prev.flaggedQuestionIds.filter((id) => id !== qId)
          : [...prev.flaggedQuestionIds, qId],
      };
    });
  };

  const toggleReveal = (qId: string) => {
    setAttempt((prev) => {
      const exists = prev.revealedQuestionIds.includes(qId);
      return {
        ...prev,
        revealedQuestionIds: exists
          ? prev.revealedQuestionIds.filter((id) => id !== qId)
          : [...prev.revealedQuestionIds, qId],
      };
    });
  };

  const toggleRevealAll = () => {
    setGradeMenuOpen(false);
    setAttempt((prev) => ({
      ...prev,
      revealedQuestionIds: allRevealed ? [] : quiz.questions.map((q) => q.id),
    }));
  };

  const handleGradeSelectedQuestions = () => {
    setGradeMenuOpen(false);
    const selectedIds = quiz.questions
      .filter((q) => Boolean(attempt.selectedAnswers[q.id]))
      .map((q) => q.id);

    if (selectedIds.length === 0) {
      showToast("Chưa có câu nào được chọn đáp án để chấm điểm");
      return;
    }

    pushUndoSnapshot(quiz, attempt);
    const selectedSet = new Set(selectedIds);
    const nextGradedIds = Array.from(
      new Set([
        ...(attempt.gradedQuestionIds || []).filter((id) => selectedSet.has(id)),
        ...selectedIds,
      ])
    );
    const nextRevealedIds = Array.from(
      new Set([...attempt.revealedQuestionIds, ...selectedIds])
    );

    let correct = 0;
    let wrong = 0;
    let noKey = 0;
    for (const q of quiz.questions) {
      if (!selectedSet.has(q.id)) continue;
      if (!q.correctAnswer) {
        noKey++;
      } else if (attempt.selectedAnswers[q.id] === q.correctAnswer) {
        correct++;
      } else {
        wrong++;
      }
    }

    setAttempt((prev) => ({
      ...prev,
      gradedQuestionIds: nextGradedIds,
      revealedQuestionIds: nextRevealedIds,
    }));

    showToast(
      `Đã chấm ${selectedIds.length} câu: Đúng ${correct} · Sai ${wrong}${
        noKey > 0 ? ` · ${noKey} chưa có ĐA` : ""
      }`
    );
  };

  type EditImageField = "stem" | QuizOptionKey | "explanation";

  const appendImageMarkdownToDraft = (field: EditImageField, url: string) => {
    const token = `![ảnh](${url})`;
    setEditDraft((prev) => {
      if (!prev) return prev;
      if (field === "stem") {
        const sep = prev.stem.trim() ? "\n" : "";
        return { ...prev, stem: `${prev.stem}${sep}${token}` };
      }
      if (field === "explanation") {
        const sep = prev.explanation.trim() ? "\n" : "";
        return { ...prev, explanation: `${prev.explanation}${sep}${token}` };
      }
      const cur = prev.options[field] || "";
      const sep = cur.trim() ? " " : "";
      return {
        ...prev,
        options: { ...prev.options, [field]: `${cur}${sep}${token}` },
      };
    });
  };

  const removeImageFromDraftField = (field: EditImageField, rawToken: string) => {
    setEditDraft((prev) => {
      if (!prev) return prev;
      const strip = (val: string) =>
        val
          .replace(rawToken, "")
          .replace(/\n{3,}/g, "\n\n")
          .trim();
      if (field === "stem") return { ...prev, stem: strip(prev.stem) };
      if (field === "explanation") {
        return { ...prev, explanation: strip(prev.explanation) };
      }
      return {
        ...prev,
        options: { ...prev.options, [field]: strip(prev.options[field] || "") },
      };
    });
  };

  const insertImageFileIntoDraft = async (field: EditImageField, file: File) => {
    setUploadingImgField(field);
    try {
      const url = await uploadOrCompressQuizImage(file);
      appendImageMarkdownToDraft(field, url);
      showToast("Đã chèn ảnh");
    } catch {
      showToast("Không chèn được ảnh, vui lòng thử lại");
    } finally {
      setUploadingImgField(null);
    }
  };

  const handlePasteImageForField = async (
    e: React.ClipboardEvent<HTMLTextAreaElement | HTMLInputElement>,
    field: EditImageField
  ) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((it) => it.type.startsWith("image/"));
    if (!imgItem) return;
    const file = imgItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    await insertImageFileIntoDraft(field, file);
  };

  // Start editing FULL question (stem + 4 options + answer + explanation + sources)
  const startEditing = (q: QuizQuestion) => {
    setEditingId(q.id);
    setEditDraft({
      stem: q.stem,
      options: { ...q.options },
      correctAnswer: q.correctAnswer,
      explanation: q.explanation || "",
      referenceSource: q.referenceSource || "",
      questionSource: q.questionSource || "",
    });
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditDraft(null);
  };

  const saveQuestionEdit = (qId: string) => {
    if (!editDraft) return;
    pushUndoSnapshot(quiz, attempt);

    const nowIso = new Date().toISOString();
    const updatedQuestions = quiz.questions.map((q) => {
      if (q.id !== qId) return q;
      const originalAns =
        q.originalCorrectAnswer !== undefined
          ? q.originalCorrectAnswer
          : q.correctAnswer;
      return {
        ...q,
        stem: editDraft.stem.trim() || q.stem,
        options: {
          A: editDraft.options.A.trim(),
          B: editDraft.options.B.trim(),
          C: editDraft.options.C.trim(),
          D: editDraft.options.D.trim(),
          ...(editDraft.options.E?.trim()
            ? { E: editDraft.options.E.trim() }
            : {}),
        },
        originalCorrectAnswer: originalAns,
        correctAnswer: editDraft.correctAnswer,
        explanation: editDraft.explanation.trim(),
        referenceSource: editDraft.referenceSource.trim(),
        questionSource: editDraft.questionSource.trim(),
        editedAt: nowIso,
      };
    });

    const updatedQuiz: QuizBankItem = {
      ...quiz,
      questions: updatedQuestions,
    };

    setQuiz(updatedQuiz);
    saveQuizBankItem(updatedQuiz);
    onUpdateQuiz?.(updatedQuiz);
    setEditingId(null);
    setEditDraft(null);
    showToast("Đã cập nhật câu hỏi & đáp án");
  };

  const handleDeleteQuestion = (qId: string) => {
    if (quiz.questions.length <= 1) {
      showToast("Đề thi cần giữ lại ít nhất 1 câu hỏi");
      return;
    }
    pushUndoSnapshot(quiz, attempt);
    const remaining = quiz.questions
      .filter((q) => q.id !== qId)
      .map((q, idx) => ({ ...q, number: idx + 1 }));
    const updatedQuiz: QuizBankItem = { ...quiz, questions: remaining };
    setQuiz(updatedQuiz);
    saveQuizBankItem(updatedQuiz);
    onUpdateQuiz?.(updatedQuiz);
    setEditingId(null);
    setEditDraft(null);
    showToast("Đã xóa câu hỏi (Ctrl+Z để hoàn tác)");
  };

  const handleAddNewQuestion = () => {
    pushUndoSnapshot(quiz, attempt);
    const nextNum = quiz.questions.length + 1;
    const newQ: QuizQuestion = {
      id: `q_manual_${Date.now()}`,
      number: nextNum,
      stem: "",
      options: { A: "", B: "", C: "", D: "" },
      correctAnswer: null,
      explanation: "",
      questionSource: "",
      referenceSource: "",
      ...(selectedLesson !== "all" ? { sectionLabel: selectedLesson } : {}),
    };
    const updatedQuiz: QuizBankItem = {
      ...quiz,
      questions: [...quiz.questions, newQ],
    };
    setQuiz(updatedQuiz);
    saveQuizBankItem(updatedQuiz);
    onUpdateQuiz?.(updatedQuiz);
    startEditing(newQ);
    setTimeout(() => {
      document
        .getElementById(`mcq-card-${newQ.id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  };

  const openAppendImportModal = () => {
    setAppendRawText("");
    setAppendError(null);
    setAppendLessonLabel(selectedLesson !== "all" ? selectedLesson : "");
    setAppendImportOpen(true);
  };

  const handleAppendFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setAppendError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      setAppendRawText(txt);
    } catch (err) {
      setAppendError(
        err instanceof Error
          ? `Không đọc được file: ${err.message}`
          : "Không đọc được file .md đã chọn."
      );
    }
    e.target.value = "";
  };

  const normalizeLessonMatchKey = (label: string): string => {
    const stripped = label
      .trim()
      .replace(/^(?:bài|bai|chương|chuong|phần|phan)\s*\d+\s*[:.\-–—]\s*/i, "")
      .trim();
    return normalizeVN(stripped || label).replace(/\s+/g, " ").trim();
  };

  const handleConfirmAppendImport = () => {
    setAppendError(null);
    if (!appendParsed || appendParsed.questions.length === 0) {
      setAppendError("Chưa nhận diện được câu hỏi hợp lệ từ file/nội dung .md.");
      return;
    }

    pushUndoSnapshot(quiz, attempt);

    const now = Date.now();
    const fallbackLesson = appendLessonLabel.trim();

    // Build canonical lookup for existing lesson sections in the current exam
    const existingKeyToLabel = new Map<string, string>();
    const existingLastIndexByLabel = new Map<string, number>();
    quiz.questions.forEach((q, idx) => {
      const lbl = q.sectionLabel?.trim();
      if (!lbl) return;
      const key = normalizeLessonMatchKey(lbl);
      if (key && !existingKeyToLabel.has(key)) {
        existingKeyToLabel.set(key, lbl);
      }
      existingLastIndexByLabel.set(lbl, idx);
    });
    const hasExistingLessons = existingKeyToLabel.size > 0;

    // Classify incoming questions into: existing lessons vs new lessons (or ungrouped)
    const additionsForExisting = new Map<string, QuizQuestion[]>();
    const newLessonOrder: string[] = [];
    const additionsForNewLessons = new Map<string, QuizQuestion[]>();
    const ungroupedAdditions: QuizQuestion[] = [];
    const matchedLessonLabels = new Set<string>();
    const createdLessonLabels = new Set<string>();
    const newlyCreatedIds: string[] = [];

    appendParsed.questions.forEach((q, idx) => {
      const rawLabel = q.sectionLabel?.trim() || fallbackLesson;
      const newId = `q_imp_${now}_${idx}`;
      newlyCreatedIds.push(newId);

      if (rawLabel) {
        const key = normalizeLessonMatchKey(rawLabel);
        const canonicalExisting = key ? existingKeyToLabel.get(key) : undefined;
        if (canonicalExisting) {
          const item: QuizQuestion = {
            ...q,
            id: newId,
            sectionLabel: canonicalExisting,
          };
          const bucket = additionsForExisting.get(canonicalExisting) || [];
          bucket.push(item);
          additionsForExisting.set(canonicalExisting, bucket);
          matchedLessonLabels.add(canonicalExisting);
        } else {
          // Avoid duplicating two slightly different new lesson names in the same import batch
          const existingNew = newLessonOrder.find(
            (lbl) => normalizeLessonMatchKey(lbl) === key
          );
          const finalNewLabel = existingNew || rawLabel;
          if (!existingNew) {
            newLessonOrder.push(finalNewLabel);
          }
          const item: QuizQuestion = {
            ...q,
            id: newId,
            sectionLabel: finalNewLabel,
          };
          const bucket = additionsForNewLessons.get(finalNewLabel) || [];
          bucket.push(item);
          additionsForNewLessons.set(finalNewLabel, bucket);
          createdLessonLabels.add(finalNewLabel);
        }
      } else if (hasExistingLessons) {
        const defaultNewLabel = "Bài bổ sung";
        if (!newLessonOrder.includes(defaultNewLabel)) {
          newLessonOrder.push(defaultNewLabel);
        }
        const item: QuizQuestion = {
          ...q,
          id: newId,
          sectionLabel: defaultNewLabel,
        };
        const bucket = additionsForNewLessons.get(defaultNewLabel) || [];
        bucket.push(item);
        additionsForNewLessons.set(defaultNewLabel, bucket);
        createdLessonLabels.add(defaultNewLabel);
      } else {
        ungroupedAdditions.push({
          ...q,
          id: newId,
        });
      }
    });

    // Rebuild questions list: insert matched items right at the end of their existing lesson block
    const mergedRaw: QuizQuestion[] = [];
    quiz.questions.forEach((q, idx) => {
      mergedRaw.push(q);
      const lbl = q.sectionLabel?.trim();
      if (
        lbl &&
        existingLastIndexByLabel.get(lbl) === idx &&
        additionsForExisting.has(lbl)
      ) {
        mergedRaw.push(...(additionsForExisting.get(lbl) || []));
      }
    });

    // Append brand-new lessons (and ungrouped questions if exam isn't lesson-grouped)
    for (const newLbl of newLessonOrder) {
      mergedRaw.push(...(additionsForNewLessons.get(newLbl) || []));
    }
    if (ungroupedAdditions.length > 0) {
      mergedRaw.push(...ungroupedAdditions);
    }

    // Renumber sequentially 1..N across the entire exam
    const mergedQuestions: QuizQuestion[] = mergedRaw.map((q, idx) => ({
      ...q,
      number: idx + 1,
    }));

    const mergedSources = mergeQuizSourceExams([
      quiz.sourceExams,
      appendParsed.metadata.sourceExams,
    ]);

    const updatedQuiz: QuizBankItem = {
      ...quiz,
      ...(mergedSources.length > 0 ? { sourceExams: mergedSources } : {}),
      questions: mergedQuestions,
    };

    setQuiz(updatedQuiz);
    saveQuizBankItem(updatedQuiz);
    onUpdateQuiz?.(updatedQuiz);

    // Ensure newly appended questions are visible if user was filtering a different lesson
    if (selectedLesson !== "all") {
      const targetLabels = new Set([
        ...Array.from(matchedLessonLabels),
        ...Array.from(createdLessonLabels),
      ]);
      if (targetLabels.size !== 1 || !targetLabels.has(selectedLesson)) {
        setSelectedLesson("all");
      }
    }

    setAppendImportOpen(false);
    setAppendRawText("");
    setAppendLessonLabel("");

    const matchedCount = Array.from(additionsForExisting.values()).reduce(
      (sum, arr) => sum + arr.length,
      0
    );
    const createdCount = Array.from(additionsForNewLessons.values()).reduce(
      (sum, arr) => sum + arr.length,
      0
    );
    const summaryParts: string[] = [];
    if (matchedCount > 0) {
      summaryParts.push(
        `+${matchedCount} vào ${matchedLessonLabels.size} bài có sẵn`
      );
    }
    if (createdCount > 0) {
      summaryParts.push(
        `+${createdCount} vào ${createdLessonLabels.size} bài mới`
      );
    }
    const detailSuffix =
      summaryParts.length > 0 ? ` (${summaryParts.join(", ")})` : "";
    showToast(
      `Đã thêm ${appendParsed.questions.length} câu${detailSuffix} · tổng ${updatedQuiz.questions.length} câu (Ctrl+Z để hoàn tác)`
    );

    const firstAddedId = newlyCreatedIds[0];
    if (firstAddedId) {
      setTimeout(() => {
        document
          .getElementById(`mcq-card-${firstAddedId}`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    }
  };

  const scrollToQuestion = (qId: string, lessonLabel?: string) => {
    if (
      lessonLabel &&
      selectedLesson !== "all" &&
      selectedLesson !== lessonLabel
    ) {
      setSelectedLesson(lessonLabel);
      setTimeout(() => {
        document
          .getElementById(`mcq-card-${qId}`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
      return;
    }
    document
      .getElementById(`mcq-card-${qId}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const openAskClinicForQuestion = (q: QuizQuestion) => {
    const header = `[${quiz.title} · Câu ${q.number}${
      q.questionSource ? ` (${q.questionSource})` : ""
    }]`;
    const body = [
      header,
      q.stem,
      `A. ${q.options.A}`,
      `B. ${q.options.B}`,
      `C. ${q.options.C}`,
      `D. ${q.options.D}`,
      ...(q.options.E?.trim() ? [`E. ${q.options.E}`] : []),
    ].join("\n");
    setAskClinicModal({
      questionText: body,
      targetLecturer: "",
      assignedTo: activeMember.id,
      subjectId: quiz.subjectId || state.subjects[0]?.id || "sub_ngoai",
    });
  };

  const handleSubmitAskClinic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!askClinicModal || !askClinicModal.questionText.trim()) return;
    addClinicQuestion({
      topicId: null,
      subjectId: askClinicModal.subjectId || null,
      question: askClinicModal.questionText.trim(),
      targetLecturer:
        askClinicModal.targetLecturer.trim() || "Giảng viên lâm sàng",
      assignedTo: askClinicModal.assignedTo || null,
    });
    setAskClinicModal(null);
    showToast("Đã thêm câu hỏi vào Sổ Hỏi Thầy/Cô");
  };

  return (
    <div data-quiz-runner-open="true" className="fixed inset-0 z-50 flex flex-col bg-slate-100 text-slate-900 dark:bg-[#0f1c30] dark:text-slate-100">
      {/* Tiny Centered Down-Arrow Pull Tab when Top Header is Hidden (Mobile-first) */}
      {headerHidden && (
        <button
          type="button"
          onClick={() => setHeaderHidden(false)}
          title="Hiện lại các thanh trên cùng"
          aria-label="Hiện lại các thanh trên cùng"
          className="fixed left-1/2 top-0 z-[56] inline-flex -translate-x-1/2 items-center justify-center rounded-b-xl border-x border-b border-slate-200/90 bg-white/95 px-4 py-0.5 text-slate-600 shadow-md backdrop-blur-md transition hover:bg-sky-50 hover:text-sky-600 dark:border-sky-300/25 dark:bg-[#13233d]/95 dark:text-slate-300 dark:hover:bg-[#1b3052] dark:hover:text-sky-300"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      )}

      {/* Floating Top-Right Quick Bar on Desktop when Top Header is Hidden */}
      {headerHidden && (
        <div className="fixed right-4 top-3 z-[55] hidden items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/95 px-2 py-1.5 shadow-lg backdrop-blur-md dark:border-sky-300/25 dark:bg-[#13233d]/95 sm:flex">
          <button
            type="button"
            onClick={() => setHeaderHidden(false)}
            title="Hiện lại thanh công cụ trên cùng"
            className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700"
          >
            <PanelTopOpen className="h-3.5 w-3.5" />
            <span>Hiện thanh trên</span>
          </button>
          <button
            type="button"
            onClick={() => toggleNotePanel()}
            title="Mở/đóng bài soạn song song"
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition ${
              notePanelOpen
                ? "border-indigo-400 bg-indigo-600 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-sky-300/20 dark:bg-[#192c4a] dark:text-slate-200"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Bài soạn</span>
          </button>
          <button
            type="button"
            onClick={handleGradeSelectedQuestions}
            title="Chấm điểm các câu đã chọn"
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/45 dark:bg-emerald-500/20 dark:text-emerald-200"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {stats.gradedTotal > 0 ? (
              <span>
                {stats.gradedCorrect}/{stats.gradedTotal}
              </span>
            ) : (
              <span className="hidden sm:inline">Chấm điểm</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50 dark:border-sky-300/20 dark:bg-[#192c4a] dark:text-slate-200 dark:hover:bg-[#223b63]"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={handleCloseRunner}
            title="Đóng đề thi"
            className="inline-flex items-center justify-center rounded-lg bg-slate-800 p-1.5 text-white hover:bg-slate-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {headerHidden && toastMsg && (
        <div className="fixed left-1/2 top-3 z-[55] -translate-x-1/2 rounded-lg bg-slate-900/95 px-3 py-1.5 text-xs font-medium text-white shadow-lg">
          {toastMsg}
        </div>
      )}

      {/* Compact Sticky Top Header */}
      {!headerHidden && (
      <header className="relative border-b border-slate-200 bg-white px-3 py-2 shadow-sm dark:border-sky-300/15 dark:bg-[#13233d] sm:px-4">
        <div className={`mx-auto flex flex-wrap items-center justify-between gap-2 ${notePanelOpen ? "max-w-full" : "max-w-6xl"}`}>
          {/* Left: Title + Concise Stats */}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <h2 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100 sm:text-base">
              {quiz.title}
            </h2>
            <span className="hidden shrink-0 items-center gap-1.5 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-[#192c4a] dark:text-slate-300 md:inline-flex">
              <span>{stats.total} câu</span>
              <span className="opacity-40">·</span>
              <span>Chọn {stats.marked}</span>
              {stats.gradedTotal > 0 && (
                <>
                  <span className="opacity-40">·</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-300">
                    Đúng {stats.gradedCorrect}/{stats.gradedTotal}
                  </span>
                </>
              )}
            </span>
            {toastMsg && (
              <span className="shrink-0 rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-white">
                {toastMsg}
              </span>
            )}
          </div>

          {/* Right: Logically Grouped Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Personal vs Group Mode Toggle */}
            <div
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold dark:border-sky-300/20 dark:bg-[#0f1e36]"
              title="Cá nhân: bài làm riêng của bạn · Nhóm: đồng bộ trực tiếp cả nhóm khi họp sửa đề"
            >
              <button
                type="button"
                onClick={() => {
                  if (viewMode !== "personal") {
                    setViewMode("personal");
                    setUndoStack([]);
                    setRedoStack([]);
                    showToast("Chế độ Cá nhân (chỉ mình bạn thấy)");
                  }
                }}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
                  viewMode === "personal"
                    ? "bg-white text-slate-900 shadow-2xs dark:bg-sky-600 dark:text-white"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                <User className="h-3 w-3" />
                <span>Cá nhân</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (viewMode !== "group") {
                    setViewMode("group");
                    setUndoStack([]);
                    setRedoStack([]);
                    showToast("Chế độ Nhóm (cả nhóm cùng thấy & sửa đề)");
                  }
                }}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
                  viewMode === "group"
                    ? "bg-indigo-600 text-white shadow-2xs"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                <Users className="h-3 w-3" />
                <span>Nhóm</span>
              </button>
            </div>

            {/* Split-Screen Study Note Button */}
            <button
              type="button"
              onClick={() => toggleNotePanel()}
              title="Mở bài soạn song song 2 màn hình để tra cứu khi làm đề"
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                notePanelOpen
                  ? "border-indigo-500 bg-indigo-600 text-white shadow-2xs hover:bg-indigo-700"
                  : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-200 dark:hover:bg-indigo-500/30"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Bài soạn</span>
            </button>

            {/* Append-Import More Questions (.md) Button */}
            <button
              type="button"
              onClick={openAppendImportModal}
              title="Import thêm file .md để nối tiếp câu hỏi vào đề đang làm"
              className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-800 transition hover:bg-teal-100 dark:border-teal-400/40 dark:bg-teal-500/20 dark:text-teal-200 dark:hover:bg-teal-500/30"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Import thêm</span>
            </button>

            {/* Grading Dropdown */}
            <div ref={gradeMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setGradeMenuOpen((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                  stats.gradedTotal > 0
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/45 dark:bg-emerald-500/20 dark:text-emerald-200 dark:hover:bg-emerald-500/30"
                    : "border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:border-sky-400/40 dark:bg-sky-500/20 dark:text-sky-200 dark:hover:bg-sky-500/30"
                }`}
                title="Chấm điểm các câu đã chọn hoặc mở hết đáp án"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Chấm điểm</span>
                {stats.gradedTotal > 0 && (
                  <span className="rounded bg-emerald-600/15 px-1.5 py-0.2 text-[10px] font-bold dark:bg-emerald-400/20">
                    {stats.gradedCorrect}/{stats.gradedTotal}
                  </span>
                )}
                <ChevronDown className="h-3 w-3 opacity-75" />
              </button>

              {gradeMenuOpen && (
                <div className="absolute right-0 z-40 mt-1.5 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-sky-300/25 dark:bg-[#152540]">
                  <button
                    type="button"
                    onClick={handleGradeSelectedQuestions}
                    className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition hover:bg-emerald-50 dark:hover:bg-emerald-500/15"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Chấm điểm ({stats.marked} câu đã chọn)
                      </div>
                      <div className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        Tick xanh câu đúng, đánh đỏ câu sai &amp; mở ĐA các câu đã chọn (câu chưa chọn giữ nguyên).
                      </div>
                    </div>
                  </button>

                  <div className="my-0.5 border-t border-slate-100 dark:border-sky-300/15" />

                  <button
                    type="button"
                    onClick={toggleRevealAll}
                    className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-[#1e3459]"
                  >
                    {allRevealed ? (
                      <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-slate-600 dark:text-slate-300" />
                    ) : (
                      <Eye className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {allRevealed ? "Ẩn hết đáp án" : "Mở hết đáp án"}
                      </div>
                      <div className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        {allRevealed
                          ? "Đóng toàn bộ đáp án & giải thích của tất cả câu."
                          : `Mở toàn bộ đáp án & giải thích của cả ${stats.total} câu.`}
                      </div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* Compact Utility Group: Undo / Redo / Reset / Docs / Display / Close */}
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                title="Hoàn tác (Ctrl+Z)"
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-sky-300/20 dark:bg-[#192c4a] dark:text-slate-200 dark:hover:bg-[#223b63]"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                title="Làm lại bước vừa hoàn tác (Ctrl+Y)"
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-sky-300/20 dark:bg-[#192c4a] dark:text-slate-200 dark:hover:bg-[#223b63]"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleResetAttempt}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25"
                title="Xóa hết đáp án đã chọn để làm lại từ đầu"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Làm lại</span>
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => exportQuizToGoogleDoc(quiz, attempt)}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25"
                  title="Xuất file .doc (Google Docs — chỉ Admin)"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">Docs</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setHeaderHidden(true)}
                title="Ẩn thanh trên cùng để tối ưu hiển thị"
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50 dark:border-sky-300/20 dark:bg-[#192c4a] dark:text-slate-200 dark:hover:bg-[#223b63]"
              >
                <PanelTopClose className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                title={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
                className={`inline-flex items-center justify-center rounded-lg border p-1.5 transition ${
                  isFullscreen
                    ? "border-sky-400 bg-sky-50 text-sky-800 dark:border-sky-400/60 dark:bg-sky-500/20 dark:text-sky-200"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-sky-300/20 dark:bg-[#192c4a] dark:text-slate-200 dark:hover:bg-[#223b63]"
                }`}
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={handleCloseRunner}
                title="Đóng đề thi"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-900"
              >
                <X className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Đóng</span>
              </button>
            </div>
          </div>
        </div>

        {/* Collapsible Source Exams Drawer */}
        {sourcesOpen && (
          <div className="mx-auto mt-2.5 max-w-6xl rounded-xl border border-sky-200/80 bg-sky-50/60 px-3.5 py-2.5 dark:border-sky-500/30 dark:bg-[#0f1e36]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-sky-900 dark:text-sky-200">
                <Link2 className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                <span>
                  Nguồn đề tổng hợp ({displayedSources.length})
                  {linkedSourceCount > 0 && (
                    <span className="ml-1.5 font-normal text-sky-700 dark:text-sky-300">
                      · {linkedSourceCount} có link Drive
                    </span>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {editingSources ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setSourceDrafts((prev) => [...prev, { name: "", url: "" }])
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-white px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-50 dark:border-sky-500/40 dark:bg-[#192c4a] dark:text-sky-200"
                    >
                      <Plus className="h-3 w-3" />
                      Thêm đề
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingSources(false)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={saveSourceEdits}
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700"
                    >
                      <Save className="h-3 w-3" />
                      Lưu nguồn
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={startEditingSources}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-300/80 bg-white px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-50 dark:border-sky-500/35 dark:bg-[#192c4a] dark:text-sky-200 dark:hover:bg-sky-500/20"
                  >
                    <Pencil className="h-3 w-3" />
                    {displayedSources.length > 0 ? "Sửa / Gắn link Drive" : "Thêm link đề gốc"}
                  </button>
                )}
              </div>
            </div>

            {editingSources ? (
              <div className="mt-2 space-y-1.5">
                {sourceDrafts.map((draft, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap"
                  >
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) =>
                        setSourceDrafts((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, name: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Tên đề gốc (VD: [ĐÂM BANG 2.0] CK-GK Y6 Y2020)"
                      className="min-w-[180px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none dark:border-sky-300/20 dark:bg-[#152540] dark:text-slate-100"
                    />
                    <input
                      type="url"
                      value={draft.url || ""}
                      onChange={(e) =>
                        setSourceDrafts((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, url: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Link Google Drive (https://drive.google.com/...)"
                      className="min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none dark:border-sky-300/20 dark:bg-[#152540] dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setSourceDrafts((prev) => prev.filter((_, i) => i !== idx))
                      }
                      title="Xóa dòng này"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : displayedSources.length === 0 ? (
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                Chưa có danh sách nguồn đề. Bấm &ldquo;Thêm link đề gốc&rdquo; hoặc import file .md có mục <code>- Nguồn đề tổng hợp:</code>.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {displayedSources.map((src, idx) =>
                  src.url ? (
                    <a
                      key={`${src.name}-${idx}`}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-xs font-semibold text-sky-800 shadow-2xs transition hover:border-sky-400 hover:bg-sky-50 dark:border-sky-500/35 dark:bg-[#152540] dark:text-sky-200 dark:hover:border-sky-400 dark:hover:bg-sky-500/20"
                      title={`Mở đề gốc trên Google Drive: ${src.url}`}
                    >
                      <Link2 className="h-3 w-3 shrink-0 text-sky-500 dark:text-sky-400" />
                      <span>{src.name}</span>
                      <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
                    </a>
                  ) : (
                    <span
                      key={`${src.name}-${idx}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-[#152540] dark:text-slate-300"
                      title="Chưa gắn link Drive — bấm 'Sửa / Gắn link Drive' để dán link"
                    >
                      <span>{src.name}</span>
                      <span className="text-[10px] text-slate-400">(chưa có link)</span>
                    </span>
                  )
                )}
              </div>
            )}
          </div>
        )}

        {/* Second row: Nguồn đề + Search (left) & Filters (right) */}
        <div className={`mx-auto mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-slate-800 ${notePanelOpen ? "max-w-full" : "max-w-6xl"}`}>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSourcesOpen((v) => !v)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                sourcesOpen
                  ? "border-sky-400 bg-sky-50 text-sky-800 dark:border-sky-400/60 dark:bg-sky-500/20 dark:text-sky-200"
                  : linkedSourceCount > 0
                  ? "border-sky-200 bg-sky-50/70 text-sky-700 hover:bg-sky-100 dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:border-sky-300 hover:text-sky-700 dark:border-sky-300/20 dark:bg-[#192c4a] dark:text-slate-300 dark:hover:border-sky-400/50 dark:hover:text-sky-200"
              }`}
              title="Bấm để mở/thu gọn danh sách toàn bộ nguồn đề gốc & link Google Drive"
            >
              <FolderOpen className="h-3 w-3" />
              <span>
                Nguồn đề{displayedSources.length > 0 ? ` (${displayedSources.length})` : ""}
              </span>
              {sourcesOpen ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>

            <div className="relative flex min-w-[160px] max-w-xs flex-1 items-center rounded-lg border border-slate-200 bg-slate-50 focus-within:border-blue-400 focus-within:bg-white dark:border-slate-700 dark:bg-slate-800/80 dark:focus-within:bg-slate-900">
              <Search className="pointer-events-none ml-2.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && filteredQuestions.length > 0) {
                    e.preventDefault();
                    jumpToFilteredMatch(
                      e.shiftKey ? activeMatchIdx - 1 : activeMatchIdx + 1
                    );
                  } else if (e.key === "Escape") {
                    if (searchQuery) {
                      setSearchQuery("");
                    } else {
                      searchInputRef.current?.blur();
                    }
                  }
                }}
                placeholder="Tìm câu hỏi (Ctrl+F)..."
                className="w-full bg-transparent py-1 pl-1.5 pr-1 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
              />
              {searchQuery.trim() && (
                <div className="flex items-center gap-0.5 pr-1">
                  <span className="font-mono text-[10px] text-slate-400">
                    {filteredQuestions.length > 0
                      ? `${activeMatchIdx + 1}/${filteredQuestions.length}`
                      : "0/0"}
                  </span>
                  <button
                    type="button"
                    disabled={filteredQuestions.length === 0}
                    onClick={() => jumpToFilteredMatch(activeMatchIdx - 1)}
                    title="Câu trước (Shift+Enter)"
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-35 dark:hover:bg-slate-700"
                  >
                    <ChevronUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={filteredQuestions.length === 0}
                    onClick={() => jumpToFilteredMatch(activeMatchIdx + 1)}
                    title="Câu tiếp theo (Enter)"
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-35 dark:hover:bg-slate-700"
                  >
                    <ChevronDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      searchInputRef.current?.focus();
                    }}
                    title="Xóa tìm kiếm"
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            {viewMode === "group" && (
              <button
                type="button"
                onClick={() => {
                  if (dirtyGroupSyncRef.current) {
                    dirtyGroupSyncRef.current = false;
                    void pushGroupAttemptToCloud(groupAttemptRef.current);
                  } else {
                    void loadAttemptsFromCloudRef.current?.();
                  }
                }}
                title={
                  groupSyncError
                    ? `Lỗi đồng bộ nhóm: ${groupSyncError}. Bấm để thử lại.`
                    : "Chế độ Nhóm: đáp án, ghi chú, gắn cờ và chấm điểm được đồng bộ cho cả nhóm. Bấm để cập nhật ngay."
                }
                className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                  groupSyncStatus === "error"
                    ? "bg-rose-100 text-rose-700 hover:bg-rose-200 dark:bg-rose-500/20 dark:text-rose-200"
                    : groupSyncStatus === "syncing"
                    ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-200"
                    : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/20 dark:text-emerald-200"
                }`}
              >
                {groupSyncStatus === "syncing" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : groupSyncStatus === "error" ? (
                  <AlertTriangle className="h-3 w-3" />
                ) : (
                  <Users className="h-3 w-3" />
                )}
                <span>
                  {groupSyncStatus === "syncing"
                    ? "Đang đồng bộ nhóm..."
                    : groupSyncStatus === "error"
                    ? "Lỗi đồng bộ nhóm · Thử lại"
                    : "Đã đồng bộ nhóm"}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-xs dark:bg-slate-800">
            {(
              [
                { id: "all", label: `Tất cả (${stats.total})` },
                { id: "marked", label: `Ans (${stats.marked})` },
                { id: "noted", label: `Note (${stats.noted})` },
                { id: "flagged", label: `Cờ (${stats.flagged})` },
                { id: "edited", label: `Sửa (${stats.edited})` },
              ] as Array<{ id: FilterMode; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`rounded-md px-2 py-1 font-medium transition ${
                  filterMode === tab.id
                    ? "bg-white text-slate-900 shadow-sm dark:bg-sky-600 dark:text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Small Centered Up-Arrow Pull Tab to Collapse Top Bars */}
        <button
          type="button"
          onClick={() => setHeaderHidden(true)}
          title="Ẩn các thanh trên cùng để rộng chỗ xem đề"
          aria-label="Ẩn các thanh trên cùng"
          className="absolute -bottom-5 left-1/2 z-20 inline-flex -translate-x-1/2 items-center justify-center rounded-b-xl border-x border-b border-slate-200/90 bg-white/95 px-4 py-0.5 text-slate-500 shadow-xs backdrop-blur-sm transition hover:bg-sky-50 hover:text-sky-600 dark:border-sky-300/20 dark:bg-[#13233d]/95 dark:text-slate-300 dark:hover:bg-[#1b3052] dark:hover:text-sky-300"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
      </header>
      )}

      {/* Main Content Area */}
      <div
        className={`mx-auto flex w-full flex-1 overflow-hidden ${
          notePanelOpen
            ? "max-w-full flex-col gap-3 px-3 py-3 lg:flex-row"
            : headerHidden
            ? "max-w-6xl gap-5 px-3 pb-3 pt-5 sm:px-4 sm:py-4"
            : "max-w-6xl gap-5 px-3 pb-4 pt-5 sm:px-4"
        }`}
      >
        {/* Scrollable Question Cards */}
        <main
          ref={mainScrollRef}
          className={`space-y-4 overflow-y-auto pr-1 pb-20 ${
            notePanelOpen ? "h-1/2 lg:h-auto lg:w-1/2" : "flex-1"
          }`}
        >
          {/* Lesson Selector Bar (mobile/tablet picker + active lesson banner) */}
          {lessonGroups.length > 0 && (
            <div className="rounded-2xl border border-indigo-200/80 bg-white px-3.5 py-2.5 shadow-2xs dark:border-indigo-500/30 dark:bg-[#152540]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="shrink-0 rounded-md bg-indigo-100 px-2 py-0.5 text-[11px] font-bold text-indigo-800 dark:bg-indigo-500/25 dark:text-indigo-200">
                    Mục lục ({lessonGroups.length} bài)
                  </span>
                  <select
                    value={selectedLesson}
                    onChange={(e) => handleSelectLesson(e.target.value)}
                    className="min-w-0 flex-1 truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 dark:border-sky-300/20 dark:bg-[#101e34] dark:text-slate-100"
                  >
                    <option value="all">
                      Tất cả bài học ({quiz.questions.length} câu)
                    </option>
                    {lessonGroups.map((grp) => {
                      const done = grp.questions.filter(
                        (q) => Boolean(attempt.selectedAnswers[q.id])
                      ).length;
                      return (
                        <option key={grp.label} value={grp.label}>
                          {grp.label} ({done}/{grp.questions.length} câu)
                        </option>
                      );
                    })}
                  </select>
                </div>

                {selectedLesson !== "all" && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={activeLessonIdx <= 0}
                      onClick={() => {
                        if (activeLessonIdx > 0) {
                          handleSelectLesson(lessonGroups[activeLessonIdx - 1].label);
                        }
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-sky-300/20 dark:bg-[#192c4a] dark:text-slate-200"
                    >
                      ← Bài trước
                    </button>
                    <button
                      type="button"
                      disabled={
                        activeLessonIdx < 0 ||
                        activeLessonIdx >= lessonGroups.length - 1
                      }
                      onClick={() => {
                        if (
                          activeLessonIdx >= 0 &&
                          activeLessonIdx < lessonGroups.length - 1
                        ) {
                          handleSelectLesson(lessonGroups[activeLessonIdx + 1].label);
                        }
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-sky-300/20 dark:bg-[#192c4a] dark:text-slate-200"
                    >
                      Bài tiếp →
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectLesson("all")}
                      className="rounded-lg bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/20 dark:text-indigo-200"
                    >
                      Tất cả
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
          {filteredQuestions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 dark:border-slate-700 dark:bg-slate-900 text-center text-sm text-slate-500 dark:text-slate-400">
              Không tìm thấy câu hỏi nào khớp với bộ lọc hiện tại.
            </div>
          ) : (
            filteredQuestions.map((q) => {
              const markedOpt = attempt.selectedAnswers[q.id] || null;
              const isFlagged = attempt.flaggedQuestionIds.includes(q.id);
              const isRevealed = attempt.revealedQuestionIds.includes(q.id);
              const isGraded = Boolean(markedOpt && gradedSet.has(q.id));
              const isGradedCorrect = Boolean(
                isGraded && q.correctAnswer && markedOpt === q.correctAnswer
              );
              const isGradedWrong = Boolean(
                isGraded && q.correctAnswer && markedOpt !== q.correctAnswer
              );
              const noteValue = attempt.notes?.[q.id] || "";
              const isNoteVisible = Boolean(openNotes[q.id] || noteValue.trim());
              const isEditingThis = editingId === q.id && editDraft !== null;

              return (
                <article
                  key={q.id}
                  id={`mcq-card-${q.id}`}
                  className="scroll-mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-sky-300/20 dark:bg-[#152540]"
                >
                  {isEditingThis && editDraft ? (
                    /* FULL INLINE EDITOR: Question Stem + 4 Options + Answer + Explanation + Sources */
                    <div className="space-y-3 bg-blue-50/35 p-4 dark:bg-[#182b4a] sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 dark:text-sky-200">
                          <Pencil className="h-3.5 w-3.5" />
                          Chỉnh sửa Câu {q.number} (Đề bài, 4 đáp án &amp; lời giải)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDeleteQuestion(q.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Xóa câu
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditing}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-sky-300/25 dark:bg-[#13233d] dark:text-slate-200 dark:hover:bg-[#1d3356]"
                          >
                            Hủy
                          </button>
                          <button
                            type="button"
                            onClick={() => saveQuestionEdit(q.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                          >
                            <Save className="h-3.5 w-3.5" />
                            Lưu câu này
                          </button>
                        </div>
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Nội dung câu hỏi (dán ảnh Ctrl+V trực tiếp được):
                          </label>
                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-sky-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-50 dark:border-sky-500/40 dark:bg-[#13233d] dark:text-sky-300 dark:hover:bg-sky-500/20">
                            {uploadingImgField === "stem" ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <ImagePlus className="h-3 w-3" />
                            )}
                            Chèn ảnh
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void insertImageFileIntoDraft("stem", f);
                                e.target.value = "";
                              }}
                            />
                          </label>
                        </div>
                        <textarea
                          rows={3}
                          value={editDraft.stem}
                          onPaste={(e) => void handlePasteImageForField(e, "stem")}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, stem: e.target.value })
                          }
                          placeholder="Nhập nội dung câu hỏi hoặc dán ảnh (Ctrl+V)..."
                          className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-sky-300/25 dark:bg-[#101e34] dark:text-slate-100"
                        />
                        {extractMarkdownImages(editDraft.stem).length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-2">
                            {extractMarkdownImages(editDraft.stem).map((img, i) => (
                              <div key={i} className="relative inline-block">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={img.url}
                                  alt={img.alt}
                                  className="h-16 max-w-[140px] rounded-lg border border-slate-200 object-contain dark:border-sky-300/25"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeImageFromDraftField("stem", img.raw)}
                                  title="Xóa ảnh này"
                                  className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-600 text-white shadow hover:bg-rose-700"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                          4 phương án A, B, C, D (hỗ trợ dán ảnh Ctrl+V hoặc bấm biểu tượng ảnh):
                        </label>
                        {(editDraft.options.E !== undefined
                          ? ALL_OPTION_KEYS
                          : OPTION_KEYS
                        ).map((key) => {
                          const optImgs = extractMarkdownImages(editDraft.options[key] || "");
                          return (
                            <div key={key} className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-200 text-xs font-bold text-slate-800 dark:bg-sky-500/20 dark:text-sky-200">
                                  {key}
                                </span>
                                <input
                                  type="text"
                                  value={editDraft.options[key] || ""}
                                  onPaste={(e) => void handlePasteImageForField(e, key)}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      options: {
                                        ...editDraft.options,
                                        [key]: e.target.value,
                                      },
                                    })
                                  }
                                  placeholder={`Nội dung phương án ${key} (dán ảnh Ctrl+V được)...`}
                                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none dark:border-sky-300/25 dark:bg-[#101e34] dark:text-slate-100"
                                />
                                <label
                                  title={`Chèn ảnh vào phương án ${key}`}
                                  className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:border-sky-400 hover:text-sky-700 dark:border-sky-300/25 dark:bg-[#13233d] dark:text-slate-300 dark:hover:text-sky-300"
                                >
                                  {uploadingImgField === key ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <ImagePlus className="h-3.5 w-3.5" />
                                  )}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) void insertImageFileIntoDraft(key, f);
                                      e.target.value = "";
                                    }}
                                  />
                                </label>
                              </div>
                              {optImgs.length > 0 && (
                                <div className="flex flex-wrap gap-2 pl-9">
                                  {optImgs.map((img, i) => (
                                    <div key={i} className="relative inline-block">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={img.url}
                                        alt={img.alt}
                                        className="h-14 max-w-[120px] rounded-lg border border-slate-200 object-contain dark:border-sky-300/25"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => removeImageFromDraftField(key, img.raw)}
                                        title="Xóa ảnh này"
                                        className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-white shadow hover:bg-rose-700"
                                      >
                                        <X className="h-2.5 w-2.5" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                          Đáp án đúng chuẩn nhất:
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          {(editDraft.options.E?.trim()
                            ? ALL_OPTION_KEYS
                            : OPTION_KEYS
                          ).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setEditDraft({
                                  ...editDraft,
                                  correctAnswer: opt,
                                })
                              }
                              className={`flex h-8 w-10 items-center justify-center rounded-lg border text-xs font-bold transition ${
                                editDraft.correctAnswer === opt
                                  ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                                  : "border-slate-300 bg-white text-slate-700 hover:border-emerald-400 dark:border-sky-300/25 dark:bg-[#101e34] dark:text-slate-200 dark:hover:border-emerald-400"
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              setEditDraft({
                                ...editDraft,
                                correctAnswer: null,
                              })
                            }
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                              editDraft.correctAnswer === null
                                ? "border-slate-700 bg-slate-700 text-white"
                                : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-sky-300/25 dark:bg-[#101e34] dark:text-slate-200 dark:hover:bg-[#1b3052]"
                            }`}
                          >
                            Chưa chốt
                          </button>
                        </div>
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Giải thích chi tiết (dán ảnh Ctrl+V trực tiếp được):
                          </label>
                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-sky-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-50 dark:border-sky-500/40 dark:bg-[#13233d] dark:text-sky-300 dark:hover:bg-sky-500/20">
                            {uploadingImgField === "explanation" ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <ImagePlus className="h-3 w-3" />
                            )}
                            Chèn ảnh
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void insertImageFileIntoDraft("explanation", f);
                                e.target.value = "";
                              }}
                            />
                          </label>
                        </div>
                        <textarea
                          rows={4}
                          value={editDraft.explanation}
                          onPaste={(e) => void handlePasteImageForField(e, "explanation")}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              explanation: e.target.value,
                            })
                          }
                          placeholder="Nhập lời giải chi tiết hoặc dán ảnh (Ctrl+V)..."
                          className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none dark:border-sky-300/25 dark:bg-[#101e34] dark:text-slate-100"
                        />
                        {extractMarkdownImages(editDraft.explanation).length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-2">
                            {extractMarkdownImages(editDraft.explanation).map((img, i) => (
                              <div key={i} className="relative inline-block">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={img.url}
                                  alt={img.alt}
                                  className="h-16 max-w-[140px] rounded-lg border border-slate-200 object-contain dark:border-sky-300/25"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    removeImageFromDraftField("explanation", img.raw)
                                  }
                                  title="Xóa ảnh này"
                                  className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-600 text-white shadow hover:bg-rose-700"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Nguồn tài liệu đối chiếu:
                          </label>
                          <input
                            type="text"
                            value={editDraft.referenceSource}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                referenceSource: e.target.value,
                              })
                            }
                            placeholder="VD: Giáo trình Ngoại TQ PNT 2025, trang 42"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-sky-300/25 dark:bg-[#101e34] dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Nguồn đề gốc:
                          </label>
                          <input
                            type="text"
                            value={editDraft.questionSource}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                questionSource: e.target.value,
                              })
                            }
                            placeholder="VD: Câu 15 (Trang 3) - Đề BSNT 2024"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-sky-300/25 dark:bg-[#101e34] dark:text-slate-100"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Unified Study Card: Question + 4 Options in ONE box */}
                      <div className="p-4 sm:p-5">
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center rounded-lg bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white">
                              Câu {q.number}
                            </span>
                            {q.sectionLabel && (
                              <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200">
                                {q.sectionLabel}
                              </span>
                            )}
                            {q.questionSource && (
                              <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                {q.questionSource}
                              </span>
                            )}
                            {q.editedAt && (
                              <span
                                className="rounded-md bg-blue-50 dark:bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-sky-300"
                                title={`Sửa lần cuối: ${new Date(
                                  q.editedAt
                                ).toLocaleString("vi-VN")}`}
                              >
                                Đã sửa
                              </span>
                            )}
                            {isGradedCorrect && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/25 dark:text-emerald-200">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Đúng ({markedOpt})
                              </span>
                            )}
                            {isGradedWrong && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800 dark:bg-rose-500/25 dark:text-rose-200">
                                <XCircle className="h-3.5 w-3.5" />
                                Sai (Chọn {markedOpt})
                              </span>
                            )}
                            {markedOpt && !isGradedCorrect && !isGradedWrong && (
                              <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                                Ans của tôi: {markedOpt}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openAskClinicForQuestion(q)}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25"
                              title="Chưa chốt được đáp án? Gửi nguyên câu hỏi này vào Sổ Hỏi Thầy/Cô"
                            >
                              <MessageCircleQuestion className="h-3.5 w-3.5" />
                              Hỏi thầy/cô
                            </button>

                            <button
                              type="button"
                              onClick={() => startEditing(q)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-sky-300/20 dark:bg-[#192c4a] dark:text-slate-200 dark:hover:border-sky-400/50 dark:hover:bg-sky-500/20 dark:hover:text-sky-200"
                              title="Chỉnh sửa nội dung câu hỏi, 4 đáp án hoặc lời giải"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Sửa câu
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setOpenNotes((prev) => ({
                                  ...prev,
                                  [q.id]: !isNoteVisible,
                                }))
                              }
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition ${
                                noteValue.trim()
                                  ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300"
                                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-sky-300/20 dark:bg-[#192c4a] dark:text-slate-200 dark:hover:bg-[#21385e]"
                              }`}
                              title="Ghi chú cá nhân"
                            >
                              <StickyNote className="h-3.5 w-3.5" />
                              Note
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleFlag(q.id)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition ${
                                isFlagged
                                  ? "border-orange-300 bg-orange-50 text-orange-700 dark:border-orange-500/40 dark:bg-orange-500/20 dark:text-orange-200"
                                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-sky-300/20 dark:bg-[#192c4a] dark:text-slate-200 dark:hover:bg-[#21385e]"
                              }`}
                              title="Gắn cờ xem lại"
                            >
                              <Flag className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Unified Question + 4 Options Block */}
                        <div className="rounded-xl border border-slate-200/90 bg-slate-50/40 p-3.5 dark:border-sky-300/15 dark:bg-[#101e34]/85 sm:p-4">
                          <div className="whitespace-pre-line text-[15px] font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                            {renderRichQuizContent(
                              q.stem || "(Chưa có nội dung câu hỏi)",
                              (url) => setZoomedImageUrl(url)
                            )}
                          </div>

                          <div className="mt-3 space-y-1.5 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                            {ALL_OPTION_KEYS.filter(
                              (k) => k !== "E" || Boolean(q.options?.E?.trim())
                            ).map((key) => {
                              const isMarked = markedOpt === key;
                              const isCorrectOpt = Boolean(
                                isGradedCorrect && key === q.correctAnswer
                              );
                              const isWrongPickedOpt = Boolean(
                                isGradedWrong && isMarked
                              );
                              const myStyle =
                                viewMode === "group"
                                  ? HIGHLIGHT_STYLES.blue
                                  : HIGHLIGHT_STYLES[activeColor] || HIGHLIGHT_STYLES.yellow;
                              const rowHighlightClass = isCorrectOpt
                                ? "bg-emerald-50/95 border-l-4 border-emerald-500 dark:bg-emerald-500/20 dark:border-emerald-400"
                                : isWrongPickedOpt
                                ? "bg-rose-50/95 border-l-4 border-rose-500 dark:bg-rose-500/20 dark:border-rose-400"
                                : isMarked
                                ? myStyle.rowClass
                                : "hover:bg-slate-100 dark:hover:bg-slate-800/80";

                              return (
                                <div
                                  key={key}
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => toggleMarkedOption(q.id, key)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      toggleMarkedOption(q.id, key);
                                    }
                                  }}
                                  title={
                                    isMarked
                                      ? "Bấm để bỏ chọn phương án này"
                                      : "Bấm vào ô để chọn phương án này"
                                  }
                                  className={`group flex cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 transition select-none ${rowHighlightClass}`}
                                >
                                  <span
                                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold transition ${
                                      isCorrectOpt
                                        ? "bg-emerald-600 text-white shadow-sm"
                                        : isWrongPickedOpt
                                        ? "bg-rose-600 text-white shadow-sm"
                                        : isMarked
                                        ? myStyle.btnClass
                                        : "border border-slate-300 bg-white text-slate-700 group-hover:border-sky-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:group-hover:border-sky-400"
                                    }`}
                                  >
                                    {key}
                                  </span>

                                  <div className="flex-1 text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                                    {renderRichQuizContent(
                                      q.options[key] || "(Trống)",
                                      (url) => setZoomedImageUrl(url)
                                    )}
                                  </div>

                                  {isCorrectOpt && (
                                    <span
                                      title="Đáp án đúng"
                                      className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                                    >
                                      <CheckCircle2 className="h-5 w-5" />
                                    </span>
                                  )}
                                  {isWrongPickedOpt && (
                                    <span
                                      title="Phương án bạn chọn bị sai"
                                      className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400"
                                    >
                                      <XCircle className="h-5 w-5" />
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Personal Note Box */}
                        {isNoteVisible && (
                          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-500/35 dark:bg-amber-950/30">
                            <div className="mb-1.5 flex items-center justify-between">
                              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                                <StickyNote className="h-3.5 w-3.5" />
                                Ghi chú của tôi
                              </label>
                              {!noteValue.trim() && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenNotes((prev) => ({
                                      ...prev,
                                      [q.id]: false,
                                    }))
                                  }
                                  className="text-[11px] text-amber-700 hover:underline"
                                >
                                  Thu gọn
                                </button>
                              )}
                            </div>
                            <textarea
                              rows={2}
                              value={noteValue}
                              onChange={(e) => updateNote(q.id, e.target.value)}
                              onBlur={() => {
                                noteUndoCapturedRef.current[q.id] = false;
                              }}
                              placeholder="Ghi nhanh lý do chọn ans, mẹo nhớ hoặc điểm cần lưu ý..."
                              className="w-full resize-y rounded-lg border border-amber-200 bg-white px-3 py-2 dark:border-amber-500/35 dark:bg-slate-900 text-xs leading-relaxed text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                            />
                          </div>
                        )}
                      </div>

                      {/* Bottom Expandable Answer & Explanation */}
                      <div className="border-t border-slate-200 bg-slate-50 dark:border-sky-300/15 dark:bg-[#12223b]">
                        <div className="flex items-center justify-between px-4 py-2.5 sm:px-5">
                          <button
                            type="button"
                            onClick={() => toggleReveal(q.id)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900 dark:text-sky-300 dark:hover:text-sky-200"
                          >
                            {isRevealed ? (
                              <>
                                <ChevronUp className="h-4 w-4" />
                                Ẩn đáp án &amp; giải thích
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-4 w-4" />
                                Mở đáp án đúng &amp; giải thích chi tiết
                              </>
                            )}
                          </button>

                          {isRevealed && (
                            <button
                              type="button"
                              onClick={() => startEditing(q)}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 dark:border-sky-500/40 dark:bg-[#192c4a] dark:text-sky-300 dark:hover:bg-sky-500/20"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Sửa đáp án / lời giải
                            </button>
                          )}
                        </div>

                        {isRevealed && (
                          <div className="space-y-2.5 border-t border-slate-200/80 bg-white px-4 py-4 dark:border-sky-300/15 dark:bg-[#101e34] sm:px-5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                                <Check className="h-3.5 w-3.5" />
                                Đáp án đúng: {q.correctAnswer || "Chưa chốt"}
                              </span>

                              {q.editedAt &&
                                q.originalCorrectAnswer &&
                                q.originalCorrectAnswer !== q.correctAnswer && (
                                  <span className="text-xs text-blue-700 dark:text-sky-300">
                                    (Đã sửa từ {q.originalCorrectAnswer} →{" "}
                                    {q.correctAnswer || "Chưa chốt"})
                                  </span>
                                )}

                              {markedOpt && (
                                <span className="text-xs text-slate-500 dark:text-slate-400">
                                  · Ans bạn đánh dấu:{" "}
                                  <strong className="text-slate-800 dark:text-slate-100">
                                    {markedOpt}
                                  </strong>
                                </span>
                              )}
                            </div>

                            {q.explanation ? (
                              <div className="whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                                {renderRichQuizContent(
                                  q.explanation,
                                  (url) => setZoomedImageUrl(url)
                                )}
                              </div>
                            ) : (
                              <p className="text-xs italic text-slate-400">
                                Chưa có giải thích chi tiết. Bấm &ldquo;Sửa đáp án / lời giải&rdquo; để thêm.
                              </p>
                            )}

                            {q.referenceSource && (
                              <div className="flex items-start gap-1.5 rounded-lg bg-teal-50/80 px-3 py-2 text-xs text-teal-900 dark:bg-teal-950/60 dark:text-teal-200 dark:border dark:border-teal-800/60">
                                <BookMarked className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
                                <div>
                                  <span className="font-semibold">
                                    Nguồn tài liệu:{" "}
                                  </span>
                                  {q.referenceSource}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </article>
              );
            })
          )}

          {/* Bottom Prev/Next Lesson Navigation when studying a specific lesson */}
          {selectedLesson !== "all" && activeLessonIdx >= 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200/80 bg-white px-4 py-3 dark:border-indigo-500/30 dark:bg-[#152540]">
              <button
                type="button"
                disabled={activeLessonIdx <= 0}
                onClick={() => {
                  if (activeLessonIdx > 0) {
                    handleSelectLesson(lessonGroups[activeLessonIdx - 1].label);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-sky-300/20 dark:bg-[#192c4a] dark:text-slate-200"
              >
                ←{" "}
                <span className="max-w-[200px] truncate">
                  {activeLessonIdx > 0
                    ? lessonGroups[activeLessonIdx - 1].label
                    : "Đầu danh sách"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectLesson("all")}
                className="rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/20 dark:text-indigo-200"
              >
                Xem tất cả ({quiz.questions.length} câu)
              </button>
              <button
                type="button"
                disabled={activeLessonIdx >= lessonGroups.length - 1}
                onClick={() => {
                  if (activeLessonIdx < lessonGroups.length - 1) {
                    handleSelectLesson(lessonGroups[activeLessonIdx + 1].label);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
              >
                <span className="max-w-[200px] truncate">
                  {activeLessonIdx < lessonGroups.length - 1
                    ? lessonGroups[activeLessonIdx + 1].label
                    : "Hết danh sách"}
                </span>{" "}
                →
              </button>
            </div>
          )}

          {/* Quick Add Question & Append-Import buttons at the bottom */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleAddNewQuestion}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-slate-300 bg-white/80 py-3.5 text-xs font-semibold text-slate-600 transition hover:border-blue-400 hover:bg-blue-50/50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900/70 dark:text-sky-300 dark:hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              Thêm 1 câu hỏi thủ công
            </button>
            <button
              type="button"
              onClick={openAppendImportModal}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-teal-300 bg-teal-50/40 py-3.5 text-xs font-semibold text-teal-800 transition hover:border-teal-500 hover:bg-teal-50 dark:border-teal-500/45 dark:bg-teal-950/30 dark:text-teal-200 dark:hover:bg-teal-950/55"
            >
              <FileUp className="h-4 w-4" />
              Import thêm đề (.md) vào đề này
            </button>
          </div>
        </main>

        {/* Right Sticky Quick Jump Palette (hidden when Split-Screen Study Note is open) */}
        {!notePanelOpen && (
        <aside className="hidden w-64 shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-sky-300/20 dark:bg-[#152540] lg:flex">
          <div className="border-b border-slate-100 px-3.5 py-2.5 dark:border-sky-300/15">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
              {lessonGroups.length > 0
                ? `Mục lục đề thi (${lessonGroups.length} bài)`
                : `Danh sách câu (${quiz.questions.length})`}
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {lessonGroups.length > 0
                ? "Bấm tên bài để học riêng bài đó, hoặc bấm số câu"
                : "Bấm số câu để nhảy nhanh"}
            </p>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            {lessonGroups.length > 0 ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => handleSelectLesson("all")}
                  className={`flex w-full items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-bold transition ${
                    selectedLesson === "all"
                      ? "border-indigo-500 bg-indigo-600 text-white shadow-2xs"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-sky-300/20 dark:bg-[#1b3052] dark:text-slate-200 dark:hover:bg-[#223b63]"
                  }`}
                >
                  <span>Tất cả bài học</span>
                  <span className="shrink-0 text-[10px] font-semibold opacity-90">
                    {stats.marked}/{quiz.questions.length}
                  </span>
                </button>

                {lessonGroups.map((grp) => {
                  const isActiveLesson = selectedLesson === grp.label;
                  const doneInLesson = grp.questions.filter((q) =>
                    Boolean(attempt.selectedAnswers[q.id])
                  ).length;
                  const showGrid = isActiveLesson || lessonGroups.length <= 6;

                  return (
                    <div key={grp.label} className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleSelectLesson(isActiveLesson ? "all" : grp.label)
                        }
                        title={`${grp.label} (${doneInLesson}/${grp.questions.length} câu đã chọn) — bấm để lọc riêng bài này`}
                        className={`flex w-full items-center justify-between gap-1.5 rounded-lg px-2 py-1.5 text-left text-[11px] font-bold transition ${
                          isActiveLesson
                            ? "bg-indigo-600 text-white shadow-2xs"
                            : "bg-indigo-50/80 text-indigo-800 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25"
                        }`}
                      >
                        <span className="truncate">{grp.label}</span>
                        <span className="shrink-0 text-[10px] font-semibold opacity-85">
                          {doneInLesson > 0
                            ? `${doneInLesson}/${grp.questions.length}`
                            : grp.questions.length}
                        </span>
                      </button>

                      {showGrid && (
                        <div className="grid grid-cols-5 gap-1.5">
                          {grp.questions.map((q) => {
                            const sel = attempt.selectedAnswers[q.id];
                            const hasMarked = Boolean(sel);
                            const qGraded = Boolean(sel && gradedSet.has(q.id) && q.correctAnswer);
                            const qCorrect = Boolean(qGraded && sel === q.correctAnswer);
                            const qWrong = Boolean(qGraded && sel !== q.correctAnswer);
                            const hasNote = Boolean(attempt.notes?.[q.id]?.trim());
                            const isFlagged = attempt.flaggedQuestionIds.includes(q.id);
                            const isEdited = Boolean(q.editedAt);

                            return (
                              <button
                                key={q.id}
                                type="button"
                                onClick={() => scrollToQuestion(q.id, grp.label)}
                                title={`Câu ${q.number}${
                                  hasMarked ? ` · Ans: ${sel}` : ""
                                }${qCorrect ? " · Đúng" : qWrong ? ` · Sai (ĐA: ${q.correctAnswer})` : ""}${
                                  hasNote ? " · Có note" : ""
                                }${isEdited ? " · Đã sửa" : ""}`}
                                className={`relative flex h-8 items-center justify-center rounded-lg border text-xs font-semibold transition ${
                                  qCorrect
                                    ? "border-emerald-500 bg-emerald-100 text-emerald-900 dark:border-emerald-400/70 dark:bg-emerald-500/25 dark:text-emerald-200"
                                    : qWrong
                                    ? "border-rose-500 bg-rose-100 text-rose-900 dark:border-rose-400/70 dark:bg-rose-500/25 dark:text-rose-200"
                                    : hasMarked
                                    ? "border-amber-400 bg-amber-100 text-amber-950 dark:border-amber-400/70 dark:bg-amber-500/25 dark:text-amber-200"
                                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50 dark:border-sky-300/20 dark:bg-[#1b3052] dark:text-slate-200 dark:hover:border-sky-400/50 dark:hover:bg-sky-500/20"
                                }`}
                              >
                                {q.number}
                                {isFlagged && (
                                  <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-orange-500" />
                                )}
                                {isEdited && !isFlagged && (
                                  <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-blue-500" />
                                )}
                                {hasNote && (
                                  <span className="absolute -bottom-0.5 -left-0.5 h-1.5 w-1.5 rounded-full bg-amber-600" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-5 gap-1.5">
                {quiz.questions.map((q) => {
                  const sel = attempt.selectedAnswers[q.id];
                  const hasMarked = Boolean(sel);
                  const qGraded = Boolean(sel && gradedSet.has(q.id) && q.correctAnswer);
                  const qCorrect = Boolean(qGraded && sel === q.correctAnswer);
                  const qWrong = Boolean(qGraded && sel !== q.correctAnswer);
                  const hasNote = Boolean(attempt.notes?.[q.id]?.trim());
                  const isFlagged = attempt.flaggedQuestionIds.includes(q.id);
                  const isEdited = Boolean(q.editedAt);

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => scrollToQuestion(q.id)}
                      title={`Câu ${q.number}${
                        hasMarked ? ` · Ans: ${sel}` : ""
                      }${qCorrect ? " · Đúng" : qWrong ? ` · Sai (ĐA: ${q.correctAnswer})` : ""}${
                        hasNote ? " · Có note" : ""
                      }${isEdited ? " · Đã sửa" : ""}`}
                      className={`relative flex h-8 items-center justify-center rounded-lg border text-xs font-semibold transition ${
                        qCorrect
                          ? "border-emerald-500 bg-emerald-100 text-emerald-900 dark:border-emerald-400/70 dark:bg-emerald-500/25 dark:text-emerald-200"
                          : qWrong
                          ? "border-rose-500 bg-rose-100 text-rose-900 dark:border-rose-400/70 dark:bg-rose-500/25 dark:text-rose-200"
                          : hasMarked
                          ? "border-amber-400 bg-amber-100 text-amber-950 dark:border-amber-400/70 dark:bg-amber-500/25 dark:text-amber-200"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50 dark:border-sky-300/20 dark:bg-[#1b3052] dark:text-slate-200 dark:hover:border-sky-400/50 dark:hover:bg-sky-500/20"
                      }`}
                    >
                      {q.number}
                      {isFlagged && (
                        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-orange-500" />
                      )}
                      {isEdited && !isFlagged && (
                        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-blue-500" />
                      )}
                      {hasNote && (
                        <span className="absolute -bottom-0.5 -left-0.5 h-1.5 w-1.5 rounded-full bg-amber-600" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-1 border-t border-slate-100 bg-slate-50 px-3 py-2.5 text-[11px] text-slate-500 dark:border-sky-300/15 dark:bg-[#12223b] dark:text-slate-300">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded border border-emerald-500 bg-emerald-100 dark:bg-emerald-500/30" />
              <span>Chấm đúng</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded border border-rose-500 bg-rose-100 dark:bg-rose-500/30" />
              <span>Chấm sai</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded border border-amber-400 bg-amber-100 dark:bg-amber-500/30" />
              <span>Đã chọn (chưa chấm)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-orange-500" />
              <span>Gắn cờ xem lại</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-blue-500" />
              <span>Đã chỉnh sửa</span>
            </div>
          </div>
        </aside>
        )}

        {/* Right Split-Screen Study Note Panel */}
        {notePanelOpen && (
          <section className="flex h-1/2 flex-col overflow-hidden rounded-2xl border border-indigo-200/80 bg-white shadow-sm dark:border-indigo-400/25 dark:bg-[#152540] lg:h-auto lg:w-1/2">
            {/* Panel Header */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-indigo-50/60 px-3.5 py-2.5 dark:border-sky-300/15 dark:bg-[#12223b]">
              <div className="flex min-w-0 items-center gap-2">
                <BookOpen className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                <h3 className="truncate text-xs font-bold text-slate-900 dark:text-slate-100 sm:text-sm">
                  {activeNoteTopic && !notePickerOpen
                    ? activeNoteTopic.title
                    : "Tra cứu Bài soạn"}
                </h3>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {isAdmin && activeNoteTopic && !notePickerOpen && (
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 dark:border-sky-300/20 dark:bg-[#0e1b30]">
                    <button
                      type="button"
                      onClick={() => {
                        setNoteViewScope("shared");
                        setNoteEditMode(false);
                      }}
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition ${
                        effectiveNoteViewScope === "shared"
                          ? "bg-indigo-600 text-white"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                      }`}
                    >
                      Chung
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNoteViewScope("private");
                        setNoteEditMode(false);
                      }}
                      title="Xem bài soạn riêng chỉ cá nhân bạn thấy"
                      className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition ${
                        effectiveNoteViewScope === "private"
                          ? "bg-violet-600 text-white"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                      }`}
                    >
                      <Lock className="h-2.5 w-2.5" />
                      <span>Riêng</span>
                      {activePrivateStudyNote &&
                        activePrivateStudyNote.sections.length > 0 &&
                        effectiveNoteViewScope !== "private" && (
                          <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />
                        )}
                    </button>
                  </div>
                )}
                {activeNoteTopic && !notePickerOpen && (
                  <button
                    type="button"
                    onClick={() => setNoteEditMode((v) => !v)}
                    title={
                      noteEditMode
                        ? "Xong chỉnh sửa, quay lại chế độ đọc"
                        : "Chỉnh sửa nhanh bài soạn (thêm bớt chữ, highlight...)"
                    }
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                      noteEditMode
                        ? "border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-700"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-sky-300/20 dark:bg-[#192c4a] dark:text-slate-200 dark:hover:bg-[#223b63]"
                    }`}
                  >
                    <Pencil className="h-3 w-3" />
                    <span>{noteEditMode ? "Xong" : "Sửa"}</span>
                  </button>
                )}
                {activeNoteTopic && (
                  <button
                    type="button"
                    onClick={() => {
                      setNoteEditMode(false);
                      setNotePickerOpen((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-400/35 dark:bg-[#192c4a] dark:text-indigo-200 dark:hover:bg-indigo-500/20"
                  >
                    <Search className="h-3 w-3" />
                    <span>{notePickerOpen ? "Quay lại bài" : "Đổi bài"}</span>
                  </button>
                )}
                {activeNoteTopic && !notePickerOpen && activeStudyNote && activeStudyNote.sections.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const allOpen = activeStudyNote.sections.every(
                        (s) => noteExpandedSections[s.id] !== false
                      );
                      const next: Record<string, boolean> = {};
                      for (const s of activeStudyNote.sections) {
                        next[s.id] = !allOpen;
                      }
                      setNoteExpandedSections(next);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-sky-300/20 dark:bg-[#192c4a] dark:text-slate-200 dark:hover:bg-[#223b63]"
                  >
                    {activeStudyNote.sections.every(
                      (s) => noteExpandedSections[s.id] !== false
                    )
                      ? "Thu gọn"
                      : "Mở hết"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleNotePanel(false)}
                  title="Đóng tab bài soạn và hiện lại mục lục đề thi"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:border-sky-300/20 dark:bg-[#192c4a] dark:text-slate-300 dark:hover:bg-[#223b63]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Panel Search Bar */}
            <div className="border-b border-slate-100 bg-slate-50/70 px-3.5 py-2 dark:border-sky-300/10 dark:bg-[#101e34]/70">
              {notePickerOpen || !activeNoteTopic ? (
                <div className="relative flex items-center rounded-lg border border-slate-200 bg-white focus-within:border-indigo-400 dark:border-sky-300/20 dark:bg-[#152540]">
                  <Search className="pointer-events-none ml-2.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <input
                    type="text"
                    value={noteSearchQuery}
                    onChange={(e) => setNoteSearchQuery(e.target.value)}
                    placeholder="Tìm tên bài soạn, chương hoặc môn học..."
                    className="w-full bg-transparent py-1.5 pl-2 pr-7 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
                  />
                  {noteSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setNoteSearchQuery("")}
                      className="absolute right-2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="relative flex items-center rounded-lg border border-slate-200 bg-white focus-within:border-indigo-400 dark:border-sky-300/20 dark:bg-[#152540]">
                  <Search className="pointer-events-none ml-2.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <input
                    type="text"
                    value={noteContentSearch}
                    onChange={(e) => setNoteContentSearch(e.target.value)}
                    placeholder="Tìm từ khóa nhanh trong bài soạn này..."
                    className="w-full bg-transparent py-1.5 pl-2 pr-7 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
                  />
                  {noteContentSearch && (
                    <button
                      type="button"
                      onClick={() => setNoteContentSearch("")}
                      className="absolute right-2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Panel Body */}
            <div
              className="flex-1 overflow-y-auto p-3.5"
              onCopy={(e) => {
                if (!isAdmin) {
                  e.preventDefault();
                  showToast("Chỉ Admin mới có quyền sao chép nội dung bài soạn");
                }
              }}
              onCut={(e) => {
                if (!isAdmin) {
                  e.preventDefault();
                }
              }}
              onContextMenu={(e) => {
                if (!isAdmin) {
                  e.preventDefault();
                }
              }}
            >
              {notePickerOpen || !activeNoteTopic ? (
                searchableNoteTopics.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    Không tìm thấy bài soạn nào khớp với &ldquo;{noteSearchQuery}&rdquo;.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Chọn bài để mở song song ({searchableNoteTopics.length} bài)</span>
                    </div>
                    {searchableNoteTopics.map((item) => {
                      const isSelected = selectedNoteTopicId === item.topic.id;
                      return (
                        <button
                          key={item.topic.id}
                          type="button"
                          onClick={() => handleSelectNoteTopic(item.topic.id)}
                          className={`flex w-full items-start justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                            isSelected
                              ? "border-indigo-400 bg-indigo-50/90 dark:border-indigo-400/60 dark:bg-indigo-500/20"
                              : "border-slate-200 bg-slate-50/50 hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-sky-300/15 dark:bg-[#101e34]/75 dark:hover:border-indigo-400/40 dark:hover:bg-[#192c4a]"
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                              {item.topic.title}
                            </div>
                            {(item.subjectName || item.sectionName) && (
                              <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                                {item.subjectName}
                                {item.subjectName && item.sectionName ? " · " : ""}
                                {item.sectionName}
                              </div>
                            )}
                          </div>
                          <span
                            className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                              item.hasContent
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                                : "bg-slate-200/80 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                            }`}
                          >
                            {item.hasContent
                              ? `Có bài (${item.sectionCount} mục)`
                              : "Chưa soạn"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )
              ) : !activeStudyNote || activeStudyNote.sections.length === 0 ? (
                noteEditMode ? (
                  <div className="rounded-xl border border-slate-200/90 bg-slate-50/40 px-3.5 py-3 dark:border-sky-300/15 dark:bg-[#101e34]/80">
                    <InlineSplitNoteEditor
                      key={`new:${activeNoteTopic.id}:${effectiveNoteViewScope}`}
                      initialHtml=""
                      placeholder={`Bắt đầu soạn bài "${activeNoteTopic.title}"...`}
                      onSave={(html) =>
                        handleSaveInlineNoteSection(
                          `sec_${Date.now()}`,
                          activeNoteTopic.title,
                          html
                        )
                      }
                    />
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Bài &ldquo;{activeNoteTopic.title}&rdquo; chưa có nội dung bài soạn
                      {effectiveNoteViewScope === "private" ? " riêng" : ""}.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setNoteEditMode(true)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Soạn ngay
                      </button>
                      <button
                        type="button"
                        onClick={() => setNotePickerOpen(true)}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        <Search className="h-3.5 w-3.5" />
                        Chọn bài khác
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="space-y-3">
                  {activeStudyNote.sections
                    .filter((sec) => {
                      if (noteEditMode) return true;
                      const q = normalizeVN(noteContentSearch.trim());
                      if (!q) return true;
                      const plain = sec.contentHtml.replace(/<[^>]+>/g, " ");
                      return (
                        normalizeVN(sec.title).includes(q) ||
                        normalizeVN(plain).includes(q)
                      );
                    })
                    .map((sec) => {
                      const isExpanded = noteExpandedSections[sec.id] !== false;
                      const hasBody =
                        Boolean(sec.contentHtml) &&
                        (sec.contentHtml.replace(/<[^>]+>/g, "").trim().length > 0 ||
                          /<(img|table|details)\b|data-math-|data-html-diagram/i.test(
                            sec.contentHtml
                          ));

                      return (
                        <div
                          key={sec.id}
                          className="overflow-hidden rounded-xl border border-slate-200/90 bg-slate-50/40 dark:border-sky-300/15 dark:bg-[#101e34]/80"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setNoteExpandedSections((prev) => ({
                                ...prev,
                                [sec.id]: !isExpanded,
                              }))
                            }
                            className="flex w-full items-center justify-between gap-2 bg-slate-100/70 px-3 py-2 text-left transition hover:bg-slate-100 dark:bg-[#162844] dark:hover:bg-[#1c3254]"
                          >
                            <span className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              )}
                              <span className="truncate">{sec.title}</span>
                            </span>
                            {!hasBody && (
                              <span className="shrink-0 text-[10px] italic text-slate-400">
                                Trống
                              </span>
                            )}
                          </button>
                          {isExpanded && (
                            <div className="px-3.5 py-3">
                              {noteEditMode ? (
                                <InlineSplitNoteEditor
                                  key={`edit:${activeNoteTopic.id}:${effectiveNoteViewScope}:${sec.id}`}
                                  initialHtml={sec.contentHtml || ""}
                                  onSave={(html) =>
                                    handleSaveInlineNoteSection(sec.id, sec.title, html)
                                  }
                                />
                              ) : hasBody ? (
                                <RichNoteRenderer
                                  html={sec.contentHtml}
                                  sectionId={sec.id}
                                  highlightQuery={noteContentSearch}
                                  className={`${RICH_NOTE_PROSE_CLASS} split-note-pane`}
                                />
                              ) : (
                                <p className="text-xs italic text-slate-400">
                                  Mục này chưa có nội dung.
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Modal: Append-Import Additional Questions (.md) into Current Exam */}
      {appendImportOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-xs sm:p-5"
          onClick={() => setAppendImportOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-sky-300/20 dark:bg-[#13233d]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-sky-300/15">
              <div className="min-w-0">
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
                  <FileUp className="h-5 w-5 shrink-0 text-teal-600 dark:text-teal-400" />
                  <span className="truncate">Import thêm câu hỏi vào đề đang làm</span>
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-300">
                  Đề hiện tại có <strong>{quiz.questions.length} câu</strong> · Câu mới sẽ nối tiếp từ{" "}
                  <strong>Câu {quiz.questions.length + 1}</strong>, giữ nguyên toàn bộ đáp án &amp; ghi chú đã làm.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAppendImportOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1e3459]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-3.5 overflow-y-auto p-5">
              {/* File picker + Templates + Unified AI Skill */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/60 px-3.5 py-2.5 text-xs dark:border-teal-500/30 dark:bg-teal-950/35">
                <input
                  ref={appendFileRef}
                  type="file"
                  accept=".md,.txt"
                  onChange={handleAppendFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => appendFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 font-semibold text-white hover:bg-teal-800"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  Chọn file .md từ máy
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      "mau-de-thi-nu-troi.md",
                      SAMPLE_GOOGLE_DOC_TEMPLATE
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 dark:border-sky-300/25 dark:bg-[#192c4a] dark:text-sky-200 dark:hover:bg-[#223b63]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Mẫu (.md)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      "mau-de-nhieu-bai-nu-troi.md",
                      SAMPLE_MULTI_LESSON_TEMPLATE
                    )
                  }
                  title="Tải mẫu đề cả môn sắp xếp theo bài học (## Bài ...)"
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/40 dark:bg-[#192c4a] dark:text-emerald-300 dark:hover:bg-[#223b63]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Mẫu theo bài (.md)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(AI_SKILL_THEM_DE_FILENAME, AI_SKILL_THEM_DE_MD)
                  }
                  title="Tải file Skill them de HLH (them-de-hlh) để soạn câu mới tự gộp vào đúng bài có sẵn hoặc thêm bài mới"
                  className="inline-flex items-center gap-1 rounded-lg border border-purple-300 bg-purple-50 px-2.5 py-1.5 font-semibold text-purple-700 hover:bg-purple-100 dark:border-purple-500/40 dark:bg-purple-500/15 dark:text-purple-200 dark:hover:bg-purple-500/25"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Tải Skill them de HLH
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(AI_SKILL_THEM_DE_MD);
                    if (ok) {
                      setCopiedAppendSkill(true);
                      setTimeout(() => setCopiedAppendSkill(false), 2000);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-indigo-500/20 dark:text-indigo-200 dark:hover:bg-indigo-500/30"
                >
                  {copiedAppendSkill ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedAppendSkill ? "Đã copy them de HLH" : "Copy them de HLH"}
                </button>
              </div>

              {/* Optional Lesson Label (for subject-by-lesson exams or grouping appended batch) */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Nhãn bài học cho đợt câu hỏi này (tuỳ chọn)
                </label>
                <input
                  type="text"
                  list="runner-append-lesson-list"
                  value={appendLessonLabel}
                  onChange={(e) => setAppendLessonLabel(e.target.value)}
                  placeholder="VD: Bài 3: Viêm ruột thừa cấp (để trống nếu không chia bài hoặc file đã có ## Bài ...)"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-sky-300/20 dark:bg-[#101e34] dark:text-slate-100"
                />
                {lessonGroups.length > 0 && (
                  <datalist id="runner-append-lesson-list">
                    {lessonGroups.map((g) => (
                      <option key={g.label} value={g.label} />
                    ))}
                  </datalist>
                )}
              </div>

              {/* Paste Markdown textarea */}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Hoặc dán trực tiếp nội dung chuẩn .md vào ô bên dưới:
                </label>
                <textarea
                  rows={9}
                  value={appendRawText}
                  onChange={(e) => {
                    setAppendRawText(e.target.value);
                    setAppendError(null);
                  }}
                  placeholder={`## Bài 3: Tên bài học (tuỳ chọn cho đề sắp xếp theo bài)\n\n### Câu 1. Nội dung câu hỏi...\n- A. Phương án A\n- B. Phương án B\n- C. Phương án C\n- D. Phương án D\n- Đáp án: B\n- Giải thích: ...\n- Nguồn đề: ...\n- Nguồn tài liệu: ...`}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 font-mono text-xs leading-relaxed text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-sky-300/20 dark:bg-[#101e34] dark:text-slate-100"
                />
              </div>

              {/* Live Parsed Summary */}
              {appendParsed && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs dark:border-sky-300/20 dark:bg-[#101e34]/80">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" />
                      Nhận diện {appendParsed.questions.length} câu sẽ thêm (Câu{" "}
                      {quiz.questions.length + 1}–
                      {quiz.questions.length + appendParsed.questions.length})
                    </span>
                    <span className="text-slate-500 dark:text-slate-300">
                      Có đáp án:{" "}
                      <strong>
                        {
                          appendParsed.questions.filter((q) => !!q.correctAnswer)
                            .length
                        }
                      </strong>{" "}
                      · Có giải thích:{" "}
                      <strong>
                        {
                          appendParsed.questions.filter(
                            (q) => !!q.explanation.trim()
                          ).length
                        }
                      </strong>
                      {appendParsedLessonCount > 0 && (
                        <>
                          {" "}
                          · Chia bài:{" "}
                          <strong className="text-indigo-700 dark:text-indigo-300">
                            {appendParsedLessonCount} bài
                          </strong>
                        </>
                      )}
                      {appendParsed.metadata.sourceExams.length > 0 && (
                        <>
                          {" "}
                          · Gộp nguồn đề:{" "}
                          <strong className="text-sky-700 dark:text-sky-300">
                            +{appendParsed.metadata.sourceExams.length}
                          </strong>
                        </>
                      )}
                    </span>
                  </div>
                  {appendParsed.warnings.length > 0 && (
                    <div className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        {appendParsed.warnings.slice(0, 2).join(" • ")}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {appendError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300">
                  {appendError}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3.5 dark:border-sky-300/15">
              <span className="text-xs text-slate-500 dark:text-slate-300">
                {appendParsed && appendParsed.questions.length > 0
                  ? `Sau khi thêm: ${
                      quiz.questions.length + appendParsed.questions.length
                    } câu`
                  : "Chọn file .md hoặc dán nội dung câu hỏi"}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAppendImportOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-sky-300/20 dark:text-slate-300 dark:hover:bg-[#1e3459]"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={!appendParsed || appendParsed.questions.length === 0}
                  onClick={handleConfirmAppendImport}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  Thêm {appendParsed?.questions.length || 0} câu vào đề
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Send Question to Sổ Hỏi Thầy/Cô */}
      {askClinicModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          onClick={() => setAskClinicModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <MessageCircleQuestion className="h-4 w-4 text-amber-500" />
                Thêm câu hỏi vào Sổ Hỏi Thầy/Cô
              </h3>
              <button
                type="button"
                onClick={() => setAskClinicModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitAskClinic} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                    Hỏi ai / Ở đâu
                  </label>
                  <input
                    type="text"
                    value={askClinicModal.targetLecturer}
                    onChange={(e) =>
                      setAskClinicModal({
                        ...askClinicModal,
                        targetLecturer: e.target.value,
                      })
                    }
                    placeholder="VD: Thầy Khoa · BV 115"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                    Phân công người hỏi
                  </label>
                  <select
                    value={askClinicModal.assignedTo}
                    onChange={(e) =>
                      setAskClinicModal({
                        ...askClinicModal,
                        assignedTo: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="">-- Chưa phân công --</option>
                    {(trackMembers.length > 0 ? trackMembers : state.members).map(
                      (m) => (
                        <option key={m.id} value={m.id}>
                          {m.shortName} ({m.fullName})
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                    Môn học
                  </label>
                  <select
                    value={askClinicModal.subjectId}
                    onChange={(e) =>
                      setAskClinicModal({
                        ...askClinicModal,
                        subjectId: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {state.subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                  Nội dung câu hỏi (đã chép nguyên câu &amp; 4 phương án)
                </label>
                <textarea
                  required
                  rows={7}
                  value={askClinicModal.questionText}
                  onChange={(e) =>
                    setAskClinicModal({
                      ...askClinicModal,
                      questionText: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAskClinicModal(null)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 font-semibold text-white hover:bg-amber-600"
                >
                  <MessageCircleQuestion className="h-3.5 w-3.5" />
                  Lưu vào Sổ Hỏi Thầy/Cô
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fullscreen Image Lightbox */}
      {zoomedImageUrl && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
          onClick={() => setZoomedImageUrl(null)}
        >
          <button
            type="button"
            onClick={() => setZoomedImageUrl(null)}
            title="Đóng xem ảnh"
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoomedImageUrl}
            alt="Ảnh phóng to"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[92vw] rounded-xl bg-white object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}

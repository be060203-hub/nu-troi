"use client";

import { usePathname } from "next/navigation";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type {
  AppState,
  ClinicQuestion,
  ExamPaper,
  GroupSession,
  MemberProfile,
  MemberRole,
  MemberSyncPrefs,
  NoteSection,
  NoteSectionRevision,
  PrivateStudyNoteRecord,
  ProgressStatus,
  ReferenceTier,
  Resource,
  ResourceTrack,
  ResourceType,
  Section,
  StudyNote,
  StudyPhase,
  StudyTrack,
  Subject,
  SyncStatus,
  TimelineEvent,
  Topic,
  TopicPriority,
  UserTopicProgress,
  WeeklySprint,
  AccountSyncPayload,
  MemberPresenceSummary,
  WorkspaceSettings,
} from "@/types";
import {
  ACCOUNT_DATA_CHANGED_EVENT,
  ACCOUNT_DATA_HYDRATED_EVENT,
  QUIZ_ATTEMPTS_HYDRATED_EVENT,
  areQuizAttemptsEquivalent,
  deleteQuizBankItem,
  isQuizAttemptMeaningful,
  loadAllMemberHighlightColors,
  loadAllQuizAttempts,
  loadMemberHighlightColor,
  loadQuizAttempt,
  loadQuizBank,
  mergeQuizAttemptMaps,
  normalizeCloudQuizAttempt,
  normalizeCloudQuizAttemptMap,
  packAttemptTextHighlightsForCloud,
  saveAllMemberHighlightColors,
  saveAllQuizAttempts,
  saveQuizAttempt,
  saveQuizBankItem,
  unpackAttemptFromCloudRow,
  type QuizAttempt,
  type QuizBankItem,
  type QuizQuestion,
  type QuizSourceExam,
} from "@/types/quiz";
import { loadAllCustomOrders, saveAllCustomOrders } from "@/lib/sortOrder";
import {
  applySyncedGoogleDriveConfig,
  hasStoredGoogleDriveConfig,
  loadGoogleDriveConfig,
} from "@/lib/googleDriveUpload";
import { createSeedState } from "@/data/seed";
import {
  addDaysISO,
  calculateNextReview,
  DEFAULT_MEDICAL_NOTE_SECTIONS,
  getTodayISO,
  isPersonalTimelineEvent,
  isProgressCompleted,
  normalizeSyllabusPrefs,
  normalizeSyncPrefs,
  parseExamImport,
  parseSyllabusImport,
  stripLeadingTopicNumber,
  SUBJECT_PRESETS,
} from "@/lib/utils";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import {
  deleteCachedStudyNote,
  getAllCachedStudyNotes,
  putCachedStudyNote,
  putCachedStudyNotes,
} from "@/lib/studyNoteCache";
import {
  createInvitedMemberAccount,
  deleteClinicQuestionRow,
  deleteExamPaperRow,
  deleteExamQuizRow,
  deletePhaseRow,
  deleteProfileRow,
  deleteResourceRow,
  deleteSectionRow,
  deleteSessionRow,
  deleteSprintRow,
  deleteTimelineEventRow,
  deleteTopicResourceRow,
  deleteTopicRow,
  fetchAllMemberQuizAttemptsFromCloud,
  fetchExamQuizMetaFromCloud,
  fetchExamQuizzesByIds,
  fetchProfileAccountSyncDomain,
  fetchProfileAccountSyncMeta,
  fetchProfileQuizAttemptsOnly,
  fetchProfileSyncPrefs,
  fetchSingleExamQuizById,
  fetchSingleStudyNoteById,
  fetchSingleTableFromSupabase,
  fetchStudyNotesDelta,
  fetchWorkspaceFromSupabase,
  insertClinicQuestionRow,
  insertExamPaperRows,
  insertResourceRow,
  insertSectionRow,
  insertSprintRow,
  insertTopicRow,
  insertTopicRows,
  isRecentLocalQuizAttemptWrite,
  mapStudyNoteRow,
  seedWorkspaceToSupabase,
  subscribeMemberQuizAttemptsRealtime,
  subscribeOnlinePresence,
  subscribeWorkspaceRealtime,
  updateClinicQuestionRow,
  updateProfileRow,
  updateProfileSyncPrefs,
  updateSectionRow,
  updateSprintRow,
  updateTopicRow,
  updateTopicSprintRow,
  updateResourceRow,
  upsertExamPaperRow,
  upsertExamQuizRow,
  upsertQuizAttemptRow,
  upsertPhaseRow,
  upsertProgressRow,
  upsertSessionRow,
  upsertSettingsRow,
  upsertStudyNoteRow,
  upsertTimelineEventRow,
  upsertTopicResourceRow,
  type CloudExamQuizRow,
  type RealtimeTableChange,
} from "@/lib/supabaseSync";

const STORAGE_KEY = "nu-troi-store-v5";
const LEGACY_STORAGE_KEY = "nu-troi-store-v4";
const ACTIVE_MEMBER_KEY = "nu-troi-active-member";
const ACTIVE_TRACK_KEY = "nu-troi-active-track";
const THEME_KEY = "nu-troi-theme";
const MOBILE_MODE_KEY = "nu-troi-mobile-mode";
const ACCOUNT_SYNC_META_KEY = "nu-troi-account-sync-meta-v1";
const ROADMAP_STORAGE_KEY = "nu_troi_bsnt_roadmap_v3";
const PRIVATE_STUDY_NOTES_STORAGE_KEY = "nu-troi-admin-private-notes-v1";

function readLocalPrivateStudyNotes(
  memberId: string
): Record<string, PrivateStudyNoteRecord> {
  if (typeof window === "undefined" || !memberId) return {};
  try {
    const raw = window.localStorage.getItem(PRIVATE_STUDY_NOTES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const byMember = parsed?.[memberId];
    return byMember && typeof byMember === "object"
      ? (byMember as Record<string, PrivateStudyNoteRecord>)
      : {};
  } catch {
    return {};
  }
}

function writeLocalPrivateStudyNotes(
  memberId: string,
  records: Record<string, PrivateStudyNoteRecord>
): void {
  if (typeof window === "undefined" || !memberId) return;
  try {
    const raw = window.localStorage.getItem(PRIVATE_STUDY_NOTES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const next = {
      ...(parsed && typeof parsed === "object" ? parsed : {}),
      [memberId]: records,
    };
    window.localStorage.setItem(
      PRIVATE_STUDY_NOTES_STORAGE_KEY,
      JSON.stringify(next)
    );
  } catch {
    // ignore storage quota errors
  }
}

function mergePrivateStudyNoteMaps(
  localMap: Record<string, PrivateStudyNoteRecord>,
  cloudMap: Record<string, PrivateStudyNoteRecord>
): {
  merged: Record<string, PrivateStudyNoteRecord>;
  localChanged: boolean;
  cloudNeedsUpdate: boolean;
} {
  const merged: Record<string, PrivateStudyNoteRecord> = { ...localMap };
  let localChanged = false;
  let cloudNeedsUpdate = false;
  const keys = new Set([...Object.keys(localMap), ...Object.keys(cloudMap)]);
  for (const key of keys) {
    const local = localMap[key];
    const cloud = cloudMap[key];
    const localTs = Date.parse(local?.updatedAt || "") || 0;
    const cloudTs = Date.parse(cloud?.updatedAt || "") || 0;
    if (!local && cloud) {
      merged[key] = cloud;
      localChanged = true;
    } else if (local && !cloud) {
      cloudNeedsUpdate = true;
    } else if (local && cloud) {
      if (cloudTs > localTs) {
        merged[key] = cloud;
        localChanged = true;
      } else if (localTs > cloudTs) {
        cloudNeedsUpdate = true;
      }
    }
  }
  return { merged, localChanged, cloudNeedsUpdate };
}
const DEVICE_ID_KEY = "nu-troi-device-id-v1";

function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "server";
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.trim()) return existing.trim();
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function detectCurrentDeviceInfo(): {
  deviceType: "desktop" | "mobile" | "tablet";
  deviceLabel: string;
} {
  if (typeof navigator === "undefined") {
    return { deviceType: "desktop", deviceLabel: "Máy tính" };
  }
  const ua = navigator.userAgent || "";
  const isIPad =
    /iPad/i.test(ua) ||
    (/Macintosh/i.test(ua) && typeof navigator.maxTouchPoints === "number" && navigator.maxTouchPoints > 1);
  const isTablet = isIPad || (/Android/i.test(ua) && !/Mobile/i.test(ua));
  const isMobile = !isTablet && /iPhone|iPod|Android.*Mobile|Mobile|Windows Phone/i.test(ua);

  const deviceType: "desktop" | "mobile" | "tablet" = isTablet
    ? "tablet"
    : isMobile
    ? "mobile"
    : "desktop";

  let os = "Máy tính";
  if (/iPhone/i.test(ua)) os = "iPhone";
  else if (isIPad) os = "iPad";
  else if (/Android/i.test(ua)) os = isTablet ? "Android Tablet" : "Android";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Macintosh|Mac OS/i.test(ua)) os = "Mac";
  else if (/Linux/i.test(ua)) os = "Linux";

  let browser = "";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(ua)) browser = "Opera";
  else if (/CriOS|Chrome\//i.test(ua)) browser = "Chrome";
  else if (/FxiOS|Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua)) browser = "Safari";

  return {
    deviceType,
    deviceLabel: browser ? `${os} · ${browser}` : os,
  };
}

const REMOVED_NGOAI_Y6_SECTION_IDS = new Set(["sec_n_ln_tg", "sec_n_dc"]);
const REMOVED_NGOAI_Y6_TOPIC_IDS = new Set([
  "top_ngoai_utgan",
  "top_ngoai_vtuy",
  "top_ngoai_uttuy",
  "top_ngoai_thungddtt",
  "top_ngoai_tacruot",
  "top_ngoai_uttq",
  "top_ngoai_utdd",
  "top_ngoai_apxero",
  "top_ngoai_tri",
  "top_ngoai_tvbd",
  "top_ngoai_vtmm",
  "top_ngoai_socct",
  "top_ngoai_buougiap",
  "top_ngoai_uphoi",
  "top_ngoai_ntnk",
  "top_ngoai_lienwt",
  "top_ngoai_chuanbimo",
]);

const LEGACY_SEED_SESSION_IDS = new Set([
  "ses_1",
  "ses_2",
  "ses_3",
  "ses_noi_1",
]);

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Email hoặc mật khẩu không đúng.";
  }
  if (lower.includes("email not confirmed")) {
    return "Email chưa được xác nhận trong Supabase Auth.";
  }
  if (lower.includes("at least 6 characters")) {
    return "Mật khẩu phải có ít nhất 6 ký tự.";
  }
  if (lower.includes("too many requests")) {
    return "Thử quá nhiều lần. Vui lòng đợi một lát rồi thử lại.";
  }
  return message;
}

export interface StoreContextValue {
  state: AppState;
  isHydrated: boolean;
  isSupabaseReady: boolean;
  localPreviewMode: boolean;
  enterLocalPreview: () => void;
  exitLocalPreview: () => void;
  authUser: User | null;
  authLoading: boolean;
  profileMissing: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  isCloudEmpty: boolean;
  activeMemberId: string;
  activeMember: MemberProfile;
  setActiveMemberId: (id: string) => void;
  activeTrack: StudyTrack;
  setActiveTrack: (track: StudyTrack) => void;
  isSuperAdmin: boolean;
  isTrackAdmin: boolean;
  canManageTrackMembers: boolean;
  trackMembers: MemberProfile[];
  mySubjects: Subject[];
  mySections: Section[];
  myTopics: Topic[];
  visibleExamPapers: ExamPaper[];
  visibleTimelineEvents: TimelineEvent[];
  visiblePhases: StudyPhase[];
  visibleSprints: WeeklySprint[];
  visibleSessions: GroupSession[];
  visibleResources: Resource[];
  visibleClinicQuestions: ClinicQuestion[];
  trackStudyNotes: StudyNote[];
  quizBank: Record<string, QuizBankItem>;
  quizSyncing: boolean;
  quizSyncError: string | null;
  quizAttemptsVersion: number;
  accountDataVersion: number;
  onlinePresence: Record<string, MemberPresenceSummary>;
  syncQuizBankFromCloud: () => Promise<void>;
  syncPersonalQuizAttemptsFromCloud: (options?: {
    includeProfileFallback?: boolean;
    force?: boolean;
  }) => Promise<void>;
  saveQuizToBank: (item: QuizBankItem, delayMs?: number) => void;
  removeQuizFromBank: (examPaperId: string) => void;
  updateMySyllabusSubjects: (subjectIds: string[]) => void;
  resetMySyllabusCustomizations: () => void;
  updateMemberSyncPrefs: (memberId: string, prefs: MemberSyncPrefs) => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  mobileMode: boolean;
  toggleMobileMode: () => void;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  undoToast: string | null;
  undoLastAction: () => void;
  redoLastAction: () => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  previewResource: Resource | null;
  setPreviewResource: (res: Resource | null) => void;

  // Auth & Cloud Sync
  signIn: (
    email: string,
    password: string
  ) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  changePassword: (
    newPassword: string
  ) => Promise<{ error: string | null }>;
  syncSeedToCloud: () => Promise<{ error: string | null }>;
  refreshCloudState: () => Promise<void>;
  addLocalMember: () => void;

  // Progress & Spaced Repetition
  getProgress: (userId: string, topicId: string) => UserTopicProgress;
  updateTopicStatus: (
    topicId: string,
    status: ProgressStatus,
    userId?: string
  ) => void;
  markTopicReviewed: (
    topicId: string,
    manualDays?: number,
    userId?: string
  ) => void;
  updatePersonalNote: (topicId: string, note: string, userId?: string) => void;

  // Topics & Sections
  addTopic: (input: {
    sectionId: string;
    title: string;
    priority: TopicPriority;
    lecturerTag?: string;
    sprintId?: string | null;
    studyTip?: string;
  }) => Topic;
  updateTopic: (
    topicId: string,
    patch: Partial<
      Pick<
        Topic,
        "title" | "sectionId" | "priority" | "lecturerTag" | "studyTip" | "sprintId"
      >
    >
  ) => void;
  importTopicsToSection: (sectionId: string, rawText: string) => number;
  assignTopicToSprint: (topicId: string, sprintId: string | null) => void;
  deleteTopic: (topicId: string) => void;
  addSection: (subjectId: string, name: string) => Section;
  updateSection: (sectionId: string, name: string) => void;
  deleteSection: (sectionId: string) => void;

  // Resources
  addResource: (input: {
    title: string;
    resourceType: ResourceType;
    driveUrl: string;
    subjectId: string | null;
    examYear?: number | null;
    sourceLabel: string;
    track?: ResourceTrack;
    referenceTier?: ReferenceTier;
    topicLinks?: Array<{ topicId: string; pageHint: string }>;
  }) => Resource;
  linkResourceToTopic: (
    topicId: string,
    resourceId: string,
    pageHint: string
  ) => void;
  unlinkResourceFromTopic: (topicId: string, resourceId: string) => void;
  updateResource: (resource: Resource) => void;
  deleteResource: (resourceId: string) => void;

  // Phases, Sprints & Sessions
  addPhase: (input: Omit<StudyPhase, "id" | "sortOrder">) => StudyPhase;
  updatePhase: (phase: StudyPhase) => void;
  deletePhase: (phaseId: string) => void;
  addSprint: (input: Omit<WeeklySprint, "id">) => WeeklySprint;
  updateSprint: (sprint: WeeklySprint) => void;
  deleteSprint: (sprintId: string) => void;
  upsertSession: (session: Omit<GroupSession, "id"> & { id?: string }) => void;
  deleteSession: (sessionId: string) => void;

  // Exam Papers & Timeline Events
  addExamPaper: (
    input: Omit<ExamPaper, "id" | "createdBy" | "createdAt">
  ) => ExamPaper;
  importExamPapers: (rawText: string) => number;
  updateExamPaper: (paper: ExamPaper) => void;
  deleteExamPaper: (id: string) => void;
  getExamDeadline: (paperId: string) => string | null;
  setExamDeadline: (paperId: string, deadlineISO: string | null) => void;
  addTimelineEvent: (input: Omit<TimelineEvent, "id">) => TimelineEvent;
  updateTimelineEvent: (event: TimelineEvent) => void;
  deleteTimelineEvent: (id: string) => void;

  // Clinic Q&A
  addClinicQuestion: (input: {
    topicId: string | null;
    subjectId: string | null;
    question: string;
    targetLecturer: string;
    assignedTo?: string | null;
  }) => void;
  updateClinicQuestion: (
    id: string,
    patch: {
      topicId?: string | null;
      subjectId?: string | null;
      question?: string;
      targetLecturer?: string;
      assignedTo?: string | null;
      answer?: string;
    }
  ) => void;
  updateClinicQuestionAssignee: (id: string, assignedTo: string | null) => void;
  resolveClinicQuestion: (id: string, answer: string) => void;
  reopenClinicQuestion: (id: string) => void;
  deleteClinicQuestion: (id: string) => void;

  // Study Notes (Notion-style per track)
  getStudyNote: (topicId: string, track?: StudyTrack) => StudyNote | undefined;
  upsertStudyNote: (note: StudyNote) => void;
  createInitialStudyNote: (topicId: string, track?: StudyTrack) => StudyNote;
  updateStudyNoteSection: (
    topicId: string,
    sectionId: string,
    contentHtml: string,
    summary?: string,
    title?: string,
    options?: {
      skipRevision?: boolean;
      previousHtmlOverride?: string;
      revisionId?: string;
      removeRevisionId?: string;
    }
  ) => void;
  addStudyNoteSection: (topicId: string, title: string) => void;
  deleteStudyNoteSection: (topicId: string, sectionId: string) => void;
  reorderStudyNoteSection: (
    topicId: string,
    sectionId: string,
    direction: "up" | "down"
  ) => void;
  replaceStudyNoteSections: (topicId: string, sections: NoteSection[]) => void;
  // Admin-only personal private study notes (visible ONLY to that individual admin)
  getPrivateStudyNote: (topicId: string, track?: StudyTrack) => StudyNote | undefined;
  updatePrivateStudyNoteSection: (
    topicId: string,
    sectionId: string,
    contentHtml: string,
    summary?: string,
    title?: string,
    options?: {
      skipRevision?: boolean;
      previousHtmlOverride?: string;
      revisionId?: string;
      removeRevisionId?: string;
    }
  ) => void;
  replacePrivateStudyNoteSections: (topicId: string, sections: NoteSection[]) => void;
  setStudyNoteAssignee: (topicId: string, assigneeId: string | null) => void;
  setExamTopicAssignee: (topicId: string, assigneeId: string | null) => void;
  setDefaultTopicAssignees: (topicId: string, assigneeId: string | null) => void;
  setStudyNoteDeadline: (topicId: string, deadlineISO: string | null) => void;
  getStudyNoteDeadline: (topicId: string) => string | null;

  // Settings & Members
  updateMemberProfile: (member: MemberProfile) => void;
  removeMember: (memberId: string) => Promise<{ error: string | null }>;
  createMemberAccount: (input: {
    email: string;
    password: string;
    fullName: string;
    shortName: string;
    role: MemberRole;
    track: StudyTrack;
    avatarColor: string;
  }) => Promise<{ error: string | null }>;
  updateSettings: (settings: WorkspaceSettings) => void;
  exportJsonBackup: () => string;
  importJsonBackup: (jsonStr: string) => boolean;
  resetDemoData: () => void;
}

function parseCloudExamQuizRow(
  row: CloudExamQuizRow,
  existingItem?: QuizBankItem
): QuizBankItem {
  let extractedSourceExams: QuizSourceExam[] | undefined =
    existingItem?.sourceExams;
  const cleanedQuestions: QuizQuestion[] = Array.isArray(row.questions)
    ? (
        row.questions as Array<
          QuizQuestion & {
            _metaSourceExams?: QuizSourceExam[];
            _metaGroupAttempt?: unknown;
          }
        >
      ).map((q, idx) => {
        if (idx === 0 && Array.isArray(q._metaSourceExams)) {
          extractedSourceExams = q._metaSourceExams;
        }
        if ("_metaSourceExams" in q || "_metaGroupAttempt" in q) {
          const copy = { ...q };
          delete copy._metaSourceExams;
          delete copy._metaGroupAttempt;
          return copy;
        }
        return q;
      })
    : [];

  return {
    examPaperId: row.exam_paper_id,
    title: row.title,
    subjectId: row.subject_id,
    ...(extractedSourceExams && extractedSourceExams.length > 0
      ? { sourceExams: extractedSourceExams }
      : {}),
    importedAt: row.updated_at || new Date().toISOString(),
    questions: cleanedQuestions,
  };
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(() => createSeedState());
  const stateRef = useRef<AppState>(state);
  stateRef.current = state;

  const [isHydrated, setIsHydrated] = useState(false);
  const [activeMemberIdState, setActiveMemberIdState] = useState("m1");
  const [darkMode, setDarkMode] = useState(true);
  const [mobileMode, setMobileMode] = useState(false);
  const ngoaiY6SeedCleanedRef = useRef(false);
  const legacySeedSessionsCleanedRef = useRef(false);
  const topicNumbersCleanedRef = useRef(false);
  const y5SeedSyncedRef = useRef(false);
  const undoStackRef = useRef<AppState[]>([]);
  const redoStackRef = useRef<AppState[]>([]);
  const [undoDepth, setUndoDepth] = useState(0);
  const [redoDepth, setRedoDepth] = useState(0);
  const [undoToast, setUndoToast] = useState<string | null>(null);
  const undoToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flashUndoToast = useCallback((msg: string) => {
    setUndoToast(msg);
    if (undoToastTimerRef.current) clearTimeout(undoToastTimerRef.current);
    undoToastTimerRef.current = setTimeout(() => setUndoToast(null), 2600);
  }, []);

  const setUserState = useCallback(
    (updater: AppState | ((prev: AppState) => AppState)) => {
      setState((prev) => {
        const next =
          typeof updater === "function"
            ? (updater as (p: AppState) => AppState)(prev)
            : updater;
        if (next !== prev) {
          undoStackRef.current = [...undoStackRef.current.slice(-34), prev];
          redoStackRef.current = [];
          setUndoDepth(undoStackRef.current.length);
          setRedoDepth(0);
        }
        return next;
      });
    },
    []
  );
  const [commandOpen, setCommandOpen] = useState(false);
  const [previewResource, setPreviewResource] = useState<Resource | null>(null);

  const isSupabaseReady = isSupabaseConfigured();
  const [localPreviewMode, setLocalPreviewMode] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseReady);
  const [profileMissing, setProfileMissing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isCloudEmpty, setIsCloudEmpty] = useState(false);
  const [quizAttemptsVersion, setQuizAttemptsVersion] = useState(0);
  const [accountDataVersion, setAccountDataVersion] = useState(0);
  const [privateStudyNotesByKey, setPrivateStudyNotesByKey] = useState<
    Record<string, PrivateStudyNoteRecord>
  >({});
  const privateStudyNotesRef = useRef<Record<string, PrivateStudyNoteRecord>>({});
  privateStudyNotesRef.current = privateStudyNotesByKey;
  const privateNotesPushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadedStudyNoteTracksRef = useRef<Set<StudyTrack>>(new Set());
  const trackOverrideRef = useRef<StudyTrack | null>(null);
  const visibleExamPapersRef = useRef<ExamPaper[]>([]);
  const rawQuizBankRef = useRef<Record<string, QuizBankItem>>({});
  const cachedFullSyncPrefsRef = useRef<MemberSyncPrefs | null>(null);
  const localTableWriteAtRef = useRef<Map<string, number>>(new Map());
  const lastQuizAttemptSyncAtRef = useRef<number>(0);
  const lastResumeSyncAtRef = useRef<number>(0);
  const tabHiddenAtRef = useRef<number>(0);
  const privateNotesDirtyRef = useRef<boolean>(false);
  const accountSyncDirtyRef = useRef<boolean>(false);
  const flushPrivateNotesPushRef = useRef<(() => Promise<void>) | null>(null);
  const flushAccountSyncPushRef = useRef<(() => Promise<void>) | null>(null);
  const hydrateAccountSyncRef = useRef<(() => Promise<void>) | null>(null);
  const [onlinePresence, setOnlinePresence] = useState<
    Record<string, MemberPresenceSummary>
  >({});
  const currentPathname = usePathname() || "/";
  const presenceHandleRef = useRef<ReturnType<typeof subscribeOnlinePresence> | null>(
    null
  );

  const isCloudActive =
    isSupabaseReady && !localPreviewMode && Boolean(authUser) && !profileMissing;

  // Reset per-account cached sync_prefs whenever the authenticated user changes
  useEffect(() => {
    cachedFullSyncPrefsRef.current = null;
    loadedStudyNoteTracksRef.current.clear();
  }, [authUser?.id]);

  const markLocalTableWrite = useCallback((table: string) => {
    localTableWriteAtRef.current.set(table, Date.now());
  }, []);

  const readBaseFullSyncPrefs = useCallback(
    async (
      client: SupabaseClient,
      userId: string
    ): Promise<MemberSyncPrefs | null> => {
      if (cachedFullSyncPrefsRef.current) {
        return cachedFullSyncPrefsRef.current;
      }
      const res = await fetchProfileSyncPrefs(client, userId);
      if (!res.error && res.syncPrefs) {
        cachedFullSyncPrefsRef.current = res.syncPrefs;
        return res.syncPrefs;
      }
      return null;
    },
    []
  );

  // Hydrate theme + localStorage (Local Demo or Local Preview mode)
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_KEY);
      if (savedTheme === "light") {
        setDarkMode(false);
        document.documentElement.classList.remove("dark");
      } else {
        setDarkMode(true);
        document.documentElement.classList.add("dark");
      }

      const savedMobileMode = localStorage.getItem(MOBILE_MODE_KEY);
      if (savedMobileMode === "on") {
        setMobileMode(true);
        document.documentElement.classList.add("mobile-mode");
      } else {
        setMobileMode(false);
        document.documentElement.classList.remove("mobile-mode");
      }

      if (!isSupabaseReady || localPreviewMode) {
        const saved =
          localStorage.getItem(STORAGE_KEY) ||
          localStorage.getItem(LEGACY_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as AppState;
          if (parsed?.members?.length && parsed?.subjects?.length) {
            const seed = createSeedState();
            const existingSubIds = new Set(parsed.subjects.map((s) => s.id));
            const mergedSubjects = [
              ...parsed.subjects,
              ...seed.subjects.filter((s) => !existingSubIds.has(s.id)),
            ];
            const existingSecIds = new Set(parsed.sections.map((s) => s.id));
            const mergedSections = [
              ...parsed.sections,
              ...seed.sections.filter((s) => !existingSecIds.has(s.id)),
            ].filter((s) => !REMOVED_NGOAI_Y6_SECTION_IDS.has(s.id));
            const existingTopIds = new Set(parsed.topics.map((t) => t.id));
            const mergedTopics = [
              ...parsed.topics,
              ...seed.topics.filter((t) => !existingTopIds.has(t.id)),
            ]
              .filter((t) => !REMOVED_NGOAI_Y6_TOPIC_IDS.has(t.id))
              .map((t) => ({ ...t, title: stripLeadingTopicNumber(t.title) }));
            setState({
              ...seed,
              ...parsed,
              members: parsed.members.map((m) => ({
                ...m,
                syllabusPrefs: normalizeSyllabusPrefs(m.syllabusPrefs),
                syncPrefs: normalizeSyncPrefs(m.syncPrefs),
              })),
              subjects: mergedSubjects,
              sections: mergedSections,
              topics: mergedTopics,
              examPapers: (parsed.examPapers || seed.examPapers).map((ep) => ({
                ...ep,
                examScope: ep.examScope || "full",
                topicId: ep.topicId || null,
                topicLabel: ep.topicLabel || "",
              })),
              sessions: (parsed.sessions || []).filter(
                (s) => !LEGACY_SEED_SESSION_IDS.has(s.id)
              ),
              timelineEvents: parsed.timelineEvents || seed.timelineEvents,
              studyNotes: parsed.studyNotes || seed.studyNotes,
            });
          }
        }
        const savedMember = localStorage.getItem(ACTIVE_MEMBER_KEY);
        if (savedMember) {
          setActiveMemberIdState(savedMember);
        }
      }
    } catch {
      // Fallback to seed state
    } finally {
      setIsHydrated(true);
    }
  }, [isSupabaseReady, localPreviewMode]);

  // Persist to localStorage in Local Demo or Local Preview mode
  useEffect(() => {
    if (!isHydrated || (isSupabaseReady && !localPreviewMode)) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state, isHydrated, isSupabaseReady, localPreviewMode]);

  // Global Cmd/Ctrl + K shortcut (yields to editor link shortcut inside .ProseMirror)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        if (e.defaultPrevented) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest?.(".ProseMirror")) return;
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Supabase Auth session listener
  useEffect(() => {
    if (!isSupabaseReady) {
      setAuthLoading(false);
      return;
    }
    const client = getSupabaseClient();
    if (!client) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;
    client.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setAuthUser(data.session?.user ?? null);
        setAuthLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        setAuthLoading(false);
      });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setAuthUser(session?.user ?? null);
      if (session?.user) {
        setLocalPreviewMode(false);
      } else {
        setProfileMissing(false);
        setIsCloudEmpty(false);
        setSyncStatus("idle");
        setSyncError(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [isSupabaseReady]);

  const enterLocalPreview = useCallback(() => {
    if (isSupabaseReady) return;
    setLocalPreviewMode(true);
  }, [isSupabaseReady]);

  const exitLocalPreview = useCallback(() => {
    setLocalPreviewMode(false);
  }, []);

  const refreshCloudState = useCallback(async () => {
    if (!isSupabaseReady || localPreviewMode || !authUser) return;
    const client = getSupabaseClient();
    if (!client) return;

    setSyncStatus("syncing");
    setSyncError(null);
    try {
      let effectiveTrackOverride = trackOverrideRef.current;
      if (!effectiveTrackOverride && typeof window !== "undefined") {
        try {
          const savedTrack = localStorage.getItem(ACTIVE_TRACK_KEY);
          if (savedTrack === "ngoai" || savedTrack === "noi" || savedTrack === "y5") {
            effectiveTrackOverride = savedTrack;
          }
        } catch {
          // ignore
        }
      }
      const cachedStudyNotes = await getAllCachedStudyNotes();
      const cloud = await fetchWorkspaceFromSupabase(client, {
        currentUserId: authUser.id,
        trackOverride: effectiveTrackOverride,
        cachedStudyNotes,
      });
      if (cloud.fetchedStudyNotes.length > 0) {
        void putCachedStudyNotes(cloud.fetchedStudyNotes);
      }
      loadedStudyNoteTracksRef.current = new Set([cloud.loadedStudyNoteTrack]);
      const missing = !cloud.members.some((m) => m.id === authUser.id);
      setProfileMissing(missing);
      setIsCloudEmpty(cloud.isEmpty);

      if (!missing) {
        if (cloud.isEmpty) {
          setState((prev) => {
            const prevSyncPrefs = prev.members.find((m) => m.id === authUser.id)?.syncPrefs;
            const nextMembers = (cloud.members.length > 0 ? cloud.members : prev.members).map(
              (m) => (m.id === authUser.id && !m.syncPrefs && prevSyncPrefs ? { ...m, syncPrefs: prevSyncPrefs } : m)
            );
            return {
              ...prev,
              members: nextMembers,
              progress: cloud.progress,
            };
          });
        } else {
          const ngoaiSectionsToDelete = cloud.sections.filter((s) =>
            REMOVED_NGOAI_Y6_SECTION_IDS.has(s.id)
          );
          const cleanedCloudSections =
            ngoaiSectionsToDelete.length > 0
              ? cloud.sections.filter(
                  (s) => !REMOVED_NGOAI_Y6_SECTION_IDS.has(s.id)
                )
              : cloud.sections;

          const ngoaiTopicsToDelete = cloud.topics.filter((t) =>
            REMOVED_NGOAI_Y6_TOPIC_IDS.has(t.id)
          );
          const filteredCloudTopics =
            ngoaiTopicsToDelete.length > 0
              ? cloud.topics.filter(
                  (t) => !REMOVED_NGOAI_Y6_TOPIC_IDS.has(t.id)
                )
              : cloud.topics;

          const topicsWithLeadingNumber = filteredCloudTopics.filter(
            (t) => stripLeadingTopicNumber(t.title) !== t.title
          );
          const cleanedCloudTopics =
            topicsWithLeadingNumber.length > 0
              ? filteredCloudTopics.map((t) => ({
                  ...t,
                  title: stripLeadingTopicNumber(t.title),
                }))
              : filteredCloudTopics;

          const legacySeedSessionsToDelete = cloud.sessions.filter((s) =>
            LEGACY_SEED_SESSION_IDS.has(s.id)
          );
          const cleanedCloudSessions =
            legacySeedSessionsToDelete.length > 0
              ? cloud.sessions.filter((s) => !LEGACY_SEED_SESSION_IDS.has(s.id))
              : cloud.sessions;

          const seedForY5 = createSeedState();
          const cloudSubjectIds = new Set(cloud.subjects.map((s) => s.id));
          const missingY5Subjects = seedForY5.subjects.filter(
            (s) => s.id.startsWith("sub_y5_") && !cloudSubjectIds.has(s.id)
          );
          const mergedCloudSubjects =
            missingY5Subjects.length > 0
              ? [...cloud.subjects, ...missingY5Subjects]
              : cloud.subjects;

          const cloudSectionIds = new Set(
            cleanedCloudSections.map((s) => s.id)
          );
          const missingY5Sections = seedForY5.sections.filter(
            (s) => s.id.startsWith("sec_y5_") && !cloudSectionIds.has(s.id)
          );
          const mergedCloudSections =
            missingY5Sections.length > 0
              ? [...cleanedCloudSections, ...missingY5Sections]
              : cleanedCloudSections;

          const cloudTopicIds = new Set(cleanedCloudTopics.map((t) => t.id));
          const missingY5Topics = seedForY5.topics.filter(
            (t) => t.id.startsWith("top_y5_") && !cloudTopicIds.has(t.id)
          );
          const mergedCloudTopics =
            missingY5Topics.length > 0
              ? [...cleanedCloudTopics, ...missingY5Topics]
              : cleanedCloudTopics;

          setState((prev) => {
            const prevSyncPrefs = prev.members.find((m) => m.id === authUser.id)?.syncPrefs;
            const nextMembers = cloud.members.map((m) =>
              m.id === authUser.id && !m.syncPrefs && prevSyncPrefs
                ? { ...m, syncPrefs: prevSyncPrefs }
                : m
            );
            return {
              members: nextMembers,
              subjects: mergedCloudSubjects,
              sections: mergedCloudSections,
              topics: mergedCloudTopics,
              progress: cloud.progress,
              resources: cloud.resources,
              topicResources: cloud.topicResources,
              phases: cloud.phases,
              sprints: cloud.sprints,
              sessions: cleanedCloudSessions,
              clinicQuestions: cloud.clinicQuestions,
              examPapers: cloud.examPapers,
              timelineEvents: cloud.timelineEvents,
              studyNotes: cloud.studyNotes,
              settings: cloud.settings ?? prev.settings,
            };
          });

          // Auto-sync missing Y5 subjects, default sections & topics to Supabase once per session
          if (
            !y5SeedSyncedRef.current &&
            (missingY5Subjects.length > 0 ||
              missingY5Sections.length > 0 ||
              missingY5Topics.length > 0)
          ) {
            y5SeedSyncedRef.current = true;
            void (async () => {
              try {
                if (missingY5Subjects.length > 0) {
                  await client.from("subjects").upsert(
                    missingY5Subjects.map((s) => ({
                      id: s.id,
                      name: s.name,
                      category: s.category,
                      description: s.description,
                      sort_order: s.sortOrder,
                    })),
                    { onConflict: "id" }
                  );
                }
                for (const sec of missingY5Sections) {
                  await insertSectionRow(client, sec);
                }
                if (missingY5Topics.length > 0) {
                  await insertTopicRows(client, missingY5Topics);
                }
              } catch {
                // Non-blocking: Y5 subjects/sections/topics are already merged locally until SQL migration runs
              }
            })();
          }

          // Auto-delete legacy dummy seed sessions from Supabase once per session
          if (
            !legacySeedSessionsCleanedRef.current &&
            legacySeedSessionsToDelete.length > 0
          ) {
            legacySeedSessionsCleanedRef.current = true;
            void (async () => {
              try {
                for (const ses of legacySeedSessionsToDelete) {
                  await deleteSessionRow(client, ses.id);
                }
              } catch {
                // Non-blocking: sessions are already filtered locally
              }
            })();
          }

          // Auto-clean removed Ngoại Y6 extra topics/sections from Supabase once per session
          if (
            !ngoaiY6SeedCleanedRef.current &&
            (ngoaiTopicsToDelete.length > 0 || ngoaiSectionsToDelete.length > 0)
          ) {
            ngoaiY6SeedCleanedRef.current = true;
            void (async () => {
              try {
                for (const t of ngoaiTopicsToDelete) {
                  await deleteTopicRow(client, t.id);
                }
                for (const sec of ngoaiSectionsToDelete) {
                  await deleteSectionRow(client, sec.id);
                }
              } catch {
                // Non-blocking: topics & sections are already filtered locally
              }
            })();
          }

          // Auto-strip leading numbers from existing cloud topic titles once per session
          if (
            !topicNumbersCleanedRef.current &&
            topicsWithLeadingNumber.length > 0
          ) {
            topicNumbersCleanedRef.current = true;
            void (async () => {
              try {
                for (const t of topicsWithLeadingNumber) {
                  await updateTopicRow(client, t.id, {
                    title: stripLeadingTopicNumber(t.title),
                  });
                }
              } catch {
                // Non-blocking: titles are already stripped locally
              }
            })();
          }
        }
        void hydrateAccountSyncRef.current?.();
      }
      setSyncStatus("synced");
    } catch (err) {
      setSyncStatus("error");
      setSyncError(err instanceof Error ? err.message : "Lỗi đồng bộ dữ liệu");
    }
  }, [isSupabaseReady, localPreviewMode, authUser]);

  // Initial cloud fetch (Realtime subscription & on-demand track study_notes loader live below activeTrack)
  useEffect(() => {
    if (!isSupabaseReady || localPreviewMode || !authUser) return;
    void refreshCloudState();
  }, [isSupabaseReady, localPreviewMode, authUser, refreshCloudState]);

  // Bidirectional sync of personal in-progress & completed exam attempts across devices.
  // Primary store: exam_quiz_attempts (per-exam rows). Fallback store: profiles.sync_prefs.accountSync.quizAttempts
  // is only read on login or when the table errors, and only written if table upsert fails.
  const syncAttemptsBusyRef = useRef(false);
  const syncAttemptsPendingRef = useRef(false);
  const schedulePrivateNotesPushRef = useRef<(() => void) | null>(null);
  const syncPersonalQuizAttemptsFromCloud = useCallback(
    async (options?: { includeProfileFallback?: boolean; force?: boolean }) => {
      if (!isCloudActive || !authUser) return;
      if (!options?.force && Date.now() - lastQuizAttemptSyncAtRef.current < 10_000) {
        return;
      }
      if (syncAttemptsBusyRef.current) {
        syncAttemptsPendingRef.current = true;
        return;
      }
      const client = getSupabaseClient();
      if (!client) return;
      syncAttemptsBusyRef.current = true;
      try {
        const tableRes = await fetchAllMemberQuizAttemptsFromCloud(
          client,
          authUser.id
        );
        const shouldReadProfileFallback =
          Boolean(options?.includeProfileFallback) || Boolean(tableRes.error);
        const profileAttemptsRes = shouldReadProfileFallback
          ? await fetchProfileQuizAttemptsOnly(client, authUser.id)
          : { data: null, error: null };

        const profileAttempts = shouldReadProfileFallback
          ? normalizeCloudQuizAttemptMap(profileAttemptsRes.data)
          : {};

        const tableAttempts: Record<string, QuizAttempt> = {};
        if (!tableRes.error) {
          for (const row of tableRes.rows) {
            if (!row.exam_paper_id || row.exam_paper_id.endsWith("__group")) continue;
            tableAttempts[row.exam_paper_id] = unpackAttemptFromCloudRow(row);
          }
        }

        // Combine cloud sources (newest updatedAt per examPaperId wins)
        const combinedCloudMerge = mergeQuizAttemptMaps(profileAttempts, tableAttempts);
        const combinedCloud = combinedCloudMerge.merged;

        // Merge combined cloud with local attempts
        const localMap = loadAllQuizAttempts();
        const { merged, localChanged, cloudNeedsUpdate, changedPaperIds } =
          mergeQuizAttemptMaps(localMap, combinedCloud);

        if (localChanged) {
          saveAllQuizAttempts(merged);
          setQuizAttemptsVersion((v) => v + 1);
          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent(QUIZ_ATTEMPTS_HYDRATED_EVENT, {
                detail: { paperIds: changedPaperIds },
              })
            );
          }
        }

        let anyTableUpsertFailed = Boolean(tableRes.error);

        // Mirror changes to exam_quiz_attempts table
        if (!tableRes.error) {
          const tableSyncCheck = mergeQuizAttemptMaps(tableAttempts, merged);
          if (tableSyncCheck.localChanged && tableSyncCheck.changedPaperIds.length > 0) {
            const myProfile = stateRef.current.members.find((m) => m.id === authUser.id);
            const memberName =
              myProfile?.fullName || myProfile?.shortName || authUser.email || "Thành viên";
            const memberTrack = myProfile?.track || "ngoai";
            const memberColor = loadMemberHighlightColor(authUser.id);

            for (const paperId of tableSyncCheck.changedPaperIds) {
              const attempt = merged[paperId];
              if (!attempt) continue;
              const upRes = await upsertQuizAttemptRow(client, {
                examPaperId: attempt.examPaperId,
                memberId: authUser.id,
                memberName,
                track: memberTrack,
                highlightColor: memberColor,
                selectedAnswers: attempt.selectedAnswers || {},
                textHighlights: packAttemptTextHighlightsForCloud(attempt),
                notes: attempt.notes || {},
                flaggedQuestionIds: attempt.flaggedQuestionIds || [],
              });
              if (upRes.error) {
                anyTableUpsertFailed = true;
              }
            }
          }
        }

        // Only write quizAttempts into profiles.sync_prefs as fallback when exam_quiz_attempts fails
        if (anyTableUpsertFailed && (cloudNeedsUpdate || combinedCloudMerge.localChanged)) {
          const basePrefs = await readBaseFullSyncPrefs(client, authUser.id);
          if (basePrefs) {
            const cleanForCloud: Record<string, QuizAttempt> = {};
            for (const [paperId, att] of Object.entries(merged)) {
              if (!paperId || paperId.endsWith("__group")) continue;
              if (isQuizAttemptMeaningful(att) || Boolean(att.updatedAt)) {
                cleanForCloud[paperId] = att;
              }
            }
            const nowIso = new Date().toISOString();
            const existingAccountSync = basePrefs.accountSync || {};
            const nextSyncPrefs: MemberSyncPrefs = {
              ...normalizeSyncPrefs(basePrefs),
              accountSync: {
                ...existingAccountSync,
                quizAttempts: cleanForCloud,
                quizAttemptsUpdatedAt: nowIso,
                updatedAt: nowIso,
              },
            };
            const saveRes = await updateProfileSyncPrefs(client, authUser.id, nextSyncPrefs);
            if (!saveRes.error) {
              cachedFullSyncPrefsRef.current = nextSyncPrefs;
            }
          }
        }
        lastQuizAttemptSyncAtRef.current = Date.now();
      } catch {
        // ignore transient sync errors
      } finally {
        syncAttemptsBusyRef.current = false;
        if (syncAttemptsPendingRef.current) {
          syncAttemptsPendingRef.current = false;
          void syncPersonalQuizAttemptsFromCloud({ force: true });
        }
      }
    },
    [isCloudActive, authUser, readBaseFullSyncPrefs]
  );

  useEffect(() => {
    if (!isCloudActive || !authUser) return;
    void syncPersonalQuizAttemptsFromCloud({ includeProfileFallback: true, force: true });
    const client = getSupabaseClient();
    if (!client) return;
    return subscribeMemberQuizAttemptsRealtime(client, authUser.id, () => {
      if (isRecentLocalQuizAttemptWrite()) return;
      void syncPersonalQuizAttemptsFromCloud({ force: true });
    });
  }, [isCloudActive, authUser, syncPersonalQuizAttemptsFromCloud]);

  // Bidirectional sync of per-account local data (roadmap, customOrders, highlight colors, Google Drive config)
  // via profiles.sync_prefs.accountSync using cached base syncPrefs + metadata timestamps.
  const accountSyncPushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAppliedAccountSyncRef = useRef<string>("");

  const readLocalAccountSyncMeta = useCallback((): Record<string, string> => {
    if (typeof window === "undefined") return {};
    try {
      const raw = localStorage.getItem(ACCOUNT_SYNC_META_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }, []);

  const writeLocalAccountSyncMeta = useCallback((meta: Record<string, string>) => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(ACCOUNT_SYNC_META_KEY, JSON.stringify(meta));
    } catch {
      // ignore
    }
  }, []);

  const flushLocalAccountDataToCloud = useCallback(async () => {
    if (accountSyncPushTimerRef.current) {
      clearTimeout(accountSyncPushTimerRef.current);
      accountSyncPushTimerRef.current = null;
    }
    if (!accountSyncDirtyRef.current || !isCloudActive || !authUser) return;
    accountSyncDirtyRef.current = false;

    const client = getSupabaseClient();
    if (!client) return;
    const myProfile = stateRef.current.members.find((m) => m.id === authUser.id);
    if (!myProfile) return;

    const meta = readLocalAccountSyncMeta();
    const nowIso = new Date().toISOString();
    const latestPrefs = await readBaseFullSyncPrefs(client, authUser.id);
    const baseSyncPrefs = latestPrefs || normalizeSyncPrefs(myProfile.syncPrefs);
    const existingSync = baseSyncPrefs.accountSync || {};
    const nextAccountSync: AccountSyncPayload = {
      ...existingSync,
      updatedAt: nowIso,
    };

    try {
      const rawRoadmap = localStorage.getItem(ROADMAP_STORAGE_KEY);
      if (rawRoadmap) {
        nextAccountSync.roadmap = JSON.parse(rawRoadmap);
        nextAccountSync.roadmapUpdatedAt = meta.roadmapUpdatedAt || nowIso;
      }
    } catch {
      // ignore
    }

    const orders = loadAllCustomOrders();
    if (Object.keys(orders).length > 0) {
      nextAccountSync.customOrders = orders;
      nextAccountSync.customOrdersUpdatedAt = meta.customOrdersUpdatedAt || nowIso;
    }

    const colors = loadAllMemberHighlightColors();
    if (Object.keys(colors).length > 0) {
      nextAccountSync.memberHighlightColors = colors;
      nextAccountSync.memberHighlightColorsUpdatedAt =
        meta.memberHighlightColorsUpdatedAt || nowIso;
    }

    if (hasStoredGoogleDriveConfig()) {
      nextAccountSync.googleDriveConfig = loadGoogleDriveConfig();
      nextAccountSync.googleDriveConfigUpdatedAt =
        meta.googleDriveConfigUpdatedAt || nowIso;
    }

    const nextSyncPrefs: MemberSyncPrefs = {
      ...baseSyncPrefs,
      accountSync: nextAccountSync,
    };

    try {
      lastAppliedAccountSyncRef.current = nextAccountSync.updatedAt || nowIso;
      const saveRes = await updateProfileSyncPrefs(client, authUser.id, nextSyncPrefs);
      if (!saveRes.error) {
        cachedFullSyncPrefsRef.current = nextSyncPrefs;
        writeLocalAccountSyncMeta({ ...meta, updatedAt: nowIso });
      } else {
        accountSyncDirtyRef.current = true;
      }
    } catch {
      accountSyncDirtyRef.current = true;
    }
  }, [isCloudActive, authUser, readLocalAccountSyncMeta, writeLocalAccountSyncMeta, readBaseFullSyncPrefs]);

  flushAccountSyncPushRef.current = flushLocalAccountDataToCloud;

  const pushLocalAccountDataToCloud = useCallback(() => {
    if (!isCloudActive || !authUser) return;
    accountSyncDirtyRef.current = true;
    if (accountSyncPushTimerRef.current) {
      clearTimeout(accountSyncPushTimerRef.current);
    }
    accountSyncPushTimerRef.current = setTimeout(() => {
      void flushLocalAccountDataToCloud();
    }, 1800);
  }, [isCloudActive, authUser, flushLocalAccountDataToCloud]);

  // Listen for local account-data changes from RoadmapPanel, sortOrder, highlight colors, Google Drive config, and quizAttempts
  const quizAttemptPushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!isCloudActive || !authUser || typeof window === "undefined") return;
    const onChanged = (e: Event) => {
      const domain = (e as CustomEvent<{ domain?: string }>).detail?.domain;
      if (domain === "quizAttempts") {
        if (quizAttemptPushTimerRef.current) {
          clearTimeout(quizAttemptPushTimerRef.current);
        }
        quizAttemptPushTimerRef.current = setTimeout(() => {
          void syncPersonalQuizAttemptsFromCloud({ force: true });
        }, 1500);
        return;
      }
      const meta = readLocalAccountSyncMeta();
      const nowIso = new Date().toISOString();
      if (domain === "roadmap") meta.roadmapUpdatedAt = nowIso;
      else if (domain === "customOrders") meta.customOrdersUpdatedAt = nowIso;
      else if (domain === "memberHighlightColors") meta.memberHighlightColorsUpdatedAt = nowIso;
      else if (domain === "googleDriveConfig") meta.googleDriveConfigUpdatedAt = nowIso;
      writeLocalAccountSyncMeta(meta);
      pushLocalAccountDataToCloud();
    };
    window.addEventListener(ACCOUNT_DATA_CHANGED_EVENT, onChanged);
    return () => {
      window.removeEventListener(ACCOUNT_DATA_CHANGED_EVENT, onChanged);
      if (accountSyncPushTimerRef.current) {
        clearTimeout(accountSyncPushTimerRef.current);
      }
      if (quizAttemptPushTimerRef.current) {
        clearTimeout(quizAttemptPushTimerRef.current);
      }
    };
  }, [
    isCloudActive,
    authUser,
    readLocalAccountSyncMeta,
    writeLocalAccountSyncMeta,
    pushLocalAccountDataToCloud,
    syncPersonalQuizAttemptsFromCloud,
  ]);

  // Lightweight (~150B) metadata check for accountSync domains; only downloads a domain's JSON when cloud timestamp is newer
  const hydrateAccountSyncBusyRef = useRef(false);
  const hydrateAccountSyncFromCloudMeta = useCallback(async () => {
    if (!isSupabaseReady || localPreviewMode || !authUser || typeof window === "undefined") return;
    if (hydrateAccountSyncBusyRef.current) return;
    const client = getSupabaseClient();
    if (!client) return;

    hydrateAccountSyncBusyRef.current = true;
    try {
      const { meta: cloudMeta, error } = await fetchProfileAccountSyncMeta(
        client,
        authUser.id
      );
      if (error || !cloudMeta) return;

      // Update top-level syncPrefs flags on current member without clobbering cached full syncPrefs
      setState((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === authUser.id
            ? {
                ...m,
                syncPrefs: {
                  ...cloudMeta.syncPrefsFlags,
                  ...(m.syncPrefs?.accountSync
                    ? { accountSync: m.syncPrefs.accountSync }
                    : {}),
                },
              }
            : m
        ),
      }));

      const cloudStamp = cloudMeta.updatedAt || "";
      if (cloudStamp && cloudStamp !== lastAppliedAccountSyncRef.current) {
        cachedFullSyncPrefsRef.current = null;
      }

      const meta = readLocalAccountSyncMeta();
      let hydratedAny = false;
      let needsPush = false;
      const hydratedDomains: string[] = [];

      // 1. Roadmap
      const localRoadmapRaw = localStorage.getItem(ROADMAP_STORAGE_KEY);
      const localRoadmapTs = Date.parse(meta.roadmapUpdatedAt || "") || 0;
      const cloudRoadmapTs = Date.parse(cloudMeta.roadmapUpdatedAt || "") || 0;
      if (
        cloudMeta.roadmapUpdatedAt &&
        (!localRoadmapRaw || cloudRoadmapTs > localRoadmapTs)
      ) {
        const res = await fetchProfileAccountSyncDomain<unknown>(
          client,
          authUser.id,
          "roadmap"
        );
        if (!res.error && res.data !== null) {
          try {
            localStorage.setItem(ROADMAP_STORAGE_KEY, JSON.stringify(res.data));
            meta.roadmapUpdatedAt =
              cloudMeta.roadmapUpdatedAt || new Date().toISOString();
            hydratedAny = true;
            hydratedDomains.push("roadmap");
          } catch {
            // ignore
          }
        }
      } else if (
        localRoadmapRaw &&
        (!cloudMeta.roadmapUpdatedAt || localRoadmapTs > cloudRoadmapTs)
      ) {
        needsPush = true;
      }

      // 2. Custom orders
      const localOrders = loadAllCustomOrders();
      const hasLocalOrders = Object.keys(localOrders).length > 0;
      const localOrdersTs = Date.parse(meta.customOrdersUpdatedAt || "") || 0;
      const cloudOrdersTs =
        Date.parse(cloudMeta.customOrdersUpdatedAt || "") || 0;
      if (
        cloudMeta.customOrdersUpdatedAt &&
        (!hasLocalOrders || cloudOrdersTs > localOrdersTs)
      ) {
        const res = await fetchProfileAccountSyncDomain<Record<string, string[]>>(
          client,
          authUser.id,
          "customOrders"
        );
        if (!res.error && res.data && Object.keys(res.data).length > 0) {
          saveAllCustomOrders(res.data, true);
          meta.customOrdersUpdatedAt =
            cloudMeta.customOrdersUpdatedAt || new Date().toISOString();
          hydratedAny = true;
          hydratedDomains.push("customOrders");
        }
      } else if (
        hasLocalOrders &&
        (!cloudMeta.customOrdersUpdatedAt || localOrdersTs > cloudOrdersTs)
      ) {
        needsPush = true;
      }

      // 3. Member highlight colors
      const localColors = loadAllMemberHighlightColors();
      const hasLocalColors = Object.keys(localColors).length > 0;
      const localColorsTs =
        Date.parse(meta.memberHighlightColorsUpdatedAt || "") || 0;
      const cloudColorsTs =
        Date.parse(cloudMeta.memberHighlightColorsUpdatedAt || "") || 0;
      if (
        cloudMeta.memberHighlightColorsUpdatedAt &&
        (!hasLocalColors || cloudColorsTs > localColorsTs)
      ) {
        const res = await fetchProfileAccountSyncDomain<Record<string, string>>(
          client,
          authUser.id,
          "memberHighlightColors"
        );
        if (!res.error && res.data && Object.keys(res.data).length > 0) {
          saveAllMemberHighlightColors(res.data, true);
          meta.memberHighlightColorsUpdatedAt =
            cloudMeta.memberHighlightColorsUpdatedAt || new Date().toISOString();
          hydratedAny = true;
          hydratedDomains.push("memberHighlightColors");
        }
      } else if (
        hasLocalColors &&
        (!cloudMeta.memberHighlightColorsUpdatedAt ||
          localColorsTs > cloudColorsTs)
      ) {
        needsPush = true;
      }

      // 4. Google Drive config
      const hasLocalDrive = hasStoredGoogleDriveConfig();
      const localDriveTs =
        Date.parse(meta.googleDriveConfigUpdatedAt || "") || 0;
      const cloudDriveTs =
        Date.parse(cloudMeta.googleDriveConfigUpdatedAt || "") || 0;
      if (
        cloudMeta.googleDriveConfigUpdatedAt &&
        (!hasLocalDrive || cloudDriveTs > localDriveTs)
      ) {
        const res = await fetchProfileAccountSyncDomain<
          NonNullable<AccountSyncPayload["googleDriveConfig"]>
        >(client, authUser.id, "googleDriveConfig");
        if (!res.error && res.data) {
          applySyncedGoogleDriveConfig(res.data);
          meta.googleDriveConfigUpdatedAt =
            cloudMeta.googleDriveConfigUpdatedAt || new Date().toISOString();
          hydratedAny = true;
          hydratedDomains.push("googleDriveConfig");
        }
      } else if (
        hasLocalDrive &&
        (!cloudMeta.googleDriveConfigUpdatedAt || localDriveTs > cloudDriveTs)
      ) {
        needsPush = true;
      }

      // 5. Admin-only private study notes (only fetch ~1MB JSON when cloud timestamp is newer or local cache empty)
      const localPrivateMap = readLocalPrivateStudyNotes(authUser.id);
      const localPrivateTs =
        Date.parse(meta.privateStudyNotesUpdatedAt || "") || 0;
      const cloudPrivateTs =
        Date.parse(cloudMeta.privateStudyNotesUpdatedAt || "") || 0;
      if (
        cloudPrivateTs > 0 &&
        (!meta.privateStudyNotesUpdatedAt ||
          cloudPrivateTs > localPrivateTs ||
          Object.keys(localPrivateMap).length === 0)
      ) {
        const res = await fetchProfileAccountSyncDomain<
          Record<string, PrivateStudyNoteRecord>
        >(client, authUser.id, "privateStudyNotes");
        if (!res.error && res.data && typeof res.data === "object") {
          const privateMerge = mergePrivateStudyNoteMaps(
            readLocalPrivateStudyNotes(authUser.id),
            res.data
          );
          if (privateMerge.localChanged) {
            writeLocalPrivateStudyNotes(authUser.id, privateMerge.merged);
            setPrivateStudyNotesByKey(privateMerge.merged);
          } else if (
            Object.keys(privateMerge.merged).length !==
            Object.keys(privateStudyNotesRef.current).length
          ) {
            setPrivateStudyNotesByKey(privateMerge.merged);
          }
          if (cloudMeta.privateStudyNotesUpdatedAt) {
            meta.privateStudyNotesUpdatedAt = cloudMeta.privateStudyNotesUpdatedAt;
            writeLocalAccountSyncMeta(meta);
          }
          if (privateMerge.cloudNeedsUpdate) {
            schedulePrivateNotesPushRef.current?.();
          }
        }
      } else if (cloudPrivateTs === 0 && Object.keys(localPrivateMap).length > 0) {
        schedulePrivateNotesPushRef.current?.();
      }

      if (hydratedAny) {
        writeLocalAccountSyncMeta(meta);
        lastAppliedAccountSyncRef.current = cloudStamp;
        setAccountDataVersion((v) => v + 1);
        window.dispatchEvent(
          new CustomEvent(ACCOUNT_DATA_HYDRATED_EVENT, {
            detail: { domains: hydratedDomains },
          })
        );
      } else if (needsPush && (!cloudStamp || cloudStamp !== lastAppliedAccountSyncRef.current)) {
        pushLocalAccountDataToCloud();
      }
    } finally {
      hydrateAccountSyncBusyRef.current = false;
    }
  }, [
    isSupabaseReady,
    localPreviewMode,
    authUser,
    readLocalAccountSyncMeta,
    writeLocalAccountSyncMeta,
    pushLocalAccountDataToCloud,
  ]);

  hydrateAccountSyncRef.current = hydrateAccountSyncFromCloudMeta;

  // On tab hide/pagehide: flush dirty writes only.
  // On tab resume/focus: throttle to 60s, check lightweight attempts & ~150B meta;
  // only do a full delta refresh if the tab was hidden >= 10 minutes.
  useEffect(() => {
    if (!isCloudActive || !authUser || typeof window === "undefined") return;
    const handleResume = () => {
      if (document.visibilityState === "hidden") {
        tabHiddenAtRef.current = Date.now();
        void flushPrivateNotesPushRef.current?.();
        void flushAccountSyncPushRef.current?.();
        return;
      }
      const hiddenDuration =
        tabHiddenAtRef.current > 0 ? Date.now() - tabHiddenAtRef.current : 0;
      tabHiddenAtRef.current = 0;
      const now = Date.now();
      if (now - lastResumeSyncAtRef.current < 60_000) return;
      lastResumeSyncAtRef.current = now;
      void syncPersonalQuizAttemptsFromCloud({ force: true });
      void hydrateAccountSyncFromCloudMeta();
      if (hiddenDuration >= 600_000) {
        void refreshCloudState();
      }
    };
    const handlePageHide = () => {
      tabHiddenAtRef.current = Date.now();
      void flushPrivateNotesPushRef.current?.();
      void flushAccountSyncPushRef.current?.();
    };
    window.addEventListener("focus", handleResume);
    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handleResume);
    return () => {
      window.removeEventListener("focus", handleResume);
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleResume);
    };
  }, [
    isCloudActive,
    authUser,
    refreshCloudState,
    syncPersonalQuizAttemptsFromCloud,
    hydrateAccountSyncFromCloudMeta,
  ]);

  const persistToCloud = useCallback(
    async (
      fn: (client: SupabaseClient, userId: string) => Promise<void>,
      tables?: string[]
    ) => {
      if (!isCloudActive || !authUser) return;
      const client = getSupabaseClient();
      if (!client) return;
      setSyncStatus("syncing");
      setSyncError(null);
      try {
        if (tables && tables.length > 0) {
          for (const t of tables) markLocalTableWrite(t);
        }
        await fn(client, authUser.id);
        setSyncStatus("synced");
      } catch (err) {
        setSyncStatus("error");
        setSyncError(
          err instanceof Error ? err.message : "Không thể lưu thay đổi lên Cloud"
        );
      }
    },
    [isCloudActive, authUser, markLocalTableWrite]
  );

  const activeMemberId = useMemo(() => {
    if (isSupabaseReady && !localPreviewMode && authUser) {
      return authUser.id;
    }
    return activeMemberIdState;
  }, [isSupabaseReady, localPreviewMode, authUser, activeMemberIdState]);

  const setActiveMemberId = useCallback(
    (id: string) => {
      if (isSupabaseReady && !localPreviewMode && authUser) return;
      setActiveMemberIdState(id);
      try {
        localStorage.setItem(ACTIVE_MEMBER_KEY, id);
      } catch {
        // ignore
      }
    },
    [isSupabaseReady, localPreviewMode, authUser]
  );

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
      try {
        localStorage.setItem(THEME_KEY, next ? "dark" : "light");
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleMobileMode = useCallback(() => {
    setMobileMode((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.classList.add("mobile-mode");
      } else {
        document.documentElement.classList.remove("mobile-mode");
      }
      try {
        localStorage.setItem(MOBILE_MODE_KEY, next ? "on" : "off");
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const activeMember = useMemo(() => {
    return (
      state.members.find((m) => m.id === activeMemberId) || state.members[0]
    );
  }, [state.members, activeMemberId]);

  const isSuperAdmin = activeMember?.role === "super_admin";
  const isTrackAdmin = activeMember?.role === "track_admin";
  const canManageTrackMembers = isSuperAdmin || isTrackAdmin;

  // Realtime multi-device presence: every signed-in user broadcasts their active device;
  // only admins (super_admin / track_admin) listen and view all members' live activity & device count.
  useEffect(() => {
    if (!isCloudActive || !authUser) {
      setOnlinePresence({});
      return;
    }
    const client = getSupabaseClient();
    if (!client) return;

    const deviceId = getOrCreateDeviceId();
    const sessionId = `${deviceId}_${Math.random().toString(36).slice(2, 10)}`;
    const { deviceType, deviceLabel } = detectCurrentDeviceInfo();
    const nowIso = new Date().toISOString();

    const handle = subscribeOnlinePresence(
      client,
      {
        sessionId,
        deviceId,
        memberId: authUser.id,
        deviceType,
        deviceLabel,
        currentPath:
          typeof window !== "undefined" ? window.location.pathname || "/" : "/",
        onlineSince: nowIso,
        lastActiveAt: nowIso,
      },
      canManageTrackMembers,
      (summary) => {
        setOnlinePresence(summary);
      }
    );
    presenceHandleRef.current = handle;

    const onActivityPing = () => {
      if (document.visibilityState === "hidden") return;
      handle.updatePayload({
        currentPath: window.location.pathname || "/",
      });
    };
    window.addEventListener("focus", onActivityPing);
    document.addEventListener("visibilitychange", onActivityPing);

    return () => {
      window.removeEventListener("focus", onActivityPing);
      document.removeEventListener("visibilitychange", onActivityPing);
      handle.unsubscribe();
      if (presenceHandleRef.current === handle) {
        presenceHandleRef.current = null;
      }
    };
  }, [isCloudActive, authUser, canManageTrackMembers]);

  useEffect(() => {
    if (!presenceHandleRef.current) return;
    presenceHandleRef.current.updatePayload({
      currentPath: currentPathname,
    });
  }, [currentPathname]);

  const [trackOverride, setTrackOverride] = useState<StudyTrack | null>(null);

  useEffect(() => {
    try {
      const savedTrack = localStorage.getItem(ACTIVE_TRACK_KEY);
      if (savedTrack === "ngoai" || savedTrack === "noi" || savedTrack === "y5") {
        setTrackOverride(savedTrack);
      }
    } catch {
      // ignore
    }
  }, []);

  const activeTrack: StudyTrack = useMemo(() => {
    const memberTrack: StudyTrack =
      activeMember?.track === "noi" ? "noi" : "ngoai";
    if (canManageTrackMembers && trackOverride === "y5") return "y5";
    if (isSuperAdmin && trackOverride) {
      return trackOverride;
    }
    return memberTrack;
  }, [isSuperAdmin, canManageTrackMembers, trackOverride, activeMember?.track]);

  const setActiveTrack = useCallback(
    (track: StudyTrack) => {
      const memberTrack: StudyTrack =
        activeMember?.track === "noi" ? "noi" : "ngoai";
      if (track === "y5" && !canManageTrackMembers) return;
      if (!isSuperAdmin && track !== "y5" && track !== memberTrack) return;
      trackOverrideRef.current = track;
      setTrackOverride(track);
      try {
        localStorage.setItem(ACTIVE_TRACK_KEY, track);
      } catch {
        // ignore
      }
    },
    [isSuperAdmin, canManageTrackMembers, activeMember?.track]
  );

  trackOverrideRef.current = trackOverride;

  // On-demand delta loader for study_notes when switching to a track not yet loaded in this session
  useEffect(() => {
    if (!isCloudActive) return;
    if (loadedStudyNoteTracksRef.current.has(activeTrack)) return;
    const client = getSupabaseClient();
    if (!client) return;

    let cancelled = false;
    loadedStudyNoteTracksRef.current.add(activeTrack);
    void (async () => {
      try {
        const cached = await getAllCachedStudyNotes();
        const { notes, fetchedNotes } = await fetchStudyNotesDelta(
          client,
          activeTrack,
          cached
        );
        if (fetchedNotes.length > 0) {
          void putCachedStudyNotes(fetchedNotes);
        }
        if (cancelled) return;
        setState((prev) => ({
          ...prev,
          studyNotes: [
            ...prev.studyNotes.filter((n) => n.track !== activeTrack),
            ...notes,
          ],
        }));
      } catch {
        loadedStudyNoteTracksRef.current.delete(activeTrack);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isCloudActive, activeTrack]);

  const trackMembers = useMemo(
    () =>
      activeTrack === "y5"
        ? state.members
        : state.members.filter((m) => (m.track || "ngoai") === activeTrack),
    [state.members, activeTrack]
  );

  const mySyllabusPrefs = useMemo(
    () => normalizeSyllabusPrefs(activeMember?.syllabusPrefs),
    [activeMember]
  );

  const mySyncPrefs = useMemo(
    () => normalizeSyncPrefs(activeMember?.syncPrefs),
    [activeMember]
  );

  const mySubjects = useMemo(() => {
    const trackPresetIds = new Set<string>(
      SUBJECT_PRESETS[activeTrack].subjectIds
    );
    return state.subjects
      .filter((s) => trackPresetIds.has(s.id))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [state.subjects, activeTrack]);

  const mySections = useMemo(() => {
    const allowedSubIds = new Set(mySubjects.map((s) => s.id));
    const hiddenSet = new Set(mySyllabusPrefs.hiddenSectionIds);
    return state.sections
      .filter(
        (sec) =>
          allowedSubIds.has(sec.subjectId) &&
          (!sec.track || sec.track === "both" || sec.track === activeTrack) &&
          !hiddenSet.has(sec.id)
      )
      .map((sec) => {
        const customName = mySyllabusPrefs.sectionOverrides[sec.id];
        return customName ? { ...sec, name: customName } : sec;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [
    state.sections,
    mySubjects,
    mySyllabusPrefs.hiddenSectionIds,
    mySyllabusPrefs.sectionOverrides,
    activeMemberId,
    activeTrack,
  ]);

  const myTopics = useMemo(() => {
    const allowedSecIds = new Set(mySections.map((s) => s.id));
    const hiddenSet = new Set(mySyllabusPrefs.hiddenTopicIds);
    const baseTopics = state.topics.filter(
      (t) =>
        allowedSecIds.has(t.sectionId) &&
        (!t.track || t.track === "both" || t.track === activeTrack) &&
        !hiddenSet.has(t.id)
    );
    // Private extra off-syllabus Nội topics strictly for admin npquynh2003@gmail.com
    const userEmail = authUser?.email?.trim().toLowerCase();
    const extraPrivateTopics: Topic[] =
      userEmail === "npquynh2003@gmail.com" &&
      activeTrack === "noi" &&
      allowedSecIds.has("sec_noi_nt")
        ? (
            [
              {
                id: "top_noi_extra_bc_cap_dtd",
                sectionId: "sec_noi_nt",
                title: "Biến chứng cấp ĐTĐ (ngoài đề cương)",
                priority: "medium",
                track: "noi",
                sortOrder: 4,
              },
              {
                id: "top_noi_extra_phinh_giap",
                sectionId: "sec_noi_nt",
                title: "Phình giáp (ngoài đề cương)",
                priority: "medium",
                track: "noi",
                sortOrder: 5,
              },
            ] as Topic[]
          ).filter(
            (et) =>
              !hiddenSet.has(et.id) && !baseTopics.some((bt) => bt.id === et.id)
          )
        : [];
    return [...baseTopics, ...extraPrivateTopics]
      .map((t) => {
        const ov = mySyllabusPrefs.topicOverrides[t.id];
        return ov ? { ...t, ...ov } : t;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [
    state.topics,
    mySections,
    mySyllabusPrefs.hiddenTopicIds,
    mySyllabusPrefs.topicOverrides,
    activeMemberId,
    activeTrack,
    authUser?.email,
  ]);

  const canSeeSyncedItem = useCallback(
    (createdBy: string | null | undefined, moduleSyncOn: boolean) => {
      if (!createdBy || createdBy === activeMemberId) return true;
      const creator = state.members.find((m) => m.id === createdBy);
      if (
        activeTrack !== "y5" &&
        creator &&
        (creator.track || "ngoai") !== activeTrack
      ) {
        return false;
      }
      if (!moduleSyncOn) return false;
      if (mySyncPrefs.syncAllMembers) return true;
      return mySyncPrefs.syncedMemberIds.includes(createdBy);
    },
    [activeMemberId, activeTrack, state.members, mySyncPrefs]
  );

  const visibleExamPapers = useMemo(
    () =>
      state.examPapers.filter(
        (ep) => (ep.track || "ngoai") === activeTrack
      ),
    [state.examPapers, activeTrack]
  );
  visibleExamPapersRef.current = visibleExamPapers;

  const visibleTimelineEvents = useMemo(() => {
    const noteAssigneeByTopic = new Map<string, string | null>();
    const examAssigneeByTopic = new Map<string, string | null>();
    for (const n of state.studyNotes) {
      if (n.track === activeTrack) {
        noteAssigneeByTopic.set(n.topicId, n.assigneeId || null);
        examAssigneeByTopic.set(
          n.topicId,
          n.examAssigneeId !== undefined
            ? n.examAssigneeId || null
            : n.assigneeId || null
        );
      }
    }

    const baseEvents = state.timelineEvents.filter((ev) => {
      if ((ev.track || "ngoai") !== activeTrack) return false;
      if (ev.category === "school") return false;
      if (ev.id.startsWith("te_dl_note_")) {
        const topicId = ev.note.startsWith("topic:")
          ? ev.note.replace("topic:", "").trim()
          : "";
        if (topicId) {
          const assigneeId = noteAssigneeByTopic.get(topicId);
          if (assigneeId) {
            return assigneeId === activeMemberId;
          }
        }
        if (ev.createdBy) return ev.createdBy === activeMemberId;
        return ev.id.endsWith(`_${activeMemberId}`);
      }
      if (isPersonalTimelineEvent(ev)) {
        if (ev.createdBy) {
          return ev.createdBy === activeMemberId;
        }
        return ev.id.endsWith(`_${activeMemberId}`);
      }
      return true;
    });

    // Build noteDeadlineByTopic for the active track
    const noteDeadlineByTopic = new Map<string, string>();
    for (const ev of state.timelineEvents) {
      if ((ev.track || "ngoai") !== activeTrack) continue;
      if (!ev.id.startsWith("te_dl_note_") || !ev.startDate) continue;
      const topicId = ev.note.startsWith("topic:")
        ? ev.note.replace("topic:", "").trim()
        : "";
      if (!topicId) continue;
      const exactSharedId = `te_dl_note_${topicId}_${activeTrack}`;
      if (ev.id === exactSharedId || !noteDeadlineByTopic.has(topicId)) {
        noteDeadlineByTopic.set(topicId, ev.startDate);
      }
    }

    const sectionById = new Map(mySections.map((s) => [s.id, s]));
    const subjectById = new Map(mySubjects.map((s) => [s.id, s]));
    const derivedEvents: TimelineEvent[] = [];

    // Group topics by noteDeadline date for auto-synced Group Review Meetings
    const topicsByNoteDate = new Map<
      string,
      Array<{ topic: Topic; subjectId: string | null }>
    >();

    for (const topic of myTopics) {
      const noteDate = noteDeadlineByTopic.get(topic.id);
      if (!noteDate) continue;
      const subjectId = sectionById.get(topic.sectionId)?.subjectId || null;

      // 1) Personal exam deadline = noteDeadline - 3 ngày (for exam assignee, independent from study note)
      const examAssigneeId = examAssigneeByTopic.get(topic.id);
      if (examAssigneeId === activeMemberId) {
        const examDate = addDaysISO(noteDate, -3);
        derivedEvents.push({
          id: `te_auto_exam_dl_${topic.id}_${activeTrack}`,
          title: `Deadline đề thi: ${topic.title}`,
          category: "exam",
          startDate: examDate,
          endDate: examDate,
          timeSlot: "all_day",
          note: `topic:${topic.id}`,
          subjectId,
          track: activeTrack,
          createdBy: activeMemberId,
        });
      }

      const list = topicsByNoteDate.get(noteDate) || [];
      list.push({ topic, subjectId });
      topicsByNoteDate.set(noteDate, list);
    }

    // Map any saved overrides for auto-generated group meetings
    const savedMeetingById = new Map<string, TimelineEvent>();
    for (const ev of state.timelineEvents) {
      if (
        (ev.track || "ngoai") === activeTrack &&
        ev.id.startsWith("te_auto_group_meeting_")
      ) {
        savedMeetingById.set(ev.id, ev);
      }
    }
    const baseEventsFiltered = baseEvents.filter(
      (ev) => !ev.id.startsWith("te_auto_group_meeting_")
    );

    // 2) Group review meeting ("Buổi họp sửa đề") on every distinct noteDeadline date
    for (const [dateISO, groupItems] of topicsByNoteDate.entries()) {
      const countsBySubject = new Map<string, number>();
      let firstSubjectId: string | null = null;
      for (const item of groupItems) {
        if (item.subjectId) {
          if (!firstSubjectId) firstSubjectId = item.subjectId;
          const subName = subjectById.get(item.subjectId)?.name || "Môn học";
          countsBySubject.set(subName, (countsBySubject.get(subName) || 0) + 1);
        }
      }
      const subjectSummary =
        countsBySubject.size > 0
          ? Array.from(countsBySubject.entries())
              .map(([name, cnt]) => `${name} (${cnt} bài)`)
              .join(", ")
          : `${groupItems.length} bài`;
      const topicPreview = groupItems
        .slice(0, 4)
        .map((it) => it.topic.title)
        .join(" · ");
      const moreSuffix =
        groupItems.length > 4 ? ` (+${groupItems.length - 4} bài)` : "";

      const meetingId = `te_auto_group_meeting_${dateISO}_${activeTrack}`;
      const savedOverride = savedMeetingById.get(meetingId);
      const defaultNote = `Đồng bộ từ deadline bài soạn: ${topicPreview}${moreSuffix}`;

      if (savedOverride) {
        derivedEvents.push({
          ...savedOverride,
          title: savedOverride.title?.trim() || `Buổi họp sửa đề: ${subjectSummary}`,
          category: "meeting",
          startDate: savedOverride.startDate || dateISO,
          endDate: savedOverride.endDate || savedOverride.startDate || dateISO,
          timeSlot: savedOverride.timeSlot || "all_day",
          note: savedOverride.note || defaultNote,
          subjectId: savedOverride.subjectId ?? firstSubjectId,
          track: activeTrack,
        });
      } else {
        derivedEvents.push({
          id: meetingId,
          title: `Buổi họp sửa đề: ${subjectSummary}`,
          category: "meeting",
          startDate: dateISO,
          endDate: dateISO,
          timeSlot: "all_day",
          note: defaultNote,
          subjectId: firstSubjectId,
          track: activeTrack,
          createdBy: "",
        });
      }
    }

    return [...baseEventsFiltered, ...derivedEvents];
  }, [
    state.timelineEvents,
    state.studyNotes,
    myTopics,
    mySections,
    mySubjects,
    activeTrack,
    activeMemberId,
  ]);

  const visiblePhases = useMemo(
    () =>
      state.phases
        .filter((p) => (p.track || "ngoai") === activeTrack)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [state.phases, activeTrack]
  );

  const visibleSprints = useMemo(
    () => state.sprints.filter((sp) => (sp.track || "ngoai") === activeTrack),
    [state.sprints, activeTrack]
  );

  const visibleSessions = useMemo(
    () =>
      state.sessions.filter(
        (ses) =>
          !LEGACY_SEED_SESSION_IDS.has(ses.id) &&
          (ses.track || "ngoai") === activeTrack &&
          canSeeSyncedItem(ses.hostId, mySyncPrefs.syncTimeline)
      ),
    [state.sessions, activeTrack, canSeeSyncedItem, mySyncPrefs.syncTimeline]
  );

  const visibleResources = useMemo(() => {
    const memberTrackMap = new Map(
      state.members.map((m) => [m.id, m.track || "ngoai"])
    );
    return state.resources.filter((res) => {
      if (res.track === "ngoai" || res.track === "noi" || res.track === "y5") {
        if (res.track !== activeTrack) return false;
      } else {
        if (res.subjectId?.startsWith("sub_y5_")) {
          if (activeTrack !== "y5") return false;
        } else if (res.subjectId === "sub_ngoai" || res.subjectId === "sub_san") {
          if (activeTrack !== "ngoai") return false;
        } else if (res.subjectId === "sub_noi" || res.subjectId === "sub_nhi") {
          if (activeTrack !== "noi") return false;
        } else if (activeTrack === "y5") {
          return false;
        } else if (res.createdBy) {
          const creatorTrack = memberTrackMap.get(res.createdBy);
          if (creatorTrack && creatorTrack !== activeTrack) return false;
        }
      }
      return canSeeSyncedItem(res.createdBy, mySyncPrefs.syncLibrary);
    });
  }, [
    state.resources,
    state.members,
    activeTrack,
    canSeeSyncedItem,
    mySyncPrefs.syncLibrary,
  ]);

  const visibleClinicQuestions = useMemo(() => {
    const memberTrackMap = new Map(
      state.members.map((m) => [m.id, m.track || "ngoai"])
    );
    return state.clinicQuestions.filter((q) => {
      const resolvedTrack: StudyTrack =
        q.track ||
        (q.subjectId?.startsWith("sub_y5_")
          ? "y5"
          : q.subjectId === "sub_ngoai" || q.subjectId === "sub_san"
            ? "ngoai"
            : q.subjectId === "sub_noi" || q.subjectId === "sub_nhi"
              ? "noi"
              : (q.askedBy && memberTrackMap.get(q.askedBy)) || "ngoai");
      return resolvedTrack === activeTrack;
    });
  }, [state.clinicQuestions, state.members, activeTrack]);

  const trackStudyNotes = useMemo(
    () => state.studyNotes.filter((n) => n.track === activeTrack),
    [state.studyNotes, activeTrack]
  );

  // Unified Quiz Bank state & Cloud sync (strictly isolated per active track)
  const [rawQuizBank, setRawQuizBank] = useState<Record<string, QuizBankItem>>({});
  rawQuizBankRef.current = rawQuizBank;
  const [quizSyncing, setQuizSyncing] = useState(false);
  const [quizSyncError, setQuizSyncError] = useState<string | null>(null);

  const quizBank = useMemo(() => {
    const visiblePaperIds = new Set(visibleExamPapers.map((p) => p.id));
    const filtered: Record<string, QuizBankItem> = {};
    for (const [id, item] of Object.entries(rawQuizBank)) {
      if (visiblePaperIds.has(id)) {
        filtered[id] = item;
      }
    }
    return filtered;
  }, [rawQuizBank, visibleExamPapers]);

  const syncQuizToCloud = useCallback(
    async (item: QuizBankItem, delayMs = 0) => {
      if (!isCloudActive) return;
      const client = getSupabaseClient();
      if (!client) return;
      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
      const cloudQuestions =
        item.sourceExams && item.sourceExams.length > 0 && item.questions.length > 0
          ? item.questions.map((q, idx) =>
              idx === 0 ? { ...q, _metaSourceExams: item.sourceExams } : q
            )
          : item.questions;

      markLocalTableWrite("exam_quizzes");
      let res = await upsertExamQuizRow(client, {
        examPaperId: item.examPaperId,
        track: activeTrack,
        title: item.title,
        subjectId: item.subjectId,
        questions: cloudQuestions,
        updatedBy: activeMemberId,
      });
      if (res.error && res.error.toLowerCase().includes("foreign key")) {
        await new Promise((r) => setTimeout(r, 700));
        markLocalTableWrite("exam_quizzes");
        res = await upsertExamQuizRow(client, {
          examPaperId: item.examPaperId,
          track: activeTrack,
          title: item.title,
          subjectId: item.subjectId,
          questions: cloudQuestions,
          updatedBy: activeMemberId,
        });
      }
      if (res.error) {
        setQuizSyncError(res.error);
      } else {
        setQuizSyncError(null);
      }
    },
    [isCloudActive, activeTrack, activeMemberId, markLocalTableWrite]
  );

  const syncQuizBankFromCloud = useCallback(async () => {
    const local = loadQuizBank();
    setRawQuizBank(local);

    if (!isCloudActive) return;
    const client = getSupabaseClient();
    if (!client) return;

    setQuizSyncing(true);
    const { rows: metaRows, error } = await fetchExamQuizMetaFromCloud(client);
    if (error) {
      setQuizSyncError(error);
      setQuizSyncing(false);
      return;
    }

    setQuizSyncError(null);
    const visiblePaperIds = new Set(visibleExamPapersRef.current.map((p) => p.id));
    const trackMetaRows = metaRows.filter(
      (r) => r.track === activeTrack || visiblePaperIds.has(r.exam_paper_id)
    );
    const cloudMetaIds = new Set(trackMetaRows.map((r) => r.exam_paper_id));
    let merged = { ...local };

    const staleIds: string[] = [];
    for (const row of trackMetaRows) {
      const cloudTime = row.updated_at ? Date.parse(row.updated_at) : 0;
      const localItem = merged[row.exam_paper_id];
      const localTime = localItem?.importedAt
        ? Date.parse(localItem.importedAt)
        : 0;
      if (
        !localItem ||
        cloudTime > localTime ||
        (localItem.questions?.length || 0) === 0
      ) {
        staleIds.push(row.exam_paper_id);
      }
    }

    if (staleIds.length > 0) {
      const detailRes = await fetchExamQuizzesByIds(client, staleIds);
      if (detailRes.error) {
        setQuizSyncError(detailRes.error);
      } else {
        for (const row of detailRes.rows) {
          const item = parseCloudExamQuizRow(row, merged[row.exam_paper_id]);
          merged = saveQuizBankItem(item);
        }
      }
    }

    for (const item of Object.values(local)) {
      if (!visiblePaperIds.has(item.examPaperId)) continue;
      if (!cloudMetaIds.has(item.examPaperId) && item.questions.length > 0) {
        await syncQuizToCloud(item);
      }
    }

    setRawQuizBank(merged);
    setQuizSyncing(false);
  }, [isCloudActive, activeTrack, syncQuizToCloud]);

  useEffect(() => {
    void syncQuizBankFromCloud();
  }, [syncQuizBankFromCloud]);

  const saveQuizToBank = useCallback(
    (item: QuizBankItem, delayMs = 0) => {
      const nextBank = saveQuizBankItem(item);
      setRawQuizBank(nextBank);
      void syncQuizToCloud(item, delayMs);
    },
    [syncQuizToCloud]
  );

  const removeQuizFromBank = useCallback(
    (examPaperId: string) => {
      const nextBank = deleteQuizBankItem(examPaperId);
      setRawQuizBank(nextBank);
      if (isCloudActive) {
        const client = getSupabaseClient();
        if (client) {
          markLocalTableWrite("exam_quizzes");
          void deleteExamQuizRow(client, examPaperId);
        }
      }
    },
    [isCloudActive, markLocalTableWrite]
  );

  // Incremental, track-filtered, payload-aware Realtime listener (never subscribes to profiles)
  useEffect(() => {
    if (!isCloudActive || !authUser?.id) return;
    const client = getSupabaseClient();
    if (!client) return;

    const currentUserId = authUser.id;
    const isSelfEcho = (c: RealtimeTableChange): boolean => {
      const lastWrite = localTableWriteAtRef.current.get(c.table) || 0;
      if (Date.now() - lastWrite > 3500) return false;
      if (c.eventType === "DELETE") {
        return Date.now() - lastWrite < 2000;
      }
      const row = c.newRow;
      switch (c.table) {
        case "study_notes":
        case "exam_quizzes":
          return row?.updated_by === currentUserId;
        case "user_topic_progress":
          return row?.user_id === currentUserId;
        case "clinic_questions":
          return row?.asked_by === currentUserId;
        case "resources":
        case "exam_papers":
        case "timeline_events":
          return row?.created_by === currentUserId;
        case "topics":
        case "sections":
          return row?.owner_id === currentUserId;
        default:
          return Date.now() - lastWrite < 2000;
      }
    };

    return subscribeWorkspaceRealtime(
      client,
      { currentUserId, activeTrack },
      (changes) => {
        const relevant = changes.filter((c) => !isSelfEcho(c));
        if (relevant.length === 0) return;

        const otherTables = new Set<string>();
        for (const c of relevant) {
          if (c.table === "study_notes") {
            if (c.eventType === "DELETE") {
              const delId = c.oldRow?.id ? String(c.oldRow.id) : "";
              if (!delId) continue;
              setState((prev) => ({
                ...prev,
                studyNotes: prev.studyNotes.filter((n) => n.id !== delId),
              }));
              void deleteCachedStudyNote(delId);
            } else {
              const noteId = c.newRow?.id ? String(c.newRow.id) : "";
              if (!noteId) continue;
              if (c.newRow && Array.isArray(c.newRow.sections)) {
                const mapped = mapStudyNoteRow(c.newRow);
                setState((prev) => {
                  const exists = prev.studyNotes.some(
                    (n) =>
                      n.id === mapped.id ||
                      (n.topicId === mapped.topicId && n.track === mapped.track)
                  );
                  return {
                    ...prev,
                    studyNotes: exists
                      ? prev.studyNotes.map((n) =>
                          n.id === mapped.id ||
                          (n.topicId === mapped.topicId && n.track === mapped.track)
                            ? mapped
                            : n
                        )
                      : [mapped, ...prev.studyNotes],
                  };
                });
                void putCachedStudyNote(mapped);
              } else {
                void fetchSingleStudyNoteById(client, noteId)
                  .then((mapped) => {
                    if (!mapped) return;
                    setState((prev) => {
                      const exists = prev.studyNotes.some(
                        (n) =>
                          n.id === mapped.id ||
                          (n.topicId === mapped.topicId && n.track === mapped.track)
                      );
                      return {
                        ...prev,
                        studyNotes: exists
                          ? prev.studyNotes.map((n) =>
                              n.id === mapped.id ||
                              (n.topicId === mapped.topicId && n.track === mapped.track)
                                ? mapped
                                : n
                            )
                          : [mapped, ...prev.studyNotes],
                      };
                    });
                    void putCachedStudyNote(mapped);
                  })
                  .catch(() => {
                    // ignore transient fetch error
                  });
              }
            }
          } else if (c.table === "exam_quizzes") {
            if (c.eventType === "DELETE") {
              const paperId = c.oldRow?.exam_paper_id
                ? String(c.oldRow.exam_paper_id)
                : "";
              if (!paperId) continue;
              const next = deleteQuizBankItem(paperId);
              setRawQuizBank(next);
            } else {
              const paperId = c.newRow?.exam_paper_id
                ? String(c.newRow.exam_paper_id)
                : "";
              if (!paperId) continue;
              if (c.newRow && Array.isArray(c.newRow.questions)) {
                const item = parseCloudExamQuizRow(
                  c.newRow as unknown as CloudExamQuizRow,
                  rawQuizBankRef.current[paperId]
                );
                const next = saveQuizBankItem(item);
                setRawQuizBank(next);
              } else {
                void fetchSingleExamQuizById(client, paperId)
                  .then(({ row }) => {
                    if (!row) return;
                    const item = parseCloudExamQuizRow(
                      row,
                      rawQuizBankRef.current[paperId]
                    );
                    const next = saveQuizBankItem(item);
                    setRawQuizBank(next);
                  })
                  .catch(() => {
                    // ignore transient fetch error
                  });
              }
            }
          } else {
            otherTables.add(c.table);
          }
        }

        for (const table of otherTables) {
          void fetchSingleTableFromSupabase(client, table, { currentUserId })
            .then((patch) => {
              if (Object.keys(patch).length === 0) return;
              setState((prev) => {
                const next = { ...prev };
                if (patch.sections) {
                  next.sections = patch.sections.filter(
                    (s) => !REMOVED_NGOAI_Y6_SECTION_IDS.has(s.id)
                  );
                }
                if (patch.topics) {
                  next.topics = patch.topics
                    .filter((t) => !REMOVED_NGOAI_Y6_TOPIC_IDS.has(t.id))
                    .map((t) => ({
                      ...t,
                      title: stripLeadingTopicNumber(t.title),
                    }));
                }
                if (patch.progress) next.progress = patch.progress;
                if (patch.resources) next.resources = patch.resources;
                if (patch.topicResources) next.topicResources = patch.topicResources;
                if (patch.phases) next.phases = patch.phases;
                if (patch.sprints) next.sprints = patch.sprints;
                if (patch.sessions) {
                  next.sessions = patch.sessions.filter(
                    (s) => !LEGACY_SEED_SESSION_IDS.has(s.id)
                  );
                }
                if (patch.clinicQuestions) next.clinicQuestions = patch.clinicQuestions;
                if (patch.examPapers) next.examPapers = patch.examPapers;
                if (patch.timelineEvents) next.timelineEvents = patch.timelineEvents;
                if (patch.settings !== undefined && patch.settings !== null) {
                  next.settings = patch.settings;
                }
                return next;
              });
            })
            .catch(() => {
              // ignore transient single-table fetch error
            });
        }
      }
    );
  }, [isCloudActive, authUser?.id, activeTrack]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ error: string | null }> => {
      const client = getSupabaseClient();
      if (!client) {
        return { error: "Chưa cấu hình kết nối Supabase." };
      }
      const { error } = await client.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        return { error: translateAuthError(error.message) };
      }
      return { error: null };
    },
    []
  );

  const signOut = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client) return;
    await client.auth.signOut();
  }, []);

  const changePassword = useCallback(
    async (newPassword: string): Promise<{ error: string | null }> => {
      const client = getSupabaseClient();
      if (!client) {
        return { error: "Chỉ hỗ trợ đổi mật khẩu khi kết nối Supabase." };
      }
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) {
        return { error: translateAuthError(error.message) };
      }
      return { error: null };
    },
    []
  );

  const syncSeedToCloud = useCallback(async (): Promise<{
    error: string | null;
  }> => {
    if (!isSupabaseReady || !authUser) {
      return { error: "Bạn cần đăng nhập Supabase để đồng bộ." };
    }
    const client = getSupabaseClient();
    if (!client) {
      return { error: "Không tìm thấy Supabase client." };
    }
    setSyncStatus("syncing");
    setSyncError(null);
    try {
      const seed = createSeedState();
      await seedWorkspaceToSupabase(client, seed, authUser.id);
      setIsCloudEmpty(false);
      await refreshCloudState();
      return { error: null };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Lỗi đồng bộ dữ liệu mẫu lên Cloud";
      setSyncStatus("error");
      setSyncError(msg);
      return { error: msg };
    }
  }, [isSupabaseReady, authUser, refreshCloudState]);

  const addLocalMember = useCallback(() => {
    if (isSupabaseReady && !localPreviewMode) return;
    setState((prev) => {
      if (prev.members.length >= 4) return prev;
      const newMember: MemberProfile = {
        id: "m4",
        fullName: "Thành viên 4",
        shortName: "Bạn 4",
        avatarColor: "#d97706",
        role: "member",
        track: activeTrack,
        targetSpecialty: "Ngoại Tiết Niệu",
      };
      return { ...prev, members: [...prev.members, newMember] };
    });
  }, [isSupabaseReady, localPreviewMode, activeTrack]);

  const getProgress = useCallback(
    (userId: string, topicId: string): UserTopicProgress => {
      const found = state.progress.find(
        (p) => p.userId === userId && p.topicId === topicId
      );
      if (found) return found;
      return {
        userId,
        topicId,
        status: "not_started",
        reviewCount: 0,
        lastReviewedAt: null,
        nextReviewAt: null,
        personalNote: "",
      };
    },
    [state.progress]
  );

  const updateTopicStatus = useCallback(
    (topicId: string, status: ProgressStatus, userId?: string) => {
      const targetUser = userId || activeMemberId;
      const today = getTodayISO();
      const prev = stateRef.current;
      const idx = prev.progress.findIndex(
        (p) => p.userId === targetUser && p.topicId === topicId
      );
      const existing =
        idx >= 0
          ? prev.progress[idx]
          : {
              userId: targetUser,
              topicId,
              status: "not_started" as ProgressStatus,
              reviewCount: 0,
              lastReviewedAt: null,
              nextReviewAt: null,
              personalNote: "",
            };

      let nextReviewAt = existing.nextReviewAt ?? null;
      let reviewCount = existing.reviewCount;
      let lastReviewedAt = existing.lastReviewedAt ?? null;

      if (isProgressCompleted(status)) {
        reviewCount = Math.max(1, existing.reviewCount);
        lastReviewedAt = today;
        if (!nextReviewAt) {
          nextReviewAt = calculateNextReview(
            reviewCount - 1,
            prev.settings.srIntervals
          );
        }
      } else if (status === "not_started") {
        nextReviewAt = null;
      }

      const updated: UserTopicProgress = {
        ...existing,
        status,
        reviewCount,
        lastReviewedAt,
        nextReviewAt,
      };

      setUserState((curr) => {
        const i = curr.progress.findIndex(
          (p) => p.userId === targetUser && p.topicId === topicId
        );
        const nextProgress = [...curr.progress];
        if (i >= 0) nextProgress[i] = updated;
        else nextProgress.push(updated);
        return { ...curr, progress: nextProgress };
      });

      void persistToCloud((client) => upsertProgressRow(client, updated), ["user_topic_progress"]);
    },
    [activeMemberId, persistToCloud]
  );

  const markTopicReviewed = useCallback(
    (topicId: string, manualDays?: number, userId?: string) => {
      const targetUser = userId || activeMemberId;
      const today = getTodayISO();
      const prev = stateRef.current;
      const idx = prev.progress.findIndex(
        (p) => p.userId === targetUser && p.topicId === topicId
      );
      const existing =
        idx >= 0
          ? prev.progress[idx]
          : {
              userId: targetUser,
              topicId,
              status: "not_started" as ProgressStatus,
              reviewCount: 0,
              lastReviewedAt: null,
              nextReviewAt: null,
              personalNote: "",
            };

      const nextCount = existing.reviewCount + 1;
      let nextStatus: ProgressStatus = existing.status;
      if (
        existing.status === "not_started" ||
        existing.status === "in_progress" ||
        existing.status === "needs_review"
      ) {
        nextStatus = "round_1";
      } else if (existing.status === "round_1" && nextCount >= 2) {
        nextStatus = "round_2";
      }

      const nextReviewAt = calculateNextReview(
        existing.reviewCount,
        prev.settings.srIntervals,
        manualDays
      );

      const updated: UserTopicProgress = {
        ...existing,
        status: nextStatus,
        reviewCount: nextCount,
        lastReviewedAt: today,
        nextReviewAt,
      };

      setUserState((curr) => {
        const i = curr.progress.findIndex(
          (p) => p.userId === targetUser && p.topicId === topicId
        );
        const nextProgress = [...curr.progress];
        if (i >= 0) nextProgress[i] = updated;
        else nextProgress.push(updated);
        return { ...curr, progress: nextProgress };
      });

      void persistToCloud((client) => upsertProgressRow(client, updated), ["user_topic_progress"]);
    },
    [activeMemberId, persistToCloud]
  );

  const updatePersonalNote = useCallback(
    (topicId: string, note: string, userId?: string) => {
      const targetUser = userId || activeMemberId;
      const prev = stateRef.current;
      const idx = prev.progress.findIndex(
        (p) => p.userId === targetUser && p.topicId === topicId
      );
      const existing =
        idx >= 0
          ? prev.progress[idx]
          : {
              userId: targetUser,
              topicId,
              status: "not_started" as ProgressStatus,
              reviewCount: 0,
              lastReviewedAt: null,
              nextReviewAt: null,
              personalNote: "",
            };
      const updated: UserTopicProgress = { ...existing, personalNote: note };

      setUserState((curr) => {
        const i = curr.progress.findIndex(
          (p) => p.userId === targetUser && p.topicId === topicId
        );
        const nextProgress = [...curr.progress];
        if (i >= 0) nextProgress[i] = updated;
        else nextProgress.push(updated);
        return { ...curr, progress: nextProgress };
      });

      void persistToCloud((client) => upsertProgressRow(client, updated), ["user_topic_progress"]);
    },
    [activeMemberId, persistToCloud]
  );

  const updateMemberProfile = useCallback(
    (member: MemberProfile) => {
      setUserState((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.id === member.id ? member : m)),
      }));
      void persistToCloud((client) =>
        updateProfileRow(client, member, { includeSyncPrefs: false })
      );
    },
    [persistToCloud]
  );

  const updateMySyllabusSubjects = useCallback(
    (subjectIds: string[]) => {
      const target = stateRef.current.members.find(
        (m) => m.id === activeMemberId
      );
      if (!target) return;
      const nextPrefs = {
        ...normalizeSyllabusPrefs(target.syllabusPrefs),
        selectedSubjectIds:
          subjectIds.length > 0 ? subjectIds : ["sub_ngoai"],
      };
      updateMemberProfile({ ...target, syllabusPrefs: nextPrefs });
    },
    [activeMemberId, updateMemberProfile]
  );

  const resetMySyllabusCustomizations = useCallback(() => {
    const target = stateRef.current.members.find(
      (m) => m.id === activeMemberId
    );
    if (!target) return;
    const curr = normalizeSyllabusPrefs(target.syllabusPrefs);
    updateMemberProfile({
      ...target,
      syllabusPrefs: {
        selectedSubjectIds: curr.selectedSubjectIds,
        hiddenSectionIds: [],
        hiddenTopicIds: [],
        topicOverrides: {},
        sectionOverrides: {},
      },
    });
  }, [activeMemberId, updateMemberProfile]);

  const updateMemberSyncPrefs = useCallback(
    (memberId: string, prefs: MemberSyncPrefs) => {
      const target = stateRef.current.members.find((m) => m.id === memberId);
      if (!target) return;
      const optimisticPrefs: MemberSyncPrefs = {
        ...normalizeSyncPrefs(prefs),
        ...(prefs.accountSync ?? target.syncPrefs?.accountSync
          ? { accountSync: prefs.accountSync ?? target.syncPrefs?.accountSync }
          : {}),
      };
      const nextTarget: MemberProfile = { ...target, syncPrefs: optimisticPrefs };
      setUserState((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.id === memberId ? nextTarget : m)),
      }));
      void persistToCloud(async (client) => {
        const isSelf = authUser?.id === memberId;
        const basePrefs = isSelf
          ? await readBaseFullSyncPrefs(client, memberId)
          : (await fetchProfileSyncPrefs(client, memberId)).syncPrefs;
        const existingAccountSync =
          basePrefs?.accountSync ?? target.syncPrefs?.accountSync;
        const mergedPrefs: MemberSyncPrefs = {
          ...normalizeSyncPrefs(prefs),
          ...(existingAccountSync ? { accountSync: existingAccountSync } : {}),
        };
        if (prefs.accountSync) {
          mergedPrefs.accountSync = prefs.accountSync;
        }
        await updateProfileRow(
          client,
          { ...target, syncPrefs: mergedPrefs },
          { includeSyncPrefs: true }
        );
        if (isSelf) {
          cachedFullSyncPrefsRef.current = mergedPrefs;
        }
      });
    },
    [authUser?.id, persistToCloud, readBaseFullSyncPrefs]
  );

  const addTopic = useCallback(
    (input: {
      sectionId: string;
      title: string;
      priority: TopicPriority;
      lecturerTag?: string;
      sprintId?: string | null;
      studyTip?: string;
    }): Topic => {
      const newTopic: Topic = {
        id: `top_${Date.now()}`,
        sectionId: input.sectionId,
        title: input.title.trim(),
        priority: input.priority,
        lecturerTag: input.lecturerTag?.trim() || undefined,
        sprintId: input.sprintId || null,
        studyTip: input.studyTip?.trim() || undefined,
        track: activeTrack,
        ownerId: activeMemberId,
        sortOrder: 999,
      };
      setUserState((prev) => ({
        ...prev,
        topics: [...prev.topics, newTopic],
      }));
      void persistToCloud((client) => insertTopicRow(client, newTopic), ["topics"]);
      return newTopic;
    },
    [activeMemberId, activeTrack, persistToCloud]
  );

  const updateTopic = useCallback(
    (
      topicId: string,
      patch: Partial<
        Pick<
          Topic,
          | "title"
          | "sectionId"
          | "priority"
          | "lecturerTag"
          | "studyTip"
          | "sprintId"
        >
      >
    ) => {
      const targetTopic = stateRef.current.topics.find((t) => t.id === topicId);
      if (!targetTopic) return;

      setUserState((prev) => ({
        ...prev,
        topics: prev.topics.map((t) =>
          t.id === topicId ? { ...t, ...patch } : t
        ),
      }));
      void persistToCloud((client) => updateTopicRow(client, topicId, patch), ["topics"]);
    },
    [activeMemberId, persistToCloud, updateMemberProfile]
  );

  const importTopicsToSection = useCallback(
    (sectionId: string, rawText: string): number => {
      const parsed = parseSyllabusImport(rawText);
      if (parsed.length === 0) return 0;
      const now = Date.now();
      const newTopics: Topic[] = parsed.map((item, i) => ({
        id: `top_${now}_${i}`,
        sectionId,
        title: item.title,
        priority: item.priority,
        lecturerTag: item.lecturerTag,
        sprintId: null,
        track: activeTrack,
        ownerId: activeMemberId,
        sortOrder: 100 + i,
      }));
      setUserState((prev) => ({
        ...prev,
        topics: [...prev.topics, ...newTopics],
      }));
      void persistToCloud((client) => insertTopicRows(client, newTopics), ["topics"]);
      return newTopics.length;
    },
    [activeMemberId, activeTrack, persistToCloud]
  );

  const assignTopicToSprint = useCallback(
    (topicId: string, sprintId: string | null) => {
      setUserState((prev) => ({
        ...prev,
        topics: prev.topics.map((t) =>
          t.id === topicId ? { ...t, sprintId } : t
        ),
      }));
      void persistToCloud(
        (client) => updateTopicSprintRow(client, topicId, sprintId),
        ["topics"]
      );
    },
    [persistToCloud]
  );

  const deleteTopic = useCallback(
    (topicId: string) => {
      const targetTopic = stateRef.current.topics.find((t) => t.id === topicId);
      if (!targetTopic) return;
      const linkedEventIds = stateRef.current.timelineEvents
        .filter((ev) => ev.id.startsWith(`te_dl_note_${topicId}_`))
        .map((ev) => ev.id);

      setUserState((prev) => ({
        ...prev,
        topics: prev.topics.filter((t) => t.id !== topicId),
        progress: prev.progress.filter((p) => p.topicId !== topicId),
        topicResources: prev.topicResources.filter(
          (tr) => tr.topicId !== topicId
        ),
        timelineEvents:
          linkedEventIds.length > 0
            ? prev.timelineEvents.filter(
                (ev) => !linkedEventIds.includes(ev.id)
              )
            : prev.timelineEvents,
      }));
      void persistToCloud(
        async (client) => {
          await deleteTopicRow(client, topicId);
          for (const evId of linkedEventIds) {
            await deleteTimelineEventRow(client, evId);
          }
        },
        linkedEventIds.length > 0 ? ["topics", "timeline_events"] : ["topics"]
      );
    },
    [activeMemberId, persistToCloud, updateMemberProfile]
  );

  const addSection = useCallback(
    (subjectId: string, name: string): Section => {
      const maxOrder = stateRef.current.sections
        .filter((s) => s.subjectId === subjectId)
        .reduce((max, s) => Math.max(max, s.sortOrder), 0);
      const newSection: Section = {
        id: `sec_${Date.now()}`,
        subjectId,
        name: name.trim(),
        track: activeTrack,
        ownerId: activeMemberId,
        sortOrder: maxOrder + 1,
      };
      setUserState((prev) => ({
        ...prev,
        sections: [...prev.sections, newSection],
      }));
      void persistToCloud((client) => insertSectionRow(client, newSection), ["sections"]);
      return newSection;
    },
    [activeMemberId, activeTrack, persistToCloud]
  );

  const updateSection = useCallback(
    (sectionId: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const targetSec = stateRef.current.sections.find(
        (s) => s.id === sectionId
      );
      if (!targetSec) return;

      setUserState((prev) => ({
        ...prev,
        sections: prev.sections.map((s) =>
          s.id === sectionId ? { ...s, name: trimmed } : s
        ),
      }));
      void persistToCloud(
        (client) => updateSectionRow(client, sectionId, trimmed),
        ["sections"]
      );
    },
    [activeMemberId, persistToCloud, updateMemberProfile]
  );

  const deleteSection = useCallback(
    (sectionId: string) => {
      const targetSec = stateRef.current.sections.find(
        (s) => s.id === sectionId
      );
      if (!targetSec) return;

      const removedTopicIds = new Set(
        stateRef.current.topics
          .filter((t) => t.sectionId === sectionId)
          .map((t) => t.id)
      );
      setUserState((prev) => ({
        ...prev,
        sections: prev.sections.filter((s) => s.id !== sectionId),
        topics: prev.topics.filter((t) => t.sectionId !== sectionId),
        progress: prev.progress.filter((p) => !removedTopicIds.has(p.topicId)),
        topicResources: prev.topicResources.filter(
          (tr) => !removedTopicIds.has(tr.topicId)
        ),
      }));
      void persistToCloud((client) => deleteSectionRow(client, sectionId), ["sections"]);
    },
    [activeMemberId, persistToCloud, updateMemberProfile]
  );

  const addResource = useCallback(
    (input: {
      title: string;
      resourceType: ResourceType;
      driveUrl: string;
      subjectId: string | null;
      examYear?: number | null;
      sourceLabel: string;
      track?: ResourceTrack;
      referenceTier?: ReferenceTier;
      topicLinks?: Array<{ topicId: string; pageHint: string }>;
    }): Resource => {
      const newRes: Resource = {
        id: `res_${Date.now()}`,
        title: input.title.trim(),
        resourceType: input.resourceType,
        driveUrl: input.driveUrl.trim(),
        subjectId: input.subjectId,
        examYear: input.examYear || null,
        sourceLabel: input.sourceLabel.trim(),
        track: input.track || activeTrack,
        referenceTier: input.referenceTier || "primary",
        createdBy: activeMemberId,
        createdAt: getTodayISO(),
      };
      const links = (input.topicLinks || []).map((link) => ({
        topicId: link.topicId,
        resourceId: newRes.id,
        pageHint: link.pageHint.trim(),
      }));
      setUserState((prev) => ({
        ...prev,
        resources: [newRes, ...prev.resources],
        topicResources: [...prev.topicResources, ...links],
      }));
      void persistToCloud(
        async (client, userId) => {
          await insertResourceRow(client, newRes, userId);
          if (links.length > 0) {
            await Promise.all(
              links.map((l) => upsertTopicResourceRow(client, l))
            );
          }
        },
        links.length > 0 ? ["resources", "topic_resources"] : ["resources"]
      );
      return newRes;
    },
    [activeMemberId, activeTrack, persistToCloud]
  );

  const linkResourceToTopic = useCallback(
    (topicId: string, resourceId: string, pageHint: string) => {
      setUserState((prev) => {
        const exists = prev.topicResources.some(
          (tr) => tr.topicId === topicId && tr.resourceId === resourceId
        );
        if (exists) {
          return {
            ...prev,
            topicResources: prev.topicResources.map((tr) =>
              tr.topicId === topicId && tr.resourceId === resourceId
                ? { ...tr, pageHint }
                : tr
            ),
          };
        }
        return {
          ...prev,
          topicResources: [
            ...prev.topicResources,
            { topicId, resourceId, pageHint },
          ],
        };
      });
      void persistToCloud(
        (client) => upsertTopicResourceRow(client, { topicId, resourceId, pageHint }),
        ["topic_resources"]
      );
    },
    [persistToCloud]
  );

  const unlinkResourceFromTopic = useCallback(
    (topicId: string, resourceId: string) => {
      setUserState((prev) => ({
        ...prev,
        topicResources: prev.topicResources.filter(
          (tr) => !(tr.topicId === topicId && tr.resourceId === resourceId)
        ),
      }));
      void persistToCloud(
        (client) => deleteTopicResourceRow(client, topicId, resourceId),
        ["topic_resources"]
      );
    },
    [persistToCloud]
  );

  const updateResource = useCallback(
    (resource: Resource) => {
      setUserState((prev) => ({
        ...prev,
        resources: prev.resources.map((r) =>
          r.id === resource.id ? resource : r
        ),
      }));
      void persistToCloud((client) => updateResourceRow(client, resource), ["resources"]);
    },
    [persistToCloud]
  );

  const deleteResource = useCallback(
    (resourceId: string) => {
      setUserState((prev) => ({
        ...prev,
        resources: prev.resources.filter((r) => r.id !== resourceId),
        topicResources: prev.topicResources.filter(
          (tr) => tr.resourceId !== resourceId
        ),
      }));
      void persistToCloud((client) => deleteResourceRow(client, resourceId), ["resources"]);
    },
    [persistToCloud]
  );

  const addPhase = useCallback(
    (input: Omit<StudyPhase, "id" | "sortOrder">): StudyPhase => {
      const maxOrder = stateRef.current.phases.reduce(
        (max, p) => Math.max(max, p.sortOrder),
        0
      );
      const newPhase: StudyPhase = {
        ...input,
        id: `ph_${Date.now()}`,
        track: input.track || activeTrack,
        sortOrder: maxOrder + 1,
      };
      setUserState((prev) => ({ ...prev, phases: [...prev.phases, newPhase] }));
      void persistToCloud((client) => upsertPhaseRow(client, newPhase), ["study_phases"]);
      return newPhase;
    },
    [activeTrack, persistToCloud]
  );

  const updatePhase = useCallback(
    (phase: StudyPhase) => {
      setUserState((prev) => ({
        ...prev,
        phases: prev.phases.map((p) => (p.id === phase.id ? phase : p)),
      }));
      void persistToCloud((client) => upsertPhaseRow(client, phase), ["study_phases"]);
    },
    [persistToCloud]
  );

  const deletePhase = useCallback(
    (phaseId: string) => {
      const removedSprintIds = new Set(
        stateRef.current.sprints
          .filter((s) => s.phaseId === phaseId)
          .map((s) => s.id)
      );
      setUserState((prev) => ({
        ...prev,
        phases: prev.phases.filter((p) => p.id !== phaseId),
        sprints: prev.sprints.filter((s) => s.phaseId !== phaseId),
        sessions: prev.sessions.filter(
          (ses) => !removedSprintIds.has(ses.sprintId)
        ),
        topics: prev.topics.map((t) =>
          t.sprintId && removedSprintIds.has(t.sprintId)
            ? { ...t, sprintId: null }
            : t
        ),
      }));
      void persistToCloud((client) => deletePhaseRow(client, phaseId), ["study_phases"]);
    },
    [persistToCloud]
  );

  const addSprint = useCallback(
    (input: Omit<WeeklySprint, "id">): WeeklySprint => {
      const sprint: WeeklySprint = {
        ...input,
        id: `sp_${Date.now()}`,
        track: input.track || activeTrack,
      };
      setUserState((prev) => ({ ...prev, sprints: [...prev.sprints, sprint] }));
      void persistToCloud((client) => insertSprintRow(client, sprint), ["weekly_sprints"]);
      return sprint;
    },
    [activeTrack, persistToCloud]
  );

  const updateSprint = useCallback(
    (sprint: WeeklySprint) => {
      setUserState((prev) => ({
        ...prev,
        sprints: prev.sprints.map((s) => (s.id === sprint.id ? sprint : s)),
      }));
      void persistToCloud((client) => updateSprintRow(client, sprint), ["weekly_sprints"]);
    },
    [persistToCloud]
  );

  const deleteSprint = useCallback(
    (sprintId: string) => {
      setUserState((prev) => ({
        ...prev,
        sprints: prev.sprints.filter((s) => s.id !== sprintId),
        sessions: prev.sessions.filter((ses) => ses.sprintId !== sprintId),
        topics: prev.topics.map((t) =>
          t.sprintId === sprintId ? { ...t, sprintId: null } : t
        ),
      }));
      void persistToCloud((client) => deleteSprintRow(client, sprintId), ["weekly_sprints"]);
    },
    [persistToCloud]
  );

  const upsertSession = useCallback(
    (session: Omit<GroupSession, "id"> & { id?: string }) => {
      const resolved: GroupSession = session.id
        ? ({
            ...stateRef.current.sessions.find((s) => s.id === session.id),
            ...session,
          } as GroupSession)
        : {
            ...session,
            id: `ses_${Date.now()}`,
            track: session.track || activeTrack,
          };

      setUserState((prev) => {
        if (session.id) {
          return {
            ...prev,
            sessions: prev.sessions.map((s) =>
              s.id === session.id ? resolved : s
            ),
          };
        }
        return { ...prev, sessions: [...prev.sessions, resolved] };
      });
      void persistToCloud(
        (client, userId) => upsertSessionRow(client, resolved, userId),
        ["group_sessions"]
      );
    },
    [persistToCloud]
  );

  const deleteSession = useCallback(
    (sessionId: string) => {
      setUserState((prev) => ({
        ...prev,
        sessions: prev.sessions.filter((s) => s.id !== sessionId),
      }));
      void persistToCloud((client) => deleteSessionRow(client, sessionId), ["group_sessions"]);
    },
    [persistToCloud]
  );

  const addExamPaper = useCallback(
    (
      input: Omit<ExamPaper, "id" | "createdBy" | "createdAt">
    ): ExamPaper => {
      const newPaper: ExamPaper = {
        ...input,
        id: `ep_${Date.now()}`,
        track: input.track || activeTrack,
        createdBy: activeMemberId,
        createdAt: getTodayISO(),
      };
      setUserState((prev) => ({
        ...prev,
        examPapers: [newPaper, ...prev.examPapers],
      }));
      void persistToCloud(
        (client, userId) => upsertExamPaperRow(client, newPaper, userId),
        ["exam_papers"]
      );
      return newPaper;
    },
    [activeMemberId, activeTrack, persistToCloud]
  );

  const importExamPapers = useCallback(
    (rawText: string): number => {
      const parsed = parseExamImport(rawText);
      if (parsed.length === 0) return 0;
      const now = Date.now();
      const today = getTodayISO();
      const newPapers: ExamPaper[] = parsed.map((item, i) => ({
        id: `ep_${now}_${i}`,
        title: item.title,
        subjectId: item.subjectId,
        year: item.year,
        fileUrl: item.fileUrl,
        reviewDate: item.reviewDate,
        reviewTime: null,
        status: "upcoming",
        examScope: item.examScope,
        topicId: null,
        topicLabel: item.topicLabel,
        notes: "",
        track: activeTrack,
        createdBy: activeMemberId,
        createdAt: today,
      }));
      setUserState((prev) => ({
        ...prev,
        examPapers: [...newPapers, ...prev.examPapers],
      }));
      void persistToCloud(
        (client, userId) => insertExamPaperRows(client, newPapers, userId),
        ["exam_papers"]
      );
      return newPapers.length;
    },
    [activeMemberId, activeTrack, persistToCloud]
  );

  const updateExamPaper = useCallback(
    (paper: ExamPaper) => {
      setUserState((prev) => ({
        ...prev,
        examPapers: prev.examPapers.map((p) =>
          p.id === paper.id ? paper : p
        ),
      }));
      void persistToCloud(
        (client, userId) => upsertExamPaperRow(client, paper, userId),
        ["exam_papers"]
      );
    },
    [persistToCloud]
  );

  const deleteExamPaper = useCallback(
    (id: string) => {
      const linkedEventIds = stateRef.current.timelineEvents
        .filter(
          (ev) =>
            ev.id === `te_dl_exam_${id}` ||
            ev.id.startsWith(`te_dl_exam_${id}_`) ||
            ev.note === `exam:${id}`
        )
        .map((ev) => ev.id);
      setUserState((prev) => ({
        ...prev,
        examPapers: prev.examPapers.filter((p) => p.id !== id),
        timelineEvents:
          linkedEventIds.length > 0
            ? prev.timelineEvents.filter(
                (ev) => !linkedEventIds.includes(ev.id)
              )
            : prev.timelineEvents,
      }));
      void persistToCloud(
        async (client) => {
          await deleteExamPaperRow(client, id);
          for (const evId of linkedEventIds) {
            await deleteTimelineEventRow(client, evId);
          }
        },
        linkedEventIds.length > 0 ? ["exam_papers", "timeline_events"] : ["exam_papers"]
      );
    },
    [persistToCloud]
  );

  const getExamDeadline = useCallback(
    (paperId: string): string | null => {
      const personalId = `te_dl_exam_${paperId}_${activeMemberId}`;
      const legacyId = `te_dl_exam_${paperId}`;
      const found =
        visibleTimelineEvents.find((ev) => ev.id === personalId) ||
        visibleTimelineEvents.find((ev) => ev.id === legacyId);
      return found?.startDate || null;
    },
    [visibleTimelineEvents, activeMemberId]
  );

  const setExamDeadline = useCallback(
    (paperId: string, deadlineISO: string | null) => {
      const paper = stateRef.current.examPapers.find((p) => p.id === paperId);
      if (!paper) return;
      const cleanDate = deadlineISO?.trim() || null;
      const evId = `te_dl_exam_${paper.id}_${activeMemberId}`;
      const legacyId = `te_dl_exam_${paper.id}`;
      const hasOwnedLegacy = stateRef.current.timelineEvents.some(
        (ev) =>
          ev.id === legacyId &&
          (!ev.createdBy || ev.createdBy === activeMemberId)
      );

      const linkedEvent: TimelineEvent | null = cleanDate
        ? {
            id: evId,
            title: `Deadline đề: ${paper.title}`,
            category: "exam",
            startDate: cleanDate,
            endDate: cleanDate,
            timeSlot: "all_day",
            note: `exam:${paper.id}`,
            subjectId: paper.subjectId || null,
            track: paper.track || activeTrack,
            createdBy: activeMemberId,
          }
        : null;

      setUserState((prev) => {
        const filteredEvents = prev.timelineEvents.filter(
          (ev) => ev.id !== evId && !(hasOwnedLegacy && ev.id === legacyId)
        );
        return {
          ...prev,
          timelineEvents: linkedEvent
            ? [...filteredEvents, linkedEvent]
            : filteredEvents,
        };
      });

      void persistToCloud(
        async (client, userId) => {
          if (hasOwnedLegacy) {
            await deleteTimelineEventRow(client, legacyId);
          }
          if (linkedEvent) {
            await upsertTimelineEventRow(client, linkedEvent, userId);
          } else {
            await deleteTimelineEventRow(client, evId);
          }
        },
        ["timeline_events"]
      );
    },
    [activeMemberId, activeTrack, persistToCloud]
  );

  const addTimelineEvent = useCallback(
    (input: Omit<TimelineEvent, "id">): TimelineEvent => {
      const newEvent: TimelineEvent = {
        ...input,
        id: `te_${Date.now()}`,
        track: input.track || activeTrack,
        createdBy: input.createdBy ?? activeMemberId,
      };
      setUserState((prev) => ({
        ...prev,
        timelineEvents: [...prev.timelineEvents, newEvent],
      }));
      void persistToCloud(
        (client, userId) => upsertTimelineEventRow(client, newEvent, userId),
        ["timeline_events"]
      );
      return newEvent;
    },
    [activeMemberId, activeTrack, persistToCloud]
  );

  const updateTimelineEvent = useCallback(
    (event: TimelineEvent) => {
      setUserState((prev) => {
        const exists = prev.timelineEvents.some((e) => e.id === event.id);
        return {
          ...prev,
          timelineEvents: exists
            ? prev.timelineEvents.map((e) => (e.id === event.id ? event : e))
            : [...prev.timelineEvents, event],
        };
      });
      void persistToCloud(
        (client, userId) => upsertTimelineEventRow(client, event, userId),
        ["timeline_events"]
      );
    },
    [persistToCloud]
  );

  const deleteTimelineEvent = useCallback(
    (id: string) => {
      setUserState((prev) => ({
        ...prev,
        timelineEvents: prev.timelineEvents.filter((e) => e.id !== id),
      }));
      void persistToCloud((client) => deleteTimelineEventRow(client, id), ["timeline_events"]);
    },
    [persistToCloud]
  );

  const addClinicQuestion = useCallback(
    (input: {
      topicId: string | null;
      subjectId: string | null;
      question: string;
      targetLecturer: string;
      assignedTo?: string | null;
    }) => {
      const newQ: ClinicQuestion = {
        id: `cq_${Date.now()}`,
        topicId: input.topicId,
        subjectId: input.subjectId,
        question: input.question.trim(),
        targetLecturer: input.targetLecturer.trim(),
        assignedTo: input.assignedTo || null,
        track: activeTrack,
        status: "pending",
        answer: "",
        askedBy: activeMemberId,
        createdAt: getTodayISO(),
        resolvedAt: null,
      };
      setUserState((prev) => ({
        ...prev,
        clinicQuestions: [newQ, ...prev.clinicQuestions],
      }));
      void persistToCloud(
        (client, userId) => insertClinicQuestionRow(client, newQ, userId),
        ["clinic_questions"]
      );
    },
    [activeMemberId, activeTrack, persistToCloud]
  );

  const updateClinicQuestion = useCallback(
    (
      id: string,
      patch: {
        topicId?: string | null;
        subjectId?: string | null;
        question?: string;
        targetLecturer?: string;
        assignedTo?: string | null;
        answer?: string;
      }
    ) => {
      const target = stateRef.current.clinicQuestions.find((q) => q.id === id);
      if (!target) return;
      const nextQuestion =
        patch.question !== undefined ? patch.question.trim() : target.question;
      if (!nextQuestion) return;
      const nextTargetLecturer =
        patch.targetLecturer !== undefined
          ? patch.targetLecturer.trim()
          : target.targetLecturer;
      const nextAssignedTo =
        patch.assignedTo !== undefined
          ? patch.assignedTo?.trim() || null
          : target.assignedTo ?? null;
      const nextTopicId =
        patch.topicId !== undefined ? patch.topicId || null : target.topicId;
      const nextSubjectId =
        patch.subjectId !== undefined
          ? patch.subjectId || null
          : target.subjectId;
      const nextAnswer =
        patch.answer !== undefined ? patch.answer.trim() : target.answer;

      setUserState((prev) => ({
        ...prev,
        clinicQuestions: prev.clinicQuestions.map((q) =>
          q.id === id
            ? {
                ...q,
                question: nextQuestion,
                targetLecturer: nextTargetLecturer,
                assignedTo: nextAssignedTo,
                topicId: nextTopicId,
                subjectId: nextSubjectId,
                answer: nextAnswer,
              }
            : q
        ),
      }));
      void persistToCloud((client) =>
        updateClinicQuestionRow(client, id, {
          question: nextQuestion,
          topicId: nextTopicId,
          subjectId: nextSubjectId,
          targetLecturer: nextTargetLecturer,
          assignedTo: nextAssignedTo,
          answer: patch.answer !== undefined ? nextAnswer : undefined,
          track: target.track || activeTrack,
        }),
        ["clinic_questions"]
      );
    },
    [activeTrack, persistToCloud]
  );

  const updateClinicQuestionAssignee = useCallback(
    (id: string, assignedTo: string | null) => {
      const target = stateRef.current.clinicQuestions.find((q) => q.id === id);
      if (!target) return;
      const cleanAssignee = assignedTo?.trim() || null;
      setUserState((prev) => ({
        ...prev,
        clinicQuestions: prev.clinicQuestions.map((q) =>
          q.id === id ? { ...q, assignedTo: cleanAssignee } : q
        ),
      }));
      void persistToCloud((client) =>
        updateClinicQuestionRow(client, id, {
          targetLecturer: target.targetLecturer,
          assignedTo: cleanAssignee,
          track: target.track || activeTrack,
        }),
        ["clinic_questions"]
      );
    },
    [activeTrack, persistToCloud]
  );

  const resolveClinicQuestion = useCallback(
    (id: string, answer: string) => {
      const resolvedAt = getTodayISO();
      const trimmed = answer.trim();
      setUserState((prev) => ({
        ...prev,
        clinicQuestions: prev.clinicQuestions.map((q) =>
          q.id === id
            ? {
                ...q,
                status: "resolved",
                answer: trimmed,
                resolvedAt,
              }
            : q
        ),
      }));
      void persistToCloud((client) =>
        updateClinicQuestionRow(client, id, {
          status: "resolved",
          answer: trimmed,
          resolvedAt,
        }),
        ["clinic_questions"]
      );
    },
    [persistToCloud]
  );

  const reopenClinicQuestion = useCallback(
    (id: string) => {
      setUserState((prev) => ({
        ...prev,
        clinicQuestions: prev.clinicQuestions.map((q) =>
          q.id === id ? { ...q, status: "pending", resolvedAt: null } : q
        ),
      }));
      void persistToCloud((client) =>
        updateClinicQuestionRow(client, id, {
          status: "pending",
          resolvedAt: null,
        }),
        ["clinic_questions"]
      );
    },
    [persistToCloud]
  );

  const deleteClinicQuestion = useCallback(
    (id: string) => {
      setUserState((prev) => ({
        ...prev,
        clinicQuestions: prev.clinicQuestions.filter((q) => q.id !== id),
      }));
      void persistToCloud((client) => deleteClinicQuestionRow(client, id), ["clinic_questions"]);
    },
    [persistToCloud]
  );

  const getStudyNote = useCallback(
    (topicId: string, track?: StudyTrack): StudyNote | undefined => {
      const targetTrack = track ?? activeTrack;
      return state.studyNotes.find(
        (n) => n.topicId === topicId && n.track === targetTrack
      );
    },
    [state.studyNotes, activeTrack]
  );

  // Hydrate admin's local private study notes whenever activeMemberId changes (supports both local demo and cloud mode)
  useEffect(() => {
    const memberId = authUser?.id || activeMemberId;
    if (!memberId) {
      setPrivateStudyNotesByKey({});
      return;
    }
    setPrivateStudyNotesByKey(readLocalPrivateStudyNotes(memberId));
  }, [authUser?.id, activeMemberId]);

  const flushPrivateStudyNotesToCloud = useCallback(async () => {
    if (privateNotesPushTimerRef.current) {
      clearTimeout(privateNotesPushTimerRef.current);
      privateNotesPushTimerRef.current = null;
    }
    if (!privateNotesDirtyRef.current || !isCloudActive || !authUser) return;
    privateNotesDirtyRef.current = false;
    const client = getSupabaseClient();
    if (!client) return;
    try {
      const basePrefs = await readBaseFullSyncPrefs(client, authUser.id);
      if (!basePrefs) {
        privateNotesDirtyRef.current = true;
        return;
      }
      const latestCloudMap =
        (basePrefs.accountSync?.privateStudyNotes as
          | Record<string, PrivateStudyNoteRecord>
          | undefined) || {};
      const finalMerge = mergePrivateStudyNoteMaps(
        readLocalPrivateStudyNotes(authUser.id),
        latestCloudMap
      );
      if (finalMerge.localChanged) {
        writeLocalPrivateStudyNotes(authUser.id, finalMerge.merged);
        setPrivateStudyNotesByKey(finalMerge.merged);
      }
      const nowIso = new Date().toISOString();
      const nextSyncPrefs: MemberSyncPrefs = {
        ...normalizeSyncPrefs(basePrefs),
        accountSync: {
          ...(basePrefs.accountSync || {}),
          privateStudyNotes: finalMerge.merged,
          privateStudyNotesUpdatedAt: nowIso,
          updatedAt: nowIso,
        },
      };
      const saveRes = await updateProfileSyncPrefs(client, authUser.id, nextSyncPrefs);
      if (!saveRes.error) {
        cachedFullSyncPrefsRef.current = nextSyncPrefs;
        lastAppliedAccountSyncRef.current = nowIso;
        const meta = readLocalAccountSyncMeta();
        writeLocalAccountSyncMeta({
          ...meta,
          privateStudyNotesUpdatedAt: nowIso,
          updatedAt: nowIso,
        });
      } else {
        privateNotesDirtyRef.current = true;
      }
    } catch {
      privateNotesDirtyRef.current = true;
    }
  }, [
    isCloudActive,
    authUser,
    readBaseFullSyncPrefs,
    readLocalAccountSyncMeta,
    writeLocalAccountSyncMeta,
  ]);

  flushPrivateNotesPushRef.current = flushPrivateStudyNotesToCloud;

  const schedulePrivateStudyNotesCloudPush = useCallback(() => {
    if (!isCloudActive || !authUser) return;
    privateNotesDirtyRef.current = true;
    if (privateNotesPushTimerRef.current) {
      clearTimeout(privateNotesPushTimerRef.current);
    }
    privateNotesPushTimerRef.current = setTimeout(() => {
      void flushPrivateStudyNotesToCloud();
    }, 3500);
  }, [isCloudActive, authUser, flushPrivateStudyNotesToCloud]);

  schedulePrivateNotesPushRef.current = schedulePrivateStudyNotesCloudPush;

  // One-time private Notion Sản Y6 seed strictly for admin be060203@gmail.com
  useEffect(() => {
    const email = authUser?.email?.trim().toLowerCase();
    if (!isCloudActive || !authUser?.id || email !== "be060203@gmail.com") return;
    const SEED_FLAG = "nu-troi-private-seed-san-y6-v5";
    try {
      if (window.localStorage.getItem(SEED_FLAG) === "1") return;
    } catch {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const envBase = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(
          /\/+$/,
          ""
        );
        const inferredBase =
          envBase ||
          (typeof window !== "undefined" &&
          window.location.pathname.startsWith("/nu-troi")
            ? "/nu-troi"
            : "");
        const candidateUrls = Array.from(
          new Set([
            `${inferredBase}/private-seeds/be060203-san-y6.json`,
            `/nu-troi/private-seeds/be060203-san-y6.json`,
            `/private-seeds/be060203-san-y6.json`,
          ])
        );
        let seedMap: Record<string, PrivateStudyNoteRecord> | null = null;
        let resolvedBase = inferredBase;
        for (const url of candidateUrls) {
          try {
            const res = await fetch(url, { cache: "no-store" });
            if (res.ok) {
              seedMap = (await res.json()) as Record<
                string,
                PrivateStudyNoteRecord
              >;
              resolvedBase = url.replace(
                /\/private-seeds\/be060203-san-y6\.json$/,
                ""
              );
              break;
            }
          } catch {
            // try next candidate URL
          }
        }
        if (!seedMap || typeof seedMap !== "object" || cancelled) return;
        const imgPrefix =
          typeof window !== "undefined" && window.location?.origin
            ? `${window.location.origin}${resolvedBase}/notion-san/`
            : `${resolvedBase}/notion-san/`;
        const currentLocal = readLocalPrivateStudyNotes(authUser.id);
        const hasRealContent = (rec?: PrivateStudyNoteRecord) =>
          Boolean(
            rec?.sections?.some((s) =>
              (s.contentHtml || "").replace(/<[^>]+>/g, "").trim().length > 0
            )
          );
        const nextMap: Record<string, PrivateStudyNoteRecord> = {
          ...currentLocal,
        };
        const nowIso = new Date().toISOString();
        for (const [k, seedRec] of Object.entries(seedMap)) {
          const existing = nextMap[k];
          const existingTs = Date.parse(existing?.updatedAt || "") || 0;
          const seedTs = Date.parse(seedRec?.updatedAt || "") || 0;
          const hasBrokenImgPath = Boolean(
            existing?.sections?.some((s) =>
              (s.contentHtml || "").includes('src="/notion-san/')
            )
          );
          if (
            !existing ||
            !hasRealContent(existing) ||
            hasBrokenImgPath ||
            seedTs > existingTs
          ) {
            nextMap[k] = {
              ...seedRec,
              updatedAt: nowIso,
              sections: (seedRec.sections || []).map((sec) => ({
                ...sec,
                contentHtml: (sec.contentHtml || "").replace(
                  /src="\/notion-san\//g,
                  `src="${imgPrefix}`
                ),
                updatedBy: authUser.id,
              })),
            };
          }
        }
        privateStudyNotesRef.current = nextMap;
        setPrivateStudyNotesByKey(nextMap);
        writeLocalPrivateStudyNotes(authUser.id, nextMap);
        try {
          window.localStorage.setItem(SEED_FLAG, "1");
        } catch {
          // ignore storage quota errors
        }
        schedulePrivateStudyNotesCloudPush();
      } catch {
        // ignore transient fetch error; will retry next load
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isCloudActive, authUser?.id, authUser?.email, schedulePrivateStudyNotesCloudPush]);

  // One-time private Notion NỘI seed strictly for admin npquynh2003@gmail.com
  useEffect(() => {
    const email = authUser?.email?.trim().toLowerCase();
    if (!isCloudActive || !authUser?.id || email !== "npquynh2003@gmail.com") return;
    const SEED_FLAG = "nu-troi-private-seed-noi-v5";
    try {
      if (window.localStorage.getItem(SEED_FLAG) === "1") return;
    } catch {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const envBase = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(
          /\/+$/,
          ""
        );
        const inferredBase =
          envBase ||
          (typeof window !== "undefined" &&
          window.location.pathname.startsWith("/nu-troi")
            ? "/nu-troi"
            : "");
        const candidateUrls = Array.from(
          new Set([
            `${inferredBase}/private-seeds/npquynh2003-noi.json`,
            `/nu-troi/private-seeds/npquynh2003-noi.json`,
            `/private-seeds/npquynh2003-noi.json`,
          ])
        );
        let seedMap: Record<string, PrivateStudyNoteRecord> | null = null;
        let resolvedBase = inferredBase;
        for (const url of candidateUrls) {
          try {
            const res = await fetch(url, { cache: "no-store" });
            if (res.ok) {
              seedMap = (await res.json()) as Record<
                string,
                PrivateStudyNoteRecord
              >;
              resolvedBase = url.replace(
                /\/private-seeds\/npquynh2003-noi\.json$/,
                ""
              );
              break;
            }
          } catch {
            // try next candidate URL
          }
        }
        if (!seedMap || typeof seedMap !== "object" || cancelled) return;
        const imgPrefix =
          typeof window !== "undefined" && window.location?.origin
            ? `${window.location.origin}${resolvedBase}/notion-noi/`
            : `${resolvedBase}/notion-noi/`;
        const currentLocal = readLocalPrivateStudyNotes(authUser.id);
        const hasRealContent = (rec?: PrivateStudyNoteRecord) =>
          Boolean(
            rec?.sections?.some((s) =>
              (s.contentHtml || "").replace(/<[^>]+>/g, "").trim().length > 0
            )
          );
        const nextMap: Record<string, PrivateStudyNoteRecord> = {
          ...currentLocal,
        };
        const nowIso = new Date().toISOString();
        for (const [k, seedRec] of Object.entries(seedMap)) {
          const existing = nextMap[k];
          const existingTs = Date.parse(existing?.updatedAt || "") || 0;
          const seedTs = Date.parse(seedRec?.updatedAt || "") || 0;
          const hasBrokenImgPath = Boolean(
            existing?.sections?.some((s) =>
              (s.contentHtml || "").includes('src="/notion-noi/')
            )
          );
          const isOldNotionSeed = Boolean(
            existing?.sections?.length &&
              existing.sections.every((s) => s.id.startsWith("sec_notion_"))
          );
          if (
            !existing ||
            !hasRealContent(existing) ||
            hasBrokenImgPath ||
            isOldNotionSeed ||
            seedTs > existingTs
          ) {
            nextMap[k] = {
              ...seedRec,
              updatedAt: nowIso,
              sections: (seedRec.sections || []).map((sec) => ({
                ...sec,
                contentHtml: (sec.contentHtml || "").replace(
                  /src="\/notion-noi\//g,
                  `src="${imgPrefix}`
                ),
                updatedBy: authUser.id,
              })),
            };
          }
        }
        privateStudyNotesRef.current = nextMap;
        setPrivateStudyNotesByKey(nextMap);
        writeLocalPrivateStudyNotes(authUser.id, nextMap);
        try {
          window.localStorage.setItem(SEED_FLAG, "1");
        } catch {
          // ignore storage quota errors
        }
        schedulePrivateStudyNotesCloudPush();
      } catch {
        // ignore transient fetch error; will retry next load
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isCloudActive, authUser?.id, authUser?.email, schedulePrivateStudyNotesCloudPush]);

  const getPrivateStudyNote = useCallback(
    (topicId: string, track?: StudyTrack): StudyNote | undefined => {
      const targetTrack = track ?? activeTrack;
      const key = `${topicId}:${targetTrack}`;
      const rec = privateStudyNotesByKey[key];
      if (!rec) return undefined;
      return {
        id: `sn_private_${activeMemberId}_${topicId}_${targetTrack}`,
        topicId: rec.topicId,
        track: rec.track,
        assigneeId: activeMemberId,
        sections: rec.sections || [],
        updatedBy: activeMemberId,
        updatedAt: rec.updatedAt,
      };
    },
    [privateStudyNotesByKey, activeTrack, activeMemberId]
  );

  const persistPrivateStudyNoteRecord = useCallback(
    (record: PrivateStudyNoteRecord) => {
      const ownerId = authUser?.id || activeMemberId;
      if (!ownerId) return;
      const key = `${record.topicId}:${record.track}`;
      const nextMap: Record<string, PrivateStudyNoteRecord> = {
        ...privateStudyNotesRef.current,
        [key]: record,
      };
      privateStudyNotesRef.current = nextMap;
      setPrivateStudyNotesByKey(nextMap);
      writeLocalPrivateStudyNotes(ownerId, nextMap);
      schedulePrivateStudyNotesCloudPush();
    },
    [authUser?.id, activeMemberId, schedulePrivateStudyNotesCloudPush]
  );

  const updatePrivateStudyNoteSection = useCallback(
    (
      topicId: string,
      sectionId: string,
      contentHtml: string,
      summary?: string,
      title?: string,
      options?: {
        skipRevision?: boolean;
        previousHtmlOverride?: string;
        revisionId?: string;
        removeRevisionId?: string;
      }
    ) => {
      const key = `${topicId}:${activeTrack}`;
      const existing = privateStudyNotesRef.current[key];
      const now = new Date().toISOString();
      const baseSections: NoteSection[] =
        existing?.sections && existing.sections.length > 0
          ? existing.sections
          : [
              {
                id: sectionId,
                title: title || "Bài soạn riêng",
                contentHtml: "",
                updatedBy: activeMemberId,
                updatedAt: now,
                revisions: [],
              },
            ];

      const nextSections: NoteSection[] = baseSections.map((sec) => {
        if (sec.id !== sectionId) return sec;
        const prevHtml = options?.previousHtmlOverride ?? sec.contentHtml;
        const contentChanged = prevHtml !== contentHtml;
        const titleChanged = title !== undefined && title !== sec.title;
        const existingRevs = sec.revisions || [];
        let nextRevisions: NoteSectionRevision[] = existingRevs;

        if (options?.removeRevisionId) {
          nextRevisions = existingRevs.filter(
            (r) => r.id !== options.removeRevisionId
          );
        } else if ((contentChanged || titleChanged) && !options?.skipRevision) {
          const revSummary = summary?.trim() || "Cập nhật nội dung riêng";
          const revId =
            options?.revisionId ||
            `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          const revMemberName =
            activeMember?.shortName || activeMember?.fullName || "Admin";
          const revMemberColor = activeMember?.avatarColor || "#0f766e";

          if (
            options?.revisionId &&
            existingRevs.some((r) => r.id === options.revisionId)
          ) {
            nextRevisions = existingRevs.map((r) =>
              r.id === options.revisionId
                ? {
                    ...r,
                    memberId: activeMemberId,
                    memberName: revMemberName,
                    memberColor: revMemberColor,
                    editedAt: now,
                    summary: revSummary,
                    previousHtml: prevHtml,
                  }
                : r
            );
          } else {
            nextRevisions = [
              {
                id: revId,
                memberId: activeMemberId,
                memberName: revMemberName,
                memberColor: revMemberColor,
                editedAt: now,
                summary: revSummary,
                previousHtml: prevHtml,
              },
              ...existingRevs,
            ].slice(0, 5);
          }
        }

        return {
          ...sec,
          title: title !== undefined ? title : sec.title,
          contentHtml,
          updatedBy: activeMemberId,
          updatedAt: now,
          revisions: nextRevisions,
        };
      });

      persistPrivateStudyNoteRecord({
        topicId,
        track: activeTrack,
        sections: nextSections,
        updatedAt: now,
      });
    },
    [activeTrack, activeMemberId, activeMember, persistPrivateStudyNoteRecord]
  );

  const replacePrivateStudyNoteSections = useCallback(
    (topicId: string, sections: NoteSection[]) => {
      const now = new Date().toISOString();
      persistPrivateStudyNoteRecord({
        topicId,
        track: activeTrack,
        sections,
        updatedAt: now,
      });
    },
    [activeTrack, persistPrivateStudyNoteRecord]
  );

  const upsertStudyNote = useCallback(
    (note: StudyNote) => {
      setUserState((prev) => {
        const exists = prev.studyNotes.some(
          (n) => n.topicId === note.topicId && n.track === note.track
        );
        if (exists) {
          return {
            ...prev,
            studyNotes: prev.studyNotes.map((n) =>
              n.topicId === note.topicId && n.track === note.track ? note : n
            ),
          };
        }
        return { ...prev, studyNotes: [note, ...prev.studyNotes] };
      });
      void putCachedStudyNote(note);
      markLocalTableWrite("study_notes");
      void persistToCloud((client, userId) =>
        upsertStudyNoteRow(client, note, userId)
      );
    },
    [persistToCloud, markLocalTableWrite]
  );

  const createInitialStudyNote = useCallback(
    (topicId: string, track?: StudyTrack): StudyNote => {
      const targetTrack = track ?? activeTrack;
      const existing = stateRef.current.studyNotes.find(
        (n) => n.topicId === topicId && n.track === targetTrack
      );
      if (existing) return existing;

      const now = new Date().toISOString();
      const newNote: StudyNote = {
        id: `sn_${targetTrack}_${topicId}`,
        topicId,
        track: targetTrack,
        assigneeId: null,
        sections: DEFAULT_MEDICAL_NOTE_SECTIONS.map((s) => ({
          id: s.id,
          title: s.title,
          contentHtml: "",
          updatedBy: activeMemberId,
          updatedAt: now,
          revisions: [],
        })),
        updatedBy: activeMemberId,
        updatedAt: now,
      };
      upsertStudyNote(newNote);
      return newNote;
    },
    [activeTrack, activeMemberId, upsertStudyNote]
  );

  const updateStudyNoteSection = useCallback(
    (
      topicId: string,
      sectionId: string,
      contentHtml: string,
      summary?: string,
      title?: string,
      options?: {
        skipRevision?: boolean;
        previousHtmlOverride?: string;
        revisionId?: string;
        removeRevisionId?: string;
      }
    ) => {
      const base =
        stateRef.current.studyNotes.find(
          (n) => n.topicId === topicId && n.track === activeTrack
        ) || createInitialStudyNote(topicId, activeTrack);

      const now = new Date().toISOString();
      const nextSections: NoteSection[] = base.sections.map((sec) => {
        if (sec.id !== sectionId) return sec;
        const prevHtml = options?.previousHtmlOverride ?? sec.contentHtml;
        const contentChanged = prevHtml !== contentHtml;
        const titleChanged = title !== undefined && title !== sec.title;
        const existingRevs = sec.revisions || [];
        let nextRevisions: NoteSectionRevision[] = existingRevs;

        if (options?.removeRevisionId) {
          nextRevisions = existingRevs.filter(
            (r) => r.id !== options.removeRevisionId
          );
        } else if ((contentChanged || titleChanged) && !options?.skipRevision) {
          const revSummary = summary?.trim() || "Cập nhật nội dung";
          const revId =
            options?.revisionId ||
            `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          const revMemberName =
            activeMember?.shortName || activeMember?.fullName || "Thành viên";
          const revMemberColor = activeMember?.avatarColor || "#0f766e";

          if (
            options?.revisionId &&
            existingRevs.some((r) => r.id === options.revisionId)
          ) {
            nextRevisions = existingRevs.map((r) =>
              r.id === options.revisionId
                ? {
                    ...r,
                    memberId: activeMemberId,
                    memberName: revMemberName,
                    memberColor: revMemberColor,
                    editedAt: now,
                    summary: revSummary,
                    previousHtml: prevHtml,
                  }
                : r
            );
          } else {
            nextRevisions = [
              {
                id: revId,
                memberId: activeMemberId,
                memberName: revMemberName,
                memberColor: revMemberColor,
                editedAt: now,
                summary: revSummary,
                previousHtml: prevHtml,
              },
              ...existingRevs,
            ].slice(0, 5);
          }
        }

        return {
          ...sec,
          title: title !== undefined ? title : sec.title,
          contentHtml,
          updatedBy: activeMemberId,
          updatedAt: now,
          revisions: nextRevisions,
        };
      });

      upsertStudyNote({
        ...base,
        sections: nextSections,
        updatedBy: activeMemberId,
        updatedAt: now,
      });
    },
    [
      activeTrack,
      activeMemberId,
      activeMember,
      createInitialStudyNote,
      upsertStudyNote,
    ]
  );

  const addStudyNoteSection = useCallback(
    (topicId: string, title: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      const base =
        stateRef.current.studyNotes.find(
          (n) => n.topicId === topicId && n.track === activeTrack
        ) || createInitialStudyNote(topicId, activeTrack);
      const now = new Date().toISOString();
      const newSec: NoteSection = {
        id: `sec_${Date.now()}`,
        title: trimmed,
        contentHtml: "",
        updatedBy: activeMemberId,
        updatedAt: now,
        revisions: [],
      };
      upsertStudyNote({
        ...base,
        sections: [...base.sections, newSec],
        updatedBy: activeMemberId,
        updatedAt: now,
      });
    },
    [activeTrack, activeMemberId, createInitialStudyNote, upsertStudyNote]
  );

  const deleteStudyNoteSection = useCallback(
    (topicId: string, sectionId: string) => {
      const base = stateRef.current.studyNotes.find(
        (n) => n.topicId === topicId && n.track === activeTrack
      );
      if (!base) return;
      const now = new Date().toISOString();
      upsertStudyNote({
        ...base,
        sections: base.sections.filter((s) => s.id !== sectionId),
        updatedBy: activeMemberId,
        updatedAt: now,
      });
    },
    [activeTrack, activeMemberId, upsertStudyNote]
  );

  const reorderStudyNoteSection = useCallback(
    (topicId: string, sectionId: string, direction: "up" | "down") => {
      const base = stateRef.current.studyNotes.find(
        (n) => n.topicId === topicId && n.track === activeTrack
      );
      if (!base) return;
      const idx = base.sections.findIndex((s) => s.id === sectionId);
      if (idx < 0) return;
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= base.sections.length) return;
      const nextSections = [...base.sections];
      const [moved] = nextSections.splice(idx, 1);
      nextSections.splice(targetIdx, 0, moved);
      const now = new Date().toISOString();
      upsertStudyNote({
        ...base,
        sections: nextSections,
        updatedBy: activeMemberId,
        updatedAt: now,
      });
    },
    [activeTrack, activeMemberId, upsertStudyNote]
  );

  const replaceStudyNoteSections = useCallback(
    (topicId: string, sections: NoteSection[]) => {
      const base =
        stateRef.current.studyNotes.find(
          (n) => n.topicId === topicId && n.track === activeTrack
        ) || createInitialStudyNote(topicId, activeTrack);
      const now = new Date().toISOString();
      upsertStudyNote({
        ...base,
        sections,
        updatedBy: activeMemberId,
        updatedAt: now,
      });
    },
    [activeTrack, activeMemberId, createInitialStudyNote, upsertStudyNote]
  );

  const setStudyNoteAssignee = useCallback(
    (topicId: string, assigneeId: string | null) => {
      const base =
        stateRef.current.studyNotes.find(
          (n) => n.topicId === topicId && n.track === activeTrack
        ) || createInitialStudyNote(topicId, activeTrack);
      const now = new Date().toISOString();
      upsertStudyNote({
        ...base,
        assigneeId,
        // Freeze current exam assignee on first independent edit so future changes stay decoupled
        examAssigneeId:
          base.examAssigneeId !== undefined
            ? base.examAssigneeId
            : base.assigneeId ?? null,
        updatedBy: activeMemberId,
        updatedAt: now,
      });
    },
    [activeTrack, activeMemberId, createInitialStudyNote, upsertStudyNote]
  );

  const setExamTopicAssignee = useCallback(
    (topicId: string, assigneeId: string | null) => {
      const base =
        stateRef.current.studyNotes.find(
          (n) => n.topicId === topicId && n.track === activeTrack
        ) || createInitialStudyNote(topicId, activeTrack);
      const now = new Date().toISOString();
      upsertStudyNote({
        ...base,
        examAssigneeId: assigneeId,
        updatedBy: activeMemberId,
        updatedAt: now,
      });
    },
    [activeTrack, activeMemberId, createInitialStudyNote, upsertStudyNote]
  );

  // Used when setting deadlines so both study note & exam question bank share the same default assignee
  const setDefaultTopicAssignees = useCallback(
    (topicId: string, assigneeId: string | null) => {
      const base =
        stateRef.current.studyNotes.find(
          (n) => n.topicId === topicId && n.track === activeTrack
        ) || createInitialStudyNote(topicId, activeTrack);
      const now = new Date().toISOString();
      upsertStudyNote({
        ...base,
        assigneeId,
        examAssigneeId: assigneeId,
        updatedBy: activeMemberId,
        updatedAt: now,
      });
    },
    [activeTrack, activeMemberId, createInitialStudyNote, upsertStudyNote]
  );

  const getStudyNoteDeadline = useCallback(
    (topicId: string): string | null => {
      const sharedId = `te_dl_note_${topicId}_${activeTrack}`;
      const prefix = `${sharedId}_`;
      const found =
        state.timelineEvents.find(
          (ev) => (ev.track || "ngoai") === activeTrack && ev.id === sharedId
        ) ||
        state.timelineEvents.find(
          (ev) =>
            (ev.track || "ngoai") === activeTrack && ev.id.startsWith(prefix)
        );
      return found?.startDate || null;
    },
    [state.timelineEvents, activeTrack]
  );

  const setStudyNoteDeadline = useCallback(
    (topicId: string, deadlineISO: string | null) => {
      const cleanDate = deadlineISO?.trim() || null;
      const sharedId = `te_dl_note_${topicId}_${activeTrack}`;
      const legacyPrefix = `${sharedId}_`;
      const legacyEventIds = stateRef.current.timelineEvents
        .filter(
          (ev) =>
            (ev.track || "ngoai") === activeTrack &&
            ev.id.startsWith(legacyPrefix)
        )
        .map((ev) => ev.id);
      const topic = stateRef.current.topics.find((t) => t.id === topicId);
      const section = topic
        ? stateRef.current.sections.find((s) => s.id === topic.sectionId)
        : undefined;
      const linkedEvent: TimelineEvent | null = cleanDate
        ? {
            id: sharedId,
            title: `Deadline bài soạn: ${topic?.title || topicId}`,
            category: "study",
            startDate: cleanDate,
            endDate: cleanDate,
            timeSlot: "all_day",
            note: `topic:${topicId}`,
            subjectId: section?.subjectId || null,
            track: activeTrack,
            createdBy: activeMemberId,
          }
        : null;

      const linkedPapers = stateRef.current.examPapers.filter(
        (p) =>
          p.topicId === topicId &&
          (!p.track || p.track === activeTrack)
      );
      const examReviewDate = cleanDate ? addDaysISO(cleanDate, -3) : null;
      const updatedPapers = linkedPapers.map((p) => ({
        ...p,
        reviewDate: examReviewDate,
      }));
      const updatedPaperMap = new Map(updatedPapers.map((p) => [p.id, p]));

      setUserState((prev) => {
        const filteredEvents = prev.timelineEvents.filter(
          (ev) => ev.id !== sharedId && !legacyEventIds.includes(ev.id)
        );
        return {
          ...prev,
          timelineEvents: linkedEvent
            ? [...filteredEvents, linkedEvent]
            : filteredEvents,
          examPapers:
            updatedPaperMap.size > 0
              ? prev.examPapers.map((p) => updatedPaperMap.get(p.id) || p)
              : prev.examPapers,
        };
      });

      void persistToCloud(
        async (client, userId) => {
          for (const oldId of legacyEventIds) {
            await deleteTimelineEventRow(client, oldId);
          }
          if (linkedEvent) {
            await upsertTimelineEventRow(client, linkedEvent, userId);
          } else {
            await deleteTimelineEventRow(client, sharedId);
          }
          for (const paper of updatedPapers) {
            await upsertExamPaperRow(client, paper, userId);
          }
        },
        updatedPapers.length > 0 ? ["timeline_events", "exam_papers"] : ["timeline_events"]
      );
    },
    [activeMemberId, activeTrack, persistToCloud]
  );

  const removeMember = useCallback(
    async (memberId: string): Promise<{ error: string | null }> => {
      if (memberId === activeMemberId) {
        return { error: "Không thể tự xóa tài khoản đang đăng nhập." };
      }
      const target = stateRef.current.members.find((m) => m.id === memberId);
      if (!target) {
        return { error: "Không tìm thấy thành viên." };
      }
      if (target.role === "super_admin") {
        const superCount = stateRef.current.members.filter(
          (m) => m.role === "super_admin"
        ).length;
        if (superCount <= 1) {
          return { error: "Không thể xóa Quản trị tối cao duy nhất của nhóm." };
        }
      }
      const adminCount = stateRef.current.members.filter(
        (m) => m.role === "super_admin" || m.role === "track_admin"
      ).length;
      if (
        (target.role === "super_admin" || target.role === "track_admin") &&
        adminCount <= 1
      ) {
        return { error: "Nhóm phải có ít nhất 1 Quản trị viên (Admin)." };
      }

      setUserState((prev) => ({
        ...prev,
        members: prev.members.filter((m) => m.id !== memberId),
        progress: prev.progress.filter((p) => p.userId !== memberId),
      }));

      if (isCloudActive) {
        const client = getSupabaseClient();
        if (!client) {
          return { error: "Không tìm thấy Supabase client." };
        }
        try {
          await deleteProfileRow(client, memberId);
        } catch (err) {
          await refreshCloudState();
          return {
            error:
              err instanceof Error ? err.message : "Không thể xóa thành viên.",
          };
        }
      }
      return { error: null };
    },
    [activeMemberId, isCloudActive, refreshCloudState]
  );

  const createMemberAccount = useCallback(
    async (input: {
      email: string;
      password: string;
      fullName: string;
      shortName: string;
      role: MemberRole;
      track: StudyTrack;
      avatarColor: string;
    }): Promise<{ error: string | null }> => {
      if (isCloudActive) {
        const client = getSupabaseClient();
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
        const supabaseAnonKey =
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
        if (!client || !supabaseUrl || !supabaseAnonKey) {
          return { error: "Chưa cấu hình đầy đủ Supabase." };
        }
        const res = await createInvitedMemberAccount(
          client,
          supabaseUrl,
          supabaseAnonKey,
          input
        );
        if (!res.error) {
          await refreshCloudState();
        }
        return res;
      }

      const newMember: MemberProfile = {
        id: `m_${Date.now()}`,
        fullName: input.fullName.trim(),
        shortName: input.shortName.trim(),
        avatarColor: input.avatarColor,
        role: input.role,
        track: input.track,
        targetSpecialty: "",
      };
      setUserState((prev) => ({
        ...prev,
        members: [...prev.members, newMember],
      }));
      return { error: null };
    },
    [isCloudActive, refreshCloudState]
  );

  const updateSettings = useCallback(
    (settings: WorkspaceSettings) => {
      setUserState((prev) => ({ ...prev, settings }));
      void persistToCloud((client) => upsertSettingsRow(client, settings), ["workspace_settings"]);
    },
    [persistToCloud]
  );

  const exportJsonBackup = useCallback(() => {
    return JSON.stringify(state, null, 2);
  }, [state]);

  const importJsonBackup = useCallback((jsonStr: string): boolean => {
    try {
      const parsed = JSON.parse(jsonStr) as AppState;
      if (!parsed?.members || !parsed?.subjects || !parsed?.topics) {
        return false;
      }
      setUserState({
        ...createSeedState(),
        ...parsed,
        examPapers: parsed.examPapers || [],
        timelineEvents: parsed.timelineEvents || [],
        studyNotes: parsed.studyNotes || [],
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  const resetDemoData = useCallback(() => {
    if (isCloudActive) return;
    const fresh = createSeedState();
    setUserState(fresh);
  }, [isCloudActive]);


  const syncDiffToCloud = useCallback(
    (prev: AppState, next: AppState) => {
      void persistToCloud(async (client, userId) => {
        // Timeline events
        if (prev.timelineEvents !== next.timelineEvents) {
          markLocalTableWrite("timeline_events");
          const prevMap = new Map(prev.timelineEvents.map((e) => [e.id, e]));
          const nextMap = new Map(next.timelineEvents.map((e) => [e.id, e]));
          for (const [id, ev] of nextMap) {
            if (prevMap.get(id) !== ev) {
              await upsertTimelineEventRow(client, ev, userId);
            }
          }
          for (const id of prevMap.keys()) {
            if (!nextMap.has(id)) {
              await deleteTimelineEventRow(client, id);
            }
          }
        }
        // Resources
        if (prev.resources !== next.resources) {
          markLocalTableWrite("resources");
          const prevMap = new Map(prev.resources.map((r) => [r.id, r]));
          const nextMap = new Map(next.resources.map((r) => [r.id, r]));
          for (const [id, res] of nextMap) {
            if (!prevMap.has(id)) {
              await insertResourceRow(client, res, userId);
            } else if (prevMap.get(id) !== res) {
              await updateResourceRow(client, res);
            }
          }
          for (const id of prevMap.keys()) {
            if (!nextMap.has(id)) {
              await deleteResourceRow(client, id);
            }
          }
        }
        // Topic-resource links
        if (prev.topicResources !== next.topicResources) {
          markLocalTableWrite("topic_resources");
          const key = (tr: { topicId: string; resourceId: string }) =>
            `${tr.topicId}::${tr.resourceId}`;
          const prevMap = new Map(prev.topicResources.map((tr) => [key(tr), tr]));
          const nextMap = new Map(next.topicResources.map((tr) => [key(tr), tr]));
          for (const [k, tr] of nextMap) {
            if (prevMap.get(k) !== tr) {
              await upsertTopicResourceRow(client, tr);
            }
          }
          for (const [k, tr] of prevMap) {
            if (!nextMap.has(k)) {
              await deleteTopicResourceRow(client, tr.topicId, tr.resourceId);
            }
          }
        }
        // Exam papers
        if (prev.examPapers !== next.examPapers) {
          markLocalTableWrite("exam_papers");
          const prevMap = new Map(prev.examPapers.map((ep) => [ep.id, ep]));
          const nextMap = new Map(next.examPapers.map((ep) => [ep.id, ep]));
          for (const [id, ep] of nextMap) {
            if (prevMap.get(id) !== ep) {
              await upsertExamPaperRow(client, ep, userId);
            }
          }
          for (const id of prevMap.keys()) {
            if (!nextMap.has(id)) {
              await deleteExamPaperRow(client, id);
            }
          }
        }
        // Phases
        if (prev.phases !== next.phases) {
          markLocalTableWrite("study_phases");
          const prevMap = new Map(prev.phases.map((ph) => [ph.id, ph]));
          const nextMap = new Map(next.phases.map((ph) => [ph.id, ph]));
          for (const [id, ph] of nextMap) {
            if (prevMap.get(id) !== ph) {
              await upsertPhaseRow(client, ph);
            }
          }
          for (const id of prevMap.keys()) {
            if (!nextMap.has(id)) {
              await deletePhaseRow(client, id);
            }
          }
        }
        // Topics
        if (prev.topics !== next.topics) {
          markLocalTableWrite("topics");
          const prevMap = new Map(prev.topics.map((t) => [t.id, t]));
          const nextMap = new Map(next.topics.map((t) => [t.id, t]));
          for (const [id, t] of nextMap) {
            if (!prevMap.has(id)) {
              await insertTopicRow(client, t);
            } else if (prevMap.get(id) !== t) {
              await updateTopicRow(client, t.id, {
                title: t.title,
                sectionId: t.sectionId,
                priority: t.priority,
                lecturerTag: t.lecturerTag,
                studyTip: t.studyTip,
                sprintId: t.sprintId,
              });
            }
          }
          for (const id of prevMap.keys()) {
            if (!nextMap.has(id)) {
              await deleteTopicRow(client, id);
            }
          }
        }
        // Sections
        if (prev.sections !== next.sections) {
          markLocalTableWrite("sections");
          const prevMap = new Map(prev.sections.map((s) => [s.id, s]));
          const nextMap = new Map(next.sections.map((s) => [s.id, s]));
          for (const [id, s] of nextMap) {
            if (!prevMap.has(id)) {
              await insertSectionRow(client, s);
            } else if (prevMap.get(id) !== s) {
              await updateSectionRow(client, s.id, s.name);
            }
          }
          for (const id of prevMap.keys()) {
            if (!nextMap.has(id)) {
              await deleteSectionRow(client, id);
            }
          }
        }
        // Progress
        if (prev.progress !== next.progress) {
          markLocalTableWrite("user_topic_progress");
          const pKey = (r: UserTopicProgress) => `${r.userId}::${r.topicId}`;
          const prevMap = new Map(prev.progress.map((r) => [pKey(r), r]));
          for (const row of next.progress) {
            if (prevMap.get(pKey(row)) !== row) {
              await upsertProgressRow(client, row);
            }
          }
        }
        // Settings
        if (prev.settings !== next.settings) {
          markLocalTableWrite("workspace_settings");
          await upsertSettingsRow(client, next.settings);
        }
      });
    },
    [persistToCloud, markLocalTableWrite]
  );

  const undoLastAction = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const prevSnapshot = stack[stack.length - 1];
    const current = stateRef.current;
    undoStackRef.current = stack.slice(0, -1);
    redoStackRef.current = [...redoStackRef.current.slice(-34), current];
    setUndoDepth(undoStackRef.current.length);
    setRedoDepth(redoStackRef.current.length);
    setState(prevSnapshot);
    syncDiffToCloud(current, prevSnapshot);
    flashUndoToast("Đã hoàn tác thao tác gần nhất (Ctrl+Z)");
  }, [syncDiffToCloud, flashUndoToast]);

  const redoLastAction = useCallback(() => {
    const stack = redoStackRef.current;
    if (stack.length === 0) return;
    const nextSnapshot = stack[stack.length - 1];
    const current = stateRef.current;
    redoStackRef.current = stack.slice(0, -1);
    undoStackRef.current = [...undoStackRef.current.slice(-34), current];
    setUndoDepth(undoStackRef.current.length);
    setRedoDepth(redoStackRef.current.length);
    setState(nextSnapshot);
    syncDiffToCloud(current, nextSnapshot);
    flashUndoToast("Đã làm lại thao tác (Ctrl+Y)");
  }, [syncDiffToCloud, flashUndoToast]);

  const value: StoreContextValue = {
    state,
    isHydrated,
    isSupabaseReady,
    localPreviewMode,
    enterLocalPreview,
    exitLocalPreview,
    authUser,
    authLoading,
    profileMissing,
    syncStatus,
    syncError,
    isCloudEmpty,
    activeMemberId,
    activeMember,
    setActiveMemberId,
    activeTrack,
    setActiveTrack,
    isSuperAdmin,
    isTrackAdmin,
    canManageTrackMembers,
    trackMembers,
    mySubjects,
    mySections,
    myTopics,
    visibleExamPapers,
    visibleTimelineEvents,
    visiblePhases,
    visibleSprints,
    visibleSessions,
    visibleResources,
    visibleClinicQuestions,
    trackStudyNotes,
    quizBank,
    quizSyncing,
    quizSyncError,
    quizAttemptsVersion,
    accountDataVersion,
    onlinePresence,
    syncQuizBankFromCloud,
    syncPersonalQuizAttemptsFromCloud,
    saveQuizToBank,
    removeQuizFromBank,
    updateMySyllabusSubjects,
    resetMySyllabusCustomizations,
    updateMemberSyncPrefs,
    darkMode,
    toggleDarkMode,
    mobileMode,
    toggleMobileMode,
    canUndo: undoDepth > 0,
    canRedo: redoDepth > 0,
    undoCount: undoDepth,
    undoToast,
    undoLastAction,
    redoLastAction,
    commandOpen,
    setCommandOpen,
    previewResource,
    setPreviewResource,
    signIn,
    signOut,
    changePassword,
    syncSeedToCloud,
    refreshCloudState,
    addLocalMember,
    getProgress,
    updateTopicStatus,
    markTopicReviewed,
    updatePersonalNote,
    addTopic,
    updateTopic,
    importTopicsToSection,
    assignTopicToSprint,
    deleteTopic,
    addSection,
    updateSection,
    deleteSection,
    addResource,
    linkResourceToTopic,
    unlinkResourceFromTopic,
    updateResource,
    deleteResource,
    addPhase,
    updatePhase,
    deletePhase,
    addSprint,
    updateSprint,
    deleteSprint,
    upsertSession,
    deleteSession,
    addExamPaper,
    importExamPapers,
    updateExamPaper,
    deleteExamPaper,
    getExamDeadline,
    setExamDeadline,
    addTimelineEvent,
    updateTimelineEvent,
    deleteTimelineEvent,
    addClinicQuestion,
    updateClinicQuestion,
    updateClinicQuestionAssignee,
    resolveClinicQuestion,
    reopenClinicQuestion,
    deleteClinicQuestion,
    getStudyNote,
    upsertStudyNote,
    createInitialStudyNote,
    updateStudyNoteSection,
    addStudyNoteSection,
    deleteStudyNoteSection,
    reorderStudyNoteSection,
    replaceStudyNoteSections,
    getPrivateStudyNote,
    updatePrivateStudyNoteSection,
    replacePrivateStudyNoteSections,
    setStudyNoteAssignee,
    setExamTopicAssignee,
    setDefaultTopicAssignees,
    setStudyNoteDeadline,
    getStudyNoteDeadline,
    updateMemberProfile,
    removeMember,
    createMemberAccount,
    updateSettings,
    exportJsonBackup,
    importJsonBackup,
    resetDemoData,
  };

  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error("useStore must be used inside StoreProvider");
  }
  return ctx;
}

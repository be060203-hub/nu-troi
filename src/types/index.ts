export type SubjectCategory = "chuyen_nganh" | "co_so" | "toan";

export type StudyTrack = "noi" | "ngoai" | "y5";

export type ResourceTrack = "noi" | "ngoai" | "y5" | "both";

export type ReferenceTier = "primary" | "secondary";

export type MemberRole = "super_admin" | "track_admin" | "member";

export type TopicPriority = "high" | "medium" | "low";

export type ProgressStatus =
  | "not_started"
  | "in_progress"
  | "round_1"
  | "round_2"
  | "mastered"
  | "needs_review";

export type SyncStatus = "idle" | "syncing" | "synced" | "error";

export type ResourceType =
  | "book"
  | "slide"
  | "senior_note"
  | "guideline"
  | "video"
  | "past_exam";

export type ExamPaperStatus = "upcoming" | "in_progress" | "reviewed";

export type ExamScope = "full" | "topic";

export type TimelineEventCategory =
  | "exam"
  | "school"
  | "meeting"
  | "study"
  | "milestone";

export type TimelineTimeSlot = "all_day" | "morning" | "afternoon";

export interface MemberSyllabusPrefs {
  selectedSubjectIds: string[];
  hiddenSectionIds: string[];
  hiddenTopicIds: string[];
  topicOverrides: Record<
    string,
    Partial<Pick<Topic, "title" | "priority" | "lecturerTag" | "studyTip">>
  >;
  sectionOverrides: Record<string, string>;
}

export interface PrivateStudyNoteRecord {
  topicId: string;
  track: StudyTrack;
  sections: NoteSection[];
  updatedAt: string;
}

export interface AccountSyncPayload {
  roadmap?: unknown;
  roadmapUpdatedAt?: string;
  customOrders?: Record<string, string[]>;
  customOrdersUpdatedAt?: string;
  memberHighlightColors?: Record<string, string>;
  memberHighlightColorsUpdatedAt?: string;
  googleDriveConfig?: {
    clientId: string;
    folderId: string;
    shareAnyoneWithLink: boolean;
  };
  googleDriveConfigUpdatedAt?: string;
  quizAttempts?: Record<string, unknown>;
  quizAttemptsUpdatedAt?: string;
  privateStudyNotes?: Record<string, PrivateStudyNoteRecord>;
  privateStudyNotesUpdatedAt?: string;
  updatedAt?: string;
}

export interface MemberSyncPrefs {
  syncExams: boolean;
  syncTimeline: boolean;
  syncLibrary: boolean;
  syncAllMembers: boolean;
  syncedMemberIds: string[];
  accountSync?: AccountSyncPayload;
}

export interface MemberProfile {
  id: string;
  fullName: string;
  shortName: string;
  avatarColor: string;
  role: MemberRole;
  track: StudyTrack;
  targetSpecialty: string;
  syllabusPrefs?: MemberSyllabusPrefs;
  syncPrefs?: MemberSyncPrefs;
}

export interface Subject {
  id: string;
  name: string;
  category: SubjectCategory;
  description: string;
  sortOrder: number;
}

export interface Section {
  id: string;
  subjectId: string;
  name: string;
  track?: ResourceTrack;
  ownerId?: string | null;
  sortOrder: number;
}

export interface Topic {
  id: string;
  sectionId: string;
  title: string;
  priority: TopicPriority;
  lecturerTag?: string;
  sprintId?: string | null;
  studyTip?: string;
  track?: ResourceTrack;
  ownerId?: string | null;
  sortOrder: number;
}

export interface UserTopicProgress {
  userId: string;
  topicId: string;
  status: ProgressStatus;
  reviewCount: number;
  lastReviewedAt?: string | null;
  nextReviewAt?: string | null; // YYYY-MM-DD
  personalNote: string;
}

export interface Resource {
  id: string;
  title: string;
  resourceType: ResourceType;
  driveUrl: string;
  subjectId: string | null;
  examYear?: number | null;
  sourceLabel: string;
  track?: ResourceTrack;
  referenceTier?: ReferenceTier;
  createdBy: string;
  createdAt: string;
}

export interface TopicResource {
  topicId: string;
  resourceId: string;
  pageHint: string;
}

export interface StudyPhase {
  id: string;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  description: string;
  track?: StudyTrack;
  sortOrder: number;
}

export interface WeeklySprint {
  id: string;
  phaseId: string;
  weekNumber: number;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  goal: string;
  track?: StudyTrack;
}

export interface GroupSession {
  id: string;
  sprintId: string;
  title: string;
  scheduledAt: string; // ISO
  hostId: string;
  agenda: string;
  meetingNotes: string;
  track?: StudyTrack;
}

export interface ClinicQuestion {
  id: string;
  topicId: string | null;
  subjectId: string | null;
  question: string;
  targetLecturer: string;
  assignedTo?: string | null;
  track?: StudyTrack;
  status: "pending" | "resolved";
  answer: string;
  askedBy: string;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface WorkspaceSettings {
  groupName: string;
  examDate: string; // YYYY-MM-DD
  examDateNoi?: string; // YYYY-MM-DD
  srIntervals: number[];
}

export interface NoteSectionRevision {
  id: string;
  memberId: string;
  memberName: string;
  memberColor: string;
  editedAt: string;
  summary: string;
  previousHtml: string;
}

export interface NoteSection {
  id: string;
  title: string;
  contentHtml: string;
  updatedBy?: string | null;
  updatedAt?: string | null;
  revisions: NoteSectionRevision[];
}

export interface StudyNote {
  id: string;
  topicId: string;
  track: StudyTrack;
  assigneeId?: string | null;
  examAssigneeId?: string | null;
  sections: NoteSection[];
  updatedBy?: string | null;
  updatedAt: string;
}

export interface ExamPaper {
  id: string;
  title: string;
  subjectId: string | null;
  year?: number | null;
  fileUrl: string;
  reviewDate?: string | null; // YYYY-MM-DD
  reviewTime?: string | null; // HH:mm
  status: ExamPaperStatus;
  examScope: ExamScope;
  topicId?: string | null;
  topicLabel?: string | null;
  notes: string;
  track?: StudyTrack;
  createdBy: string;
  createdAt: string;
}

export interface TimelineEvent {
  id: string;
  title: string;
  category: TimelineEventCategory;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  timeSlot?: TimelineTimeSlot;
  note: string;
  subjectId?: string | null;
  track?: StudyTrack;
  createdBy?: string | null;
}

export interface OnlineDeviceSession {
  sessionId: string;
  deviceId: string;
  memberId: string;
  deviceType: "desktop" | "mobile" | "tablet";
  deviceLabel: string;
  currentPath: string;
  onlineSince: string;
  lastActiveAt: string;
}

export interface MemberPresenceDevice {
  deviceId: string;
  deviceType: "desktop" | "mobile" | "tablet";
  deviceLabel: string;
  tabCount: number;
  currentPath: string;
  lastActiveAt: string;
}

export interface MemberPresenceSummary {
  memberId: string;
  isOnline: boolean;
  deviceCount: number;
  tabCount: number;
  devices: MemberPresenceDevice[];
}

export interface AppState {
  members: MemberProfile[];
  subjects: Subject[];
  sections: Section[];
  topics: Topic[];
  progress: UserTopicProgress[];
  resources: Resource[];
  topicResources: TopicResource[];
  phases: StudyPhase[];
  sprints: WeeklySprint[];
  sessions: GroupSession[];
  clinicQuestions: ClinicQuestion[];
  examPapers: ExamPaper[];
  timelineEvents: TimelineEvent[];
  studyNotes: StudyNote[];
  settings: WorkspaceSettings;
}

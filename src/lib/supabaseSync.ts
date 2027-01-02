import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AppState,
  ClinicQuestion,
  ExamPaper,
  ExamPaperStatus,
  ExamScope,
  GroupSession,
  MemberProfile,
  MemberRole,
  NoteSection,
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
  SubjectCategory,
  TimelineEvent,
  TimelineEventCategory,
  TimelineTimeSlot,
  Topic,
  TopicPriority,
  TopicResource,
  UserTopicProgress,
  WeeklySprint,
  MemberPresenceSummary,
  OnlineDeviceSession,
  WorkspaceSettings,
} from "@/types";
import { normalizeSyllabusPrefs, normalizeSyncPrefs } from "@/lib/utils";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function safeUuid(val?: string | null, fallback?: string | null): string | null {
  if (val && UUID_REGEX.test(val)) return val;
  if (fallback && UUID_REGEX.test(fallback)) return fallback;
  return null;
}

function throwIfError(error: { message: string } | null, context: string) {
  if (error) {
    throw new Error(`[Supabase ${context}] ${error.message}`);
  }
}

function normalizeRole(raw?: string | null): MemberRole {
  if (raw === "super_admin") return "super_admin";
  if (raw === "track_admin" || raw === "admin") return "track_admin";
  return "member";
}

function normalizeStudyTrack(raw?: string | null): StudyTrack {
  if (raw === "noi") return "noi";
  if (raw === "y5") return "y5";
  return "ngoai";
}

function normalizeResourceTrack(raw?: string | null): ResourceTrack {
  if (raw === "noi" || raw === "ngoai" || raw === "y5") return raw;
  return "both";
}

const CLINIC_ASSIGNEE_TAG_RE = /\[assignee:([^\]]+)\]\s*/;
const CLINIC_TRACK_TAG_RE = /\[track:(noi|ngoai|y5)\]\s*/;

const EXAM_ASSIGNEE_META_SECTION_ID = "__meta_exam_assignee__";

function encodeStudyNoteSections(
  sections: NoteSection[],
  examAssigneeId?: string | null
): NoteSection[] {
  const clean = (Array.isArray(sections) ? sections : []).filter(
    (s) => s.id !== EXAM_ASSIGNEE_META_SECTION_ID
  );
  if (examAssigneeId === undefined) return clean;
  return [
    ...clean,
    {
      id: EXAM_ASSIGNEE_META_SECTION_ID,
      title: "",
      contentHtml: examAssigneeId ? examAssigneeId.trim() : "",
      revisions: [],
    },
  ];
}

function decodeStudyNoteSections(raw: unknown): {
  sections: NoteSection[];
  examAssigneeId?: string | null;
} {
  if (!Array.isArray(raw)) {
    return { sections: [] };
  }
  const sections: NoteSection[] = [];
  let examAssigneeId: string | null | undefined = undefined;
  for (const item of raw as NoteSection[]) {
    if (item && item.id === EXAM_ASSIGNEE_META_SECTION_ID) {
      const val = typeof item.contentHtml === "string" ? item.contentHtml.trim() : "";
      examAssigneeId = val || null;
    } else if (item) {
      sections.push(item);
    }
  }
  return { sections, examAssigneeId };
}

export function encodeClinicTarget(
  targetLecturer: string,
  assignedTo?: string | null,
  track?: StudyTrack | null
): string {
  const clean = (targetLecturer || "")
    .replace(CLINIC_ASSIGNEE_TAG_RE, "")
    .replace(CLINIC_TRACK_TAG_RE, "")
    .trim();
  const prefixes: string[] = [];
  if (track === "noi" || track === "ngoai" || track === "y5") {
    prefixes.push(`[track:${track}]`);
  }
  if (assignedTo && assignedTo.trim()) {
    prefixes.push(`[assignee:${assignedTo.trim()}]`);
  }
  return prefixes.length > 0 ? `${prefixes.join(" ")} ${clean}`.trim() : clean;
}

export function decodeClinicTarget(raw?: string | null): {
  targetLecturer: string;
  assignedTo: string | null;
  track?: StudyTrack;
} {
  let str = (raw || "").trim();
  let assignedTo: string | null = null;
  let track: StudyTrack | undefined = undefined;

  const trackMatch = str.match(CLINIC_TRACK_TAG_RE);
  if (trackMatch) {
    track = trackMatch[1] as StudyTrack;
    str = str.replace(CLINIC_TRACK_TAG_RE, "").trim();
  }
  const assigneeMatch = str.match(CLINIC_ASSIGNEE_TAG_RE);
  if (assigneeMatch) {
    assignedTo = assigneeMatch[1].trim() || null;
    str = str.replace(CLINIC_ASSIGNEE_TAG_RE, "").trim();
  }

  return {
    targetLecturer: str,
    assignedTo,
    track,
  };
}

const LIGHTWEIGHT_PROFILE_COLUMNS =
  "id, full_name, short_name, avatar_color, role, track, target_specialty, syllabus_prefs, created_at";

const STUDY_NOTE_META_COLUMNS =
  "id, topic_id, track, assignee_id, updated_by, updated_at";

const STUDY_NOTE_CHUNK_SIZE = 35;

export function mapProfileRow(
  r: Record<string, unknown>,
  syncPrefs?: MemberProfile["syncPrefs"]
): MemberProfile {
  return {
    id: String(r.id),
    fullName: String(r.full_name ?? ""),
    shortName: String(r.short_name ?? ""),
    avatarColor: (r.avatar_color as string | null) || "#0f766e",
    role: normalizeRole(r.role as string | null),
    track: normalizeStudyTrack(r.track as string | null),
    targetSpecialty: (r.target_specialty as string | null) || "",
    syllabusPrefs: normalizeSyllabusPrefs(
      r.syllabus_prefs as MemberProfile["syllabusPrefs"]
    ),
    syncPrefs,
  };
}

function mapSubjectRow(r: Record<string, unknown>): Subject {
  return {
    id: String(r.id),
    name: String(r.name ?? ""),
    category: r.category as SubjectCategory,
    description: (r.description as string | null) || "",
    sortOrder: typeof r.sort_order === "number" ? r.sort_order : 0,
  };
}

function mapSectionRow(r: Record<string, unknown>): Section {
  return {
    id: String(r.id),
    subjectId: String(r.subject_id ?? ""),
    name: String(r.name ?? ""),
    track: normalizeResourceTrack(r.track as string | null),
    ownerId: (r.owner_id as string | null) || null,
    sortOrder: typeof r.sort_order === "number" ? r.sort_order : 0,
  };
}

function mapTopicRow(r: Record<string, unknown>): Topic {
  return {
    id: String(r.id),
    sectionId: String(r.section_id ?? ""),
    title: String(r.title ?? ""),
    priority: ((r.priority as string | null) || "medium") as TopicPriority,
    lecturerTag: (r.lecturer_tag as string | null) || undefined,
    sprintId: (r.sprint_id as string | null) || null,
    studyTip: (r.study_tip as string | null) || undefined,
    track: normalizeResourceTrack(r.track as string | null),
    ownerId: (r.owner_id as string | null) || null,
    sortOrder: typeof r.sort_order === "number" ? r.sort_order : 0,
  };
}

function mapProgressRow(r: Record<string, unknown>): UserTopicProgress {
  return {
    userId: String(r.user_id ?? ""),
    topicId: String(r.topic_id ?? ""),
    status: ((r.status as string | null) || "not_started") as ProgressStatus,
    reviewCount: typeof r.review_count === "number" ? r.review_count : 0,
    lastReviewedAt: r.last_reviewed_at
      ? String(r.last_reviewed_at).slice(0, 10)
      : null,
    nextReviewAt: r.next_review_at
      ? String(r.next_review_at).slice(0, 10)
      : null,
    personalNote: (r.personal_note as string | null) || "",
  };
}

function mapResourceRow(r: Record<string, unknown>): Resource {
  return {
    id: String(r.id),
    title: String(r.title ?? ""),
    resourceType: r.resource_type as ResourceType,
    driveUrl: String(r.drive_url ?? ""),
    subjectId: (r.subject_id as string | null) || null,
    examYear: typeof r.exam_year === "number" ? r.exam_year : null,
    sourceLabel: (r.source_label as string | null) || "",
    track: normalizeResourceTrack(r.track as string | null),
    referenceTier: (r.reference_tier === "secondary"
      ? "secondary"
      : "primary") as ReferenceTier,
    createdBy: (r.created_by as string | null) || "",
    createdAt: r.created_at ? String(r.created_at).slice(0, 10) : "",
  };
}

function mapTopicResourceRow(r: Record<string, unknown>): TopicResource {
  return {
    topicId: String(r.topic_id ?? ""),
    resourceId: String(r.resource_id ?? ""),
    pageHint: (r.page_hint as string | null) || "",
  };
}

function mapPhaseRow(r: Record<string, unknown>): StudyPhase {
  return {
    id: String(r.id),
    name: String(r.name ?? ""),
    startDate: String(r.start_date ?? "").slice(0, 10),
    endDate: String(r.end_date ?? "").slice(0, 10),
    description: (r.description as string | null) || "",
    track: normalizeStudyTrack(r.track as string | null),
    sortOrder: typeof r.sort_order === "number" ? r.sort_order : 0,
  };
}

function mapSprintRow(r: Record<string, unknown>): WeeklySprint {
  return {
    id: String(r.id),
    phaseId: String(r.phase_id ?? ""),
    weekNumber: typeof r.week_number === "number" ? r.week_number : 1,
    title: String(r.title ?? ""),
    startDate: String(r.start_date ?? "").slice(0, 10),
    endDate: String(r.end_date ?? "").slice(0, 10),
    goal: (r.goal as string | null) || "",
    track: normalizeStudyTrack(r.track as string | null),
  };
}

function mapSessionRow(r: Record<string, unknown>): GroupSession {
  return {
    id: String(r.id),
    sprintId: String(r.sprint_id ?? ""),
    title: String(r.title ?? ""),
    scheduledAt: String(r.scheduled_at ?? ""),
    hostId: (r.host_id as string | null) || "",
    agenda: (r.agenda as string | null) || "",
    meetingNotes: (r.meeting_notes as string | null) || "",
    track: normalizeStudyTrack(r.track as string | null),
  };
}

function mapClinicQuestionRow(r: Record<string, unknown>): ClinicQuestion {
  const parsedTarget = decodeClinicTarget(r.target_lecturer as string | null);
  return {
    id: String(r.id),
    topicId: (r.topic_id as string | null) || null,
    subjectId: (r.subject_id as string | null) || null,
    question: String(r.question ?? ""),
    targetLecturer: parsedTarget.targetLecturer,
    assignedTo: parsedTarget.assignedTo,
    track: parsedTarget.track,
    status: (r.status === "resolved" ? "resolved" : "pending") as
      | "pending"
      | "resolved",
    answer: (r.answer as string | null) || "",
    askedBy: (r.asked_by as string | null) || "",
    createdAt: r.created_at ? String(r.created_at).slice(0, 10) : "",
    resolvedAt: r.resolved_at ? String(r.resolved_at).slice(0, 10) : null,
  };
}

function mapExamPaperRow(r: Record<string, unknown>): ExamPaper {
  return {
    id: String(r.id),
    title: String(r.title ?? ""),
    subjectId: (r.subject_id as string | null) || null,
    year: typeof r.year === "number" ? r.year : null,
    fileUrl: (r.file_url as string | null) || "",
    reviewDate: r.review_date ? String(r.review_date).slice(0, 10) : null,
    reviewTime: (r.review_time as string | null) || null,
    status: ((r.status as string | null) || "upcoming") as ExamPaperStatus,
    examScope: (r.exam_scope === "topic" ? "topic" : "full") as ExamScope,
    topicId: (r.topic_id as string | null) || null,
    topicLabel: (r.topic_label as string | null) || "",
    notes: (r.notes as string | null) || "",
    track: normalizeStudyTrack(r.track as string | null),
    createdBy: (r.created_by as string | null) || "",
    createdAt: r.created_at ? String(r.created_at).slice(0, 10) : "",
  };
}

function mapTimelineEventRow(r: Record<string, unknown>): TimelineEvent {
  return {
    id: String(r.id),
    title: String(r.title ?? ""),
    category: ((r.category as string | null) ||
      "milestone") as TimelineEventCategory,
    startDate: String(r.start_date ?? "").slice(0, 10),
    endDate: String(r.end_date ?? "").slice(0, 10),
    timeSlot: ((r.time_slot as string | null) ||
      "all_day") as TimelineTimeSlot,
    note: (r.note as string | null) || "",
    subjectId: (r.subject_id as string | null) || null,
    track: normalizeStudyTrack(r.track as string | null),
    createdBy: (r.created_by as string | null) || null,
  };
}

export function mapStudyNoteRow(r: Record<string, unknown>): StudyNote {
  const decoded = decodeStudyNoteSections(r.sections);
  return {
    id: String(r.id),
    topicId: String(r.topic_id ?? ""),
    track: normalizeStudyTrack(r.track as string | null),
    assigneeId: (r.assignee_id as string | null) || null,
    examAssigneeId: decoded.examAssigneeId,
    sections: decoded.sections,
    updatedBy: (r.updated_by as string | null) || null,
    updatedAt: (r.updated_at as string | null) || new Date().toISOString(),
  };
}

function mapSettingsRow(r: Record<string, unknown>): WorkspaceSettings {
  return {
    groupName: String(r.group_name ?? "Nụ Trối"),
    examDate: String(r.exam_date ?? "").slice(0, 10),
    examDateNoi: r.exam_date_noi
      ? String(r.exam_date_noi).slice(0, 10)
      : String(r.exam_date ?? "").slice(0, 10),
    srIntervals: Array.isArray(r.sr_intervals)
      ? (r.sr_intervals as number[])
      : [3, 7, 14, 30],
  };
}

interface StudyNoteMetaRow {
  id: string;
  topic_id: string;
  track: string;
  assignee_id: string | null;
  updated_by: string | null;
  updated_at: string | null;
}

async function resolveStudyNotesFromMeta(
  client: SupabaseClient,
  metaRows: StudyNoteMetaRow[],
  cachedStudyNotes?: Map<string, StudyNote>
): Promise<{ notes: StudyNote[]; fetchedNotes: StudyNote[] }> {
  const staleIds: string[] = [];
  const cachedHits = new Map<string, StudyNote>();

  for (const row of metaRows) {
    const cached = cachedStudyNotes?.get(row.id);
    const metaUpdatedAt = row.updated_at || "";
    const metaAssigneeId = row.assignee_id || null;
    if (
      cached &&
      cached.updatedAt === metaUpdatedAt &&
      (cached.assigneeId || null) === metaAssigneeId &&
      Array.isArray(cached.sections)
    ) {
      cachedHits.set(row.id, cached);
    } else {
      staleIds.push(row.id);
    }
  }

  const fetchedById = new Map<string, StudyNote>();
  const fetchedNotes: StudyNote[] = [];

  for (let i = 0; i < staleIds.length; i += STUDY_NOTE_CHUNK_SIZE) {
    const chunk = staleIds.slice(i, i + STUDY_NOTE_CHUNK_SIZE);
    const { data, error } = await client
      .from("study_notes")
      .select("*")
      .in("id", chunk);
    throwIfError(error, "study_notes chunk");
    for (const raw of (data || []) as Record<string, unknown>[]) {
      const mapped = mapStudyNoteRow(raw);
      fetchedById.set(mapped.id, mapped);
      fetchedNotes.push(mapped);
    }
  }

  const notes: StudyNote[] = [];
  for (const row of metaRows) {
    const resolved = fetchedById.get(row.id) || cachedHits.get(row.id);
    if (resolved) notes.push(resolved);
  }
  return { notes, fetchedNotes };
}

export async function fetchStudyNotesDelta(
  client: SupabaseClient,
  track: StudyTrack,
  cachedStudyNotes: Map<string, StudyNote>
): Promise<{ notes: StudyNote[]; fetchedNotes: StudyNote[] }> {
  const { data, error } = await client
    .from("study_notes")
    .select(STUDY_NOTE_META_COLUMNS)
    .eq("track", track)
    .order("updated_at", { ascending: false });
  throwIfError(error, "study_notes meta");
  return resolveStudyNotesFromMeta(
    client,
    (data || []) as StudyNoteMetaRow[],
    cachedStudyNotes
  );
}

export async function fetchSingleStudyNoteById(
  client: SupabaseClient,
  id: string
): Promise<StudyNote | null> {
  const { data, error } = await client
    .from("study_notes")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfError(error, "study_notes single");
  if (!data) return null;
  return mapStudyNoteRow(data as Record<string, unknown>);
}

export interface CloudWorkspaceResult {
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
  fetchedStudyNotes: StudyNote[];
  loadedStudyNoteTrack: StudyTrack;
  settings: WorkspaceSettings | null;
  isEmpty: boolean;
}

export async function fetchWorkspaceFromSupabase(
  client: SupabaseClient,
  options?: {
    currentUserId?: string;
    trackOverride?: StudyTrack | null;
    cachedStudyNotes?: Map<string, StudyNote>;
  }
): Promise<CloudWorkspaceResult> {
  const progressQuery = options?.currentUserId
    ? client
        .from("user_topic_progress")
        .select("*")
        .eq("user_id", options.currentUserId)
    : client.from("user_topic_progress").select("*");

  const [
    profilesRes,
    subjectsRes,
    sectionsRes,
    topicsRes,
    progressRes,
    resourcesRes,
    topicResourcesRes,
    phasesRes,
    sprintsRes,
    sessionsRes,
    clinicRes,
    examPapersRes,
    timelineEventsRes,
    studyNotesMetaRes,
    settingsRes,
  ] = await Promise.all([
    client
      .from("profiles")
      .select(LIGHTWEIGHT_PROFILE_COLUMNS)
      .order("created_at", { ascending: true }),
    client.from("subjects").select("*").order("sort_order", { ascending: true }),
    client.from("sections").select("*").order("sort_order", { ascending: true }),
    client.from("topics").select("*").order("sort_order", { ascending: true }),
    progressQuery,
    client.from("resources").select("*").order("created_at", { ascending: false }),
    client.from("topic_resources").select("*"),
    client.from("study_phases").select("*").order("sort_order", { ascending: true }),
    client.from("weekly_sprints").select("*").order("week_number", { ascending: true }),
    client.from("group_sessions").select("*").order("scheduled_at", { ascending: true }),
    client.from("clinic_questions").select("*").order("created_at", { ascending: false }),
    client.from("exam_papers").select("*").order("created_at", { ascending: false }),
    client.from("timeline_events").select("*").order("start_date", { ascending: true }),
    client
      .from("study_notes")
      .select(STUDY_NOTE_META_COLUMNS)
      .order("updated_at", { ascending: false }),
    client.from("workspace_settings").select("*").eq("id", 1).maybeSingle(),
  ]);

  throwIfError(profilesRes.error, "profiles");
  throwIfError(subjectsRes.error, "subjects");
  throwIfError(sectionsRes.error, "sections");
  throwIfError(topicsRes.error, "topics");
  throwIfError(progressRes.error, "user_topic_progress");
  throwIfError(resourcesRes.error, "resources");
  throwIfError(topicResourcesRes.error, "topic_resources");
  throwIfError(phasesRes.error, "study_phases");
  throwIfError(sprintsRes.error, "weekly_sprints");
  throwIfError(sessionsRes.error, "group_sessions");
  throwIfError(clinicRes.error, "clinic_questions");
  throwIfError(examPapersRes.error, "exam_papers");
  throwIfError(timelineEventsRes.error, "timeline_events");
  throwIfError(studyNotesMetaRes.error, "study_notes meta");
  throwIfError(settingsRes.error, "workspace_settings");

  const members: MemberProfile[] = (
    (profilesRes.data || []) as unknown as Record<string, unknown>[]
  ).map((r) => mapProfileRow(r, undefined));

  const me = options?.currentUserId
    ? members.find((m) => m.id === options.currentUserId)
    : undefined;
  const memberTrack: StudyTrack = me?.track === "noi" ? "noi" : "ngoai";
  const canY5 = me?.role === "super_admin" || me?.role === "track_admin";
  const resolvedTrack: StudyTrack =
    canY5 && options?.trackOverride === "y5"
      ? "y5"
      : me?.role === "super_admin" && options?.trackOverride
      ? options.trackOverride
      : memberTrack;

  const trackMetaRows = (
    (studyNotesMetaRes.data || []) as StudyNoteMetaRow[]
  ).filter((r) => normalizeStudyTrack(r.track) === resolvedTrack);

  const { notes: studyNotes, fetchedNotes: fetchedStudyNotes } =
    await resolveStudyNotesFromMeta(
      client,
      trackMetaRows,
      options?.cachedStudyNotes
    );

  const subjects: Subject[] = (
    (subjectsRes.data || []) as Record<string, unknown>[]
  ).map(mapSubjectRow);
  const sections: Section[] = (
    (sectionsRes.data || []) as Record<string, unknown>[]
  ).map(mapSectionRow);
  const topics: Topic[] = (
    (topicsRes.data || []) as Record<string, unknown>[]
  ).map(mapTopicRow);
  const progress: UserTopicProgress[] = (
    (progressRes.data || []) as Record<string, unknown>[]
  ).map(mapProgressRow);
  const resources: Resource[] = (
    (resourcesRes.data || []) as Record<string, unknown>[]
  ).map(mapResourceRow);
  const topicResources: TopicResource[] = (
    (topicResourcesRes.data || []) as Record<string, unknown>[]
  ).map(mapTopicResourceRow);
  const phases: StudyPhase[] = (
    (phasesRes.data || []) as Record<string, unknown>[]
  ).map(mapPhaseRow);
  const sprints: WeeklySprint[] = (
    (sprintsRes.data || []) as Record<string, unknown>[]
  ).map(mapSprintRow);
  const sessions: GroupSession[] = (
    (sessionsRes.data || []) as Record<string, unknown>[]
  ).map(mapSessionRow);
  const clinicQuestions: ClinicQuestion[] = (
    (clinicRes.data || []) as Record<string, unknown>[]
  ).map(mapClinicQuestionRow);
  const examPapers: ExamPaper[] = (
    (examPapersRes.data || []) as Record<string, unknown>[]
  ).map(mapExamPaperRow);
  const timelineEvents: TimelineEvent[] = (
    (timelineEventsRes.data || []) as Record<string, unknown>[]
  ).map(mapTimelineEventRow);
  const settings: WorkspaceSettings | null = settingsRes.data
    ? mapSettingsRow(settingsRes.data as Record<string, unknown>)
    : null;

  return {
    members,
    subjects,
    sections,
    topics,
    progress,
    resources,
    topicResources,
    phases,
    sprints,
    sessions,
    clinicQuestions,
    examPapers,
    timelineEvents,
    studyNotes,
    fetchedStudyNotes,
    loadedStudyNoteTrack: resolvedTrack,
    settings,
    isEmpty: subjects.length === 0,
  };
}

export async function fetchSingleTableFromSupabase(
  client: SupabaseClient,
  table: string,
  options?: { currentUserId?: string }
): Promise<Partial<CloudWorkspaceResult>> {
  switch (table) {
    case "sections": {
      const { data, error } = await client
        .from("sections")
        .select("*")
        .order("sort_order", { ascending: true });
      throwIfError(error, "sections");
      return {
        sections: ((data || []) as Record<string, unknown>[]).map(mapSectionRow),
      };
    }
    case "topics": {
      const { data, error } = await client
        .from("topics")
        .select("*")
        .order("sort_order", { ascending: true });
      throwIfError(error, "topics");
      return {
        topics: ((data || []) as Record<string, unknown>[]).map(mapTopicRow),
      };
    }
    case "user_topic_progress": {
      const q = options?.currentUserId
        ? client
            .from("user_topic_progress")
            .select("*")
            .eq("user_id", options.currentUserId)
        : client.from("user_topic_progress").select("*");
      const { data, error } = await q;
      throwIfError(error, "user_topic_progress");
      return {
        progress: ((data || []) as Record<string, unknown>[]).map(mapProgressRow),
      };
    }
    case "resources": {
      const { data, error } = await client
        .from("resources")
        .select("*")
        .order("created_at", { ascending: false });
      throwIfError(error, "resources");
      return {
        resources: ((data || []) as Record<string, unknown>[]).map(mapResourceRow),
      };
    }
    case "topic_resources": {
      const { data, error } = await client.from("topic_resources").select("*");
      throwIfError(error, "topic_resources");
      return {
        topicResources: ((data || []) as Record<string, unknown>[]).map(
          mapTopicResourceRow
        ),
      };
    }
    case "study_phases": {
      const { data, error } = await client
        .from("study_phases")
        .select("*")
        .order("sort_order", { ascending: true });
      throwIfError(error, "study_phases");
      return {
        phases: ((data || []) as Record<string, unknown>[]).map(mapPhaseRow),
      };
    }
    case "weekly_sprints": {
      const { data, error } = await client
        .from("weekly_sprints")
        .select("*")
        .order("week_number", { ascending: true });
      throwIfError(error, "weekly_sprints");
      return {
        sprints: ((data || []) as Record<string, unknown>[]).map(mapSprintRow),
      };
    }
    case "group_sessions": {
      const { data, error } = await client
        .from("group_sessions")
        .select("*")
        .order("scheduled_at", { ascending: true });
      throwIfError(error, "group_sessions");
      return {
        sessions: ((data || []) as Record<string, unknown>[]).map(mapSessionRow),
      };
    }
    case "clinic_questions": {
      const { data, error } = await client
        .from("clinic_questions")
        .select("*")
        .order("created_at", { ascending: false });
      throwIfError(error, "clinic_questions");
      return {
        clinicQuestions: ((data || []) as Record<string, unknown>[]).map(
          mapClinicQuestionRow
        ),
      };
    }
    case "exam_papers": {
      const { data, error } = await client
        .from("exam_papers")
        .select("*")
        .order("created_at", { ascending: false });
      throwIfError(error, "exam_papers");
      return {
        examPapers: ((data || []) as Record<string, unknown>[]).map(
          mapExamPaperRow
        ),
      };
    }
    case "timeline_events": {
      const { data, error } = await client
        .from("timeline_events")
        .select("*")
        .order("start_date", { ascending: true });
      throwIfError(error, "timeline_events");
      return {
        timelineEvents: ((data || []) as Record<string, unknown>[]).map(
          mapTimelineEventRow
        ),
      };
    }
    case "workspace_settings": {
      const { data, error } = await client
        .from("workspace_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle();
      throwIfError(error, "workspace_settings");
      return {
        settings: data ? mapSettingsRow(data as Record<string, unknown>) : null,
      };
    }
    default:
      return {};
  }
}

export async function seedWorkspaceToSupabase(
  client: SupabaseClient,
  seedState: AppState,
  currentUserId: string
): Promise<void> {
  const actorId = safeUuid(currentUserId);

  const settingsRes = await client.from("workspace_settings").upsert(
    {
      id: 1,
      group_name: seedState.settings.groupName,
      exam_date: seedState.settings.examDate,
      exam_date_noi: seedState.settings.examDateNoi || seedState.settings.examDate,
      sr_intervals: seedState.settings.srIntervals,
    },
    { onConflict: "id" }
  );
  throwIfError(settingsRes.error, "seed workspace_settings");

  const subjectsRes = await client.from("subjects").upsert(
    seedState.subjects.map((s) => ({
      id: s.id,
      name: s.name,
      category: s.category,
      description: s.description,
      sort_order: s.sortOrder,
    })),
    { onConflict: "id" }
  );
  throwIfError(subjectsRes.error, "seed subjects");

  const phasesRes = await client.from("study_phases").upsert(
    seedState.phases.map((p) => ({
      id: p.id,
      name: p.name,
      start_date: p.startDate,
      end_date: p.endDate,
      description: p.description,
      track: p.track || "ngoai",
      sort_order: p.sortOrder,
    })),
    { onConflict: "id" }
  );
  throwIfError(phasesRes.error, "seed study_phases");

  const sectionsRes = await client.from("sections").upsert(
    seedState.sections.map((sec) => ({
      id: sec.id,
      subject_id: sec.subjectId,
      name: sec.name,
      track: sec.track || "both",
      owner_id: null,
      sort_order: sec.sortOrder,
    })),
    { onConflict: "id" }
  );
  throwIfError(sectionsRes.error, "seed sections");

  const sprintsRes = await client.from("weekly_sprints").upsert(
    seedState.sprints.map((sp) => ({
      id: sp.id,
      phase_id: sp.phaseId,
      week_number: sp.weekNumber,
      title: sp.title,
      start_date: sp.startDate,
      end_date: sp.endDate,
      goal: sp.goal,
      track: sp.track || "ngoai",
    })),
    { onConflict: "id" }
  );
  throwIfError(sprintsRes.error, "seed weekly_sprints");

  const topicsRes = await client.from("topics").upsert(
    seedState.topics.map((t) => ({
      id: t.id,
      section_id: t.sectionId,
      title: t.title,
      priority: t.priority,
      lecturer_tag: t.lecturerTag || null,
      sprint_id: t.sprintId || null,
      study_tip: t.studyTip || null,
      track: t.track || "both",
      owner_id: null,
      sort_order: t.sortOrder,
    })),
    { onConflict: "id" }
  );
  throwIfError(topicsRes.error, "seed topics");

  const resourcesRes = await client.from("resources").upsert(
    seedState.resources.map((r) => ({
      id: r.id,
      title: r.title,
      resource_type: r.resourceType,
      drive_url: r.driveUrl,
      subject_id: r.subjectId || null,
      exam_year: r.examYear ?? null,
      source_label: r.sourceLabel,
      track: r.track || "both",
      reference_tier: r.referenceTier || "primary",
      created_by: null,
      created_at: r.createdAt || new Date().toISOString(),
    })),
    { onConflict: "id" }
  );
  throwIfError(resourcesRes.error, "seed resources");

  if (seedState.topicResources.length > 0) {
    const trRes = await client.from("topic_resources").upsert(
      seedState.topicResources.map((tr) => ({
        topic_id: tr.topicId,
        resource_id: tr.resourceId,
        page_hint: tr.pageHint,
      })),
      { onConflict: "topic_id,resource_id" }
    );
    throwIfError(trRes.error, "seed topic_resources");
  }

  if (seedState.sessions.length > 0) {
    const sesRes = await client.from("group_sessions").upsert(
      seedState.sessions.map((s) => ({
        id: s.id,
        sprint_id: s.sprintId,
        title: s.title,
        scheduled_at: s.scheduledAt,
        host_id: actorId,
        agenda: s.agenda,
        meeting_notes: s.meetingNotes,
        track: s.track || "ngoai",
      })),
      { onConflict: "id" }
    );
    throwIfError(sesRes.error, "seed group_sessions");
  }

  if (seedState.clinicQuestions.length > 0) {
    const cqRes = await client.from("clinic_questions").upsert(
      seedState.clinicQuestions.map((q) => ({
        id: q.id,
        topic_id: q.topicId || null,
        subject_id: q.subjectId || null,
        question: q.question,
        target_lecturer: encodeClinicTarget(q.targetLecturer, q.assignedTo, q.track),
        status: q.status,
        answer: q.answer,
        asked_by: actorId,
        created_at: q.createdAt || new Date().toISOString(),
        resolved_at: q.resolvedAt || null,
      })),
      { onConflict: "id" }
    );
    throwIfError(cqRes.error, "seed clinic_questions");
  }

  if (seedState.examPapers.length > 0) {
    const epRes = await client.from("exam_papers").upsert(
      seedState.examPapers.map((p) => ({
        id: p.id,
        title: p.title,
        subject_id: p.subjectId || null,
        year: p.year ?? null,
        file_url: p.fileUrl || "",
        review_date: p.reviewDate || null,
        review_time: p.reviewTime || null,
        status: p.status,
        exam_scope: p.examScope || "full",
        topic_id: p.topicId || null,
        topic_label: p.topicLabel || "",
        notes: p.notes || "",
        track: p.track || "ngoai",
        created_by: null,
        created_at: p.createdAt || new Date().toISOString(),
      })),
      { onConflict: "id" }
    );
    throwIfError(epRes.error, "seed exam_papers");
  }

  if (seedState.timelineEvents.length > 0) {
    const teRes = await client.from("timeline_events").upsert(
      seedState.timelineEvents.map((e) => ({
        id: e.id,
        title: e.title,
        category: e.category,
        start_date: e.startDate,
        end_date: e.endDate,
        time_slot: e.timeSlot || "all_day",
        note: e.note || "",
        subject_id: e.subjectId || null,
        track: e.track || "ngoai",
        created_by: null,
      })),
      { onConflict: "id" }
    );
    throwIfError(teRes.error, "seed timeline_events");
  }

  if (seedState.studyNotes.length > 0) {
    const snRes = await client.from("study_notes").upsert(
      seedState.studyNotes.map((n) => ({
        id: n.id,
        topic_id: n.topicId,
        track: n.track,
        assignee_id: safeUuid(n.assigneeId),
        sections: encodeStudyNoteSections(n.sections, n.examAssigneeId),
        updated_by: safeUuid(n.updatedBy, actorId),
        updated_at: n.updatedAt || new Date().toISOString(),
      })),
      { onConflict: "topic_id,track" }
    );
    throwIfError(snRes.error, "seed study_notes");
  }

  // Clean up any stale seed topics/sections/subjects from older syllabus versions
  // while preserving user-created items (owner_id is not null or <prefix>_<timestamp>).
  const newTopicIds = new Set(seedState.topics.map((t) => t.id));
  const { data: existingTopics } = await client
    .from("topics")
    .select("id, owner_id");
  const staleTopicIds = (existingTopics || [])
    .filter(
      (r) =>
        !r.owner_id &&
        !newTopicIds.has(r.id as string) &&
        !/^top_\d{10,}/.test(r.id as string)
    )
    .map((r) => r.id as string);
  if (staleTopicIds.length > 0) {
    await client.from("topics").delete().in("id", staleTopicIds);
  }

  const newSectionIds = new Set(seedState.sections.map((s) => s.id));
  const { data: existingSections } = await client
    .from("sections")
    .select("id, owner_id");
  const staleSectionIds = (existingSections || [])
    .filter(
      (r) =>
        !r.owner_id &&
        !newSectionIds.has(r.id as string) &&
        !/^sec_\d{10,}/.test(r.id as string)
    )
    .map((r) => r.id as string);
  if (staleSectionIds.length > 0) {
    await client.from("sections").delete().in("id", staleSectionIds);
  }

  const newSubjectIds = new Set(seedState.subjects.map((s) => s.id));
  const { data: existingSubjects } = await client.from("subjects").select("id");
  const staleSubjectIds = (existingSubjects || [])
    .map((r) => r.id as string)
    .filter((id) => !newSubjectIds.has(id));
  if (staleSubjectIds.length > 0) {
    await client.from("subjects").delete().in("id", staleSubjectIds);
  }
}

export async function upsertProgressRow(
  client: SupabaseClient,
  row: UserTopicProgress
): Promise<void> {
  const { error } = await client.from("user_topic_progress").upsert(
    {
      user_id: row.userId,
      topic_id: row.topicId,
      status: row.status,
      review_count: row.reviewCount,
      last_reviewed_at: row.lastReviewedAt || null,
      next_review_at: row.nextReviewAt || null,
      personal_note: row.personalNote || "",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,topic_id" }
  );
  throwIfError(error, "upsertProgressRow");
}

export async function insertTopicRow(
  client: SupabaseClient,
  topic: Topic
): Promise<void> {
  const { error } = await client.from("topics").upsert(
    {
      id: topic.id,
      section_id: topic.sectionId,
      title: topic.title,
      priority: topic.priority,
      lecturer_tag: topic.lecturerTag || null,
      sprint_id: topic.sprintId || null,
      study_tip: topic.studyTip || null,
      track: topic.track || "both",
      owner_id: safeUuid(topic.ownerId),
      sort_order: topic.sortOrder,
    },
    { onConflict: "id" }
  );
  throwIfError(error, "insertTopicRow");
}

export async function insertTopicRows(
  client: SupabaseClient,
  topics: Topic[]
): Promise<void> {
  if (topics.length === 0) return;
  const { error } = await client.from("topics").upsert(
    topics.map((t) => ({
      id: t.id,
      section_id: t.sectionId,
      title: t.title,
      priority: t.priority,
      lecturer_tag: t.lecturerTag || null,
      sprint_id: t.sprintId || null,
      study_tip: t.studyTip || null,
      track: t.track || "both",
      owner_id: safeUuid(t.ownerId),
      sort_order: t.sortOrder,
    })),
    { onConflict: "id" }
  );
  throwIfError(error, "insertTopicRows");
}

export async function updateTopicSprintRow(
  client: SupabaseClient,
  topicId: string,
  sprintId: string | null
): Promise<void> {
  const { error } = await client
    .from("topics")
    .update({ sprint_id: sprintId || null })
    .eq("id", topicId);
  throwIfError(error, "updateTopicSprintRow");
}

export async function deleteTopicRow(
  client: SupabaseClient,
  topicId: string
): Promise<void> {
  const { error } = await client.from("topics").delete().eq("id", topicId);
  throwIfError(error, "deleteTopicRow");
}

export async function updateTopicRow(
  client: SupabaseClient,
  topicId: string,
  patch: Partial<
    Pick<
      Topic,
      "title" | "sectionId" | "priority" | "lecturerTag" | "studyTip" | "sprintId"
    >
  >
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (patch.title !== undefined) payload.title = patch.title;
  if (patch.sectionId !== undefined) payload.section_id = patch.sectionId;
  if (patch.priority !== undefined) payload.priority = patch.priority;
  if (patch.lecturerTag !== undefined)
    payload.lecturer_tag = patch.lecturerTag || null;
  if (patch.studyTip !== undefined) payload.study_tip = patch.studyTip || null;
  if (patch.sprintId !== undefined) payload.sprint_id = patch.sprintId || null;

  const { error } = await client
    .from("topics")
    .update(payload)
    .eq("id", topicId);
  throwIfError(error, "updateTopicRow");
}

export async function insertSectionRow(
  client: SupabaseClient,
  section: Section
): Promise<void> {
  const { error } = await client.from("sections").upsert(
    {
      id: section.id,
      subject_id: section.subjectId,
      name: section.name,
      track: section.track || "both",
      owner_id: safeUuid(section.ownerId),
      sort_order: section.sortOrder,
    },
    { onConflict: "id" }
  );
  throwIfError(error, "insertSectionRow");
}

export async function updateSectionRow(
  client: SupabaseClient,
  sectionId: string,
  name: string
): Promise<void> {
  const { error } = await client
    .from("sections")
    .update({ name })
    .eq("id", sectionId);
  throwIfError(error, "updateSectionRow");
}

export async function deleteSectionRow(
  client: SupabaseClient,
  sectionId: string
): Promise<void> {
  const { error } = await client.from("sections").delete().eq("id", sectionId);
  throwIfError(error, "deleteSectionRow");
}

export async function insertResourceRow(
  client: SupabaseClient,
  resource: Resource,
  currentUserId?: string | null
): Promise<void> {
  const { error } = await client.from("resources").upsert(
    {
      id: resource.id,
      title: resource.title,
      resource_type: resource.resourceType,
      drive_url: resource.driveUrl,
      subject_id: resource.subjectId || null,
      exam_year: resource.examYear ?? null,
      source_label: resource.sourceLabel,
      track: resource.track || "both",
      reference_tier: resource.referenceTier || "primary",
      created_by: safeUuid(resource.createdBy, currentUserId),
      created_at: resource.createdAt || new Date().toISOString(),
    },
    { onConflict: "id" }
  );
  throwIfError(error, "insertResourceRow");
}

export async function updateResourceRow(
  client: SupabaseClient,
  resource: Resource
): Promise<void> {
  const { error } = await client
    .from("resources")
    .update({
      title: resource.title,
      resource_type: resource.resourceType,
      drive_url: resource.driveUrl,
      subject_id: resource.subjectId || null,
      exam_year: resource.examYear ?? null,
      source_label: resource.sourceLabel,
      track: resource.track || "both",
      reference_tier: resource.referenceTier || "primary",
    })
    .eq("id", resource.id);
  throwIfError(error, "updateResourceRow");
}

export async function upsertTopicResourceRow(
  client: SupabaseClient,
  tr: TopicResource
): Promise<void> {
  const { error } = await client.from("topic_resources").upsert(
    {
      topic_id: tr.topicId,
      resource_id: tr.resourceId,
      page_hint: tr.pageHint,
    },
    { onConflict: "topic_id,resource_id" }
  );
  throwIfError(error, "upsertTopicResourceRow");
}

export async function deleteTopicResourceRow(
  client: SupabaseClient,
  topicId: string,
  resourceId: string
): Promise<void> {
  const { error } = await client
    .from("topic_resources")
    .delete()
    .eq("topic_id", topicId)
    .eq("resource_id", resourceId);
  throwIfError(error, "deleteTopicResourceRow");
}

export async function deleteResourceRow(
  client: SupabaseClient,
  resourceId: string
): Promise<void> {
  const { error } = await client
    .from("resources")
    .delete()
    .eq("id", resourceId);
  throwIfError(error, "deleteResourceRow");
}

export async function upsertPhaseRow(
  client: SupabaseClient,
  phase: StudyPhase
): Promise<void> {
  const { error } = await client.from("study_phases").upsert(
    {
      id: phase.id,
      name: phase.name,
      start_date: phase.startDate,
      end_date: phase.endDate,
      description: phase.description,
      track: phase.track || "ngoai",
      sort_order: phase.sortOrder,
    },
    { onConflict: "id" }
  );
  throwIfError(error, "upsertPhaseRow");
}

export async function insertSprintRow(
  client: SupabaseClient,
  sprint: WeeklySprint
): Promise<void> {
  const { error } = await client.from("weekly_sprints").upsert(
    {
      id: sprint.id,
      phase_id: sprint.phaseId,
      week_number: sprint.weekNumber,
      title: sprint.title,
      start_date: sprint.startDate,
      end_date: sprint.endDate,
      goal: sprint.goal,
      track: sprint.track || "ngoai",
    },
    { onConflict: "id" }
  );
  throwIfError(error, "insertSprintRow");
}

export async function upsertSessionRow(
  client: SupabaseClient,
  session: GroupSession,
  currentUserId?: string | null
): Promise<void> {
  const { error } = await client.from("group_sessions").upsert(
    {
      id: session.id,
      sprint_id: session.sprintId,
      title: session.title,
      scheduled_at: session.scheduledAt,
      host_id: safeUuid(session.hostId, currentUserId),
      agenda: session.agenda,
      meeting_notes: session.meetingNotes,
      track: session.track || "ngoai",
    },
    { onConflict: "id" }
  );
  throwIfError(error, "upsertSessionRow");
}

export async function deletePhaseRow(
  client: SupabaseClient,
  phaseId: string
): Promise<void> {
  const { error } = await client
    .from("study_phases")
    .delete()
    .eq("id", phaseId);
  throwIfError(error, "deletePhaseRow");
}

export async function updateSprintRow(
  client: SupabaseClient,
  sprint: WeeklySprint
): Promise<void> {
  const { error } = await client
    .from("weekly_sprints")
    .update({
      phase_id: sprint.phaseId,
      week_number: sprint.weekNumber,
      title: sprint.title,
      start_date: sprint.startDate,
      end_date: sprint.endDate,
      goal: sprint.goal,
    })
    .eq("id", sprint.id);
  throwIfError(error, "updateSprintRow");
}

export async function deleteSprintRow(
  client: SupabaseClient,
  sprintId: string
): Promise<void> {
  const { error } = await client
    .from("weekly_sprints")
    .delete()
    .eq("id", sprintId);
  throwIfError(error, "deleteSprintRow");
}

export async function deleteSessionRow(
  client: SupabaseClient,
  sessionId: string
): Promise<void> {
  const { error } = await client
    .from("group_sessions")
    .delete()
    .eq("id", sessionId);
  throwIfError(error, "deleteSessionRow");
}

export async function upsertExamPaperRow(
  client: SupabaseClient,
  paper: ExamPaper,
  currentUserId?: string | null
): Promise<void> {
  const { error } = await client.from("exam_papers").upsert(
    {
      id: paper.id,
      title: paper.title,
      subject_id: paper.subjectId || null,
      year: paper.year ?? null,
      file_url: paper.fileUrl || "",
      review_date: paper.reviewDate || null,
      review_time: paper.reviewTime || null,
      status: paper.status,
      exam_scope: paper.examScope || "full",
      topic_id: paper.topicId || null,
      topic_label: paper.topicLabel || "",
      notes: paper.notes || "",
      track: paper.track || "ngoai",
      created_by: safeUuid(paper.createdBy, currentUserId),
      created_at: paper.createdAt || new Date().toISOString(),
    },
    { onConflict: "id" }
  );
  throwIfError(error, "upsertExamPaperRow");
}

export async function insertExamPaperRows(
  client: SupabaseClient,
  papers: ExamPaper[],
  currentUserId?: string | null
): Promise<void> {
  if (papers.length === 0) return;
  const { error } = await client.from("exam_papers").upsert(
    papers.map((p) => ({
      id: p.id,
      title: p.title,
      subject_id: p.subjectId || null,
      year: p.year ?? null,
      file_url: p.fileUrl || "",
      review_date: p.reviewDate || null,
      review_time: p.reviewTime || null,
      status: p.status,
      exam_scope: p.examScope || "full",
      topic_id: p.topicId || null,
      topic_label: p.topicLabel || "",
      notes: p.notes || "",
      track: p.track || "ngoai",
      created_by: safeUuid(p.createdBy, currentUserId),
      created_at: p.createdAt || new Date().toISOString(),
    })),
    { onConflict: "id" }
  );
  throwIfError(error, "insertExamPaperRows");
}

export async function deleteExamPaperRow(
  client: SupabaseClient,
  id: string
): Promise<void> {
  const { error } = await client.from("exam_papers").delete().eq("id", id);
  throwIfError(error, "deleteExamPaperRow");
}

export async function upsertTimelineEventRow(
  client: SupabaseClient,
  event: TimelineEvent,
  currentUserId?: string | null
): Promise<void> {
  const { error } = await client.from("timeline_events").upsert(
    {
      id: event.id,
      title: event.title,
      category: event.category,
      start_date: event.startDate,
      end_date: event.endDate,
      time_slot: event.timeSlot || "all_day",
      note: event.note || "",
      subject_id: event.subjectId || null,
      track: event.track || "ngoai",
      created_by: safeUuid(event.createdBy, currentUserId),
    },
    { onConflict: "id" }
  );
  throwIfError(error, "upsertTimelineEventRow");
}

export async function deleteTimelineEventRow(
  client: SupabaseClient,
  id: string
): Promise<void> {
  const { error } = await client.from("timeline_events").delete().eq("id", id);
  throwIfError(error, "deleteTimelineEventRow");
}

export async function insertClinicQuestionRow(
  client: SupabaseClient,
  q: ClinicQuestion,
  currentUserId?: string | null
): Promise<void> {
  const { error } = await client.from("clinic_questions").upsert(
    {
      id: q.id,
      topic_id: q.topicId || null,
      subject_id: q.subjectId || null,
      question: q.question,
      target_lecturer: encodeClinicTarget(q.targetLecturer, q.assignedTo, q.track),
      status: q.status,
      answer: q.answer,
      asked_by: safeUuid(q.askedBy, currentUserId),
      created_at: q.createdAt || new Date().toISOString(),
      resolved_at: q.resolvedAt || null,
    },
    { onConflict: "id" }
  );
  throwIfError(error, "insertClinicQuestionRow");
}

export async function updateClinicQuestionRow(
  client: SupabaseClient,
  id: string,
  patch: {
    question?: string;
    topicId?: string | null;
    subjectId?: string | null;
    status?: "pending" | "resolved";
    answer?: string;
    resolvedAt?: string | null;
    targetLecturer?: string;
    assignedTo?: string | null;
    track?: StudyTrack;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (patch.question !== undefined) {
    payload.question = patch.question;
  }
  if (patch.topicId !== undefined) {
    payload.topic_id = patch.topicId || null;
  }
  if (patch.subjectId !== undefined) {
    payload.subject_id = patch.subjectId || null;
  }
  if (patch.status !== undefined) {
    payload.status = patch.status;
  }
  if (patch.resolvedAt !== undefined) {
    payload.resolved_at = patch.resolvedAt;
  }
  if (patch.answer !== undefined) {
    payload.answer = patch.answer;
  }
  if (patch.targetLecturer !== undefined) {
    payload.target_lecturer = encodeClinicTarget(
      patch.targetLecturer,
      patch.assignedTo,
      patch.track
    );
  }
  if (Object.keys(payload).length === 0) return;
  const { error } = await client
    .from("clinic_questions")
    .update(payload)
    .eq("id", id);
  throwIfError(error, "updateClinicQuestionRow");
}

export async function deleteClinicQuestionRow(
  client: SupabaseClient,
  id: string
): Promise<void> {
  const { error } = await client
    .from("clinic_questions")
    .delete()
    .eq("id", id);
  throwIfError(error, "deleteClinicQuestionRow");
}

export async function updateProfileRow(
  client: SupabaseClient,
  member: MemberProfile,
  options?: { includeSyncPrefs?: boolean }
): Promise<void> {
  const payload: Record<string, unknown> = {
    full_name: member.fullName,
    short_name: member.shortName,
    avatar_color: member.avatarColor,
    role: member.role,
    track: member.track,
    target_specialty: member.targetSpecialty,
  };
  if (member.syllabusPrefs !== undefined) {
    payload.syllabus_prefs = member.syllabusPrefs;
  }
  if (options?.includeSyncPrefs === true && member.syncPrefs !== undefined) {
    payload.sync_prefs = member.syncPrefs;
  }
  const { error } = await client
    .from("profiles")
    .update(payload)
    .eq("id", member.id);
  throwIfError(error, "updateProfileRow");
}

export interface ProfileAccountSyncMeta {
  syncPrefsFlags: Omit<NonNullable<MemberProfile["syncPrefs"]>, "accountSync">;
  updatedAt?: string;
  roadmapUpdatedAt?: string;
  customOrdersUpdatedAt?: string;
  memberHighlightColorsUpdatedAt?: string;
  googleDriveConfigUpdatedAt?: string;
  quizAttemptsUpdatedAt?: string;
  privateStudyNotesUpdatedAt?: string;
}

export async function fetchProfileAccountSyncMeta(
  client: SupabaseClient,
  userId: string
): Promise<{ meta: ProfileAccountSyncMeta | null; error: string | null }> {
  try {
    const { data, error } = await client
      .from("profiles")
      .select(
        "syncExams:sync_prefs->syncExams, syncTimeline:sync_prefs->syncTimeline, syncLibrary:sync_prefs->syncLibrary, syncAllMembers:sync_prefs->syncAllMembers, syncedMemberIds:sync_prefs->syncedMemberIds, updatedAt:sync_prefs->accountSync->>updatedAt, roadmapUpdatedAt:sync_prefs->accountSync->>roadmapUpdatedAt, customOrdersUpdatedAt:sync_prefs->accountSync->>customOrdersUpdatedAt, memberHighlightColorsUpdatedAt:sync_prefs->accountSync->>memberHighlightColorsUpdatedAt, googleDriveConfigUpdatedAt:sync_prefs->accountSync->>googleDriveConfigUpdatedAt, quizAttemptsUpdatedAt:sync_prefs->accountSync->>quizAttemptsUpdatedAt, privateStudyNotesUpdatedAt:sync_prefs->accountSync->>privateStudyNotesUpdatedAt"
      )
      .eq("id", userId)
      .maybeSingle();
    if (error) return { meta: null, error: error.message };
    const row = (data || {}) as Record<string, unknown>;
    const normalizedFlags = normalizeSyncPrefs({
      syncExams: typeof row.syncExams === "boolean" ? row.syncExams : true,
      syncTimeline:
        typeof row.syncTimeline === "boolean" ? row.syncTimeline : true,
      syncLibrary:
        typeof row.syncLibrary === "boolean" ? row.syncLibrary : true,
      syncAllMembers:
        typeof row.syncAllMembers === "boolean" ? row.syncAllMembers : true,
      syncedMemberIds: Array.isArray(row.syncedMemberIds)
        ? (row.syncedMemberIds as string[])
        : [],
    });
    return {
      meta: {
        syncPrefsFlags: {
          syncExams: normalizedFlags.syncExams,
          syncTimeline: normalizedFlags.syncTimeline,
          syncLibrary: normalizedFlags.syncLibrary,
          syncAllMembers: normalizedFlags.syncAllMembers,
          syncedMemberIds: normalizedFlags.syncedMemberIds,
        },
        updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : undefined,
        roadmapUpdatedAt:
          typeof row.roadmapUpdatedAt === "string"
            ? row.roadmapUpdatedAt
            : undefined,
        customOrdersUpdatedAt:
          typeof row.customOrdersUpdatedAt === "string"
            ? row.customOrdersUpdatedAt
            : undefined,
        memberHighlightColorsUpdatedAt:
          typeof row.memberHighlightColorsUpdatedAt === "string"
            ? row.memberHighlightColorsUpdatedAt
            : undefined,
        googleDriveConfigUpdatedAt:
          typeof row.googleDriveConfigUpdatedAt === "string"
            ? row.googleDriveConfigUpdatedAt
            : undefined,
        quizAttemptsUpdatedAt:
          typeof row.quizAttemptsUpdatedAt === "string"
            ? row.quizAttemptsUpdatedAt
            : undefined,
        privateStudyNotesUpdatedAt:
          typeof row.privateStudyNotesUpdatedAt === "string"
            ? row.privateStudyNotesUpdatedAt
            : undefined,
      },
      error: null,
    };
  } catch (err) {
    return {
      meta: null,
      error: err instanceof Error ? err.message : "Lỗi tải metadata sync_prefs",
    };
  }
}

export async function fetchProfileAccountSyncDomain<T>(
  client: SupabaseClient,
  userId: string,
  domain:
    | "roadmap"
    | "customOrders"
    | "memberHighlightColors"
    | "googleDriveConfig"
    | "quizAttempts"
    | "privateStudyNotes"
): Promise<{ data: T | null; error: string | null }> {
  try {
    const { data, error } = await client
      .from("profiles")
      .select(`val:sync_prefs->accountSync->${domain}`)
      .eq("id", userId)
      .maybeSingle();
    if (error) return { data: null, error: error.message };
    const row = (data || null) as Record<string, unknown> | null;
    const val = row?.val;
    return {
      data: val !== undefined && val !== null ? (val as T) : null,
      error: null,
    };
  } catch (err) {
    return {
      data: null,
      error:
        err instanceof Error ? err.message : `Lỗi tải accountSync.${domain}`,
    };
  }
}

export async function fetchProfileQuizAttemptsOnly(
  client: SupabaseClient,
  userId: string
): Promise<{ data: Record<string, unknown> | null; error: string | null }> {
  return fetchProfileAccountSyncDomain<Record<string, unknown>>(
    client,
    userId,
    "quizAttempts"
  );
}

export async function fetchProfileSyncPrefs(
  client: SupabaseClient,
  userId: string
): Promise<{ syncPrefs: MemberProfile["syncPrefs"] | null; error: string | null }> {
  try {
    const { data, error } = await client
      .from("profiles")
      .select("sync_prefs")
      .eq("id", userId)
      .maybeSingle();
    if (error) return { syncPrefs: null, error: error.message };
    return {
      syncPrefs: normalizeSyncPrefs(
        (data?.sync_prefs as MemberProfile["syncPrefs"] | undefined) || undefined
      ),
      error: null,
    };
  } catch (err) {
    return {
      syncPrefs: null,
      error: err instanceof Error ? err.message : "Lỗi tải sync_prefs",
    };
  }
}

export async function updateProfileSyncPrefs(
  client: SupabaseClient,
  userId: string,
  syncPrefs: MemberProfile["syncPrefs"]
): Promise<{ error: string | null }> {
  try {
    const { error } = await client
      .from("profiles")
      .update({ sync_prefs: syncPrefs })
      .eq("id", userId);
    if (error) return { error: error.message };
    return { error: null };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi lưu sync_prefs",
    };
  }
}

export async function deleteProfileRow(
  client: SupabaseClient,
  memberId: string
): Promise<void> {
  const { error } = await client.from("profiles").delete().eq("id", memberId);
  throwIfError(error, "deleteProfileRow");
}

export async function createInvitedMemberAccount(
  client: SupabaseClient,
  supabaseUrl: string,
  supabaseAnonKey: string,
  input: {
    email: string;
    password: string;
    fullName: string;
    shortName: string;
    role: MemberRole;
    track: StudyTrack;
    avatarColor: string;
  }
): Promise<{ error: string | null }> {
  const cleanEmail = input.email.trim().toLowerCase();
  const { error: inviteError } = await client.from("member_invites").upsert(
    {
      email: cleanEmail,
      full_name: input.fullName.trim(),
      short_name: input.shortName.trim(),
      avatar_color: input.avatarColor,
      role: input.role,
      track: input.track,
    },
    { onConflict: "email" }
  );
  if (inviteError) {
    return { error: inviteError.message };
  }

  const tempClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: signUpError } = await tempClient.auth.signUp({
    email: cleanEmail,
    password: input.password,
    options: { data: { full_name: input.fullName.trim() } },
  });
  if (signUpError) {
    const lowerMsg = signUpError.message.toLowerCase();
    // Nếu tài khoản đã tồn tại nhưng chưa xác nhận email, gọi RPC xác nhận ngay
    if (lowerMsg.includes("already registered")) {
      const { error: confirmErr } = await client.rpc(
        "admin_confirm_member_email",
        { target_email: cleanEmail }
      );
      if (!confirmErr) {
        return { error: null };
      }
    }
    return { error: signUpError.message };
  }

  // Tự động gọi RPC xác nhận email ngay (an toàn nếu đã chạy migration v6)
  await client.rpc("admin_confirm_member_email", {
    target_email: cleanEmail,
  });

  return { error: null };
}

export async function upsertStudyNoteRow(
  client: SupabaseClient,
  note: StudyNote,
  currentUserId?: string | null
): Promise<void> {
  const { error } = await client.from("study_notes").upsert(
    {
      id: note.id,
      topic_id: note.topicId,
      track: note.track,
      assignee_id: safeUuid(note.assigneeId),
      sections: encodeStudyNoteSections(note.sections, note.examAssigneeId),
      updated_by: safeUuid(note.updatedBy, currentUserId),
      updated_at: note.updatedAt || new Date().toISOString(),
    },
    { onConflict: "topic_id,track" }
  );
  throwIfError(error, "upsertStudyNoteRow");
}

export async function uploadNoteImage(
  client: SupabaseClient,
  file: File
): Promise<string> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "png";
  const path = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await client.storage
    .from("note-images")
    .upload(path, file, { upsert: true, cacheControl: "31536000" });
  if (error) {
    throw new Error(`[Supabase uploadNoteImage] ${error.message}`);
  }
  const { data } = client.storage.from("note-images").getPublicUrl(path);
  return data.publicUrl;
}

export async function upsertSettingsRow(
  client: SupabaseClient,
  settings: WorkspaceSettings
): Promise<void> {
  const { error } = await client.from("workspace_settings").upsert(
    {
      id: 1,
      group_name: settings.groupName,
      exam_date: settings.examDate,
      exam_date_noi: settings.examDateNoi || settings.examDate,
      sr_intervals: settings.srIntervals,
    },
    { onConflict: "id" }
  );
  throwIfError(error, "upsertSettingsRow");
}

export interface RealtimeTableChange {
  table: string;
  eventType: string;
  newRow?: Record<string, unknown>;
  oldRow?: Record<string, unknown>;
}

export function subscribeWorkspaceRealtime(
  client: SupabaseClient,
  options: { currentUserId: string; activeTrack: StudyTrack },
  onChanges: (changes: RealtimeTableChange[]) => void
): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: RealtimeTableChange[] = [];

  const enqueue = (table: string, payload: Record<string, unknown>) => {
    pending.push({
      table,
      eventType: String(payload.eventType || ""),
      newRow:
        payload.new && typeof payload.new === "object"
          ? (payload.new as Record<string, unknown>)
          : undefined,
      oldRow:
        payload.old && typeof payload.old === "object"
          ? (payload.old as Record<string, unknown>)
          : undefined,
    });
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      const batch = pending;
      pending = [];
      if (batch.length > 0) {
        onChanges(batch);
      }
    }, 1000);
  };

  const trackTables = [
    "study_notes",
    "exam_quizzes",
    "exam_papers",
    "timeline_events",
    "study_phases",
    "weekly_sprints",
    "group_sessions",
  ];

  const sharedTables = [
    "sections",
    "topics",
    "resources",
    "topic_resources",
    "clinic_questions",
    "workspace_settings",
  ];

  // Explicitly exclude "profiles" so private sync_prefs edits never broadcast to other members
  let channel = client.channel(`nu-troi-workspace-sync-${options.activeTrack}`);

  for (const table of trackTables) {
    channel = channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table,
        filter: `track=eq.${options.activeTrack}`,
      },
      (payload) => enqueue(table, payload as unknown as Record<string, unknown>)
    );
  }

  channel = channel.on(
    "postgres_changes",
    {
      event: "*",
      schema: "public",
      table: "user_topic_progress",
      filter: `user_id=eq.${options.currentUserId}`,
    },
    (payload) =>
      enqueue(
        "user_topic_progress",
        payload as unknown as Record<string, unknown>
      )
  );

  for (const table of sharedTables) {
    channel = channel.on(
      "postgres_changes",
      { event: "*", schema: "public", table },
      (payload) => enqueue(table, payload as unknown as Record<string, unknown>)
    );
  }

  channel.subscribe();

  return () => {
    if (timer) clearTimeout(timer);
    pending = [];
    void client.removeChannel(channel);
  };
}

export interface CloudExamQuizMetaRow {
  exam_paper_id: string;
  track: StudyTrack;
  title: string;
  subject_id: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface CloudExamQuizRow extends CloudExamQuizMetaRow {
  questions: unknown[];
}

export async function fetchExamQuizMetaFromCloud(
  client: SupabaseClient
): Promise<{ rows: CloudExamQuizMetaRow[]; error: string | null }> {
  try {
    const { data, error } = await client
      .from("exam_quizzes")
      .select("exam_paper_id, track, title, subject_id, updated_by, updated_at");
    if (error) return { rows: [], error: error.message };
    return { rows: (data || []) as CloudExamQuizMetaRow[], error: null };
  } catch (err) {
    return {
      rows: [],
      error: err instanceof Error ? err.message : "Lỗi tải metadata exam_quizzes",
    };
  }
}

export async function fetchExamQuizzesByIds(
  client: SupabaseClient,
  examPaperIds: string[]
): Promise<{ rows: CloudExamQuizRow[]; error: string | null }> {
  if (examPaperIds.length === 0) return { rows: [], error: null };
  try {
    const allRows: CloudExamQuizRow[] = [];
    const CHUNK_SIZE = 25;
    for (let i = 0; i < examPaperIds.length; i += CHUNK_SIZE) {
      const chunk = examPaperIds.slice(i, i + CHUNK_SIZE);
      const { data, error } = await client
        .from("exam_quizzes")
        .select(
          "exam_paper_id, track, title, subject_id, questions, updated_by, updated_at"
        )
        .in("exam_paper_id", chunk);
      if (error) return { rows: [], error: error.message };
      allRows.push(...((data || []) as CloudExamQuizRow[]));
    }
    return { rows: allRows, error: null };
  } catch (err) {
    return {
      rows: [],
      error: err instanceof Error ? err.message : "Lỗi tải chi tiết exam_quizzes",
    };
  }
}

export async function fetchSingleExamQuizById(
  client: SupabaseClient,
  examPaperId: string
): Promise<{ row: CloudExamQuizRow | null; error: string | null }> {
  try {
    const { data, error } = await client
      .from("exam_quizzes")
      .select(
        "exam_paper_id, track, title, subject_id, questions, updated_by, updated_at"
      )
      .eq("exam_paper_id", examPaperId)
      .maybeSingle();
    if (error) return { row: null, error: error.message };
    return { row: (data as CloudExamQuizRow | null) || null, error: null };
  } catch (err) {
    return {
      row: null,
      error: err instanceof Error ? err.message : "Lỗi tải exam_quiz",
    };
  }
}

export async function fetchExamQuizzesFromCloud(
  client: SupabaseClient
): Promise<{ rows: CloudExamQuizRow[]; error: string | null }> {
  try {
    const { data, error } = await client
      .from("exam_quizzes")
      .select("exam_paper_id, track, title, subject_id, questions, updated_by, updated_at");
    if (error) return { rows: [], error: error.message };
    return { rows: (data || []) as CloudExamQuizRow[], error: null };
  } catch (err) {
    return {
      rows: [],
      error: err instanceof Error ? err.message : "Lỗi tải exam_quizzes",
    };
  }
}

export async function upsertExamQuizRow(
  client: SupabaseClient,
  payload: {
    examPaperId: string;
    track: StudyTrack;
    title: string;
    subjectId: string | null;
    questions: unknown[];
    updatedBy?: string | null;
  }
): Promise<{ error: string | null }> {
  try {
    const { error } = await client.from("exam_quizzes").upsert(
      {
        exam_paper_id: payload.examPaperId,
        track: payload.track,
        title: payload.title,
        subject_id: payload.subjectId,
        questions: payload.questions,
        updated_by: safeUuid(payload.updatedBy),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "exam_paper_id" }
    );
    if (error) return { error: error.message };
    return { error: null };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi lưu exam_quizzes",
    };
  }
}

export async function deleteExamQuizRow(
  client: SupabaseClient,
  examPaperId: string
): Promise<void> {
  try {
    await client.from("exam_quizzes").delete().eq("exam_paper_id", examPaperId);
  } catch {
    // Ignore
  }
}

const localQuizAttemptWrites = new Map<string, number>();
let lastAnyLocalQuizAttemptWriteAt = 0;

export function markLocalQuizAttemptWrite(examPaperId: string): void {
  const now = Date.now();
  localQuizAttemptWrites.set(examPaperId, now);
  lastAnyLocalQuizAttemptWriteAt = now;
}

export function isRecentLocalQuizAttemptWrite(
  examPaperId?: string,
  windowMs = 4000
): boolean {
  const now = Date.now();
  if (examPaperId) {
    const ts = localQuizAttemptWrites.get(examPaperId) || 0;
    return now - ts < windowMs;
  }
  return now - lastAnyLocalQuizAttemptWriteAt < windowMs;
}

export interface CloudQuizAttemptRow {
  exam_paper_id: string;
  member_id: string;
  member_name: string;
  track: StudyTrack;
  highlight_color: string;
  selected_answers: Record<string, string>;
  text_highlights: Record<string, Record<string, Array<{ text: string; color: string }>>>;
  notes: Record<string, string>;
  flagged_question_ids: string[];
  updated_at: string;
}

export async function fetchQuizAttemptsFromCloud(
  client: SupabaseClient,
  examPaperId: string,
  memberId?: string
): Promise<{ rows: CloudQuizAttemptRow[]; error: string | null }> {
  try {
    let query = client
      .from("exam_quiz_attempts")
      .select(
        "exam_paper_id, member_id, member_name, track, highlight_color, selected_answers, text_highlights, notes, flagged_question_ids, updated_at"
      )
      .eq("exam_paper_id", examPaperId);
    if (memberId) {
      query = query.eq("member_id", memberId);
    }
    const { data, error } = await query;
    if (error) return { rows: [], error: error.message };
    return { rows: (data || []) as CloudQuizAttemptRow[], error: null };
  } catch (err) {
    return {
      rows: [],
      error: err instanceof Error ? err.message : "Lỗi tải bài làm nhóm",
    };
  }
}

export async function upsertQuizAttemptRow(
  client: SupabaseClient,
  payload: {
    examPaperId: string;
    memberId: string;
    memberName: string;
    track: StudyTrack;
    highlightColor: string;
    selectedAnswers: Record<string, string>;
    textHighlights: Record<string, Record<string, Array<{ text: string; color: string }>>>;
    notes: Record<string, string>;
    flaggedQuestionIds: string[];
  }
): Promise<{ error: string | null }> {
  try {
    markLocalQuizAttemptWrite(payload.examPaperId);
    const clampedTrack: "noi" | "ngoai" =
      payload.track === "noi" ? "noi" : "ngoai";
    const { error } = await client.from("exam_quiz_attempts").upsert(
      {
        exam_paper_id: payload.examPaperId,
        member_id: payload.memberId,
        member_name: payload.memberName,
        track: clampedTrack,
        highlight_color: payload.highlightColor,
        selected_answers: payload.selectedAnswers,
        text_highlights: payload.textHighlights,
        notes: payload.notes,
        flagged_question_ids: payload.flaggedQuestionIds,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "exam_paper_id,member_id" }
    );
    if (error) return { error: error.message };
    return { error: null };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi lưu highlight nhóm",
    };
  }
}

export async function fetchAllMemberQuizAttemptsFromCloud(
  client: SupabaseClient,
  memberId: string
): Promise<{ rows: CloudQuizAttemptRow[]; error: string | null }> {
  try {
    const { data, error } = await client
      .from("exam_quiz_attempts")
      .select(
        "exam_paper_id, member_id, member_name, track, highlight_color, selected_answers, text_highlights, notes, flagged_question_ids, updated_at"
      )
      .eq("member_id", memberId);
    if (error) return { rows: [], error: error.message };
    return { rows: (data || []) as CloudQuizAttemptRow[], error: null };
  } catch (err) {
    return {
      rows: [],
      error: err instanceof Error ? err.message : "Lỗi tải danh sách bài đang làm",
    };
  }
}

export function subscribeMemberQuizAttemptsRealtime(
  client: SupabaseClient,
  memberId: string,
  onChange: () => void
): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const trigger = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(onChange, 500);
  };
  const channel = client
    .channel(`member-quiz-attempts-${memberId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "exam_quiz_attempts",
        filter: `member_id=eq.${memberId}`,
      },
      trigger
    )
    .subscribe();

  return () => {
    if (timer) clearTimeout(timer);
    void client.removeChannel(channel);
  };
}

export function subscribeQuizAttemptsRealtime(
  client: SupabaseClient,
  examPaperId: string,
  onChange: () => void
): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const trigger = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(onChange, 500);
  };
  const channel = client
    .channel(`quiz-attempts-${examPaperId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "exam_quiz_attempts",
        filter: `exam_paper_id=eq.${examPaperId}`,
      },
      trigger
    )
    .subscribe();

  return () => {
    if (timer) clearTimeout(timer);
    void client.removeChannel(channel);
  };
}

export interface OnlinePresenceHandle {
  updatePayload: (patch: Partial<OnlineDeviceSession>) => void;
  unsubscribe: () => void;
}

export function subscribeOnlinePresence(
  client: SupabaseClient,
  initialPayload: OnlineDeviceSession,
  listenToOthers: boolean,
  onSync: (byMemberId: Record<string, MemberPresenceSummary>) => void
): OnlinePresenceHandle {
  let currentPayload: OnlineDeviceSession = { ...initialPayload };
  let subscribed = false;

  const channel = client.channel("nu-troi-online-presence-v1", {
    config: {
      presence: {
        key: initialPayload.sessionId,
      },
    },
  });

  const emitSummary = () => {
    if (!listenToOthers) return;
    const rawState = channel.presenceState<OnlineDeviceSession>();
    const sessionsByMember = new Map<string, OnlineDeviceSession[]>();

    for (const metas of Object.values(rawState)) {
      if (!Array.isArray(metas)) continue;
      for (const meta of metas) {
        if (!meta || typeof meta.memberId !== "string" || !meta.memberId) continue;
        const list = sessionsByMember.get(meta.memberId) || [];
        list.push(meta);
        sessionsByMember.set(meta.memberId, list);
      }
    }

    const summary: Record<string, MemberPresenceSummary> = {};
    for (const [memberId, sessions] of sessionsByMember.entries()) {
      const deviceMap = new Map<
        string,
        {
          deviceId: string;
          deviceType: "desktop" | "mobile" | "tablet";
          deviceLabel: string;
          tabCount: number;
          currentPath: string;
          lastActiveAt: string;
        }
      >();

      for (const s of sessions) {
        const dId = s.deviceId || s.sessionId;
        const existing = deviceMap.get(dId);
        if (!existing) {
          deviceMap.set(dId, {
            deviceId: dId,
            deviceType: s.deviceType || "desktop",
            deviceLabel: s.deviceLabel || "Thiết bị",
            tabCount: 1,
            currentPath: s.currentPath || "/",
            lastActiveAt: s.lastActiveAt || s.onlineSince || new Date().toISOString(),
          });
        } else {
          existing.tabCount += 1;
          const prevTs = Date.parse(existing.lastActiveAt) || 0;
          const curTs = Date.parse(s.lastActiveAt || "") || 0;
          if (curTs >= prevTs) {
            existing.currentPath = s.currentPath || existing.currentPath;
            existing.lastActiveAt = s.lastActiveAt || existing.lastActiveAt;
          }
        }
      }

      const devices = Array.from(deviceMap.values()).sort(
        (a, b) => (Date.parse(b.lastActiveAt) || 0) - (Date.parse(a.lastActiveAt) || 0)
      );

      summary[memberId] = {
        memberId,
        isOnline: devices.length > 0,
        deviceCount: devices.length,
        tabCount: sessions.length,
        devices,
      };
    }

    onSync(summary);
  };

  if (listenToOthers) {
    channel.on("presence", { event: "sync" }, emitSummary);
  }

  channel.subscribe(async (status) => {
    if (status === "SUBSCRIBED") {
      subscribed = true;
      try {
        await channel.track(currentPayload);
      } catch {
        // ignore transient track error
      }
      if (listenToOthers) {
        emitSummary();
      }
    }
  });

  return {
    updatePayload(patch: Partial<OnlineDeviceSession>) {
      currentPayload = {
        ...currentPayload,
        ...patch,
        lastActiveAt: new Date().toISOString(),
      };
      if (subscribed) {
        void channel.track(currentPayload).catch(() => {});
      }
    },
    unsubscribe() {
      subscribed = false;
      void channel.untrack().catch(() => {});
      void client.removeChannel(channel);
    },
  };
}

export const PRIVATE_MATERIAL_PREFIX = "sb-private://";
export const PRIVATE_CHUNKED_PREFIX = "sb-private-chunked://";
const CHUNK_SIZE_BYTES = 40 * 1024 * 1024; // 40MB (< 50MB Supabase Free per-file cap)

export function isPrivateMaterialUrl(url: string): boolean {
  return (
    typeof url === "string" &&
    (url.startsWith(PRIVATE_MATERIAL_PREFIX) ||
      url.startsWith(PRIVATE_CHUNKED_PREFIX))
  );
}

export function isChunkedPrivateMaterialUrl(url: string): boolean {
  return typeof url === "string" && url.startsWith(PRIVATE_CHUNKED_PREFIX);
}

export async function uploadPrivateMaterialFile(
  client: SupabaseClient,
  file: File,
  track: StudyTrack,
  onProgress?: (label: string) => void
): Promise<{ privateUrl: string | null; error: string | null }> {
  try {
    const safeName = file.name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9._-]+/g, "_")
      .slice(0, 80);
    const stamp = Date.now();

    // Small/normal file <= 45MB: single-shot upload
    if (file.size <= 45 * 1024 * 1024) {
      onProgress?.("Đang tải file lên kho riêng tư...");
      const path = `${track}/${stamp}_${safeName}`;
      const { error } = await client.storage
        .from("private-materials")
        .upload(path, file, { upsert: false, contentType: file.type || undefined });
      if (error) {
        return {
          privateUrl: null,
          error:
            error.message.includes("Bucket not found") ||
            error.message.includes("not found")
              ? "Chưa khởi tạo kho riêng tư trên Supabase. Hãy chạy file SQL v9_private_storage_bucket.sql 1 lần trong Supabase SQL Editor."
              : error.message,
        };
      }
      return { privateUrl: `${PRIVATE_MATERIAL_PREFIX}${path}`, error: null };
    }

    // Heavy file > 45MB: auto-split into 40MB chunks
    const totalChunks = Math.ceil(file.size / CHUNK_SIZE_BYTES);
    const chunkPaths: string[] = [];

    for (let i = 0; i < totalChunks; i++) {
      onProgress?.(`Đang tải phần ${i + 1}/${totalChunks} (${Math.round(((i + 1) / totalChunks) * 100)}%)...`);
      const start = i * CHUNK_SIZE_BYTES;
      const end = Math.min(file.size, start + CHUNK_SIZE_BYTES);
      const blob = file.slice(start, end);
      const chunkPath = `${track}/${stamp}_${safeName}.part_${String(i).padStart(3, "0")}`;
      const { error } = await client.storage
        .from("private-materials")
        .upload(chunkPath, blob, {
          upsert: false,
          contentType: "application/octet-stream",
        });
      if (error) {
        return {
          privateUrl: null,
          error:
            error.message.includes("Bucket not found") ||
            error.message.includes("not found")
              ? "Chưa khởi tạo kho riêng tư trên Supabase. Hãy chạy file SQL v9_private_storage_bucket.sql 1 lần trong Supabase SQL Editor."
              : error.message,
        };
      }
      chunkPaths.push(chunkPath);
    }

    onProgress?.("Đang hoàn tất mục lục file...");
    const manifest = {
      fileName: file.name,
      mimeType: file.type || "application/pdf",
      size: file.size,
      chunks: chunkPaths,
    };
    const manifestPath = `${track}/${stamp}_${safeName}.manifest.json`;
    const manifestBlob = new Blob([JSON.stringify(manifest)], {
      type: "application/json",
    });
    const { error: mErr } = await client.storage
      .from("private-materials")
      .upload(manifestPath, manifestBlob, {
        upsert: false,
        contentType: "application/json",
      });
    if (mErr) {
      return { privateUrl: null, error: mErr.message };
    }
    return { privateUrl: `${PRIVATE_CHUNKED_PREFIX}${manifestPath}`, error: null };
  } catch (err) {
    return {
      privateUrl: null,
      error: err instanceof Error ? err.message : "Lỗi tải file lên kho riêng tư",
    };
  }
}

export async function createPrivateMaterialSignedUrl(
  client: SupabaseClient,
  privateUrl: string,
  expiresInSeconds = 3600
): Promise<{ url: string | null; isBlob?: boolean; error: string | null }> {
  try {
    if (!isChunkedPrivateMaterialUrl(privateUrl)) {
      const path = privateUrl.replace(PRIVATE_MATERIAL_PREFIX, "");
      const { data, error } = await client.storage
        .from("private-materials")
        .createSignedUrl(path, expiresInSeconds);
      if (error || !data?.signedUrl) {
        return {
          url: null,
          error: error?.message || "Không tạo được liên kết xem tạm",
        };
      }
      return { url: data.signedUrl, isBlob: false, error: null };
    }

    // Reassemble chunked file in browser memory
    const manifestPath = privateUrl.replace(PRIVATE_CHUNKED_PREFIX, "");
    const { data: mUrlData, error: mErr } = await client.storage
      .from("private-materials")
      .createSignedUrl(manifestPath, expiresInSeconds);
    if (mErr || !mUrlData?.signedUrl) {
      return {
        url: null,
        error: mErr?.message || "Không đọc được thông tin file nhiều phần",
      };
    }

    const mResp = await fetch(mUrlData.signedUrl);
    const manifest = (await mResp.json()) as {
      mimeType?: string;
      chunks: string[];
    };

    const buffers: ArrayBuffer[] = [];
    for (const chunkPath of manifest.chunks) {
      const { data: cData, error: cErr } = await client.storage
        .from("private-materials")
        .createSignedUrl(chunkPath, expiresInSeconds);
      if (cErr || !cData?.signedUrl) {
        return { url: null, error: cErr?.message || "Thiếu mảnh dữ liệu file" };
      }
      const resp = await fetch(cData.signedUrl);
      buffers.push(await resp.arrayBuffer());
    }

    const stitchedBlob = new Blob(buffers, {
      type: manifest.mimeType || "application/pdf",
    });
    const blobUrl = URL.createObjectURL(stitchedBlob);
    return { url: blobUrl, isBlob: true, error: null };
  } catch (err) {
    return {
      url: null,
      error: err instanceof Error ? err.message : "Lỗi mở khóa file riêng tư",
    };
  }
}

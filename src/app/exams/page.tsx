"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  BookOpenCheck,
  CalendarClock,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Download,
  Edit3,
  FileCheck2,
  FileText,
  GripVertical,
  Layers,
  Play,
  Plus,
  Search,
  Shuffle,
  Square,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { exportQuizToMarkdown } from "@/lib/examQuizExporter";

const ExamQuizImportModal = dynamic(
  () =>
    import("@/components/ExamQuizImportModal").then(
      (m) => m.ExamQuizImportModal
    ),
  { ssr: false }
);
const ExamQuizRunner = dynamic(
  () => import("@/components/ExamQuizRunner").then((m) => m.ExamQuizRunner),
  { ssr: false }
);
const TopicExamComposerModal = dynamic(
  () =>
    import("@/components/TopicExamComposerModal").then(
      (m) => m.TopicExamComposerModal
    ),
  { ssr: false }
);
const DeadlineCompositeExamModal = dynamic(
  () =>
    import("@/components/DeadlineCompositeExamModal").then(
      (m) => m.DeadlineCompositeExamModal
    ),
  { ssr: false }
);
import {
  loadQuizAttempt,
  mergeQuizSourceExams,
  type QuizBankItem,
  type QuizOptionKey,
  type QuizOptionsMap,
  type QuizQuestion,
  type QuizSourceExam,
} from "@/types/quiz";
import { StatusSelect } from "@/components/StatusBadge";
import type { ExamPaper, ExamPaperStatus, ExamScope, Topic } from "@/types";
import {
  addDaysISO,
  cn,
  daysBetween,
  formatDateVN,
  formatShortDateVN,
  getTodayISO,
  normalizeVN,
  SUBJECT_COLOR_HEX,
} from "@/lib/utils";
import {
  applyCustomOrder,
  groupItemsByDeadline,
  loadCustomOrder,
  moveItemInOrder,
  saveCustomOrder,
  type ListSortMode,
} from "@/lib/sortOrder";
import {
  loadViewState,
  saveViewState,
  useScrollRestoration,
} from "@/lib/viewState";

interface ExamsViewState {
  examTab: "subject" | "topic";
  search: string;
  selectedSubjectFilter: string;
  statusFilter: "all" | "ready" | "in_progress" | "empty";
  subjectSortMode: ListSortMode;
  openSubjects: Record<string, boolean>;
  topicTabSubjectId: string;
  topicSearch: string;
  topicExamFilter: "all" | "has_exam" | "empty";
  topicSortMode: ListSortMode;
  collapsedSections: Record<string, boolean>;
  expandedTopics: Record<string, boolean>;
}

const GENERAL_KEY = "__general_exams__";
const OPTION_KEYS: QuizOptionKey[] = ["A", "B", "C", "D", "E"];

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function shouldKeepOptionOrder(options: QuizOptionsMap): boolean {
  const combined = OPTION_KEYS.map((k) => normalizeVN(options[k] || "")).join(" | ");
  return (
    combined.includes("tat ca deu dung") ||
    combined.includes("tat ca deu sai") ||
    combined.includes("tat ca cac benh ly tren") ||
    combined.includes("ca a va b") ||
    combined.includes("a va b deu") ||
    combined.includes("a, b, c deu") ||
    combined.includes("a,b,c dung") ||
    combined.includes("cac cau tren deu")
  );
}

function shuffleQuestionOptions(q: QuizQuestion): QuizQuestion {
  const activeKeys = OPTION_KEYS.filter(
    (k) => typeof q.options?.[k] === "string" && (q.options[k] || "").trim().length > 0
  );
  if (activeKeys.length < 2 || shouldKeepOptionOrder(q.options)) {
    return { ...q, options: { ...q.options } };
  }

  const shuffledOldKeys = shuffleArray(activeKeys);
  const newOptions: QuizOptionsMap = {
    A: q.options.A || "",
    B: q.options.B || "",
    C: q.options.C || "",
    D: q.options.D || "",
    ...(q.options.E !== undefined ? { E: q.options.E } : {}),
  };
  const oldToNew = new Map<QuizOptionKey, QuizOptionKey>();

  activeKeys.forEach((slotKey, idx) => {
    const oldKey = shuffledOldKeys[idx];
    newOptions[slotKey] = q.options[oldKey] || "";
    oldToNew.set(oldKey, slotKey);
  });

  const remapKey = (k: QuizOptionKey | null | undefined): QuizOptionKey | null => {
    if (!k) return null;
    return oldToNew.get(k) || k;
  };

  return {
    ...q,
    options: newOptions,
    correctAnswer: remapKey(q.correctAnswer),
    originalCorrectAnswer:
      q.originalCorrectAnswer !== undefined
        ? remapKey(q.originalCorrectAnswer)
        : undefined,
  };
}

function ExamsPageContent() {
  const searchParams = useSearchParams();
  const {
    state,
    activeMember,
    activeTrack,
    trackMembers,
    mySubjects,
    mySections,
    myTopics,
    visibleExamPapers,
    quizBank,
    mobileMode,
    quizSyncError: syncErrorMsg,
    quizAttemptsVersion,
    accountDataVersion,
    syncPersonalQuizAttemptsFromCloud,
    saveQuizToBank,
    removeQuizFromBank,
    addExamPaper,
    updateExamPaper,
    deleteExamPaper,
    getExamDeadline,
    setExamDeadline,
    getStudyNote,
    setExamTopicAssignee,
    getStudyNoteDeadline,
    setStudyNoteDeadline,
    getProgress,
    updateTopicStatus,
  } = useStore();

  const examsStateKey = `exams:${activeTrack}`;
  const examsHydratedKeyRef = useRef<string | null>(null);
  const isAdmin =
    activeMember?.role === "super_admin" ||
    activeMember?.role === "track_admin";

  // Top-level 2 sections: "subject" (Đề thi theo môn) vs "topic" (Đề thi theo bài)
  const [examTab, setExamTab] = useState<"subject" | "topic">("subject");

  // --- Section 1 (Đề thi theo môn) state ---
  const [search, setSearch] = useState("");
  const subjectSearchInputRef = useRef<HTMLInputElement | null>(null);
  const topicSearchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      if (e.key.toLowerCase() !== "f") return;
      if (document.querySelector('[data-quiz-runner-open="true"]')) return;

      const activeInput =
        topicSearchInputRef.current || subjectSearchInputRef.current;
      if (!activeInput) return;

      e.preventDefault();
      const sel = window.getSelection()?.toString().trim() || "";
      if (sel && sel.length <= 80 && !sel.includes("\n")) {
        if (topicSearchInputRef.current) setTopicSearch(sel);
        else setSearch(sel);
      }
      activeInput.scrollIntoView({ behavior: "smooth", block: "center" });
      activeInput.focus();
      activeInput.select();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "ready" | "in_progress" | "empty">("all");
  const [subjectSortMode, setSubjectSortMode] = useState<ListSortMode>("deadline");
  const [subjectCustomOrderIds, setSubjectCustomOrderIds] = useState<string[]>([]);
  const [draggedPaperId, setDraggedPaperId] = useState<string | null>(null);
  const [dragOverPaperId, setDragOverPaperId] = useState<string | null>(null);
  const [dragOverPaperDeadlineKey, setDragOverPaperDeadlineKey] = useState<string | null>(null);
  const [openSubjects, setOpenSubjects] = useState<Record<string, boolean>>({});

  // --- Section 2 (Đề thi theo bài — đồng bộ Đề cương) state ---
  const [topicTabSubjectId, setTopicTabSubjectId] = useState<string>("");
  const [topicSearch, setTopicSearch] = useState("");
  const [topicExamFilter, setTopicExamFilter] = useState<"all" | "has_exam" | "empty">("all");
  const [topicSortMode, setTopicSortMode] = useState<ListSortMode>("deadline");
  const [topicCustomOrderIds, setTopicCustomOrderIds] = useState<string[]>([]);
  const [draggedTopicId, setDraggedTopicId] = useState<string | null>(null);
  const [dragOverTopicId, setDragOverTopicId] = useState<string | null>(null);
  const [dragOverTopicDeadlineKey, setDragOverTopicDeadlineKey] = useState<string | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>({});
  const [checkedTopicIds, setCheckedTopicIds] = useState<string[]>([]);

  // Restore saved view state on mount or track switch
  useEffect(() => {
    const saved = loadViewState<ExamsViewState>(examsStateKey);
    examsHydratedKeyRef.current = examsStateKey;
    if (saved) {
      if (saved.examTab) setExamTab(saved.examTab);
      if (typeof saved.search === "string") setSearch(saved.search);
      if (saved.selectedSubjectFilter) setSelectedSubjectFilter(saved.selectedSubjectFilter);
      if (saved.statusFilter) setStatusFilter(saved.statusFilter);
      if (saved.subjectSortMode) {
        setSubjectSortMode(
          saved.subjectSortMode === "custom" ? "topic_group" : saved.subjectSortMode
        );
      }
      if (saved.openSubjects) setOpenSubjects(saved.openSubjects);
      if (saved.topicTabSubjectId) setTopicTabSubjectId(saved.topicTabSubjectId);
      if (typeof saved.topicSearch === "string") setTopicSearch(saved.topicSearch);
      if (saved.topicExamFilter) setTopicExamFilter(saved.topicExamFilter);
      if (saved.topicSortMode) {
        setTopicSortMode(
          saved.topicSortMode === "custom" ? "topic_group" : saved.topicSortMode
        );
      }
      if (saved.collapsedSections) setCollapsedSections(saved.collapsedSections);
      if (saved.expandedTopics) setExpandedTopics(saved.expandedTopics);
    }
  }, [examsStateKey]);

  // Persist view state changes
  useEffect(() => {
    if (examsHydratedKeyRef.current !== examsStateKey) return;
    saveViewState<ExamsViewState>(examsStateKey, {
      examTab,
      search,
      selectedSubjectFilter,
      statusFilter,
      subjectSortMode,
      openSubjects,
      topicTabSubjectId,
      topicSearch,
      topicExamFilter,
      topicSortMode,
      collapsedSections,
      expandedTopics,
    });
  }, [
    examsStateKey,
    examTab,
    search,
    selectedSubjectFilter,
    statusFilter,
    subjectSortMode,
    openSubjects,
    topicTabSubjectId,
    topicSearch,
    topicExamFilter,
    topicSortMode,
    collapsedSections,
    expandedTopics,
  ]);

  useScrollRestoration(`exams:${activeTrack}:${examTab}`, visibleExamPapers.length >= 0);

  // Modals & Active Quiz Runner
  const [quizImportOpen, setQuizImportOpen] = useState(false);
  const [quizImportTarget, setQuizImportTarget] = useState<ExamPaper | null>(null);
  const [importDefaultScope, setImportDefaultScope] = useState<ExamScope>("full");
  const [importDefaultSubjectId, setImportDefaultSubjectId] = useState<string | null>(null);
  const [importDefaultTopicId, setImportDefaultTopicId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [deadlineCompositeModal, setDeadlineCompositeModal] = useState<{
    dateISO: string | null;
    topics: Topic[];
  } | null>(null);

  // Edit Exam Paper Modal state
  const [editingPaper, setEditingPaper] = useState<ExamPaper | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSubjectId, setEditSubjectId] = useState("");
  const [editYear, setEditYear] = useState("");
  const [editDeadline, setEditDeadline] = useState("");
  const [editTopicLabel, setEditTopicLabel] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editStatus, setEditStatus] = useState<ExamPaperStatus>("in_progress");
  const [editFileUrl, setEditFileUrl] = useState("");

  const openEditPaperModal = (paper: ExamPaper) => {
    setEditingPaper(paper);
    setEditTitle(paper.title);
    setEditSubjectId(paper.subjectId || "");
    setEditYear(paper.year ? String(paper.year) : "");
    setEditDeadline(getExamDeadline(paper.id) || paper.reviewDate || "");
    setEditTopicLabel(paper.topicLabel || "");
    setEditNotes(paper.notes || "");
    setEditStatus(paper.status || "in_progress");
    setEditFileUrl(paper.fileUrl || "");
  };

  const handleSaveEditPaper = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPaper || !editTitle.trim()) return;
    const trimmedTitle = editTitle.trim();
    const nextSubjectId = editSubjectId || null;
    const parsedYear = editYear.trim()
      ? Number.parseInt(editYear.trim(), 10) || null
      : null;
    const nextDeadline = editDeadline.trim() || null;

    updateExamPaper({
      ...editingPaper,
      title: trimmedTitle,
      subjectId: nextSubjectId,
      year: parsedYear,
      reviewDate: nextDeadline,
      topicLabel: editTopicLabel.trim() || null,
      notes: editNotes.trim(),
      status: editStatus,
      fileUrl: editFileUrl.trim(),
    });
    setExamDeadline(editingPaper.id, nextDeadline);

    const existingQuiz = quizBank[editingPaper.id];
    if (
      existingQuiz &&
      (existingQuiz.title !== trimmedTitle ||
        existingQuiz.subjectId !== nextSubjectId)
    ) {
      saveQuizToBank({
        ...existingQuiz,
        title: trimmedTitle,
        subjectId: nextSubjectId,
      });
    }
    setEditingPaper(null);
  };

  const [activeQuiz, setActiveQuiz] = useState<QuizBankItem | null>(null);
  const [activeQuizIsEphemeral, setActiveQuizIsEphemeral] = useState(false);
  const [attemptTick, setAttemptTick] = useState(0);
  const openedParamRef = useRef<string | null>(null);

  // Trigger immediate cloud sync of personal exam attempts when opening /exams
  useEffect(() => {
    void syncPersonalQuizAttemptsFromCloud();
  }, [syncPersonalQuizAttemptsFromCloud]);

  // Refresh in-progress counts & filters whenever cloud exam attempts sync
  useEffect(() => {
    if (quizAttemptsVersion > 0) {
      setAttemptTick((t) => t + 1);
    }
  }, [quizAttemptsVersion]);

  useEffect(() => {
    if (accountDataVersion > 0) {
      setSubjectCustomOrderIds(loadCustomOrder(`exams-subject:${activeTrack}`));
      setTopicCustomOrderIds(loadCustomOrder(`exams-topic:${activeTrack}`));
    }
  }, [accountDataVersion, activeTrack]);

  // Auto-open quiz when navigated via /exams?open=<paperId>
  useEffect(() => {
    const openId = searchParams.get("open");
    if (!openId || openedParamRef.current === openId) return;
    const targetQuiz = quizBank[openId];
    if (targetQuiz) {
      openedParamRef.current = openId;
      setActiveQuizIsEphemeral(false);
      setActiveQuiz(targetQuiz);
    }
  }, [searchParams, quizBank]);

  const displayedSubjects = useMemo(
    () => [...mySubjects].sort((a, b) => a.sortOrder - b.sortOrder),
    [mySubjects]
  );

  // Keep selected subjects valid when switching track
  useEffect(() => {
    if (
      selectedSubjectFilter !== "all" &&
      selectedSubjectFilter !== GENERAL_KEY &&
      !displayedSubjects.some((s) => s.id === selectedSubjectFilter)
    ) {
      setSelectedSubjectFilter("all");
    }
    if (!displayedSubjects.some((s) => s.id === topicTabSubjectId)) {
      setTopicTabSubjectId(displayedSubjects[0]?.id || "");
    }
    setCheckedTopicIds([]);
  }, [displayedSubjects, selectedSubjectFilter, topicTabSubjectId, activeTrack]);

  // Split visibleExamPapers into subject-level vs topic-level
  const subjectExamPapers = useMemo(
    () => visibleExamPapers.filter((p) => p.examScope !== "topic"),
    [visibleExamPapers]
  );

  const topicExamPapers = useMemo(
    () => visibleExamPapers.filter((p) => p.examScope === "topic"),
    [visibleExamPapers]
  );

  // Map topicId -> ExamPaper[] (only topic-scoped papers)
  const papersByTopicId = useMemo(() => {
    const map = new Map<string, ExamPaper[]>();
    for (const p of topicExamPapers) {
      if (!p.topicId) continue;
      const list = map.get(p.topicId) || [];
      list.push(p);
      map.set(p.topicId, list);
    }
    return map;
  }, [topicExamPapers]);

  // Load persisted custom orders
  const subjectOrderScopeKey = `exams-full:${activeTrack}:${selectedSubjectFilter}`;
  useEffect(() => {
    setSubjectCustomOrderIds(loadCustomOrder(subjectOrderScopeKey));
  }, [subjectOrderScopeKey]);

  const activeTopicSubject = useMemo(
    () =>
      displayedSubjects.find((s) => s.id === topicTabSubjectId) ||
      displayedSubjects[0] ||
      null,
    [displayedSubjects, topicTabSubjectId]
  );

  // Shared custom order key with Tài liệu (syllabus) so reordering stays synced!
  const topicOrderScopeKey = activeTopicSubject
    ? `topics:${activeTrack}:${activeTopicSubject.id}`
    : "";

  useEffect(() => {
    if (!topicOrderScopeKey) {
      setTopicCustomOrderIds([]);
      return;
    }
    setTopicCustomOrderIds(loadCustomOrder(topicOrderScopeKey));
  }, [topicOrderScopeKey]);

  const readyCount = useMemo(
    () => visibleExamPapers.filter((p) => Boolean(quizBank[p.id])).length,
    [visibleExamPapers, quizBank]
  );

  const topicsWithQuizCount = useMemo(() => {
    let count = 0;
    for (const t of myTopics) {
      const list = papersByTopicId.get(t.id) || [];
      if (list.some((p) => (quizBank[p.id]?.questions.length || 0) > 0)) {
        count += 1;
      }
    }
    return count;
  }, [myTopics, papersByTopicId, quizBank]);

  // --- Section 1 filtering & sorting ---
  const filteredSubjectPapers = useMemo(() => {
    const q = normalizeVN(search.trim());
    const base = [...subjectExamPapers]
      .sort((a, b) => {
        const aHasQuiz = Boolean(quizBank[a.id]);
        const bHasQuiz = Boolean(quizBank[b.id]);
        if (aHasQuiz !== bHasQuiz) return aHasQuiz ? -1 : 1;
        return (b.year || 0) - (a.year || 0);
      })
      .filter((p) => {
        if (selectedSubjectFilter !== "all") {
          if (selectedSubjectFilter === GENERAL_KEY && p.subjectId) return false;
          if (selectedSubjectFilter !== GENERAL_KEY && p.subjectId !== selectedSubjectFilter) {
            return false;
          }
        }
        const quiz = quizBank[p.id];
        if (statusFilter === "ready" && !quiz) return false;
        if (statusFilter === "empty" && quiz) return false;
        if (statusFilter === "in_progress") {
          if (!quiz) return false;
          const attempt = loadQuizAttempt(p.id);
          const marked = attempt ? Object.keys(attempt.selectedAnswers || {}).length : 0;
          if (marked === 0) return false;
        }
        if (!q) return true;
        return (
          normalizeVN(p.title).includes(q) ||
          normalizeVN(p.notes || "").includes(q) ||
          normalizeVN(p.topicLabel || "").includes(q) ||
          String(p.year || "").includes(q) ||
          Boolean(
            quiz?.questions.some((qq) =>
              normalizeVN(qq.sectionLabel || "").includes(q)
            )
          )
        );
      });

    return applyCustomOrder(base, subjectCustomOrderIds);
  }, [
    subjectExamPapers,
    search,
    quizBank,
    selectedSubjectFilter,
    statusFilter,
    subjectCustomOrderIds,
    attemptTick,
  ]);

  const deadlineGroupedSubjectPapers = useMemo(
    () =>
      groupItemsByDeadline(
        filteredSubjectPapers,
        (p) => getExamDeadline(p.id) || p.reviewDate || null
      ),
    [filteredSubjectPapers, getExamDeadline]
  );

  const subjectGroups = useMemo(() => {
    const groups: Array<{
      key: string;
      name: string;
      subjectId: string | null;
      papers: ExamPaper[];
    }> = displayedSubjects.map((sub) => ({
      key: sub.id,
      name: sub.name,
      subjectId: sub.id,
      papers: filteredSubjectPapers.filter((p) => p.subjectId === sub.id),
    }));

    const generalItems = filteredSubjectPapers.filter((p) => !p.subjectId);
    if (generalItems.length > 0) {
      groups.push({
        key: GENERAL_KEY,
        name: "Đề chung / Tổng hợp",
        subjectId: null,
        papers: generalItems,
      });
    }

    const isFiltering = Boolean(
      search.trim() || selectedSubjectFilter !== "all" || statusFilter !== "all"
    );
    return groups.filter((g) => (isFiltering ? g.papers.length > 0 : true));
  }, [
    displayedSubjects,
    filteredSubjectPapers,
    search,
    selectedSubjectFilter,
    statusFilter,
  ]);

  const subjectMap = useMemo(
    () => new Map(displayedSubjects.map((s) => [s.id, s])),
    [displayedSubjects]
  );

  const allOrderedSubjectPaperIds = useMemo(
    () => filteredSubjectPapers.map((p) => p.id),
    [filteredSubjectPapers]
  );

  const persistSubjectPaperOrder = (nextIds: string[]) => {
    setSubjectCustomOrderIds(nextIds);
    saveCustomOrder(subjectOrderScopeKey, nextIds);
  };

  // --- Section 2 (Đề thi theo bài) data & sorting ---
  const topicSubjectSections = useMemo(
    () =>
      activeTopicSubject
        ? mySections.filter((sec) => sec.subjectId === activeTopicSubject.id)
        : [],
    [mySections, activeTopicSubject]
  );

  const normTopicQ = normalizeVN(topicSearch.trim());

  const getTopicStats = (topicId: string) => {
    const papers = papersByTopicId.get(topicId) || [];
    let totalQuestions = 0;
    let markedQuestions = 0;
    for (const p of papers) {
      const q = quizBank[p.id];
      if (!q) continue;
      totalQuestions += q.questions.length;
      const attempt = loadQuizAttempt(p.id);
      markedQuestions += Object.keys(attempt?.selectedAnswers || {}).length;
    }
    return { papers, totalQuestions, markedQuestions };
  };

  const filteredTopicSections = useMemo(() => {
    return topicSubjectSections.map((sec) => {
      const topics = myTopics.filter((t) => {
        if (t.sectionId !== sec.id) return false;
        const papers = papersByTopicId.get(t.id) || [];
        const hasQuiz = papers.some((p) => (quizBank[p.id]?.questions.length || 0) > 0);
        if (topicExamFilter === "has_exam" && !hasQuiz) return false;
        if (topicExamFilter === "empty" && hasQuiz) return false;
        if (normTopicQ) {
          return (
            normalizeVN(t.title).includes(normTopicQ) ||
            normalizeVN(sec.name).includes(normTopicQ)
          );
        }
        return true;
      });
      return { sec, topics: applyCustomOrder(topics, topicCustomOrderIds) };
    });
  }, [
    topicSubjectSections,
    myTopics,
    papersByTopicId,
    quizBank,
    topicExamFilter,
    normTopicQ,
    topicCustomOrderIds,
  ]);

  const flatSortedTopics = useMemo(() => {
    return filteredTopicSections.flatMap(({ sec, topics }) =>
      topics.map((topic) => ({ id: topic.id, topic, sectionName: sec.name }))
    );
  }, [filteredTopicSections]);

  const getSyncedTopicExamDeadline = (topicId: string): string | null => {
    const noteDeadline = getStudyNoteDeadline(topicId);
    return noteDeadline ? addDaysISO(noteDeadline, -3) : null;
  };

  const deadlineGroupedTopics = useMemo(
    () =>
      groupItemsByDeadline(
        flatSortedTopics,
        (item) => getSyncedTopicExamDeadline(item.topic.id),
        (item) => getStudyNoteDeadline(item.topic.id)
      ),
    [flatSortedTopics, getStudyNoteDeadline]
  );

  const allTopicIdsInActiveSubject = useMemo(() => {
    const secIds = new Set(topicSubjectSections.map((s) => s.id));
    const base = myTopics.filter((t) => secIds.has(t.sectionId));
    return applyCustomOrder(base, topicCustomOrderIds).map((t) => t.id);
  }, [topicSubjectSections, myTopics, topicCustomOrderIds]);

  const persistTopicOrder = (nextIds: string[]) => {
    if (!topicOrderScopeKey) return;
    setTopicCustomOrderIds(nextIds);
    saveCustomOrder(topicOrderScopeKey, nextIds);
  };

  const checkedTopicSet = useMemo(() => new Set(checkedTopicIds), [checkedTopicIds]);

  const checkedTotalQuestions = useMemo(() => {
    let total = 0;
    for (const tid of checkedTopicIds) {
      const papers = papersByTopicId.get(tid) || [];
      for (const p of papers) {
        total += quizBank[p.id]?.questions.length || 0;
      }
    }
    return total;
  }, [checkedTopicIds, papersByTopicId, quizBank]);

  const toggleCheckedTopic = (topicId: string) => {
    setCheckedTopicIds((prev) =>
      prev.includes(topicId)
        ? prev.filter((id) => id !== topicId)
        : [...prev, topicId]
    );
  };

  const openImportModal = (opts: {
    targetPaper?: ExamPaper | null;
    scope?: ExamScope;
    subjectId?: string | null;
    topicId?: string | null;
  }) => {
    setQuizImportTarget(opts.targetPaper || null);
    setImportDefaultScope(opts.scope || "full");
    setImportDefaultSubjectId(
      opts.subjectId !== undefined
        ? opts.subjectId
        : displayedSubjects[0]?.id || "sub_ngoai"
    );
    setImportDefaultTopicId(opts.topicId || null);
    setQuizImportOpen(true);
  };

  const launchTopicQuizDirect = (topic: Topic) => {
    const papers = papersByTopicId.get(topic.id) || [];
    const readyQuizzes = papers
      .map((p) => quizBank[p.id])
      .filter((q): q is QuizBankItem => Boolean(q && q.questions.length > 0));

    if (readyQuizzes.length === 0) return;

    if (readyQuizzes.length === 1) {
      setActiveQuizIsEphemeral(false);
      setActiveQuiz(readyQuizzes[0]);
      return;
    }

    // Multiple exam papers attached to the same topic -> merge seamlessly
    const merged: QuizQuestion[] = [];
    for (const qz of readyQuizzes) {
      for (const q of qz.questions) {
        merged.push({
          ...q,
          id: `${qz.examPaperId}_${q.id}_${merged.length}`,
          number: merged.length + 1,
          sectionLabel: qz.title || topic.title,
        });
      }
    }
    const mergedSourceExams = mergeQuizSourceExams(
      readyQuizzes.map((qz) => qz.sourceExams)
    );
    setActiveQuizIsEphemeral(true);
    setActiveQuiz({
      examPaperId: `ep_custom_topic_${topic.id}`,
      title: `Ôn bài: ${topic.title} (${merged.length} câu)`,
      subjectId: activeTopicSubject?.id || null,
      ...(mergedSourceExams.length > 0 ? { sourceExams: mergedSourceExams } : {}),
      importedAt: new Date().toISOString(),
      questions: merged,
    });
  };

  const handleExportTopicMarkdown = (topic: Topic) => {
    const papers = papersByTopicId.get(topic.id) || [];
    const readyPairs = papers
      .map((p) => ({ paper: p, quiz: quizBank[p.id] }))
      .filter(
        (pair): pair is { paper: ExamPaper; quiz: QuizBankItem } =>
          Boolean(pair.quiz && pair.quiz.questions.length > 0)
      );
    if (readyPairs.length === 0) return;

    const subjectName = activeTopicSubject?.name || "";
    if (readyPairs.length === 1) {
      exportQuizToMarkdown(readyPairs[0].quiz, {
        subjectName,
        examScopeLabel: "Theo bài",
        year: readyPairs[0].paper.year,
      });
      return;
    }

    const mergedQuestions: QuizQuestion[] = [];
    for (const pair of readyPairs) {
      for (const q of pair.quiz.questions) {
        mergedQuestions.push({
          ...q,
          number: mergedQuestions.length + 1,
        });
      }
    }
    const mergedSourceExams = mergeQuizSourceExams(
      readyPairs.map((pair) => pair.quiz.sourceExams)
    );
    exportQuizToMarkdown(
      {
        examPaperId: readyPairs[0].quiz.examPaperId,
        title: topic.title,
        subjectId: activeTopicSubject?.id || null,
        ...(mergedSourceExams.length > 0 ? { sourceExams: mergedSourceExams } : {}),
        importedAt: readyPairs[0].quiz.importedAt,
        questions: mergedQuestions,
      },
      {
        subjectName,
        examScopeLabel: "Theo bài",
        year: readyPairs[0].paper.year,
      }
    );
  };

  const createShuffledDeadlineExam = (
    groupDateISO: string | null,
    opts: {
      selectedTopics: Topic[];
      title: string;
      shuffleQuestions: boolean;
      shuffleOptions: boolean;
    }
  ) => {
    const collected: QuizQuestion[] = [];
    const includedTopicTitles: string[] = [];
    const collectedSourceLists: Array<QuizSourceExam[] | undefined> = [];

    for (const topic of opts.selectedTopics) {
      const papers = papersByTopicId.get(topic.id) || [];
      let addedFromTopic = 0;
      for (const p of papers) {
        const qz = quizBank[p.id];
        if (!qz || qz.questions.length === 0) continue;
        if (qz.sourceExams?.length) collectedSourceLists.push(qz.sourceExams);
        for (const q of qz.questions) {
          collected.push({
            ...q,
            sectionLabel: topic.title,
          });
          addedFromTopic += 1;
        }
      }
      if (addedFromTopic > 0) {
        includedTopicTitles.push(topic.title);
      }
    }

    if (collected.length === 0) {
      window.alert(
        "Các bài đã chọn chưa có câu hỏi nào. Hãy nạp đề cho ít nhất 1 bài trước khi tạo đề tổng hợp."
      );
      return;
    }

    const ordered = opts.shuffleQuestions ? shuffleArray(collected) : collected;
    const finalQuestions = ordered.map((q, idx) => {
      const nextQ = opts.shuffleOptions
        ? shuffleQuestionOptions(q)
        : { ...q, options: { ...q.options } };
      return {
        ...nextQ,
        id: `dl_shuf_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        number: idx + 1,
      };
    });

    const examTitle = `${opts.title} (${finalQuestions.length} câu)`;

    const created = addExamPaper({
      title: examTitle,
      subjectId: activeTopicSubject?.id || null,
      examScope: "full",
      topicId: null,
      topicLabel: `Tổng hợp ${includedTopicTitles.length} bài`,
      year: new Date().getFullYear(),
      fileUrl: "",
      reviewDate: groupDateISO,
      reviewTime: null,
      status: "in_progress",
      notes: `Bài gồm: ${includedTopicTitles.join(", ")}`,
      track: activeTrack,
    });

    const mergedSourceExams = mergeQuizSourceExams(collectedSourceLists);
    const savedQuiz: QuizBankItem = {
      examPaperId: created.id,
      title: examTitle,
      subjectId: activeTopicSubject?.id || null,
      ...(mergedSourceExams.length > 0 ? { sourceExams: mergedSourceExams } : {}),
      importedAt: new Date().toISOString(),
      questions: finalQuestions,
    };

    saveQuizToBank(savedQuiz, 350);
    setActiveQuizIsEphemeral(false);
    setActiveQuiz(savedQuiz);
  };

  const importDeadlineMarkdownExam = (
    groupDateISO: string | null,
    topicsInGroup: Topic[],
    opts: {
      title: string;
      questions: QuizQuestion[];
      year: number | null;
      sourceExams?: QuizSourceExam[];
    }
  ) => {
    const finalQuestions = opts.questions.map((q, idx) => ({
      ...q,
      id: `dl_md_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      number: idx + 1,
    }));

    const examTitle = opts.title.includes("câu)")
      ? opts.title
      : `${opts.title} (${finalQuestions.length} câu)`;

    const topicNames = topicsInGroup.map((t) => t.title).filter(Boolean);
    const notesText =
      topicNames.length > 0
        ? `Bài gồm: ${topicNames.join(", ")}`
        : "Đề tổng hợp import từ file .md theo mốc deadline";

    const created = addExamPaper({
      title: examTitle,
      subjectId: activeTopicSubject?.id || null,
      examScope: "full",
      topicId: null,
      topicLabel:
        topicNames.length > 0
          ? `Tổng hợp ${topicNames.length} bài`
          : "Tổng hợp theo deadline (.md)",
      year: opts.year || new Date().getFullYear(),
      fileUrl: "",
      reviewDate: groupDateISO,
      reviewTime: null,
      status: "in_progress",
      notes: notesText,
      track: activeTrack,
    });

    const savedQuiz: QuizBankItem = {
      examPaperId: created.id,
      title: examTitle,
      subjectId: activeTopicSubject?.id || null,
      ...(opts.sourceExams?.length ? { sourceExams: opts.sourceExams } : {}),
      importedAt: new Date().toISOString(),
      questions: finalQuestions,
    };

    saveQuizToBank(savedQuiz, 350);
    setActiveQuizIsEphemeral(false);
    setActiveQuiz(savedQuiz);
  };

  const isSubjectOpen = (key: string, paperCount: number) => {
    if (search.trim() || selectedSubjectFilter !== "all" || statusFilter !== "all") {
      return true;
    }
    if (openSubjects[key] !== undefined) return openSubjects[key];
    return paperCount > 0;
  };

  const renderPaperRow = (
    paper: ExamPaper,
    opts?: {
      showSubjectBadge?: boolean;
      allowReorderDrag?: boolean;
      allowDeadlineDrag?: boolean;
      compact?: boolean;
    }
  ) => {
    const quiz = quizBank[paper.id];
    const attempt = quiz ? loadQuizAttempt(paper.id) : null;
    const markedCount = attempt
      ? Object.keys(attempt.selectedAnswers || {}).length
      : 0;
    const editedCount = quiz
      ? quiz.questions.filter((q) => Boolean(q.editedAt)).length
      : 0;
    const examDeadline = getExamDeadline(paper.id);
    const canReorder = Boolean(opts?.allowReorderDrag);
    const canDeadlineDrag = Boolean(opts?.allowDeadlineDrag);
    const isDraggable = canReorder || canDeadlineDrag;
    const isDragOver =
      canReorder && dragOverPaperId === paper.id && draggedPaperId !== paper.id;
    const sub = paper.subjectId ? subjectMap.get(paper.subjectId) : null;

    return (
      <div
        key={`${paper.id}-${attemptTick}`}
        draggable={isDraggable}
        onDragStart={(e) => {
          if (!isDraggable) return;
          setDraggedPaperId(paper.id);
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", paper.id);
        }}
        onDragOver={(e) => {
          if (!canReorder || !draggedPaperId || draggedPaperId === paper.id) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          if (dragOverPaperId !== paper.id) setDragOverPaperId(paper.id);
        }}
        onDragLeave={() => {
          if (dragOverPaperId === paper.id) setDragOverPaperId(null);
        }}
        onDrop={(e) => {
          if (!canReorder || !draggedPaperId) return;
          e.preventDefault();
          const next = moveItemInOrder(
            allOrderedSubjectPaperIds,
            draggedPaperId,
            paper.id
          );
          persistSubjectPaperOrder(next);
          setDraggedPaperId(null);
          setDragOverPaperId(null);
        }}
        onDragEnd={() => {
          setDraggedPaperId(null);
          setDragOverPaperId(null);
          setDragOverPaperDeadlineKey(null);
        }}
        className={cn(
          "flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs transition dark:border-slate-800 dark:bg-slate-950/30",
          opts?.compact ? "px-3 py-2" : "px-3.5 py-2.5",
          isDraggable && draggedPaperId === paper.id && "opacity-45",
          isDragOver && "border-t-2 border-t-sky-500 bg-sky-50/40 dark:bg-sky-950/30"
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {isDraggable && (
            <span
              title={
                canDeadlineDrag
                  ? "Kéo thả đề này vào mốc deadline khác"
                  : "Kéo thả để sắp xếp thứ tự đề thi"
              }
              className="shrink-0 cursor-grab rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 active:cursor-grabbing dark:hover:bg-slate-700 dark:hover:text-slate-200"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </span>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {quiz ? (
                <button
                  type="button"
                  onClick={() => {
                    setActiveQuizIsEphemeral(false);
                    setActiveQuiz(quiz);
                  }}
                  title="Bấm trực tiếp vào tên đề để mở làm bài"
                  className={cn(
                    "truncate text-left font-bold text-slate-900 transition hover:text-emerald-600 hover:underline dark:text-slate-100 dark:hover:text-emerald-400",
                    opts?.compact ? "text-xs" : "text-sm"
                  )}
                >
                  {paper.title}
                </button>
              ) : (
                <h4
                  className={cn(
                    "truncate font-bold text-slate-900 dark:text-slate-100",
                    opts?.compact ? "text-xs" : "text-sm"
                  )}
                >
                  {paper.title}
                </h4>
              )}
              {opts?.showSubjectBadge && sub && (
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {sub.name}
                </span>
              )}
              {quiz && (
                <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  {quiz.questions.length} câu
                </span>
              )}
              {markedCount > 0 && (
                <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                  Đã làm {markedCount}/{quiz?.questions.length}
                </span>
              )}
              {editedCount > 0 && (
                <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                  Đã sửa {editedCount} câu
                </span>
              )}
            </div>
            {(paper.notes?.trim() || paper.topicLabel?.trim()) && (
              <p
                className="mt-0.5 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400"
                title={paper.notes || paper.topicLabel || ""}
              >
                {paper.notes?.trim() || paper.topicLabel}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap shrink-0 items-center gap-1.5">
          {/* Compact Personal Completion Deadline Icon */}
          <div className="inline-flex items-center">
            <label
              className={cn(
                "relative inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-1.5 text-[11px] font-semibold transition",
                examDeadline
                  ? daysBetween(getTodayISO(), examDeadline) < 0
                    ? "border-slate-200 bg-slate-100/70 text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400"
                    : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
                  : "border-slate-200 bg-white text-slate-400 hover:border-slate-300 hover:text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
              )}
              title={
                examDeadline
                  ? `Deadline cá nhân: ${formatDateVN(examDeadline)} (bấm để đổi)`
                  : "Đặt deadline cá nhân hoàn thành đề"
              }
            >
              <CalendarClock className="h-3.5 w-3.5 shrink-0" />
              {examDeadline && (
                <span className="font-mono text-[10px]">
                  {formatShortDateVN(examDeadline)}
                </span>
              )}
              <input
                type="date"
                value={examDeadline || ""}
                onClick={(e) => {
                  try {
                    e.currentTarget.showPicker?.();
                  } catch {
                    // ignore
                  }
                }}
                onChange={(e) => setExamDeadline(paper.id, e.target.value || null)}
                aria-label="Đặt deadline đề thi"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0"
              />
            </label>
            {examDeadline && (
              <button
                type="button"
                onClick={() => setExamDeadline(paper.id, null)}
                className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-black/10 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                title="Xóa deadline"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {quiz ? (
            <>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() =>
                    exportQuizToMarkdown(quiz, {
                      subjectName: sub?.name || activeTopicSubject?.name || "",
                      examScopeLabel: paper.examScope === "topic" ? "Theo bài" : "Full",
                      year: paper.year,
                    })
                  }
                  title="Xuất đề gốc đã import ra file .md (chỉ Admin)"
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300 dark:hover:bg-sky-900/50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Xuất .md
                </button>
              )}
              <button
                type="button"
                onClick={() => openImportModal({ targetPaper: paper })}
                title="Nạp lại đề từ file .md hoặc sửa thủ công"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <FileText className="h-3.5 w-3.5" />
                Nạp lại
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => openImportModal({ targetPaper: paper })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
            >
              <FileText className="h-3.5 w-3.5" />
              Nạp đề (.md / thủ công)
            </button>
          )}

          <button
            type="button"
            onClick={() => openEditPaperModal(paper)}
            title="Sửa tên đề & thông tin đề thi"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (window.confirm(`Xóa đề "${paper.title}"?`)) {
                deleteExamPaper(paper.id);
                removeQuizFromBank(paper.id);
              }
            }}
            title="Xóa đề thi"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  };

  const renderTopicExamRow = (
    topic: Topic,
    opts?: { sectionBadge?: string }
  ) => {
    const { papers, totalQuestions, markedQuestions } = getTopicStats(topic.id);
    const hasQuestions = totalQuestions > 0;
    const isChecked = checkedTopicSet.has(topic.id);
    const isExpanded = Boolean(expandedTopics[topic.id]);
    const prog = getProgress(activeMember.id, topic.id);
    const note = getStudyNote(topic.id, activeTrack);
    const examAssigneeId =
      note?.examAssigneeId !== undefined
        ? note.examAssigneeId || null
        : note?.assigneeId || null;
    const assignee = examAssigneeId
      ? state.members.find((m) => m.id === examAssigneeId) || null
      : null;
    const noteDeadline = getStudyNoteDeadline(topic.id);
    const topicDeadline = noteDeadline ? addDaysISO(noteDeadline, -3) : null;
    const isTopicGroupMode = topicSortMode !== "deadline";
    const isDragOver =
      isTopicGroupMode && dragOverTopicId === topic.id && draggedTopicId !== topic.id;

    return (
      <div
        key={`${topic.id}-${attemptTick}`}
        draggable
        onDragStart={(e) => {
          setDraggedTopicId(topic.id);
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", topic.id);
        }}
        onDragOver={(e) => {
          if (!draggedTopicId || draggedTopicId === topic.id) return;
          if (isTopicGroupMode) {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            if (dragOverTopicId !== topic.id) setDragOverTopicId(topic.id);
          }
        }}
        onDragLeave={() => {
          if (dragOverTopicId === topic.id) setDragOverTopicId(null);
        }}
        onDrop={(e) => {
          if (!draggedTopicId) return;
          if (isTopicGroupMode) {
            e.preventDefault();
            const next = moveItemInOrder(
              allTopicIdsInActiveSubject,
              draggedTopicId,
              topic.id
            );
            persistTopicOrder(next);
            setDraggedTopicId(null);
            setDragOverTopicId(null);
          }
        }}
        onDragEnd={() => {
          setDraggedTopicId(null);
          setDragOverTopicId(null);
          setDragOverTopicDeadlineKey(null);
        }}
        className={cn(
          "px-4 py-2.5 transition hover:bg-slate-50/70 dark:hover:bg-slate-800/30",
          isChecked && "bg-surgical-50/40 dark:bg-sky-950/25",
          draggedTopicId === topic.id && "opacity-45",
          isDragOver && "border-t-2 border-t-sky-500 bg-sky-50/40 dark:bg-sky-950/30"
        )}
      >
        <div
          className={cn(
            "flex flex-col gap-2",
            !mobileMode && "sm:flex-row sm:items-center sm:justify-between"
          )}
        >
          <div className="flex min-w-0 flex-1 items-start gap-2 sm:items-center">
            <span
              title={
                topicSortMode === "deadline"
                  ? "Kéo thả bài này vào mốc deadline khác (tự đồng bộ Bài soạn & Lịch)"
                  : "Kéo thả để sắp xếp thứ tự bài học (đồng bộ với Tài liệu)"
              }
              className="shrink-0 cursor-grab rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 active:cursor-grabbing dark:hover:bg-slate-700 dark:hover:text-slate-200"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </span>

            {/* Checkbox to include topic in custom composite exam */}
            <button
              type="button"
              disabled={!hasQuestions}
              onClick={() => toggleCheckedTopic(topic.id)}
              title={
                hasQuestions
                  ? "Chọn bài này để tổng hợp đề ôn tập"
                  : "Nạp đề cho bài này trước để chọn tổng hợp"
              }
              className={cn(
                "shrink-0 rounded p-0.5 transition",
                !hasQuestions
                  ? "cursor-not-allowed text-slate-300 opacity-50 dark:text-slate-700"
                  : isChecked
                  ? "text-surgical-600 dark:text-sky-400"
                  : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              )}
            >
              {isChecked ? (
                <CheckSquare className="h-4 w-4" />
              ) : (
                <Square className="h-4 w-4" />
              )}
            </button>

            <StatusSelect
              value={prog.status}
              onChange={(next) => updateTopicStatus(topic.id, next)}
              compact
            />

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="line-clamp-2 text-[13px] font-bold leading-snug text-slate-900 dark:text-slate-100 sm:truncate">
                  {topic.title}
                </span>

                {opts?.sectionBadge && (
                  <span className="hidden shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400 lg:inline-block">
                    {opts.sectionBadge}
                  </span>
                )}

                {hasQuestions ? (
                  <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                    {totalQuestions} câu{papers.length > 1 ? ` · ${papers.length} đề` : ""}
                  </span>
                ) : (
                  <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                    Chưa có đề
                  </span>
                )}

                {markedQuestions > 0 && (
                  <span className="shrink-0 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                    {markedQuestions}/{totalQuestions}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap shrink-0 items-center gap-1.5 pl-6 sm:pl-0">
            {/* Compact Colored Assignee Icon (independent from Bài soạn) */}
            <div
              className={cn(
                "relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold transition",
                assignee
                  ? "border-transparent text-white shadow-xs"
                  : "border-dashed border-slate-300 bg-white text-slate-400 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500"
              )}
              style={
                assignee ? { backgroundColor: assignee.avatarColor } : undefined
              }
              title={
                assignee
                  ? `Người phụ trách: ${assignee.fullName} (đồng bộ với Tài liệu — bấm để đổi)`
                  : "Chưa phân công người phụ trách (bấm để chọn)"
              }
            >
              {assignee ? (
                <span>{assignee.shortName.slice(0, 1).toUpperCase()}</span>
              ) : (
                <UserCheck className="h-3.5 w-3.5" />
              )}
              <select
                value={assignee?.id || ""}
                onChange={(e) =>
                  setExamTopicAssignee(topic.id, e.target.value || null)
                }
                aria-label="Phân công người soạn đề thi (độc lập với bài soạn)"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              >
                <option value="">Chưa phân công</option>
                {trackMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.shortName} — {m.fullName}
                  </option>
                ))}
              </select>
            </div>

            {/* Compact Deadline Icon + dd/mm (synced -3 ngày từ deadline bài soạn) */}
            <div className="inline-flex items-center">
              <label
                className={cn(
                  "relative inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-1.5 text-[10px] font-semibold transition",
                  topicDeadline
                    ? (noteDeadline ? daysBetween(getTodayISO(), noteDeadline) < 0 : daysBetween(getTodayISO(), topicDeadline) < 0)
                      ? "border-slate-200 bg-slate-100/70 text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400"
                      : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
                    : "border-slate-200 bg-white text-slate-400 hover:border-slate-300 hover:text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                )}
                title={
                  topicDeadline && noteDeadline
                    ? `Deadline đề thi: ${formatDateVN(topicDeadline)} (tự trừ 3 ngày từ deadline bài soạn ${formatDateVN(noteDeadline)} — bấm để đổi)`
                    : "Đặt deadline đề thi (tự đồng bộ +3 ngày sang deadline bài soạn & buổi họp sửa đề)"
                }
              >
                <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                {topicDeadline && (
                  <span className="font-mono text-[10px]">
                    {formatShortDateVN(topicDeadline)}
                  </span>
                )}
                <input
                  type="date"
                  value={topicDeadline || ""}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker?.();
                    } catch {
                      // ignore
                    }
                  }}
                  onChange={(e) =>
                    setStudyNoteDeadline(
                      topic.id,
                      e.target.value ? addDaysISO(e.target.value, 3) : null
                    )
                  }
                  aria-label="Đặt deadline đề thi"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0"
                />
              </label>
              {topicDeadline && (
                <button
                  type="button"
                  onClick={() => setStudyNoteDeadline(topic.id, null)}
                  className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-black/10 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                  title="Xóa deadline"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {hasQuestions && (
              <>
                <button
                  type="button"
                  onClick={() => launchTopicQuizDirect(topic)}
                  className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                >
                  <Play className="h-3 w-3" />
                  Làm đề
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleExportTopicMarkdown(topic)}
                    title="Xuất đề gốc đã import của bài này ra file .md (chỉ Admin)"
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-sky-200 bg-sky-50/80 px-2 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
                  >
                    <Download className="h-3 w-3" />
                    Xuất .md
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() =>
                openImportModal({
                  scope: "topic",
                  subjectId: activeTopicSubject?.id || null,
                  topicId: topic.id,
                })
              }
              title={papers.length > 0 ? "Thêm đề cho bài này" : "Nạp đề cho bài này"}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50/70 px-2 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              <Plus className="h-3 w-3" />
              {papers.length > 0 ? "Thêm" : "Nạp đề"}
            </button>

            {papers.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setExpandedTopics((prev) => ({
                    ...prev,
                    [topic.id]: !isExpanded,
                  }))
                }
                title="Xem các đề đã nạp trong bài"
                className="inline-flex h-7 items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                {isExpanded ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
                <span>{papers.length}</span>
              </button>
            )}
          </div>
        </div>

        {/* Individual exam papers under this topic */}
        {isExpanded && papers.length > 0 && (
          <div className="mt-2 space-y-1.5 pl-6">
            {papers.map((p) => renderPaperRow(p, { compact: true }))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-2.5">
      {/* Compact Header with Mode Dropdown */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900 dark:text-white sm:text-lg">
            <FileCheck2 className="h-4 w-4 text-surgical-600 dark:text-sky-400" />
            Ngân hàng Đề thi
          </h2>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            {readyCount}/{visibleExamPapers.length} sẵn sàng
          </span>

          {/* Mode Selector Dropdown (Đề thi theo môn / Đề thi theo bài) */}
          <div className="relative inline-flex items-center">
            {examTab === "subject" ? (
              <FileCheck2 className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-surgical-600 dark:text-sky-400" />
            ) : (
              <BookOpenCheck className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-surgical-600 dark:text-sky-400" />
            )}
            <select
              value={examTab}
              onChange={(e) =>
                setExamTab(e.target.value as "subject" | "topic")
              }
              aria-label="Chọn chế độ xem đề thi"
              className="appearance-none cursor-pointer rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-7 text-xs font-bold text-slate-800 shadow-xs outline-none transition hover:border-surgical-400 focus:border-surgical-500 dark:border-sky-300/25 dark:bg-[#152540] dark:text-slate-100 dark:hover:border-sky-400/50"
            >
              <option value="subject">
                Đề thi theo môn ({subjectExamPapers.length})
              </option>
              <option value="topic">
                Đề thi theo bài ({topicsWithQuizCount}/{myTopics.length} bài)
              </option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-slate-400 dark:text-slate-300" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-surgical-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-surgical-700 dark:bg-sky-600 dark:hover:bg-sky-500"
          >
            <Layers className="h-3.5 w-3.5" />
            Tổng hợp đề theo bài
            {checkedTopicIds.length > 0 && (
              <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-bold">
                {checkedTopicIds.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              openImportModal({
                scope: examTab === "topic" ? "topic" : "full",
                subjectId:
                  examTab === "topic"
                    ? activeTopicSubject?.id || displayedSubjects[0]?.id || null
                    : selectedSubjectFilter !== "all" &&
                      selectedSubjectFilter !== GENERAL_KEY
                    ? selectedSubjectFilter
                    : displayedSubjects[0]?.id || null,
              })
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm đề thi
          </button>
        </div>
      </div>

      {syncErrorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Lỗi đồng bộ Cloud: <strong>{syncErrorMsg}</strong> (Hãy chắc chắn bạn đã chạy file SQL{" "}
            <code>v7_shared_track_sync.sql</code> trong Supabase SQL Editor).
          </span>
        </div>
      )}

      {/* ==================== TAB 1: ĐỀ THI THEO MÔN ==================== */}
      {examTab === "subject" && (
        <>
          <div className="glass-card space-y-2 p-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedSubjectFilter("all")}
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-xs font-semibold transition",
                  selectedSubjectFilter === "all"
                    ? "border-surgical-600 bg-surgical-600 text-white shadow-xs dark:border-sky-500 dark:bg-sky-600"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                )}
              >
                Tất cả ({subjectExamPapers.length})
              </button>
              {displayedSubjects.map((sub) => {
                const active = selectedSubjectFilter === sub.id;
                const dot = SUBJECT_COLOR_HEX[sub.id] || "#0f766e";
                const count = subjectExamPapers.filter(
                  (p) => p.subjectId === sub.id
                ).length;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSelectedSubjectFilter(sub.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition",
                      active
                        ? "border-surgical-600 bg-surgical-600 text-white shadow-xs dark:border-sky-500 dark:bg-sky-600"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    )}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: active ? "#ffffff" : dot }}
                    />
                    {sub.name}
                    <span
                      className={cn(
                        "text-[10px]",
                        active ? "text-white/80" : "text-slate-400"
                      )}
                    >
                      ({count})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  ref={subjectSearchInputRef}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      if (search) setSearch("");
                      else e.currentTarget.blur();
                    }
                  }}
                  placeholder="Tìm tên đề thi, tên bài học hoặc năm (Ctrl+F)..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs focus:border-surgical-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex flex-wrap items-center rounded-xl bg-slate-100 p-0.5 text-xs dark:bg-slate-800">
                  {(
                    [
                      { id: "all", label: "Tất cả" },
                      { id: "ready", label: "Sẵn sàng" },
                      { id: "in_progress", label: "Đang làm" },
                      { id: "empty", label: "Chưa nạp" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={cn(
                        "rounded-lg px-2.5 py-1.5 font-semibold transition",
                        statusFilter === tab.id
                          ? "bg-white text-slate-900 shadow-xs dark:bg-sky-600 dark:text-white"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Sort selector for Subject Exams */}
                <div
                  className="inline-flex items-center rounded-xl bg-slate-100 p-0.5 text-[11px] dark:bg-slate-800"
                  title="Sắp xếp danh sách đề thi"
                >
                  {(
                    [
                      { id: "topic_group", label: "Theo chủ đề", icon: Layers },
                      { id: "deadline", label: "Theo deadline", icon: CalendarClock },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSubjectSortMode(opt.id)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition",
                          subjectSortMode === opt.id
                            ? "bg-white text-slate-900 shadow-xs dark:bg-sky-600 dark:text-white"
                            : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                        )}
                      >
                        <Icon className="h-3 w-3" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Subject Exam List */}
          <div className="space-y-3">
            {subjectSortMode === "deadline" ? (
              deadlineGroupedSubjectPapers.length === 0 ? (
                <div className="glass-card p-8 text-center text-xs text-slate-400">
                  Không có đề thi nào khớp với bộ lọc hiện tại.
                </div>
              ) : (
                deadlineGroupedSubjectPapers.map((group) => {
                  const groupKey = group.dateISO || "undated";
                  const diff = group.dateISO
                    ? daysBetween(getTodayISO(), group.dateISO)
                    : null;
                  const isPastReview = Boolean(group.isPastReview || (diff !== null && diff < 0));
                  const isToday = diff === 0;
                  const isDropTarget =
                    dragOverPaperDeadlineKey === groupKey && Boolean(draggedPaperId);
                  return (
                    <div
                      key={groupKey}
                      onDragOver={(e) => {
                        if (!draggedPaperId) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        if (dragOverPaperDeadlineKey !== groupKey) {
                          setDragOverPaperDeadlineKey(groupKey);
                        }
                      }}
                      onDragLeave={(e) => {
                        if (
                          !e.currentTarget.contains(e.relatedTarget as Node | null) &&
                          dragOverPaperDeadlineKey === groupKey
                        ) {
                          setDragOverPaperDeadlineKey(null);
                        }
                      }}
                      onDrop={(e) => {
                        if (!draggedPaperId) return;
                        e.preventDefault();
                        const targetDl = group.dateISO || null;
                        setExamDeadline(draggedPaperId, targetDl);
                        setDraggedPaperId(null);
                        setDragOverPaperDeadlineKey(null);
                      }}
                      className={cn(
                        "glass-card overflow-hidden transition-colors",
                        isDropTarget &&
                          "ring-2 ring-amber-400 bg-amber-50/40 dark:bg-amber-950/30"
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/70 bg-slate-50/80 px-4 py-2 dark:border-slate-800 dark:bg-slate-900/70">
                        <CalendarClock
                          className={cn(
                            "h-3.5 w-3.5 shrink-0",
                            !group.dateISO || isPastReview
                              ? "text-slate-400"
                              : "text-amber-500"
                          )}
                        />
                        <span
                          className={cn(
                            "text-xs font-bold",
                            isPastReview
                              ? "text-slate-500 dark:text-slate-400"
                              : "text-slate-800 dark:text-slate-100"
                          )}
                        >
                          {group.dateISO
                            ? `Deadline: ${formatDateVN(group.dateISO)}`
                            : "Chưa đặt deadline"}
                        </span>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          ({group.items.length} đề)
                        </span>
                        {isDropTarget && (
                          <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">
                            Thả vào đây để đổi deadline
                          </span>
                        )}
                        {diff !== null && !isPastReview && (
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10px] font-bold",
                              isToday
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                                : "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                            )}
                          >
                            {isToday ? "Hôm nay" : `Còn ${diff} ngày`}
                          </span>
                        )}
                      </div>
                      <div className="space-y-2 p-3.5">
                        {group.items.map((paper) =>
                          renderPaperRow(paper, {
                            showSubjectBadge: selectedSubjectFilter === "all",
                            allowDeadlineDrag: true,
                          })
                        )}
                      </div>
                    </div>
                  );
                })
              )
            ) : subjectGroups.length === 0 ? (
              <div className="glass-card p-8 text-center text-xs text-slate-400">
                Không có đề thi nào khớp với bộ lọc hiện tại.
              </div>
            ) : (
              subjectGroups.map((group) => {
                const open = isSubjectOpen(group.key, group.papers.length);
                const colorHex = group.subjectId
                  ? SUBJECT_COLOR_HEX[group.subjectId] || "#0f766e"
                  : "#64748b";

                return (
                  <section
                    key={group.key}
                    className="glass-card overflow-hidden border border-slate-200/80 dark:border-slate-800"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setOpenSubjects((prev) => ({
                          ...prev,
                          [group.key]: !open,
                        }))
                      }
                      className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-900/50"
                    >
                      <div className="flex items-center gap-2.5">
                        {open ? (
                          <ChevronDown className="h-4 w-4 text-slate-400" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-slate-400" />
                        )}
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: colorHex }}
                        />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {group.name}
                        </h3>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {group.papers.length} đề
                        </span>
                      </div>
                    </button>

                    {open && (
                      <div className="space-y-2 border-t border-slate-100 px-4 py-3 dark:border-slate-800">
                        {group.papers.length === 0 ? (
                          <p className="py-2 text-center text-xs text-slate-400">
                            Chưa có đề nào cho môn này. Bấm &ldquo;Thêm đề thi&rdquo; để tạo mới.
                          </p>
                        ) : (
                          group.papers.map((paper) =>
                            renderPaperRow(paper, { allowReorderDrag: true })
                          )
                        )}
                      </div>
                    )}
                  </section>
                );
              })
            )}
          </div>
        </>
      )}

      {/* ==================== TAB 2: ĐỀ THI THEO BÀI (ĐỒNG BỘ ĐỀ CƯƠNG) ==================== */}
      {examTab === "topic" && (
        <>
          <div className="glass-card space-y-2 p-2.5">
            {/* Subject Tabs (synced with Syllabus) */}
            <div className="flex flex-wrap items-center gap-1.5">
              {displayedSubjects.map((sub) => {
                const active = activeTopicSubject?.id === sub.id;
                const dot = SUBJECT_COLOR_HEX[sub.id] || "#0284c7";
                const subSecIds = new Set(
                  mySections
                    .filter((s) => s.subjectId === sub.id)
                    .map((s) => s.id)
                );
                const subTopics = myTopics.filter((t) =>
                  subSecIds.has(t.sectionId)
                );
                const readyTopicCnt = subTopics.filter((t) =>
                  (papersByTopicId.get(t.id) || []).some(
                    (p) => (quizBank[p.id]?.questions.length || 0) > 0
                  )
                ).length;

                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setTopicTabSubjectId(sub.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition",
                      active
                        ? "border-surgical-600 bg-surgical-600 text-white shadow-xs dark:border-sky-500 dark:bg-sky-600"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    )}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: active ? "#ffffff" : dot }}
                    />
                    {sub.name}
                    <span
                      className={cn(
                        "text-[10px]",
                        active ? "text-white/80" : "text-slate-400"
                      )}
                    >
                      ({readyTopicCnt}/{subTopics.length})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  ref={topicSearchInputRef}
                  value={topicSearch}
                  onChange={(e) => setTopicSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      if (topicSearch) setTopicSearch("");
                      else e.currentTarget.blur();
                    }
                  }}
                  placeholder={`Tìm bài học trong môn ${activeTopicSubject?.name || ""} (Ctrl+F)...`}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs focus:border-surgical-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-xl bg-slate-100 p-0.5 text-xs dark:bg-slate-800">
                  {(
                    [
                      { id: "all", label: "Tất cả" },
                      { id: "has_exam", label: "Đã có đề" },
                      { id: "empty", label: "Chưa có đề" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTopicExamFilter(f.id)}
                      className={cn(
                        "rounded-lg px-2.5 py-1.5 font-semibold transition",
                        topicExamFilter === f.id
                          ? "bg-white text-slate-900 shadow-xs dark:bg-sky-600 dark:text-white"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {/* Sort Mode Selector (synced with Tài liệu) */}
                <div
                  className="inline-flex items-center rounded-xl bg-slate-100 p-0.5 text-[11px] dark:bg-slate-800"
                  title="Sắp xếp bài học"
                >
                  {(
                    [
                      { id: "topic_group", label: "Theo chủ đề", icon: Layers },
                      { id: "deadline", label: "Theo deadline", icon: CalendarClock },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTopicSortMode(opt.id)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition",
                          topicSortMode === opt.id
                            ? "bg-white text-slate-900 shadow-xs dark:bg-sky-600 dark:text-white"
                            : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                        )}
                      >
                        <Icon className="h-3 w-3" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Selection Action Bar when topics are checked */}
          {checkedTopicIds.length > 0 && (
            <div className="sticky top-[62px] z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-400/60 bg-sky-50/95 px-4 py-2.5 shadow-md backdrop-blur-md dark:border-sky-600/60 dark:bg-slate-900/95">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                <Layers className="h-4 w-4 text-surgical-600 dark:text-sky-400" />
                <span>
                  Đã chọn <strong>{checkedTopicIds.length}</strong> bài ·{" "}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {checkedTotalQuestions} câu hỏi
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCheckedTopicIds([])}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Bỏ chọn
                </button>
                <button
                  type="button"
                  onClick={() => setComposerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
                >
                  <Play className="h-3.5 w-3.5" />
                  Tổng hợp &amp; Làm đề
                </button>
              </div>
            </div>
          )}

          {/* Topic-synced Exam List */}
          <section className="glass-card overflow-hidden">
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {topicSortMode === "deadline" ? (
                deadlineGroupedTopics.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    Không có bài học nào khớp bộ lọc.
                  </p>
                ) : (
                  deadlineGroupedTopics.map((group) => {
                    const groupKey = group.dateISO || "undated";
                    const diff = group.dateISO
                      ? daysBetween(getTodayISO(), group.dateISO)
                      : null;
                    const meetingDateISO = group.dateISO
                      ? addDaysISO(group.dateISO, 3)
                      : null;
                    const isPastMeeting = Boolean(
                      group.isPastReview ||
                        (meetingDateISO && daysBetween(getTodayISO(), meetingDateISO) < 0)
                    );
                    const isToday = diff === 0;
                    const grpAvailableIds = group.items
                      .filter((it) => getTopicStats(it.topic.id).totalQuestions > 0)
                      .map((it) => it.topic.id);
                    const grpTotalQuestions = group.items.reduce(
                      (sum, it) => sum + getTopicStats(it.topic.id).totalQuestions,
                      0
                    );
                    const allGrpChecked =
                      grpAvailableIds.length > 0 &&
                      grpAvailableIds.every((id) => checkedTopicSet.has(id));
                    const isDropTarget =
                      dragOverTopicDeadlineKey === groupKey && Boolean(draggedTopicId);

                    return (
                      <div
                        key={groupKey}
                        onDragOver={(e) => {
                          if (!draggedTopicId) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          if (dragOverTopicDeadlineKey !== groupKey) {
                            setDragOverTopicDeadlineKey(groupKey);
                          }
                        }}
                        onDragLeave={(e) => {
                          if (
                            !e.currentTarget.contains(e.relatedTarget as Node | null) &&
                            dragOverTopicDeadlineKey === groupKey
                          ) {
                            setDragOverTopicDeadlineKey(null);
                          }
                        }}
                        onDrop={(e) => {
                          if (!draggedTopicId) return;
                          e.preventDefault();
                          const nextNoteDeadline = group.dateISO
                            ? addDaysISO(group.dateISO, 3)
                            : null;
                          const curNoteDeadline = getStudyNoteDeadline(draggedTopicId) || null;
                          if (curNoteDeadline !== nextNoteDeadline) {
                            setStudyNoteDeadline(draggedTopicId, nextNoteDeadline);
                          }
                          setDraggedTopicId(null);
                          setDragOverTopicDeadlineKey(null);
                        }}
                        className={cn(
                          "transition-colors",
                          isDropTarget &&
                            "ring-2 ring-inset ring-amber-400 bg-amber-50/40 dark:bg-amber-950/30"
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 px-4 py-2 dark:bg-slate-900/70">
                          <div className="flex flex-wrap items-center gap-2">
                            <CalendarClock
                              className={cn(
                                "h-3.5 w-3.5 shrink-0",
                                !group.dateISO || isPastMeeting
                                  ? "text-slate-400"
                                  : "text-amber-500"
                              )}
                            />
                            <span
                              className={cn(
                                "text-xs font-bold",
                                isPastMeeting
                                  ? "text-slate-500 dark:text-slate-400"
                                  : "text-slate-800 dark:text-slate-100"
                              )}
                            >
                              {group.dateISO
                                ? `Deadline đề thi: ${formatDateVN(group.dateISO)}`
                                : "Chưa đặt deadline"}
                            </span>
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              ({group.items.length} bài)
                            </span>
                            {isDropTarget && (
                              <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">
                                Thả vào đây để đổi deadline
                              </span>
                            )}
                            {meetingDateISO && (
                              <span
                                className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700 dark:bg-teal-950/60 dark:text-teal-300"
                                title="Deadline đề thi tự trừ 3 ngày so với deadline bài soạn / buổi họp sửa đề"
                              >
                                Họp sửa đề: {formatDateVN(meetingDateISO)}
                              </span>
                            )}
                            {diff !== null && !isPastMeeting && diff >= 0 && (
                              <span
                                className={cn(
                                  "rounded-full px-2 py-0.5 text-[10px] font-bold",
                                  isToday
                                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                                    : "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                                )}
                              >
                                {isToday ? "Hôm nay" : `Còn ${diff} ngày`}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {group.dateISO && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDeadlineCompositeModal({
                                    dateISO: group.dateISO,
                                    topics: group.items.map((it) => it.topic),
                                  })
                                }
                                title="Chọn các đề trong mốc deadline này để xáo hoặc import đề tổng hợp .md theo form đề"
                                className={cn(
                                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition",
                                  grpTotalQuestions > 0
                                    ? "bg-emerald-600 text-white shadow-xs hover:bg-emerald-700"
                                    : "border border-emerald-500/40 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                                )}
                              >
                                <Shuffle className="h-3 w-3" />
                                Tạo đề tổng hợp
                                <span className="rounded-full bg-black/15 px-1.5 py-0 text-[10px] font-bold">
                                  {grpTotalQuestions} câu
                                </span>
                              </button>
                            )}
                            {grpAvailableIds.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCheckedTopicIds((prev) => {
                                    const next = new Set(prev);
                                    if (allGrpChecked) {
                                      grpAvailableIds.forEach((id) => next.delete(id));
                                    } else {
                                      grpAvailableIds.forEach((id) => next.add(id));
                                    }
                                    return Array.from(next);
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              >
                                {allGrpChecked ? "Bỏ chọn mốc này" : "Chọn cả mốc này"}
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          {group.items.map((item) =>
                            renderTopicExamRow(item.topic, {
                              sectionBadge: item.sectionName,
                            })
                          )}
                        </div>
                      </div>
                    );
                  })
                )
              ) : filteredTopicSections.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Chưa có chương mục nào cho môn này trong Đề cương.
                </p>
              ) : (
                filteredTopicSections.map(({ sec, topics }) => {
                  const collapsed = Boolean(collapsedSections[sec.id]);
                  const secAvailableIds = topics
                    .filter((t) => getTopicStats(t.id).totalQuestions > 0)
                    .map((t) => t.id);
                  const allSecChecked =
                    secAvailableIds.length > 0 &&
                    secAvailableIds.every((id) => checkedTopicSet.has(id));

                  return (
                    <div key={sec.id}>
                      <div className="flex items-center justify-between gap-2 bg-slate-50/80 px-4 py-2.5 dark:bg-slate-900/70">
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedSections((prev) => ({
                              ...prev,
                              [sec.id]: !prev[sec.id],
                            }))
                          }
                          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                        >
                          {collapsed ? (
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                          <span className="truncate text-xs font-bold text-slate-800 dark:text-slate-200">
                            {sec.name}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            ({topics.length} bài)
                          </span>
                        </button>

                        {secAvailableIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (allSecChecked) {
                                const rem = new Set(secAvailableIds);
                                setCheckedTopicIds((prev) =>
                                  prev.filter((id) => !rem.has(id))
                                );
                              } else {
                                setCheckedTopicIds((prev) =>
                                  Array.from(new Set([...prev, ...secAvailableIds]))
                                );
                              }
                            }}
                            className="shrink-0 text-[11px] font-semibold text-surgical-600 hover:underline dark:text-sky-400"
                          >
                            {allSecChecked
                              ? "Bỏ chọn chương"
                              : `Chọn cả chương (${secAvailableIds.length})`}
                          </button>
                        )}
                      </div>

                      {!collapsed && (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          {topics.length === 0 ? (
                            <p className="px-4 py-3 text-[11px] italic text-slate-400">
                              Không có bài nào khớp bộ lọc.
                            </p>
                          ) : (
                            topics.map((topic) => renderTopicExamRow(topic))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </>
      )}

      {/* Add / Import Exam Modal (supports both Subject & Topic scope) */}
      {quizImportOpen && (
        <ExamQuizImportModal
          open={quizImportOpen}
          onClose={() => {
            setQuizImportOpen(false);
            setQuizImportTarget(null);
          }}
          targetPaper={quizImportTarget}
          subjects={displayedSubjects}
          sections={mySections}
          topics={myTopics}
          defaultSubjectId={
            importDefaultSubjectId || displayedSubjects[0]?.id || "sub_ngoai"
          }
          defaultExamScope={importDefaultScope}
          defaultTopicId={importDefaultTopicId}
          onSaveQuiz={({ quiz, createPaperMeta }) => {
            let finalQuiz = quiz;
            if (createPaperMeta) {
              const created = addExamPaper({
                title: createPaperMeta.title,
                subjectId: createPaperMeta.subjectId,
                examScope: createPaperMeta.examScope,
                topicId: createPaperMeta.topicId,
                topicLabel: createPaperMeta.topicLabel,
                year: createPaperMeta.year,
                fileUrl: "",
                reviewDate: null,
                reviewTime: null,
                status: "in_progress",
                notes: "",
                track: activeTrack,
              });
              finalQuiz = { ...quiz, examPaperId: created.id };
            }
            saveQuizToBank(finalQuiz, createPaperMeta ? 350 : 0);
            setActiveQuizIsEphemeral(false);
            setActiveQuiz(finalQuiz);
          }}
        />
      )}

      {/* Custom Topic Exam Composer Modal */}
      {composerOpen && (
        <TopicExamComposerModal
          open={composerOpen}
          onClose={() => setComposerOpen(false)}
          subjects={displayedSubjects}
          sections={mySections}
          topics={myTopics}
          examPapers={visibleExamPapers}
          quizBank={quizBank}
          initialSelectedTopicIds={checkedTopicIds}
          defaultSubjectId={
            examTab === "topic" && activeTopicSubject
              ? activeTopicSubject.id
              : selectedSubjectFilter !== "all" &&
                selectedSubjectFilter !== GENERAL_KEY
              ? selectedSubjectFilter
              : "all"
          }
          getProgressStatus={(tid) => getProgress(activeMember.id, tid).status}
          onLaunchCustomQuiz={({ quiz, saveToBank, subjectId }) => {
            if (saveToBank) {
              const topicLabels = Array.from(
                new Set(
                  quiz.questions
                    .map((q) => q.sectionLabel?.trim())
                    .filter((v): v is string => Boolean(v))
                )
              );
              const created = addExamPaper({
                title: quiz.title,
                subjectId,
                examScope: "full",
                topicId: null,
                topicLabel:
                  topicLabels.length > 0
                    ? `Tổng hợp ${topicLabels.length} bài`
                    : "Tổng hợp theo bài",
                year: new Date().getFullYear(),
                fileUrl: "",
                reviewDate: null,
                reviewTime: null,
                status: "in_progress",
                notes:
                  topicLabels.length > 0
                    ? `Bài gồm: ${topicLabels.join(", ")}`
                    : "Đề tổng hợp tùy chọn theo bài học",
                track: activeTrack,
              });
              const savedQuiz: QuizBankItem = {
                ...quiz,
                examPaperId: created.id,
              };
              saveQuizToBank(savedQuiz, 350);
              setActiveQuizIsEphemeral(false);
              setActiveQuiz(savedQuiz);
            } else {
              setActiveQuizIsEphemeral(true);
              setActiveQuiz(quiz);
            }
          }}
        />
      )}

      {/* Deadline Composite Exam Modal (select & shuffle OR import .md) */}
      {deadlineCompositeModal && (
        <DeadlineCompositeExamModal
          open={Boolean(deadlineCompositeModal)}
          onClose={() => setDeadlineCompositeModal(null)}
          dateISO={deadlineCompositeModal.dateISO}
          subjectId={activeTopicSubject?.id || null}
          subjectName={activeTopicSubject?.name || ""}
          topicsInGroup={deadlineCompositeModal.topics}
          papersByTopicId={papersByTopicId}
          quizBank={quizBank}
          onCreateFromSelection={(opts) =>
            createShuffledDeadlineExam(deadlineCompositeModal.dateISO, opts)
          }
          onImportMarkdownExam={(opts) =>
            importDeadlineMarkdownExam(
              deadlineCompositeModal.dateISO,
              deadlineCompositeModal.topics,
              opts
            )
          }
        />
      )}

      {/* Edit Exam Paper Metadata Modal */}
      {editingPaper && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Edit3 className="h-4 w-4 text-sky-500" />
                Sửa thông tin đề thi
              </h3>
              <button
                type="button"
                onClick={() => setEditingPaper(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditPaper} className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                  Tên đề thi *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                    Môn học
                  </label>
                  <select
                    value={editSubjectId}
                    onChange={(e) => setEditSubjectId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">Đề chung / Tổng hợp</option>
                    {displayedSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                    Năm thi
                  </label>
                  <input
                    type="number"
                    value={editYear}
                    onChange={(e) => setEditYear(e.target.value)}
                    placeholder="2026"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                    Deadline
                  </label>
                  <input
                    type="date"
                    value={editDeadline}
                    onChange={(e) => setEditDeadline(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                    Trạng thái
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) =>
                      setEditStatus(e.target.value as ExamPaperStatus)
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="upcoming">Sắp tới</option>
                    <option value="in_progress">Đang làm</option>
                    <option value="reviewed">Đã ôn xong</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                  Nhãn / Phạm vi ngắn
                </label>
                <input
                  type="text"
                  value={editTopicLabel}
                  onChange={(e) => setEditTopicLabel(e.target.value)}
                  placeholder="VD: Tổng hợp 5 bài, Ca 1, Đề thi thử..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                  Tên các bài học bên dưới / Ghi chú (hiển thị &amp; dùng để search)
                </label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="VD: Bài gồm: Đái tháo đường thai kỳ, Rối loạn tăng huyết áp thai kỳ..."
                  className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                  Link file gốc (tùy chọn)
                </label>
                <input
                  type="text"
                  value={editFileUrl}
                  onChange={(e) => setEditFileUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPaper(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-sky-600 px-4 py-2 font-semibold text-white shadow-xs hover:bg-sky-700"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Interactive Study & Annotate Runner */}
      {activeQuiz && (
        <ExamQuizRunner
          quiz={activeQuiz}
          onClose={() => {
            setActiveQuiz(null);
            setActiveQuizIsEphemeral(false);
            setAttemptTick((t) => t + 1);
          }}
          onUpdateQuiz={(updatedQuiz) => {
            if (!activeQuizIsEphemeral) {
              saveQuizToBank(updatedQuiz);
            }
            setActiveQuiz(updatedQuiz);
          }}
        />
      )}
    </div>
  );
}

export default function ExamsPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          Đang tải Ngân hàng Đề thi...
        </div>
      }
    >
      <ExamsPageContent />
    </Suspense>
  );
}

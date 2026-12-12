"use client";

import React, { useMemo, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Link2,
  Plus,
  Presentation,
  Search,
  Trash2,
  Unlink,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { SearchableSelect } from "@/components/SearchableSelect";
import type { Resource, ResourceTrack } from "@/types";
import { cn, SUBJECT_COLOR_HEX, TRACK_META } from "@/lib/utils";

function normalizeText(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

export default function LibraryPage() {
  const {
    state,
    activeTrack,
    mySubjects,
    mySections,
    myTopics,
    visibleResources,
    setPreviewResource,
    addResource,
    updateResource,
    deleteResource,
    linkResourceToTopic,
    unlinkResourceFromTopic,
  } = useStore();

  const [query, setQuery] = useState("");
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>("");
  const [onlyTopicsWithSlides, setOnlyTopicsWithSlides] = useState(false);
  const [collapsedSubjects, setCollapsedSubjects] = useState<
    Record<string, boolean>
  >({});

  // Streamlined 4-field Add/Edit Resource Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingResource, setEditingResource] = useState<Resource | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formUrl, setFormUrl] = useState("");
  const [formSubjectId, setFormSubjectId] = useState<string>("");
  const [formTopicId, setFormTopicId] = useState<string>("");

  const subjectMap = useMemo(
    () => new Map(mySubjects.map((s) => [s.id, s])),
    [mySubjects]
  );

  const sectionMap = useMemo(
    () => new Map(mySections.map((s) => [s.id, s])),
    [mySections]
  );

  const resourceMap = useMemo(
    () => new Map(visibleResources.map((r) => [r.id, r])),
    [visibleResources]
  );

  // Map topicId -> linked Resource[]
  const topicSlidesMap = useMemo(() => {
    const map = new Map<string, Resource[]>();
    for (const tr of state.topicResources) {
      const res = resourceMap.get(tr.resourceId);
      if (!res) continue;
      const list = map.get(tr.topicId) || [];
      if (!list.some((item) => item.id === res.id)) {
        list.push(res);
      }
      map.set(tr.topicId, list);
    }
    return map;
  }, [state.topicResources, resourceMap]);

  // Reverse map resourceId -> first linked topicId (for editing)
  const resourceFirstTopicMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const tr of state.topicResources) {
      if (!map.has(tr.resourceId)) {
        map.set(tr.resourceId, tr.topicId);
      }
    }
    return map;
  }, [state.topicResources]);

  const subjectFilterOptions = useMemo(
    () => [
      { value: "", label: "Tất cả môn học" },
      ...mySubjects.map((s) => ({
        value: s.id,
        label: s.name,
        
      })),
    ],
    [mySubjects]
  );

  const modalSubjectOptions = useMemo(
    () => [
      { value: "", label: "Tài liệu chung (không gắn môn riêng)" },
      ...mySubjects.map((s) => ({
        value: s.id,
        label: s.name,
        
      })),
    ],
    [mySubjects]
  );

  // Searchable topic options in modal — prioritize topics matching formSubjectId
  const modalTopicOptions = useMemo(() => {
    const matching: Array<{ value: string; label: string; sublabel: string }> =
      [];
    const others: Array<{ value: string; label: string; sublabel: string }> =
      [];

    for (const t of myTopics) {
      const sec = sectionMap.get(t.sectionId);
      const sub = sec ? subjectMap.get(sec.subjectId) : undefined;
      const item = {
        value: t.id,
        label: t.title,
        sublabel: [sub?.name, sec?.name].filter(Boolean).join(" · "),
      };
      if (!formSubjectId || sec?.subjectId === formSubjectId) {
        matching.push(item);
      } else {
        others.push(item);
      }
    }

    return [
      {
        value: "",
        label: "Không gắn bài cụ thể (chỉ lưu theo môn)",
        sublabel: "",
      },
      ...matching,
      ...others,
    ];
  }, [myTopics, sectionMap, subjectMap, formSubjectId]);

  const normQuery = normalizeText(query.trim());

  // COLUMN 1: Resources grouped by Subject
  const subjectResourceGroups = useMemo(() => {
    const filtered = visibleResources.filter((r) => {
      if (selectedSubjectFilter && r.subjectId !== selectedSubjectFilter) {
        return false;
      }
      if (normQuery) {
        const subName = r.subjectId
          ? subjectMap.get(r.subjectId)?.name || ""
          : "";
        return (
          normalizeText(r.title).includes(normQuery) ||
          normalizeText(r.sourceLabel).includes(normQuery) ||
          normalizeText(subName).includes(normQuery)
        );
      }
      return true;
    });

    const groups: Array<{
      id: string;
      name: string;
      colorHex: string;
      items: Resource[];
    }> = [];

    const targetSubjects = selectedSubjectFilter
      ? mySubjects.filter((s) => s.id === selectedSubjectFilter)
      : mySubjects;

    for (const sub of targetSubjects) {
      const items = filtered.filter((r) => r.subjectId === sub.id);
      groups.push({
        id: sub.id,
        name: sub.name,
        colorHex: SUBJECT_COLOR_HEX[sub.id] || "#0284c7",
        items,
      });
    }

    const generalItems = filtered.filter(
      (r) => !r.subjectId || !subjectMap.has(r.subjectId)
    );
    if (!selectedSubjectFilter && generalItems.length > 0) {
      groups.push({
        id: "__general__",
        name: "Tài liệu chung cả khối",
        colorHex: "#64748b",
        items: generalItems,
      });
    }

    return groups;
  }, [
    visibleResources,
    mySubjects,
    subjectMap,
    selectedSubjectFilter,
    normQuery,
  ]);

  // COLUMN 2: Topics in Syllabus with their Slides/Resources
  const filteredSyllabusTopics = useMemo(() => {
    return myTopics
      .map((topic) => {
        const sec = sectionMap.get(topic.sectionId);
        const sub = sec ? subjectMap.get(sec.subjectId) : undefined;
        const slides = topicSlidesMap.get(topic.id) || [];
        return { topic, sec, sub, slides };
      })
      .filter(({ topic, sec, sub, slides }) => {
        if (selectedSubjectFilter && sec?.subjectId !== selectedSubjectFilter) {
          return false;
        }
        if (onlyTopicsWithSlides && slides.length === 0) {
          return false;
        }
        if (normQuery) {
          const hitTopic = normalizeText(topic.title).includes(normQuery);
          const hitSub = sub ? normalizeText(sub.name).includes(normQuery) : false;
          const hitSlide = slides.some((s) =>
            normalizeText(s.title).includes(normQuery)
          );
          return hitTopic || hitSub || hitSlide;
        }
        return true;
      });
  }, [
    myTopics,
    sectionMap,
    subjectMap,
    topicSlidesMap,
    selectedSubjectFilter,
    onlyTopicsWithSlides,
    normQuery,
  ]);

  const totalTopicsWithSlides = useMemo(() => {
    let count = 0;
    for (const t of myTopics) {
      if ((topicSlidesMap.get(t.id)?.length || 0) > 0) count++;
    }
    return count;
  }, [myTopics, topicSlidesMap]);

  const openAddModal = (preset?: { subjectId?: string; topicId?: string }) => {
    setEditingResource(null);
    setFormTitle("");
    setFormUrl("");
    setFormSubjectId(preset?.subjectId ?? selectedSubjectFilter ?? "");
    setFormTopicId(preset?.topicId ?? "");
    setModalOpen(true);
  };

  const openEditModal = (res: Resource) => {
    setEditingResource(res);
    setFormTitle(res.title);
    setFormUrl(res.driveUrl);
    setFormSubjectId(res.subjectId || "");
    setFormTopicId(resourceFirstTopicMap.get(res.id) || "");
    setModalOpen(true);
  };

  const handleSaveResource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formUrl.trim()) return;

    const cleanSubjectId = formSubjectId || null;

    if (editingResource) {
      updateResource({
        ...editingResource,
        title: formTitle.trim(),
        driveUrl: formUrl.trim(),
        subjectId: cleanSubjectId,
        resourceType: formTopicId ? "slide" : editingResource.resourceType,
      });
      const prevTopicId = resourceFirstTopicMap.get(editingResource.id) || "";
      if (prevTopicId && prevTopicId !== formTopicId) {
        unlinkResourceFromTopic(prevTopicId, editingResource.id);
      }
      if (formTopicId && formTopicId !== prevTopicId) {
        linkResourceToTopic(formTopicId, editingResource.id, "");
      }
    } else {
      addResource({
        title: formTitle.trim(),
        driveUrl: formUrl.trim(),
        subjectId: cleanSubjectId,
        resourceType: formTopicId ? "slide" : "book",
        sourceLabel: formTopicId ? "Slide bài giảng" : "Giáo trình / TLTK",
        track: activeTrack as ResourceTrack,
        referenceTier: "primary",
        topicLinks: formTopicId
          ? [{ topicId: formTopicId, pageHint: "" }]
          : [],
      });
    }

    setModalOpen(false);
  };

  const toggleSubjectCollapse = (id: string) => {
    setCollapsedSubjects((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white">
            <FolderOpen className="h-5 w-5 text-surgical-600 dark:text-sky-400" />
            Thư viện Tài liệu · {TRACK_META[activeTrack].shortLabel}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Cột trái: Tài liệu theo từng Môn học · Cột phải: Slide theo từng Bài
            trong đề cương tuyển sinh.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAddModal()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-surgical-700 dark:bg-sky-600 dark:hover:bg-sky-500"
        >
          <Plus className="h-4 w-4" />
          Thêm tài liệu / Slide
        </button>
      </div>

      {/* Compact Filter Bar */}
      <div className="glass-card flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm nhanh tên sách, slide, hoặc bài học trong đề cương..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="w-full sm:w-64">
          <SearchableSelect
            value={selectedSubjectFilter}
            onChange={setSelectedSubjectFilter}
            options={subjectFilterOptions}
            placeholder="Lọc theo môn học..."
            searchPlaceholder="Gõ tên môn học..."
          />
        </div>
      </div>

      {/* 2-COLUMN LAYOUT */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
        {/* COLUMN 1: Tài liệu theo từng Môn học */}
        <section className="glass-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-surgical-600 dark:text-sky-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Tài liệu theo từng Môn học
              </h2>
            </div>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {visibleResources.length} tài liệu
            </span>
          </div>

          <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
            {subjectResourceGroups.map((group) => {
              const collapsed = !!collapsedSubjects[group.id];
              return (
                <div key={group.id} className="p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleSubjectCollapse(group.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      {collapsed ? (
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: group.colorHex }}
                      />
                      <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                        {group.name}
                      </span>
                      <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {group.items.length}
                      </span>
                    </button>

                    {group.id !== "__general__" && (
                      <button
                        type="button"
                        onClick={() => openAddModal({ subjectId: group.id })}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Plus className="h-3 w-3" />
                        Thêm
                      </button>
                    )}
                  </div>

                  {!collapsed && (
                    <div className="mt-2.5 space-y-2">
                      {group.items.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-slate-200 px-3 py-2.5 text-center text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                          Chưa có tài liệu cho môn này.
                        </p>
                      ) : (
                        group.items.map((res) => (
                          <div
                            key={res.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 transition hover:border-surgical-400 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-sky-500/50"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {res.title}
                              </p>
                              {res.sourceLabel && (
                                <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                                  {res.sourceLabel}
                                </p>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setPreviewResource(res)}
                                title="Xem nhanh"
                                className="rounded-lg bg-surgical-600/10 px-2 py-1 text-[11px] font-semibold text-surgical-700 hover:bg-surgical-600/20 dark:bg-sky-500/20 dark:text-sky-300 dark:hover:bg-sky-500/30"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <a
                                href={res.driveUrl}
                                target="_blank"
                                rel="noreferrer"
                                title="Mở link gốc"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/60 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                              <button
                                type="button"
                                onClick={() => openEditModal(res)}
                                title="Sửa"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/60 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteResource(res.id)}
                                title="Xóa (Ctrl+Z để hoàn tác)"
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* COLUMN 2: Tài liệu theo từng Bài học (Slide) trong Đề cương tuyển sinh */}
        <section className="glass-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Presentation className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Slide theo từng Bài trong Đề cương
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setOnlyTopicsWithSlides((v) => !v)}
                className={cn(
                  "rounded-lg border px-2 py-1 text-[11px] font-semibold transition",
                  onlyTopicsWithSlides
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                )}
              >
                {onlyTopicsWithSlides
                  ? `Chỉ bài có slide (${totalTopicsWithSlides})`
                  : `Tất cả bài (${myTopics.length})`}
              </button>
            </div>
          </div>

          <div className="max-h-[72vh] divide-y divide-slate-200/70 overflow-y-auto dark:divide-slate-800">
            {filteredSyllabusTopics.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Không tìm thấy bài học nào khớp bộ lọc.
              </p>
            ) : (
              filteredSyllabusTopics.map(({ topic, sec, sub, slides }) => (
                <div
                  key={topic.id}
                  className="px-4 py-3 transition hover:bg-slate-50/70 dark:hover:bg-slate-900/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {sub && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {sub.name}
                          </span>
                        )}
                        {sec && (
                          <span className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                            {sec.name}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {topic.title}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        openAddModal({
                          subjectId: sec?.subjectId || "",
                          topicId: topic.id,
                        })
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                    >
                      <Plus className="h-3 w-3" />
                      Gắn slide
                    </button>
                  </div>

                  {slides.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {slides.map((sl) => (
                        <div
                          key={sl.id}
                          className="inline-flex max-w-full items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[11px] font-medium text-sky-800 dark:text-sky-200"
                        >
                          <FileText className="h-3 w-3 shrink-0" />
                          <button
                            type="button"
                            onClick={() => setPreviewResource(sl)}
                            className="max-w-[200px] truncate hover:underline"
                            title={sl.title}
                          >
                            {sl.title}
                          </button>
                          <a
                            href={sl.driveUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="Mở link"
                            className="ml-0.5 text-sky-600 hover:text-sky-800 dark:text-sky-300 dark:hover:text-white"
                          >
                            <ExternalLink className="h-3 w-3" />
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              unlinkResourceFromTopic(topic.id, sl.id)
                            }
                            title="Gỡ khỏi bài này"
                            className="ml-0.5 text-slate-400 hover:text-rose-500"
                          >
                            <Unlink className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Streamlined 4-Field Add/Edit Resource Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Link2 className="h-4 w-4 text-surgical-600 dark:text-sky-400" />
                {editingResource ? "Chỉnh sửa tài liệu" : "Thêm tài liệu / Slide"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveResource} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Tên tài liệu / Slide *
                </label>
                <input
                  required
                  autoFocus
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="VD: Slide Áp xe gan (BM Ngoại PNT), Giáo trình Sản 2025..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Đường dẫn Google Drive / URL *
                </label>
                <input
                  required
                  type="url"
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  placeholder="https://drive.google.com/file/d/..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-surgical-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Môn học
                </label>
                <SearchableSelect
                  value={formSubjectId}
                  onChange={setFormSubjectId}
                  options={modalSubjectOptions}
                  placeholder="Chọn môn học..."
                  searchPlaceholder="Gõ tên môn học..."
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Gắn vào bài học trong đề cương (Slide — tuỳ chọn)
                </label>
                <SearchableSelect
                  value={formTopicId}
                  onChange={setFormTopicId}
                  options={modalTopicOptions}
                  placeholder="Tìm & chọn bài học để gắn slide..."
                  searchPlaceholder="Gõ từ khóa tên bài (VD: áp xe gan, ung thư đại tràng)..."
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-surgical-600 px-4 py-2 text-xs font-semibold text-white hover:bg-surgical-700 dark:bg-sky-600 dark:hover:bg-sky-500"
                >
                  {editingResource ? "Lưu thay đổi" : "Lưu vào Thư viện"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

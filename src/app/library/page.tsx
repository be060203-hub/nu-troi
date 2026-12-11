"use client";

import React, { useMemo, useState } from "react";
import {
  BookMarked,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Eye,
  FolderOpen,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import type {
  ReferenceTier,
  Resource,
  ResourceTrack,
  ResourceType,
} from "@/types";
import {
  cn,
  REFERENCE_TIER_META,
  RESOURCE_TYPE_META,
  RESOURCE_TYPE_ORDER,
  SUBJECT_COLOR_HEX,
  TRACK_META,
} from "@/lib/utils";
import { ResourceTypeBadge } from "@/components/StatusBadge";
import { DRIVE_FOLDERS } from "@/data/driveBooks";

const GENERAL_KEY = "__general__";

export default function LibraryPage() {
  const {
    activeTrack,
    mySubjects,
    myTopics,
    visibleResources,
    addResource,
    updateResource,
    deleteResource,
    setPreviewResource,
  } = useStore();

  const [tierFilter, setTierFilter] = useState<"all" | ReferenceTier>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | ResourceType>("all");
  const [search, setSearch] = useState("");
  const [foldersOpen, setFoldersOpen] = useState(false);

  // Toggle states
  const [openSubjects, setOpenSubjects] = useState<Record<string, boolean>>({});

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingResource, setEditingResource] = useState<Resource | null>(null);
  const [title, setTitle] = useState("");
  const [resType, setResType] = useState<ResourceType>("book");
  const [refTier, setRefTier] = useState<ReferenceTier>("primary");
  const [resTrack, setResTrack] = useState<ResourceTrack>(activeTrack);
  const [driveUrl, setDriveUrl] = useState("");
  const [subjectId, setSubjectId] = useState<string>("sub_ngoai");
  const [examYear, setExamYear] = useState("");
  const [sourceLabel, setSourceLabel] = useState("");
  const [linkTopicId, setLinkTopicId] = useState("");
  const [pageHint, setPageHint] = useState("");

  const displayedSubjects = useMemo(
    () => [...mySubjects].sort((a, b) => a.sortOrder - b.sortOrder),
    [mySubjects]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleResources
      .filter((r) =>
        tierFilter === "all"
          ? true
          : (r.referenceTier || "primary") === tierFilter
      )
      .filter((r) => (typeFilter === "all" ? true : r.resourceType === typeFilter))
      .filter((r) => {
        if (!q) return true;
        return (
          r.title.toLowerCase().includes(q) ||
          r.sourceLabel.toLowerCase().includes(q) ||
          String(r.examYear || "").includes(q)
        );
      });
  }, [visibleResources, tierFilter, typeFilter, search]);

  const subjectGroups = useMemo(() => {
    const groups: Array<{
      key: string;
      name: string;
      subjectId: string | null;
      primaryItems: Resource[];
      secondaryItems: Resource[];
    }> = displayedSubjects.map((sub) => {
      const items = filtered.filter((r) => r.subjectId === sub.id);
      return {
        key: sub.id,
        name: sub.name,
        subjectId: sub.id,
        primaryItems: items.filter(
          (r) => (r.referenceTier || "primary") === "primary"
        ),
        secondaryItems: items.filter(
          (r) => (r.referenceTier || "primary") === "secondary"
        ),
      };
    });

    const generalItems = filtered.filter((r) => !r.subjectId);
    groups.push({
      key: GENERAL_KEY,
      name: "Tài liệu chung & Quy chế PNT",
      subjectId: null,
      primaryItems: generalItems.filter(
        (r) => (r.referenceTier || "primary") === "primary"
      ),
      secondaryItems: generalItems.filter(
        (r) => (r.referenceTier || "primary") === "secondary"
      ),
    });

    return groups.filter((g) =>
      search.trim() || typeFilter !== "all" || tierFilter !== "all"
        ? g.primaryItems.length + g.secondaryItems.length > 0
        : true
    );
  }, [displayedSubjects, filtered, search, typeFilter, tierFilter]);

  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = { all: visibleResources.length };
    for (const t of RESOURCE_TYPE_ORDER) counts[t] = 0;
    for (const r of visibleResources) {
      counts[r.resourceType] = (counts[r.resourceType] || 0) + 1;
    }
    return counts;
  }, [visibleResources]);

  const isSubjectOpen = (key: string) =>
    search.trim() !== "" || typeFilter !== "all" || tierFilter !== "all"
      ? true
      : (openSubjects[key] ?? true);

  const openCreateModal = (
    preSubjectId?: string | null,
    preTier: ReferenceTier = "primary"
  ) => {
    setEditingResource(null);
    setTitle("");
    setResType("book");
    setRefTier(preTier);
    setResTrack(activeTrack);
    setDriveUrl("");
    setSubjectId(
      preSubjectId === null
        ? "none"
        : preSubjectId || displayedSubjects[0]?.id || "none"
    );
    setExamYear("");
    setSourceLabel("");
    setLinkTopicId("");
    setPageHint("");
    setModalOpen(true);
  };

  const openEditModal = (res: Resource) => {
    setEditingResource(res);
    setTitle(res.title);
    setResType(res.resourceType);
    setRefTier(res.referenceTier || "primary");
    setResTrack(res.track || activeTrack);
    setDriveUrl(res.driveUrl);
    setSubjectId(res.subjectId || "none");
    setExamYear(res.examYear ? String(res.examYear) : "");
    setSourceLabel(res.sourceLabel);
    setLinkTopicId("");
    setPageHint("");
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !driveUrl.trim()) return;
    if (editingResource) {
      updateResource({
        ...editingResource,
        title: title.trim(),
        resourceType: resType,
        referenceTier: refTier,
        track: resTrack,
        driveUrl: driveUrl.trim(),
        subjectId: subjectId === "none" ? null : subjectId,
        examYear: examYear ? Number(examYear) : null,
        sourceLabel: sourceLabel.trim(),
      });
    } else {
      addResource({
        title: title.trim(),
        resourceType: resType,
        referenceTier: refTier,
        track: resTrack,
        driveUrl: driveUrl.trim(),
        subjectId: subjectId === "none" ? null : subjectId,
        examYear: examYear ? Number(examYear) : null,
        sourceLabel: sourceLabel.trim(),
        topicLinks: linkTopicId ? [{ topicId: linkTopicId, pageHint }] : [],
      });
    }
    setModalOpen(false);
  };

  const renderResourceRow = (res: Resource) => (
    <div
      key={res.id}
      className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-3.5 py-2.5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900/80"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <ResourceTypeBadge type={res.resourceType} />
          {res.examYear && (
            <span className="rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              {res.examYear}
            </span>
          )}
          {res.track === "both" && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              Dùng chung 2 khối
            </span>
          )}
        </div>
        <p className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
          {res.title}
        </p>
        {res.sourceLabel && (
          <p className="text-[11px] text-slate-500 line-clamp-1">
            {res.sourceLabel}
          </p>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setPreviewResource(res)}
          className="inline-flex items-center gap-1 rounded-lg bg-surgical-50 px-2.5 py-1.5 text-[11px] font-semibold text-surgical-700 hover:bg-surgical-100 dark:bg-surgical-900/50 dark:text-surgical-300"
        >
          <Eye className="h-3.5 w-3.5" />
          Xem
        </button>
        <a
          href={res.driveUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Drive
        </a>
        <button
          type="button"
          onClick={() => openEditModal(res)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          title="Sửa tài liệu"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => deleteResource(res.id)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
          title="Xóa tài liệu"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BookMarked className="h-5 w-5 text-surgical-600" />
            Thư viện TLTK · {TRACK_META[activeTrack].shortLabel}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Phân tách rõ TLTK Chính (Sách &amp; Slide PNT) và TLTK Phụ (YDS,
            YHN, Khóa trước...) theo từng môn của {TRACK_META[activeTrack].shortLabel}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openCreateModal(undefined, "primary")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-surgical-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm tài liệu
          </button>
        </div>
      </div>

      {/* Collapsible Drive Folders Strip */}
      {DRIVE_FOLDERS.length > 0 && (
        <div className="glass-card overflow-hidden">
          <button
            type="button"
            onClick={() => setFoldersOpen((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-bold text-slate-700 hover:bg-slate-50/60 dark:text-slate-200 dark:hover:bg-slate-800/40"
          >
            <span className="flex items-center gap-2">
              <FolderOpen className="h-4 w-4 text-amber-500" />
              Lối tắt nhanh Thư mục Google Drive ({DRIVE_FOLDERS.length} thư mục)
            </span>
            {foldersOpen ? (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronRight className="h-4 w-4 text-slate-400" />
            )}
          </button>
          {foldersOpen && (
            <div className="flex flex-wrap gap-2 border-t border-slate-100 px-4 py-3 dark:border-slate-800">
              {DRIVE_FOLDERS.map((folder) => (
                <a
                  key={folder.id}
                  href={folder.driveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={folder.description}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-surgical-300 hover:text-surgical-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  <span>{folder.title}</span>
                  <ExternalLink className="h-3 w-3 opacity-50 shrink-0" />
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Top Filter Bar: Search + Tier + Type */}
      <div className="glass-card p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên sách, slide, ghi chú khóa trước, năm..."
              className="w-full rounded-xl border border-slate-200 bg-white/80 py-1.5 pl-8 pr-3 text-xs focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          {/* Tier Filter Pills */}
          <div className="inline-flex rounded-xl bg-slate-100/90 p-0.5 dark:bg-slate-800 text-xs">
            {(
              [
                ["all", "Tất cả"],
                ["primary", "TLTK Chính"],
                ["secondary", "TLTK Phụ"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTierFilter(k)}
                className={cn(
                  "rounded-lg px-3 py-1 font-semibold transition",
                  tierFilter === k
                    ? "bg-white text-surgical-700 shadow-sm dark:bg-slate-900 dark:text-white"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-300"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Resource Type Pills */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setTypeFilter("all")}
            className={cn(
              "inline-flex items-center gap-1 rounded-xl px-3 py-1 text-xs font-semibold transition",
              typeFilter === "all"
                ? "bg-surgical-700 text-white"
                : "border border-slate-200 bg-white/70 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            )}
          >
            <span>Tất cả loại</span>
            <span className="font-mono text-[10px] opacity-80">
              ({typeCounts.all})
            </span>
          </button>
          {RESOURCE_TYPE_ORDER.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={cn(
                "inline-flex items-center gap-1 rounded-xl px-3 py-1 text-xs font-semibold transition",
                typeFilter === t
                  ? "bg-surgical-700 text-white"
                  : "border border-slate-200 bg-white/70 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              )}
            >
              <span>{RESOURCE_TYPE_META[t].label}</span>
              <span className="font-mono text-[10px] opacity-80">
                ({typeCounts[t] || 0})
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Specialty Shelves (Strictly Track-Scoped) */}
      <div className="space-y-3">
        {subjectGroups.map((group) => {
          const isOpen = isSubjectOpen(group.key);
          const hex = group.subjectId
            ? SUBJECT_COLOR_HEX[group.subjectId] || "#2350C6"
            : "#64748B";
          const totalCount =
            group.primaryItems.length + group.secondaryItems.length;

          return (
            <section
              key={group.key}
              className="glass-card overflow-hidden"
            >
              <div
                onClick={() =>
                  setOpenSubjects((prev) => ({
                    ...prev,
                    [group.key]: !isOpen,
                  }))
                }
                className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {isOpen ? (
                    <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                  )}
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: hex }}
                  />
                  <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {group.name}
                  </h3>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {totalCount}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openCreateModal(group.subjectId, "primary");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Plus className="h-3 w-3" />
                  Thêm
                </button>
              </div>

              {isOpen && (
                <div className="border-t border-slate-100 p-4 space-y-4 dark:border-slate-800">
                  {/* Section 1: TLTK Chính */}
                  {tierFilter !== "secondary" && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-teal-600" />
                          <h4 className="text-xs font-bold text-teal-800 dark:text-teal-300">
                            TLTK Chính (Sách &amp; Slide trường PNT) ·{" "}
                            {group.primaryItems.length}
                          </h4>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            openCreateModal(group.subjectId, "primary")
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-100 dark:bg-teal-950/50 dark:text-teal-300"
                        >
                          <Plus className="h-3 w-3" />
                          Thêm TLTK chính
                        </button>
                      </div>

                      {group.primaryItems.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-slate-200 py-3 text-center text-xs text-slate-400 dark:border-slate-800">
                          Chưa có TLTK chính trong mục này.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                          {group.primaryItems.map(renderResourceRow)}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Section 2: TLTK Phụ */}
                  {tierFilter !== "primary" && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-slate-400" />
                          <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            TLTK Phụ (Trường khác &amp; Mở rộng: YDS, YHN, Khóa
                            trước...) · {group.secondaryItems.length}
                          </h4>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            openCreateModal(group.subjectId, "secondary")
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          <Plus className="h-3 w-3" />
                          Thêm TLTK phụ
                        </button>
                      </div>

                      {group.secondaryItems.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-slate-200 py-3 text-center text-xs text-slate-400 dark:border-slate-800">
                          Chưa có TLTK phụ trong mục này.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                          {group.secondaryItems.map(renderResourceRow)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Add / Edit Resource Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingResource
                  ? "Chỉnh sửa tài liệu"
                  : "Thêm tài liệu vào Thư viện"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Tên tài liệu (VD: Slide Nhiễm trùng đường mật — Thầy Cương)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              required
              type="url"
              value={driveUrl}
              onChange={(e) => setDriveUrl(e.target.value)}
              placeholder="Link Google Drive / Docs / URL tham khảo"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />

            {/* Tier + Track */}
            <div className="grid grid-cols-2 gap-2">
              <select
                value={refTier}
                onChange={(e) => setRefTier(e.target.value as ReferenceTier)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 font-semibold dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="primary">
                  {REFERENCE_TIER_META.primary.label}
                </option>
                <option value="secondary">
                  {REFERENCE_TIER_META.secondary.label}
                </option>
              </select>

              <select
                value={resTrack}
                onChange={(e) => setResTrack(e.target.value as ResourceTrack)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value={activeTrack}>
                  Chỉ {TRACK_META[activeTrack].shortLabel}
                </option>
                <option value="both">Dùng chung cả 2 khối</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <select
                value={resType}
                onChange={(e) => setResType(e.target.value as ResourceType)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                {RESOURCE_TYPE_ORDER.map((k) => (
                  <option key={k} value={k}>
                    {RESOURCE_TYPE_META[k].label}
                  </option>
                ))}
              </select>

              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="none">Tài liệu chung</option>
                {displayedSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <input
                type="number"
                value={examYear}
                onChange={(e) => setExamYear(e.target.value)}
                placeholder="Năm (2024)"
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <input
              value={sourceLabel}
              onChange={(e) => setSourceLabel(e.target.value)}
              placeholder="Ghi chú nguồn (VD: Bộ môn Ngoại PNT / BV Bình Dân)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />

            {!editingResource && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <select
                  value={linkTopicId}
                  onChange={(e) => setLinkTopicId(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">-- Gắn vào bài (tùy chọn) --</option>
                  {myTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
                <input
                  value={pageHint}
                  onChange={(e) => setPageHint(e.target.value)}
                  placeholder="Số trang / Slide..."
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl px-3 py-2 text-slate-600 dark:text-slate-300"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-surgical-700 px-4 py-2 font-semibold text-white hover:bg-surgical-800"
              >
                {editingResource ? "Lưu thay đổi" : "Lưu vào Thư viện"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

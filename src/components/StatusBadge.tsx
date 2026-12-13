"use client";

import React from "react";
import { ChevronDown } from "lucide-react";
import type {
  ProgressStatus,
  ResourceType,
  TopicPriority,
} from "@/types";
import {
  cn,
  PRIORITY_META,
  PROGRESS_STATUS_META,
  RESOURCE_TYPE_META,
} from "@/lib/utils";

export const PROGRESS_STATUS_OPTIONS: ProgressStatus[] = [
  "not_started",
  "in_progress",
  "round_1",
  "round_2",
  "mastered",
  "needs_review",
];

export function StatusSelect({
  value,
  onChange,
  compact = false,
  className,
}: {
  value: ProgressStatus;
  onChange: (next: ProgressStatus) => void;
  compact?: boolean;
  className?: string;
}) {
  const meta = PROGRESS_STATUS_META[value] || PROGRESS_STATUS_META.not_started;
  return (
    <div
      className={cn(
        "relative inline-flex shrink-0 items-center rounded-full border transition",
        meta.bgClass,
        meta.textClass,
        className
      )}
      onClick={(e) => e.stopPropagation()}
    >
      <span
        className={cn(
          "pointer-events-none ml-2 h-1.5 w-1.5 shrink-0 rounded-full",
          meta.dotClass
        )}
      />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as ProgressStatus)}
        aria-label="Chọn giai đoạn học"
        title="Chọn giai đoạn học của bài này"
        className={cn(
          "cursor-pointer appearance-none bg-transparent pr-5 pl-1.5 font-semibold outline-none",
          compact ? "py-0.5 text-[10px]" : "py-1 text-[11px]"
        )}
      >
        {PROGRESS_STATUS_OPTIONS.map((st) => (
          <option
            key={st}
            value={st}
            className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
          >
            {compact
              ? PROGRESS_STATUS_META[st].shortLabel
              : PROGRESS_STATUS_META[st].label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-1.5 h-3 w-3 opacity-70" />
    </div>
  );
}

export function ProgressPill({
  status,
  compact = false,
}: {
  status: ProgressStatus;
  compact?: boolean;
}) {
  const meta = PROGRESS_STATUS_META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        meta.bgClass,
        meta.textClass
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dotClass)} />
      {compact ? meta.shortLabel : meta.label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TopicPriority }) {
  const meta = PRIORITY_META[priority];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        meta.badgeClass
      )}
    >
      {meta.label}
    </span>
  );
}

export function ResourceTypeBadge({ type }: { type: ResourceType }) {
  const meta = RESOURCE_TYPE_META[type];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        meta.badgeClass
      )}
    >
      {meta.label}
    </span>
  );
}

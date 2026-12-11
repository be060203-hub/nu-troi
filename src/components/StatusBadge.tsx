"use client";

import React from "react";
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

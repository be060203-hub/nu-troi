"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface TooltipProps {
  label: string;
  shortcut?: string;
  side?: "top" | "bottom";
  children: React.ReactNode;
  className?: string;
}

export function Tooltip({
  label,
  shortcut,
  side = "top",
  children,
  className,
}: TooltipProps) {
  return (
    <span className={cn("group/tip relative inline-flex", className)}>
      {children}
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute left-1/2 z-[60] -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-[11px] font-medium text-white shadow-lg opacity-0 transition-opacity duration-100 delay-75 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100 dark:bg-slate-100 dark:text-slate-900",
          side === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5"
        )}
      >
        <span>{label}</span>
        {shortcut && (
          <kbd className="ml-1.5 rounded bg-white/15 px-1 py-0.5 font-mono text-[10px] text-slate-200 dark:bg-slate-900/15 dark:text-slate-700">
            {shortcut}
          </kbd>
        )}
      </span>
    </span>
  );
}

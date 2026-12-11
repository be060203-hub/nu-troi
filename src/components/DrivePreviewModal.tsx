"use client";

import React from "react";
import { ExternalLink, FileText, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { toDrivePreviewUrl } from "@/lib/utils";
import { ResourceTypeBadge } from "./StatusBadge";

export function DrivePreviewModal() {
  const { previewResource, setPreviewResource } = useStore();
  if (!previewResource) return null;

  const { canEmbed, embedUrl } = toDrivePreviewUrl(previewResource.driveUrl);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onClick={() => setPreviewResource(null)}
    >
      <div
        className="flex h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <ResourceTypeBadge type={previewResource.resourceType} />
              {previewResource.examYear && (
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {previewResource.examYear}
                </span>
              )}
            </div>
            <h3 className="mt-1 truncate text-base font-semibold text-slate-900 dark:text-slate-100">
              {previewResource.title}
            </h3>
            {previewResource.sourceLabel && (
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {previewResource.sourceLabel}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <a
              href={previewResource.driveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-surgical-700 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-surgical-800"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Mở tab mới
            </a>
            <button
              type="button"
              onClick={() => setPreviewResource(null)}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Đóng"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="relative flex-1 bg-slate-50 dark:bg-slate-950">
          {canEmbed ? (
            <iframe
              src={embedUrl}
              title={previewResource.title}
              className="h-full w-full border-0"
              allow="autoplay"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
              <div className="mb-3 rounded-full bg-surgical-50 p-4 text-surgical-700 dark:bg-surgical-900/40 dark:text-surgical-300">
                <FileText className="h-8 w-8" />
              </div>
              <p className="max-w-md text-sm font-medium text-slate-800 dark:text-slate-200">
                Liên kết ngoài Google Drive (hoặc trang web tham khảo) không hỗ
                trợ nhúng trực tiếp.
              </p>
              <p className="mt-1 max-w-md break-all font-mono text-xs text-slate-500">
                {previewResource.driveUrl}
              </p>
              <a
                href={previewResource.driveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-surgical-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-surgical-800"
              >
                <ExternalLink className="h-4 w-4" />
                Mở tài liệu ở tab mới
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

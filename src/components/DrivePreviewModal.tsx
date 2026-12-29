"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink, FileText, Loader2, Lock, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { sanitizeExternalUrl, toDrivePreviewUrl } from "@/lib/utils";
import { getSupabaseClient } from "@/lib/supabase";
import {
  createPrivateMaterialSignedUrl,
  isPrivateMaterialUrl,
} from "@/lib/supabaseSync";
import { ResourceTypeBadge } from "./StatusBadge";

export function DrivePreviewModal() {
  const { previewResource, setPreviewResource } = useStore();
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loadingSigned, setLoadingSigned] = useState(false);
  const [signedError, setSignedError] = useState<string | null>(null);

  const isPrivate = previewResource
    ? isPrivateMaterialUrl(previewResource.driveUrl)
    : false;

  useEffect(() => {
    if (!previewResource || !isPrivate) {
      setSignedUrl(null);
      setLoadingSigned(false);
      setSignedError(null);
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      setSignedError("Chưa kết nối Supabase để mở file riêng tư.");
      return;
    }

    let cancelled = false;
    setLoadingSigned(true);
    setSignedError(null);
    void createPrivateMaterialSignedUrl(client, previewResource.driveUrl).then(
      (res) => {
        if (cancelled) return;
        setLoadingSigned(false);
        if (res.error || !res.url) {
          setSignedError(
            res.error ||
              "Không tạo được liên kết xem tạm. Hãy chạy file SQL v9_private_storage_bucket.sql trong Supabase."
          );
        } else {
          setSignedUrl(res.url);
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, [previewResource, isPrivate]);

  if (!previewResource) return null;

  const isImageFile = /\.(png|jpe?g|webp|gif)(\?|$)/i.test(
    previewResource.driveUrl
  );
  const isPdfFile = /\.pdf(\?|$)/i.test(previewResource.driveUrl) || previewResource.driveUrl.startsWith("sb-private-chunked://");

  const sanitizedPublicUrl = isPrivate
    ? previewResource.driveUrl
    : sanitizeExternalUrl(previewResource.driveUrl) || previewResource.driveUrl;

  const { canEmbed, embedUrl } = isPrivate
    ? { canEmbed: Boolean(signedUrl && (isPdfFile || isImageFile)), embedUrl: signedUrl || "" }
    : toDrivePreviewUrl(sanitizedPublicUrl);

  const openHref = isPrivate ? signedUrl || "#" : sanitizedPublicUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      onClick={() => setPreviewResource(null)}
    >
      <div
        className="flex h-[86vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <ResourceTypeBadge type={previewResource.resourceType} />
              {isPrivate && (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <Lock className="h-3 w-3" />
                  Lưu riêng tư (Private Cloud)
                </span>
              )}
              {previewResource.examYear && (
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {previewResource.examYear}
                </span>
              )}
            </div>
            <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
              {previewResource.title}
            </h3>
            {previewResource.sourceLabel && (
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {previewResource.sourceLabel}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {(!isPrivate || signedUrl) && (
              <a
                href={openHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-surgical-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-surgical-700 dark:bg-sky-600 dark:hover:bg-sky-500"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Mở tab mới
              </a>
            )}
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
          {loadingSigned ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin text-sky-500" />
              Đang mở khóa tài liệu riêng tư...
            </div>
          ) : signedError ? (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
              <p className="max-w-md text-xs font-medium text-rose-600 dark:text-rose-400">
                {signedError}
              </p>
            </div>
          ) : isPrivate && signedUrl && isImageFile ? (
            <div className="flex h-full items-center justify-center overflow-auto p-4">
              <img
                src={signedUrl}
                alt={previewResource.title}
                className="max-h-full max-w-full rounded-lg object-contain shadow-lg"
              />
            </div>
          ) : canEmbed ? (
            <iframe
              src={embedUrl}
              title={previewResource.title}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              allowFullScreen
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
              <div className="mb-3 rounded-full bg-surgical-50 p-4 text-surgical-700 dark:bg-surgical-900/40 dark:text-sky-300">
                <FileText className="h-8 w-8" />
              </div>
              <p className="max-w-md text-sm font-medium text-slate-800 dark:text-slate-200">
                Định dạng tệp này không hỗ trợ nhúng trực tiếp — bấm bên dưới để
                mở hoặc tải về xem ngay.
              </p>
              {(!isPrivate || signedUrl) && (
                <a
                  href={openHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-surgical-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-surgical-700 dark:bg-sky-600"
                >
                  <ExternalLink className="h-4 w-4" />
                  Mở tài liệu ở tab mới
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

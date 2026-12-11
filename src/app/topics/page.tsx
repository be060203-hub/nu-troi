"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { TopicDetailView } from "@/components/TopicDetailView";

function TopicQueryContent() {
  const searchParams = useSearchParams();
  const id = (searchParams.get("id") || "").trim();

  if (!id) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Chưa chọn bài học cần xem.
        </p>
        <Link
          href="/syllabus"
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-surgical-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Quay lại Đề cương
        </Link>
      </div>
    );
  }

  return <TopicDetailView id={id} />;
}

export default function TopicQueryPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card rounded-2xl border border-slate-200 bg-white/80 p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/80">
          Đang tải chi tiết bài học...
        </div>
      }
    >
      <TopicQueryContent />
    </Suspense>
  );
}

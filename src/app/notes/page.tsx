"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function NotesRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/syllabus");
  }, [router]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
      Đang chuyển hướng sang Đề cương...
    </div>
  );
}

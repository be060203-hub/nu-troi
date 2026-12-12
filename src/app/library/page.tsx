"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function LibraryRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/syllabus");
  }, [router]);

  return (
    <div className="glass-card p-8 text-center text-xs text-slate-500 dark:text-slate-400">
      Đang chuyển sang trang Tài liệu...
    </div>
  );
}

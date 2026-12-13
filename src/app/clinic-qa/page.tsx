"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function ClinicQAPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/guide?tab=clinic_qa");
  }, [router]);

  return (
    <div className="glass-card p-8 text-center text-xs text-slate-500 dark:text-slate-400">
      Đang chuyển sang Sổ Hỏi Thầy/Cô...
    </div>
  );
}

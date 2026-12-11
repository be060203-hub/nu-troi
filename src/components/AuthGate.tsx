"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Copy,
  Check,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  Stethoscope,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const {
    isSupabaseReady,
    authUser,
    authLoading,
    profileMissing,
    localPreviewMode,
    signIn,
    signOut,
    refreshCloudState,
  } = useStore();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);
  const [retrying, setRetrying] = useState(false);

  if (!isSupabaseReady || localPreviewMode) {
    return <>{children}</>;
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-6 text-slate-700 dark:text-slate-300">
        <div className="glass-card flex flex-col items-center gap-3 px-8 py-6">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surgical-600/10 text-surgical-700 dark:bg-surgical-500/20 dark:text-surgical-300">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
          <p className="text-sm font-semibold">
            Đang kết nối không gian ôn thi Nụ Trối...
          </p>
        </div>
      </div>
    );
  }

  if (!authUser) {
    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setErrorMsg(null);
      if (!email.trim() || !password) {
        setErrorMsg("Vui lòng nhập đầy đủ email và mật khẩu.");
        return;
      }
      setSubmitting(true);
      const res = await signIn(email.trim(), password);
      setSubmitting(false);
      if (res.error) {
        setErrorMsg(res.error);
      }
    };

    return (
      <div className="flex min-h-screen flex-col">
        {/* Royal Navy ECG Header */}
        <header className="ecg-banner relative overflow-hidden border-b border-white/15 px-4 py-5 text-white">
          <div className="mx-auto flex max-w-md items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-white/80 bg-white/10 shadow-sm">
              <Stethoscope className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-blue-200">
                ĐHYK PHẠM NGỌC THẠCH · ÔN THI BSNT 2026
              </p>
              <div className="mt-0.5 flex items-center gap-2">
                <h1 className="font-cond text-2xl font-extrabold tracking-tight text-white">
                  Nụ Trối
                </h1>
                <span className="rounded-[3px] bg-crimson-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                  CLINICAL HUB
                </span>
              </div>
            </div>
          </div>
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 28"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-4 w-full opacity-35"
          >
            <polyline
              fill="none"
              stroke="white"
              strokeWidth="1.6"
              points="0,18 220,18 235,18 242,7 250,24 258,3 266,22 273,18 520,18 535,18 542,8 550,23 558,4 566,21 573,18 860,18 875,18 882,7 890,24 898,3 906,22 913,18 1200,18"
            />
          </svg>
        </header>

        <div className="flex flex-1 items-center justify-center px-4 py-10">
          <div className="glass-card w-full max-w-md p-7">
            <div className="mb-5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Đăng nhập thành viên
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Đồng bộ tiến độ, bài soạn Notion &amp; lịch ôn theo từng khối
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Email thành viên
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ten@example.com"
                    className="w-full rounded-xl border border-slate-200 bg-white/80 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none transition focus:border-surgical-600 focus:bg-white focus:ring-2 focus:ring-surgical-600/15 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:focus:bg-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-200 bg-white/80 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none transition focus:border-surgical-600 focus:bg-white focus:ring-2 focus:ring-surgical-600/15 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:focus:bg-slate-900"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-surgical-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-surgical-800 disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? "Đang đăng nhập..." : "Đăng nhập"}
              </button>
            </form>

            <p className="mt-5 rounded-xl bg-slate-100/80 px-3.5 py-2.5 text-xs leading-relaxed text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
              Tài khoản thành viên do Quản trị / Trưởng khối cấp trong Cài đặt
              để bảo mật tài liệu nội bộ.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (profileMissing) {
    const handleCopyUid = async () => {
      try {
        await navigator.clipboard.writeText(authUser.id);
        setCopiedUid(true);
        setTimeout(() => setCopiedUid(false), 2000);
      } catch {
        // ignore clipboard error
      }
    };

    const handleRetry = async () => {
      setRetrying(true);
      await refreshCloudState();
      setRetrying(false);
    };

    return (
      <div className="flex min-h-screen items-center justify-center px-4 py-10">
        <div className="glass-card w-full max-w-lg border-amber-200 p-7 dark:border-amber-900/60">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Tài khoản chưa được gắn hồ sơ nhóm
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Đã đăng nhập với {authUser.email}
              </p>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Để bảo vệ dữ liệu ôn thi, nhóm trưởng cần thêm UID của bạn vào bảng{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:bg-slate-800">
              public.profiles
            </code>{" "}
            trong Supabase SQL Editor.
          </p>

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                User UID của bạn
              </span>
              <button
                type="button"
                onClick={handleCopyUid}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-surgical-700 hover:bg-surgical-50 dark:text-surgical-300 dark:hover:bg-surgical-950/50"
              >
                {copiedUid ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Đã chép
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Chép UID
                  </>
                )}
              </button>
            </div>
            <p className="mt-1 break-all font-mono text-xs text-slate-800 dark:text-slate-200">
              {authUser.id}
            </p>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleRetry}
              disabled={retrying}
              className="inline-flex items-center gap-2 rounded-xl bg-surgical-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-surgical-800 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${retrying ? "animate-spin" : ""}`}
              />
              Thử tải lại
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <LogOut className="h-4 w-4" />
              Đăng xuất
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

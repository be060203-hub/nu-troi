"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
} from "lucide-react";
import logoHlh from "@/assets/logo-hlh.png";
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
  const [showPassword, setShowPassword] = useState(false);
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
            Đang kết nối Hắc Long Hội ôn Nụ Trối...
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
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-100 px-4 py-8 dark:bg-[#091426]">
        {/* Ambient Clinical Glow & Subtle Grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(35,80,198,0.18),transparent_42%),radial-gradient(circle_at_82%_85%,rgba(14,165,233,0.16),transparent_45%)] dark:bg-[radial-gradient(circle_at_20%_15%,rgba(35,80,198,0.34),transparent_44%),radial-gradient(circle_at_82%_85%,rgba(14,165,233,0.22),transparent_46%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.04] dark:opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
            backgroundSize: "36px 36px",
          }}
        />

        {/* Centered Glass Login Card */}
        <div className="relative z-10 w-full max-w-[400px] overflow-hidden rounded-3xl border border-slate-200/80 bg-white/90 shadow-2xl shadow-slate-900/10 backdrop-blur-xl dark:border-sky-300/20 dark:bg-[#0f1d34]/85 dark:shadow-black/50">
          {/* Top Accent Gradient Bar */}
          <div className="h-1 w-full bg-gradient-to-r from-surgical-700 via-sky-400 to-cyan-400" />

          <div className="p-7 sm:p-8">
            {/* Brand Header */}
            <div className="mb-6 flex flex-col items-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-surgical-700 to-sky-500 p-2.5 shadow-lg shadow-sky-600/25 ring-1 ring-white/25">
                <img
                  src={logoHlh.src}
                  alt="Hắc Long Hội"
                  className="h-full w-full object-contain invert"
                />
              </div>

              <h1 className="mt-4 font-cond text-xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                Hắc Long Hội ôn Nụ Trối
              </h1>

              {/* Minimal ECG Accent Line */}
              <svg
                aria-hidden="true"
                viewBox="0 0 260 22"
                className="mt-2.5 h-4 w-48 text-sky-500/75 dark:text-sky-400/70"
              >
                <polyline
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points="0,12 96,12 104,12 110,5 117,19 124,2 131,17 137,12 260,12"
                />
              </svg>
            </div>

            {/* Clean Login Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full rounded-xl border border-slate-200/90 bg-slate-50/80 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-500/20 dark:border-sky-300/20 dark:bg-[#152642]/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-400 dark:focus:bg-[#152642]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-200/90 bg-slate-50/80 py-2.5 pl-10 pr-10 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-500/20 dark:border-sky-300/20 dark:bg-[#152642]/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-400 dark:focus:bg-[#152642]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-slate-700/60 dark:hover:text-slate-200"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-500/35 dark:bg-rose-950/40 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="group mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-surgical-700 via-surgical-600 to-sky-500 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-sky-600/25 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang đăng nhập...</span>
                  </>
                ) : (
                  <>
                    <span>Đăng nhập</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </form>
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

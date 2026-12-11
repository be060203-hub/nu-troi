"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  BookOpenCheck,
  CalendarClock,
  ChevronDown,
  CloudUpload,
  FileCheck2,
  FileSpreadsheet,
  FolderOpen,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Moon,
  Search,
  Settings,
  Stethoscope,
  Sun,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { cn } from "@/lib/utils";
import { AuthGate } from "./AuthGate";
import { CommandSearch } from "./CommandSearch";
import { DrivePreviewModal } from "./DrivePreviewModal";
import { Tooltip } from "./Tooltip";

const NAV_ITEMS = [
  { href: "/", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/syllabus", label: "Đề cương", icon: FileSpreadsheet },
  { href: "/exams", label: "Đề thi", icon: FileCheck2 },
  { href: "/timeline", label: "Timeline", icon: CalendarClock },
  { href: "/library", label: "Thư viện", icon: FolderOpen },
  { href: "/guide", label: "Cẩm nang", icon: BookOpenCheck },
  { href: "/settings", label: "Cài đặt", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    state,
    activeMember,
    setActiveMemberId,
    activeTrack,
    setActiveTrack,
    isSuperAdmin,
    darkMode,
    toggleDarkMode,
    setCommandOpen,
    isSupabaseReady,
    authUser,
    profileMissing,
    localPreviewMode,
    exitLocalPreview,
    syncStatus,
    syncError,
    isCloudEmpty,
    signOut,
    syncSeedToCloud,
  } = useStore();

  const [seedingCloud, setSeedingCloud] = useState(false);
  const [seedErr, setSeedErr] = useState<string | null>(null);

  const handleSeedCloud = async () => {
    setSeedingCloud(true);
    setSeedErr(null);
    const res = await syncSeedToCloud();
    setSeedingCloud(false);
    if (res.error) setSeedErr(res.error);
  };

  const syncBadge = (() => {
    if (!isSupabaseReady || localPreviewMode) {
      return {
        label: localPreviewMode ? "Dùng tạm" : "Local Demo",
        dot: "bg-amber-400",
        pill: "bg-white/10 text-amber-200 border-white/15",
      };
    }
    if (syncStatus === "syncing") {
      return {
        label: "Đang lưu...",
        dot: "bg-sky-400 animate-pulse",
        pill: "bg-white/10 text-sky-200 border-white/15",
      };
    }
    if (syncStatus === "error") {
      return {
        label: "Lỗi đồng bộ",
        dot: "bg-rose-400",
        pill: "bg-rose-500/20 text-rose-200 border-rose-400/30",
        title: syncError || "Không thể kết nối Supabase.",
      };
    }
    return {
      label: "Cloud · Đồng bộ",
      dot: "bg-emerald-400",
      pill: "bg-white/10 text-emerald-200 border-white/15",
    };
  })();

  const trackLabel = activeTrack === "noi" ? "KHỐI NỘI" : "KHỐI NGOẠI";

  return (
    <AuthGate>
      <div className="flex min-h-screen flex-col">
        {/* Top Royal Navy ECG Telemetry Header Banner */}
        <header className="ecg-banner relative z-[45] text-white">
          <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-3 px-4 py-3.5">
            {/* Brand + Track Tag */}
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-white/85 bg-white/10 shadow-sm">
                <Stethoscope className="h-5 w-5 text-white" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-bold uppercase tracking-[0.13em] text-blue-200">
                  ĐHYK PHẠM NGỌC THẠCH · ÔN THI BSNT 2026
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <Link
                    href="/"
                    className="font-cond text-xl font-extrabold tracking-tight text-white hover:opacity-90 sm:text-2xl"
                  >
                    {state.settings.groupName}
                  </Link>
                  <span className="rounded-[3px] bg-crimson-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    {trackLabel}
                  </span>

                  {isSuperAdmin && (
                    <div className="ml-1 inline-flex items-center rounded-lg border border-white/20 bg-white/10 p-0.5 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setActiveTrack("ngoai")}
                        className={cn(
                          "rounded-md px-2 py-0.5 transition",
                          activeTrack === "ngoai"
                            ? "bg-white text-surgical-800 shadow-xs"
                            : "text-blue-100 hover:text-white"
                        )}
                      >
                        Khối Ngoại
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTrack("noi")}
                        className={cn(
                          "rounded-md px-2 py-0.5 transition",
                          activeTrack === "noi"
                            ? "bg-white text-surgical-800 shadow-xs"
                            : "text-blue-100 hover:text-white"
                        )}
                      >
                        Khối Nội
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Controls */}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Tooltip label="Tìm kiếm nhanh" shortcut="Ctrl+K" side="bottom">
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-blue-100 transition hover:bg-white/20 hover:text-white"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Tìm bài, note, đề thi...</span>
                  <kbd className="hidden sm:inline rounded border border-white/25 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white">
                    Ctrl K
                  </kbd>
                </button>
              </Tooltip>

              <Tooltip
                label={darkMode ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối"}
                side="bottom"
              >
                <button
                  type="button"
                  onClick={toggleDarkMode}
                  className="rounded-xl border border-white/20 bg-white/10 p-1.5 text-blue-100 transition hover:bg-white/20 hover:text-white"
                >
                  {darkMode ? (
                    <Sun className="h-4 w-4 text-amber-300" />
                  ) : (
                    <Moon className="h-4 w-4" />
                  )}
                </button>
              </Tooltip>

              <span
                title={syncBadge.title}
                className={cn(
                  "hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                  syncBadge.pill
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", syncBadge.dot)} />
                {syncBadge.label}
              </span>

              {isSupabaseReady && localPreviewMode && (
                <button
                  type="button"
                  onClick={() => exitLocalPreview()}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/25 bg-white/15 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Đăng nhập Cloud</span>
                </button>
              )}

              {isSupabaseReady && authUser ? (
                <div className="flex items-center gap-1.5">
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white">
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-white/60"
                      style={{ backgroundColor: activeMember.avatarColor }}
                    />
                    <span className="max-w-[90px] truncate">
                      {activeMember.shortName}
                    </span>
                  </div>
                  <Tooltip label="Đăng xuất tài khoản" side="bottom">
                    <button
                      type="button"
                      onClick={() => signOut()}
                      className="inline-flex items-center gap-1 rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-blue-100 transition hover:bg-crimson-600 hover:text-white"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Thoát</span>
                    </button>
                  </Tooltip>
                </div>
              ) : (
                <div className="relative flex items-center">
                  <div
                    className="pointer-events-none absolute left-2.5 h-2.5 w-2.5 rounded-full border border-white/60"
                    style={{ backgroundColor: activeMember.avatarColor }}
                  />
                  <select
                    value={activeMember.id}
                    onChange={(e) => setActiveMemberId(e.target.value)}
                    aria-label="Chọn thành viên đang thao tác"
                    className="appearance-none rounded-xl border border-white/20 bg-white/10 py-1.5 pl-7 pr-7 text-xs font-semibold text-white transition hover:bg-white/20 focus:outline-none"
                  >
                    {state.members.map((m) => (
                      <option
                        key={m.id}
                        value={m.id}
                        className="bg-slate-900 text-white"
                      >
                        {m.shortName} ({m.track === "noi" ? "Nội" : "Ngoại"})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-blue-200" />
                </div>
              )}
            </div>
          </div>

          {/* Thin ECG Waveform SVG */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 24"
            preserveAspectRatio="none"
            className="pointer-events-none block h-3 w-full opacity-35"
          >
            <polyline
              fill="none"
              stroke="white"
              strokeWidth="1.5"
              points="0,16 180,16 194,16 201,6 209,21 217,2 225,19 232,16 490,16 504,16 511,7 519,20 527,3 535,19 542,16 830,16 844,16 851,6 859,21 867,2 875,19 882,16 1200,16"
            />
          </svg>
        </header>

        {/* Sticky Horizontal Nav Bar */}
        <nav className="sticky top-0 z-[40] border-b border-white/10 bg-surgical-800 text-white shadow-sm">
          <div className="mx-auto flex max-w-[1160px] items-center gap-1 overflow-x-auto px-4">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "relative inline-flex shrink-0 items-center gap-2 border-b-[3px] px-3 py-2.5 text-xs font-semibold transition",
                    active
                      ? "border-crimson-500 text-white"
                      : "border-transparent text-blue-100/80 hover:text-white"
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>

        {/* Cloud Empty Seed Banner */}
        {isSupabaseReady &&
          isCloudEmpty &&
          !profileMissing &&
          !localPreviewMode && (
            <div className="border-b border-amber-200 bg-amber-50/90 px-4 py-2.5 dark:border-amber-900/60 dark:bg-amber-950/50">
              <div className="mx-auto flex max-w-[1160px] flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    Database Supabase hiện đang trống. Nạp ngay bộ đề cương Khối
                    Ngoại &amp; Khối Nội + 51 sách Google Drive lên Cloud!
                  </span>
                </div>
                <button
                  type="button"
                  disabled={seedingCloud}
                  onClick={handleSeedCloud}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-surgical-700 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-surgical-800 disabled:opacity-60"
                >
                  {seedingCloud ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CloudUpload className="h-3.5 w-3.5" />
                  )}
                  Nạp dữ liệu lên Supabase
                </button>
              </div>
              {seedErr && (
                <p className="mx-auto mt-1.5 max-w-[1160px] text-xs font-medium text-rose-600 dark:text-rose-400">
                  {seedErr}
                </p>
              )}
            </div>
          )}

        {/* Main Content Container */}
        <main className="mx-auto w-full max-w-[1160px] flex-1 px-4 py-6 pb-24 lg:pb-10">
          {children}
        </main>

        {/* Mobile Bottom Nav — 5 primary tabs */}
        <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white/95 py-2 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 lg:hidden">
          {NAV_ITEMS.slice(0, 5).map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-semibold",
                  active
                    ? "text-surgical-700 dark:text-surgical-300"
                    : "text-slate-500 dark:text-slate-400"
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="max-w-[60px] truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <CommandSearch />
        <DrivePreviewModal />
      </div>
    </AuthGate>
  );
}

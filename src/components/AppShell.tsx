"use client";

import React, { useEffect, useRef, useState } from "react";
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

const PRIMARY_NAV = [
  { href: "/", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/syllabus", label: "Đề cương", icon: FileSpreadsheet },
  { href: "/exams", label: "Đề thi", icon: FileCheck2 },
  { href: "/library", label: "Thư viện", icon: FolderOpen },
];

const SECONDARY_NAV = [
  { href: "/timeline", label: "Timeline lộ trình", icon: CalendarClock },
  { href: "/guide", label: "Cẩm nang ôn thi", icon: BookOpenCheck },
  { href: "/settings", label: "Cài đặt & Thành viên", icon: Settings },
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

  const [menuOpen, setMenuOpen] = useState(false);
  const [seedingCloud, setSeedingCloud] = useState(false);
  const [seedErr, setSeedErr] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  const handleSeedCloud = async () => {
    setSeedingCloud(true);
    setSeedErr(null);
    const res = await syncSeedToCloud();
    setSeedingCloud(false);
    if (res.error) setSeedErr(res.error);
  };

  const syncDot = (() => {
    if (!isSupabaseReady || localPreviewMode) {
      return { label: localPreviewMode ? "Dùng tạm" : "Local", dot: "bg-amber-400" };
    }
    if (syncStatus === "syncing") {
      return { label: "Đang lưu...", dot: "bg-sky-400 animate-pulse" };
    }
    if (syncStatus === "error") {
      return { label: syncError || "Lỗi đồng bộ", dot: "bg-rose-400" };
    }
    return { label: "Cloud · Đã đồng bộ", dot: "bg-emerald-400" };
  })();

  const trackShort = activeTrack === "noi" ? "Nội" : "Ngoại";

  return (
    <AuthGate>
      <div className="flex min-h-screen flex-col">
        {/* Sleek Single-Row Sticky Header */}
        <header className="sticky top-0 z-[45] border-b border-white/10 bg-surgical-900/95 text-white shadow-sm backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-[1160px] items-center justify-between gap-3 px-4">
            {/* Brand */}
            <div className="flex items-center gap-2.5">
              <Link
                href="/"
                className="flex items-center gap-2 hover:opacity-90"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/12 ring-1 ring-white/25">
                  <Stethoscope className="h-4 w-4 text-white" />
                </div>
                <span className="font-cond text-lg font-extrabold tracking-tight text-white">
                  {state.settings.groupName}
                </span>
              </Link>

              {isSuperAdmin ? (
                <div className="hidden items-center rounded-lg bg-white/10 p-0.5 text-[11px] font-semibold sm:inline-flex">
                  <button
                    type="button"
                    onClick={() => setActiveTrack("ngoai")}
                    className={cn(
                      "rounded-md px-2 py-0.5 transition",
                      activeTrack === "ngoai"
                        ? "bg-white text-surgical-900"
                        : "text-blue-100/80 hover:text-white"
                    )}
                  >
                    Ngoại
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTrack("noi")}
                    className={cn(
                      "rounded-md px-2 py-0.5 transition",
                      activeTrack === "noi"
                        ? "bg-white text-surgical-900"
                        : "text-blue-100/80 hover:text-white"
                    )}
                  >
                    Nội
                  </button>
                </div>
              ) : (
                <span className="hidden rounded bg-crimson-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white sm:inline-block">
                  Khối {trackShort}
                </span>
              )}
            </div>

            {/* Center 4 Core Navigation Tabs (Desktop) */}
            <nav className="hidden items-center gap-1 lg:flex">
              {PRIMARY_NAV.map((item) => {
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
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                      active
                        ? "bg-white/18 text-white shadow-xs"
                        : "text-blue-100/80 hover:bg-white/10 hover:text-white"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            {/* Right Controls: Search + Unified Account/Menu Dropdown */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                title="Tìm kiếm nhanh (Ctrl+K)"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs text-blue-100 transition hover:bg-white/20 hover:text-white"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Tìm nhanh</span>
                <kbd className="hidden rounded border border-white/20 bg-white/10 px-1 py-0.5 font-mono text-[10px] text-white/90 sm:inline">
                  Ctrl K
                </kbd>
              </button>

              {isSupabaseReady && localPreviewMode && (
                <button
                  type="button"
                  onClick={() => exitLocalPreview()}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Đăng nhập</span>
                </button>
              )}

              {/* Unified Account & Secondary Links Dropdown */}
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full ring-1 ring-white/60"
                    style={{ backgroundColor: activeMember.avatarColor }}
                  />
                  <span className="max-w-[84px] truncate">
                    {activeMember.shortName}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-blue-200" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 text-slate-800 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                    {/* Sync status header */}
                    <div className="border-b border-slate-100 px-3.5 py-2 dark:border-slate-800">
                      <p className="truncate text-xs font-bold">
                        {activeMember.fullName}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span
                          className={cn("h-2 w-2 rounded-full", syncDot.dot)}
                        />
                        <span className="truncate">{syncDot.label}</span>
                      </div>
                    </div>

                    {/* Local mode member switcher */}
                    {(!isSupabaseReady || !authUser) && (
                      <div className="border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          Đổi thành viên (Local)
                        </label>
                        <select
                          value={activeMember.id}
                          onChange={(e) => setActiveMemberId(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                        >
                          {state.members.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.shortName} ({m.track === "noi" ? "Nội" : "Ngoại"})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* Secondary Pages */}
                    <div className="py-1">
                      {SECONDARY_NAV.map((item) => {
                        const Icon = item.icon;
                        const active = pathname.startsWith(item.href);
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            className={cn(
                              "flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium transition hover:bg-slate-50 dark:hover:bg-slate-800",
                              active &&
                                "bg-surgical-50 font-semibold text-surgical-700 dark:bg-surgical-950/40 dark:text-surgical-300"
                            )}
                          >
                            <Icon className="h-3.5 w-3.5 text-slate-400" />
                            {item.label}
                          </Link>
                        );
                      })}
                    </div>

                    {/* Theme & Sign Out */}
                    <div className="border-t border-slate-100 pt-1 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={toggleDarkMode}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        {darkMode ? (
                          <Sun className="h-3.5 w-3.5 text-amber-500" />
                        ) : (
                          <Moon className="h-3.5 w-3.5 text-slate-400" />
                        )}
                        {darkMode ? "Giao diện Sáng" : "Giao diện Tối"}
                      </button>

                      {isSupabaseReady && authUser && (
                        <button
                          type="button"
                          onClick={() => signOut()}
                          className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          Đăng xuất
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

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
                    Ngoại &amp; Khối Nội lên Cloud!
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
        <main className="mx-auto w-full max-w-[1160px] flex-1 px-4 py-5 pb-24 lg:pb-10">
          {children}
        </main>

        {/* Mobile Bottom Nav — 4 primary tabs */}
        <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white/95 py-2 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 lg:hidden">
          {PRIMARY_NAV.map((item) => {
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
                  "flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] font-semibold",
                  active
                    ? "text-surgical-700 dark:text-surgical-300"
                    : "text-slate-500 dark:text-slate-400"
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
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

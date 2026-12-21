"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  BookOpenCheck,
  CalendarClock,
  ChevronDown,
  CloudUpload,
  FileCheck2,
  FolderOpen,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Moon,
  Search,
  Settings,
  Smartphone,
  Sun,
  Undo2,
} from "lucide-react";
import logoHlh from "@/assets/logo-hlh.png";
import { useStore } from "@/context/StoreContext";
import { cn } from "@/lib/utils";
import { AuthGate } from "./AuthGate";
import { CommandSearch } from "./CommandSearch";

const DrivePreviewModal = dynamic(
  () => import("./DrivePreviewModal").then((m) => m.DrivePreviewModal),
  { ssr: false }
);

const PRIMARY_NAV = [
  { href: "/", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/syllabus", label: "Tài liệu", icon: FolderOpen },
  { href: "/exams", label: "Đề thi", icon: FileCheck2 },
  { href: "/timeline", label: "Lộ trình", icon: CalendarClock },
];

const SECONDARY_NAV = [
  { href: "/guide", label: "Cẩm nang ôn thi", icon: BookOpenCheck },
  { href: "/settings", label: "Cài đặt & Thành viên", icon: Settings },
];

function isNavActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/syllabus") {
    return (
      pathname.startsWith("/syllabus") ||
      pathname.startsWith("/topics")
    );
  }
  return pathname.startsWith(href);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    state,
    activeMember,
    setActiveMemberId,
    activeTrack,
    setActiveTrack,
    isSuperAdmin,
    canManageTrackMembers,
    darkMode,
    toggleDarkMode,
    mobileMode,
    toggleMobileMode,
    canUndo,
    undoCount,
    undoToast,
    undoLastAction,
    redoLastAction,
    setCommandOpen,
    previewResource,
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

  // Global Ctrl+Z / Ctrl+Y Undo-Redo across the entire web app
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      // Let ExamQuizRunner handle its own 60-step Ctrl+Z when open
      if (document.querySelector('[data-quiz-runner-open="true"]')) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        undoLastAction();
      } else if (key === "y" || (key === "z" && e.shiftKey)) {
        e.preventDefault();
        redoLastAction();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undoLastAction, redoLastAction]);

  const handleSeedCloud = async () => {
    setSeedingCloud(true);
    setSeedErr(null);
    const res = await syncSeedToCloud();
    setSeedingCloud(false);
    if (res.error) setSeedErr(res.error);
  };

  const syncDot = (() => {
    if (!isSupabaseReady || localPreviewMode) {
      return {
        label: localPreviewMode ? "Dùng tạm" : "Local",
        dot: "bg-amber-400",
      };
    }
    if (syncStatus === "syncing") {
      return { label: "Đang lưu...", dot: "bg-sky-400 animate-pulse" };
    }
    if (syncStatus === "error") {
      return { label: syncError || "Lỗi đồng bộ", dot: "bg-rose-400" };
    }
    return { label: "Cloud · Đã đồng bộ", dot: "bg-emerald-400" };
  })();

  const ownTrack = activeMember?.track === "noi" ? "noi" : "ngoai";
  const ownTrackLabel = ownTrack === "noi" ? "Nội" : "Ngoại";
  const isTopicPage = pathname.startsWith("/topics");

  return (
    <AuthGate>
      <div className="flex min-h-screen flex-col">
        {/* Sleek Single-Row Sticky Header */}
        <header className="sticky top-0 z-[45] border-b border-white/10 bg-surgical-900/95 text-white shadow-sm backdrop-blur-md dark:border-sky-300/15 dark:bg-[#0c1729]/95">
          <div
            className={cn(
              "mx-auto flex h-12 lg:h-14 items-center justify-between gap-2 px-2.5 sm:gap-3 sm:px-4",
              mobileMode
                ? "max-w-[480px]"
                : isTopicPage
                ? "max-w-[1440px] lg:px-6 xl:px-10"
                : "max-w-[1160px]"
            )}
          >
            {/* Brand */}
            <div className="flex items-center gap-2">
              <Link
                href="/"
                className="flex items-center gap-2 hover:opacity-90"
              >
                <img
                  src={logoHlh.src}
                  alt="Hắc Long Hội"
                  className="h-8 w-8 shrink-0 object-contain invert"
                />
                <span className="font-cond text-base font-extrabold tracking-tight text-white sm:text-lg">
                  {state.settings.groupName}
                </span>
              </Link>

              {isSuperAdmin ? (
                <div className="inline-flex items-center rounded-lg bg-white/10 p-0.5 text-[11px] font-semibold dark:bg-slate-800/90">
                  <button
                    type="button"
                    onClick={() => setActiveTrack("ngoai")}
                    className={cn(
                      "rounded-md px-2 py-0.5 transition",
                      activeTrack === "ngoai"
                        ? "bg-white text-surgical-900 dark:bg-surgical-500 dark:text-white"
                        : "text-blue-100/80 hover:text-white dark:text-slate-300"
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
                        ? "bg-white text-surgical-900 dark:bg-surgical-500 dark:text-white"
                        : "text-blue-100/80 hover:text-white dark:text-slate-300"
                    )}
                  >
                    Nội
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTrack("y5")}
                    className={cn(
                      "rounded-md px-2 py-0.5 transition",
                      activeTrack === "y5"
                        ? "bg-white text-emerald-800 dark:bg-emerald-600 dark:text-white"
                        : "text-blue-100/80 hover:text-white dark:text-slate-300"
                    )}
                  >
                    Y5
                  </button>
                </div>
              ) : canManageTrackMembers ? (
                <div className="inline-flex items-center rounded-lg bg-white/10 p-0.5 text-[11px] font-semibold dark:bg-slate-800/90">
                  <button
                    type="button"
                    onClick={() => setActiveTrack(ownTrack)}
                    className={cn(
                      "rounded-md px-2 py-0.5 transition",
                      activeTrack === ownTrack
                        ? "bg-white text-surgical-900 dark:bg-surgical-500 dark:text-white"
                        : "text-blue-100/80 hover:text-white dark:text-slate-300"
                    )}
                  >
                    {ownTrackLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTrack("y5")}
                    className={cn(
                      "rounded-md px-2 py-0.5 transition",
                      activeTrack === "y5"
                        ? "bg-white text-emerald-800 dark:bg-emerald-600 dark:text-white"
                        : "text-blue-100/80 hover:text-white dark:text-slate-300"
                    )}
                  >
                    Y5
                  </button>
                </div>
              ) : (
                <span className="rounded-lg bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-blue-100 dark:bg-slate-800/90 dark:text-slate-200">
                  Khối {ownTrackLabel}
                </span>
              )}
            </div>

            {/* Center 4 Core Navigation Tabs (Desktop) */}
            <nav
              className={
                mobileMode ? "hidden" : "hidden items-center gap-1 lg:flex"
              }
            >
              {PRIMARY_NAV.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(item.href, pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                      active
                        ? "bg-white/18 text-white shadow-xs dark:bg-surgical-500/25 dark:text-sky-200 dark:ring-1 dark:ring-surgical-400/30"
                        : "text-blue-100/80 hover:bg-white/10 hover:text-white dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            {/* Right Controls: Undo + Search + Unified Account/Menu Dropdown */}
            <div className="flex items-center gap-2">
              {canUndo && (
                <button
                  type="button"
                  onClick={undoLastAction}
                  title={`Hoàn tác thao tác gần nhất (Ctrl+Z · ${undoCount} bước)`}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Hoàn tác</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                title="Tìm kiếm nhanh (Ctrl+K)"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs text-blue-100 transition hover:bg-white/20 hover:text-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Tìm nhanh</span>
                <kbd className="hidden rounded border border-white/20 bg-white/10 px-1 py-0.5 font-mono text-[10px] text-white/90 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 sm:inline">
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
                  className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full ring-1 ring-white/60"
                    style={{ backgroundColor: activeMember.avatarColor }}
                  />
                  <span className="max-w-[84px] truncate">
                    {activeMember.shortName}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-blue-200 dark:text-slate-400" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 text-slate-800 shadow-2xl dark:border-sky-300/20 dark:bg-[#14243e] dark:text-slate-100">
                    {/* Sync status header */}
                    <div className="border-b border-slate-100 px-3.5 py-2 dark:border-slate-800">
                      <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                        {activeMember.fullName}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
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
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
                        const active = isNavActive(item.href, pathname);
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            className={cn(
                              "flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium transition hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800",
                              active &&
                                "bg-surgical-50 font-semibold text-surgical-700 dark:bg-surgical-500/20 dark:text-sky-300"
                            )}
                          >
                            <Icon className="h-3.5 w-3.5 text-slate-400 dark:text-slate-400" />
                            {item.label}
                          </Link>
                        );
                      })}
                    </div>

                    {/* Theme, Mobile Mode & Sign Out */}
                    <div className="border-t border-slate-100 pt-1 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={toggleMobileMode}
                        className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <Smartphone
                            className={cn(
                              "h-3.5 w-3.5",
                              mobileMode ? "text-sky-500" : "text-slate-400"
                            )}
                          />
                          Phiên bản điện thoại
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                            mobileMode
                              ? "bg-sky-500/20 text-sky-600 dark:text-sky-300"
                              : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                          )}
                        >
                          {mobileMode ? "Bật" : "Tắt"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={toggleDarkMode}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        {darkMode ? (
                          <Sun className="h-3.5 w-3.5 text-amber-400" />
                        ) : (
                          <Moon className="h-3.5 w-3.5 text-slate-400" />
                        )}
                        {darkMode ? "Chuyển Giao diện Sáng" : "Chuyển Giao diện Tối"}
                      </button>

                      {isSupabaseReady && authUser && (
                        <button
                          type="button"
                          onClick={() => signOut()}
                          className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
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
        <main
          className={cn(
            "mx-auto w-full flex-1",
            mobileMode
              ? "max-w-[480px] px-2.5 py-3 pb-16"
              : isTopicPage
              ? "max-w-[1440px] px-2 py-2.5 pb-16 sm:px-4 sm:py-4 lg:px-6 xl:px-10 lg:py-5 lg:pb-10"
              : "max-w-[1160px] px-2 py-2.5 pb-16 sm:px-3.5 sm:py-4 lg:px-4 lg:py-5 lg:pb-10"
          )}
        >
          {children}
        </main>

        {/* Mobile Bottom Nav — 4 primary tabs */}
        <nav
          className={cn(
            "fixed inset-x-0 bottom-0 z-30 items-center justify-around border-t border-slate-200 bg-white/95 py-1 backdrop-blur-md dark:border-sky-300/15 dark:bg-[#0c1729]/95",
            mobileMode ? "flex" : "flex lg:hidden"
          )}
        >
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href, pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center gap-0.5 px-3 py-0.5 text-[10px] font-semibold",
                  active
                    ? "text-surgical-700 dark:text-sky-300"
                    : "text-slate-500 dark:text-slate-400"
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Global Undo/Redo Floating Toast */}
        {undoToast && (
          <div className="fixed bottom-16 right-4 z-[60] flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/95 px-3.5 py-2 text-xs font-semibold text-slate-100 shadow-2xl backdrop-blur-md lg:bottom-5">
            <Undo2 className="h-3.5 w-3.5 text-amber-400" />
            <span>{undoToast}</span>
          </div>
        )}

        <CommandSearch />
        {previewResource && <DrivePreviewModal />}
      </div>
    </AuthGate>
  );
}

"use client";

import React, { useState } from "react";
import {
  Activity,
  Check,
  Download,
  KeyRound,
  Laptop,
  Loader2,
  Moon,
  RotateCcw,
  Settings as SettingsIcon,
  ShieldCheck,
  Smartphone,
  Sun,
  Tablet,
  Trash2,
  Upload,
  UserPlus,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { GoogleDriveSettingsCard } from "@/components/GoogleDriveSettingsCard";
import type { MemberProfile, MemberRole, StudyTrack } from "@/types";
import { cn, ROLE_LABEL, TRACK_META } from "@/lib/utils";

export default function SettingsPage() {
  const {
    state,
    activeMember,
    activeTrack,
    isSuperAdmin,
    isTrackAdmin,
    canManageTrackMembers,
    trackMembers,
    isSupabaseReady,
    authUser,
    onlinePresence,
    darkMode,
    toggleDarkMode,
    mobileMode,
    toggleMobileMode,
    updateSettings,
    updateMemberProfile,
    removeMember,
    createMemberAccount,
    changePassword,
    exportJsonBackup,
    importJsonBackup,
    resetDemoData,
  } = useStore();

  const [groupName, setGroupName] = useState(state.settings.groupName);
  const [examDate, setExamDate] = useState(state.settings.examDate);
  const [examDateNoi, setExamDateNoi] = useState(
    state.settings.examDateNoi || state.settings.examDate
  );
  const [intervalsStr, setIntervalsStr] = useState(
    state.settings.srIntervals.join(", ")
  );
  const [savedFlag, setSavedFlag] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);

  // Password change state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwLoading, setPwLoading] = useState(false);
  const [pwMessage, setPwMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Admin: member removal & new member creation state
  const [memberActionMsg, setMemberActionMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [newMemFullName, setNewMemFullName] = useState("");
  const [newMemShortName, setNewMemShortName] = useState("");
  const [newMemEmail, setNewMemEmail] = useState("");
  const [newMemPassword, setNewMemPassword] = useState("");
  const [newMemColor, setNewMemColor] = useState("#2350C6");
  const [newMemRole, setNewMemRole] = useState<MemberRole>("member");
  const [newMemTrack, setNewMemTrack] = useState<StudyTrack>(
    activeTrack === "noi" ? "noi" : "ngoai"
  );
  const [creatingMember, setCreatingMember] = useState(false);
  const [activityFilter, setActivityFilter] = useState<"all" | "online" | "offline">("all");

  const formatActivePathLabel = (rawPath: string) => {
    const clean = (rawPath || "/").replace(/^\/nu-troi/, "") || "/";
    if (clean.startsWith("/exams")) return "Đề thi";
    if (clean.startsWith("/syllabus")) return "Tài liệu";
    if (clean.startsWith("/topics")) return "Bài học";
    if (clean.startsWith("/timeline")) return "Lộ trình";
    if (clean.startsWith("/settings")) return "Cài đặt";
    if (clean.startsWith("/guide")) return "Hướng dẫn";
    return "Tổng quan";
  };

  const memberActivityList = React.useMemo(() => {
    if (!canManageTrackMembers) return [];
    const roleRank: Record<MemberRole, number> = {
      super_admin: 0,
      track_admin: 1,
      member: 2,
    };
    return state.members
      .map((member) => {
        const presence = onlinePresence[member.id];
        return {
          member,
          isOnline: Boolean(presence?.isOnline),
          deviceCount: presence?.deviceCount || 0,
          tabCount: presence?.tabCount || 0,
          devices: presence?.devices || [],
        };
      })
      .sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        if (a.deviceCount !== b.deviceCount) return b.deviceCount - a.deviceCount;
        if (roleRank[a.member.role] !== roleRank[b.member.role]) {
          return roleRank[a.member.role] - roleRank[b.member.role];
        }
        return a.member.fullName.localeCompare(b.member.fullName, "vi");
      });
  }, [canManageTrackMembers, state.members, onlinePresence]);

  const onlineMemberCount = memberActivityList.filter((item) => item.isOnline).length;
  const totalOpenDevices = memberActivityList.reduce(
    (sum, item) => sum + item.deviceCount,
    0
  );
  const filteredActivityList = memberActivityList.filter((item) => {
    if (activityFilter === "online") return item.isOnline;
    if (activityFilter === "offline") return !item.isOnline;
    return true;
  });

  const myRoleBadge = (() => {
    if (activeMember.role === "super_admin") {
      return "Điều hành tất cả · Quản lý Khối Ngoại";
    }
    if (activeMember.role === "track_admin") {
      return activeMember.track === "noi"
        ? "Quản lý Khối Nội"
        : "Quản lý Khối Ngoại";
    }
    return ROLE_LABEL[activeMember.role];
  })();

  const superAdminCount = state.members.filter(
    (m) => m.role === "super_admin"
  ).length;

  const ngoaiMembers = state.members.filter((m) => m.track === "ngoai");
  const noiMembers = state.members.filter((m) => m.track === "noi");

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedIntervals = intervalsStr
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    updateSettings({
      groupName: groupName.trim() || "Nụ Trối",
      examDate,
      examDateNoi,
      srIntervals:
        parsedIntervals.length > 0 ? parsedIntervals : [3, 7, 14, 30],
    });
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 1800);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMessage(null);
    if (newPassword.length < 6) {
      setPwMessage({
        type: "err",
        text: "Mật khẩu mới cần ít nhất 6 ký tự.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMessage({
        type: "err",
        text: "Mật khẩu xác nhận không khớp.",
      });
      return;
    }
    setPwLoading(true);
    const res = await changePassword(newPassword);
    setPwLoading(false);
    if (res.error) {
      setPwMessage({ type: "err", text: res.error });
    } else {
      setNewPassword("");
      setConfirmPassword("");
      setPwMessage({
        type: "ok",
        text: "Đã đổi mật khẩu thành công!",
      });
    }
  };

  const handleRemoveMember = async (memberId: string, name: string) => {
    if (!window.confirm(`Xóa thành viên "${name}" khỏi nhóm?`)) return;
    setMemberActionMsg(null);
    const res = await removeMember(memberId);
    if (res.error) {
      setMemberActionMsg({ type: "err", text: res.error });
    } else {
      setMemberActionMsg({
        type: "ok",
        text: `Đã xóa thành viên "${name}".`,
      });
    }
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setMemberActionMsg(null);
    if (!newMemFullName.trim() || !newMemShortName.trim()) {
      setMemberActionMsg({
        type: "err",
        text: "Vui lòng nhập đầy đủ họ tên và tên ngắn.",
      });
      return;
    }
    if (
      isSupabaseReady &&
      (!newMemEmail.trim() || newMemPassword.length < 6)
    ) {
      setMemberActionMsg({
        type: "err",
        text: "Vui lòng nhập email hợp lệ và mật khẩu tối thiểu 6 ký tự.",
      });
      return;
    }

    const effectiveTrack: StudyTrack = isSuperAdmin
      ? newMemTrack
      : activeMember.track;
    const effectiveRole: MemberRole = isSuperAdmin
      ? newMemRole
      : newMemRole === "super_admin"
      ? "track_admin"
      : newMemRole;

    setCreatingMember(true);
    const res = await createMemberAccount({
      email: newMemEmail.trim(),
      password: newMemPassword,
      fullName: newMemFullName.trim(),
      shortName: newMemShortName.trim(),
      role: effectiveRole,
      track: effectiveTrack,
      avatarColor: newMemColor,
    });
    setCreatingMember(false);

    if (res.error) {
      setMemberActionMsg({ type: "err", text: res.error });
    } else {
      setMemberActionMsg({
        type: "ok",
        text: `Đã tạo tài khoản cho ${newMemFullName.trim()} (${TRACK_META[effectiveTrack].shortLabel}) thành công!`,
      });
      setNewMemFullName("");
      setNewMemShortName("");
      setNewMemEmail("");
      setNewMemPassword("");
      setNewMemRole("member");
    }
  };

  const handleDownloadBackup = () => {
    const dataStr = exportJsonBackup();
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nu-troi-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUploadBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importJsonBackup(String(reader.result || ""));
      setImportStatus(
        ok
          ? "Đã khôi phục dữ liệu từ file JSON thành công!"
          : "File JSON không đúng định dạng của Nụ Trối."
      );
    };
    reader.readAsText(file);
  };

  const inputCls =
    "rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 outline-none focus:border-sky-500 dark:border-sky-300/25 dark:bg-[#101e34] dark:text-slate-100";
  const compactInputCls =
    "rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-900 outline-none focus:border-sky-500 dark:border-sky-300/25 dark:bg-[#101e34] dark:text-slate-100";

  const renderMemberCard = (m: MemberProfile) => {
    const isSelf = m.id === activeMember.id;
    const isLastSuperAdmin =
      m.role === "super_admin" && superAdminCount <= 1;
    const canDeleteThis =
      canManageTrackMembers &&
      !isSelf &&
      !isLastSuperAdmin &&
      (isSuperAdmin || (m.track === activeMember.track && m.role !== "super_admin"));

    const canEditRole =
      canManageTrackMembers &&
      (isSuperAdmin || (m.track === activeMember.track && m.role !== "super_admin"));

    return (
      <div
        key={m.id}
        className="space-y-2.5 rounded-xl border border-slate-200/80 bg-white/75 p-3.5 dark:border-sky-300/20 dark:bg-[#162846]/80"
      >
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={m.avatarColor}
            onChange={(e) =>
              updateMemberProfile({ ...m, avatarColor: e.target.value })
            }
            className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent"
          />
          <input
            value={m.fullName}
            onChange={(e) =>
              updateMemberProfile({ ...m, fullName: e.target.value })
            }
            className={cn("flex-1 font-semibold", compactInputCls)}
            placeholder="Họ và tên"
          />
          <input
            value={m.shortName}
            onChange={(e) =>
              updateMemberProfile({ ...m, shortName: e.target.value })
            }
            className={cn("w-24", compactInputCls)}
            placeholder="Tên ngắn"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            value={m.targetSpecialty}
            onChange={(e) =>
              updateMemberProfile({
                ...m,
                targetSpecialty: e.target.value,
              })
            }
            className={cn("min-w-[140px] flex-1", compactInputCls)}
            placeholder="Chuyên khoa mục tiêu"
          />

          {isSuperAdmin && (
            <select
              value={m.track}
              disabled={isSelf && isLastSuperAdmin}
              onChange={(e) =>
                updateMemberProfile({
                  ...m,
                  track: e.target.value as StudyTrack,
                })
              }
              className={cn("font-medium", compactInputCls)}
            >
              <option value="ngoai">Khối Ngoại</option>
              <option value="noi">Khối Nội</option>
            </select>
          )}

          {canEditRole && (
            <select
              value={m.role}
              disabled={isSelf && isLastSuperAdmin}
              title={
                isSelf && isLastSuperAdmin
                  ? "Không thể tự hạ quyền khi bạn là Super Admin duy nhất"
                  : "Phân quyền thành viên"
              }
              onChange={(e) =>
                updateMemberProfile({
                  ...m,
                  role: e.target.value as MemberRole,
                })
              }
              className={cn("font-medium disabled:opacity-60", compactInputCls)}
            >
              {isSuperAdmin && (
                <option value="super_admin">Super Admin</option>
              )}
              <option value="track_admin">Trưởng khối (Admin)</option>
              <option value="member">Thành viên</option>
            </select>
          )}

          {canDeleteThis && (
            <button
              type="button"
              onClick={() => handleRemoveMember(m.id, m.fullName)}
              title="Xóa thành viên"
              className="rounded-lg border border-slate-200 p-1.5 text-rose-500 transition hover:bg-rose-50 dark:border-sky-300/20 dark:hover:bg-rose-950/50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-4xl space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
            <SettingsIcon className="h-5 w-5 text-surgical-600 dark:text-sky-400" />
            Cài đặt &amp; Quản lý nhóm
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Cấu hình ngày thi, chu kỳ ôn tập, thành viên nhóm và mật khẩu tài khoản.
          </p>
        </div>

        <span
          className={cn(
            "inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold",
            isSuperAdmin
              ? "border-surgical-300 bg-surgical-50 text-surgical-800 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-200"
              : isTrackAdmin
              ? "border-crimson-500/30 bg-crimson-600/10 text-crimson-700 dark:text-rose-300"
              : "border-slate-200 bg-white text-slate-700 dark:border-sky-300/20 dark:bg-[#162846] dark:text-slate-200"
          )}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          {myRoleBadge}
        </span>
      </div>

      {/* 0. Display & Mobile Mode Settings */}
      <div className="glass-card space-y-3 p-5 text-xs">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <Smartphone className="h-4 w-4 text-surgical-600 dark:text-sky-400" />
          Giao diện &amp; Phiên bản điện thoại
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={toggleMobileMode}
            className={cn(
              "flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition",
              mobileMode
                ? "border-sky-400/60 bg-sky-50/70 dark:border-sky-400/50 dark:bg-sky-500/15"
                : "border-slate-200 bg-slate-50/60 hover:bg-slate-100/80 dark:border-sky-300/20 dark:bg-[#101e34] dark:hover:bg-[#162846]"
            )}
          >
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <Smartphone className="h-3.5 w-3.5 text-sky-500" />
                Phiên bản dành cho điện thoại
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Thu gọn 1 cột, chữ rõ hơn, tối ưu nút bấm cảm ứng và thanh điều hướng dưới.
              </p>
            </div>
            <span
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition",
                mobileMode ? "bg-sky-500" : "bg-slate-300 dark:bg-slate-700"
              )}
            >
              <span
                className={cn(
                  "inline-block h-4 w-4 transform rounded-full bg-white shadow transition",
                  mobileMode ? "translate-x-6" : "translate-x-1"
                )}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={toggleDarkMode}
            className={cn(
              "flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition",
              darkMode
                ? "border-sky-400/60 bg-sky-50/70 dark:border-sky-400/50 dark:bg-sky-500/15"
                : "border-slate-200 bg-slate-50/60 hover:bg-slate-100/80 dark:border-sky-300/20 dark:bg-[#101e34] dark:hover:bg-[#162846]"
            )}
          >
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                {darkMode ? (
                  <Moon className="h-3.5 w-3.5 text-sky-400" />
                ) : (
                  <Sun className="h-3.5 w-3.5 text-amber-500" />
                )}
                Chế độ nền tối (Dark Mode)
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Nền xanh tối dịu mắt khi học ban đêm, tự lưu trên thiết bị.
              </p>
            </div>
            <span
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition",
                darkMode ? "bg-sky-500" : "bg-slate-300 dark:bg-slate-700"
              )}
            >
              <span
                className={cn(
                  "inline-block h-4 w-4 transform rounded-full bg-white shadow transition",
                  darkMode ? "translate-x-6" : "translate-x-1"
                )}
              />
            </span>
          </button>
        </div>
      </div>

      {/* 1. Study & Exam Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="glass-card space-y-4 p-5 text-xs"
      >
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Thông số kỳ thi &amp; Chu kỳ ôn tập
        </h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-200">
              Tên nhóm
            </label>
            <input
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              className={cn("mt-1 w-full", inputCls)}
            />
          </div>
          {(isSuperAdmin || activeTrack === "ngoai") && (
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-200">
                Ngày thi Khối Ngoại
              </label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className={cn("mt-1 w-full", inputCls)}
              />
            </div>
          )}
          {(isSuperAdmin || activeTrack === "noi") && (
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-200">
                Ngày thi Khối Nội
              </label>
              <input
                type="date"
                value={examDateNoi}
                onChange={(e) => setExamDateNoi(e.target.value)}
                className={cn("mt-1 w-full", inputCls)}
              />
            </div>
          )}
          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-200">
              Chu kỳ nhắc ôn lại (ngày)
            </label>
            <input
              value={intervalsStr}
              onChange={(e) => setIntervalsStr(e.target.value)}
              placeholder="3, 7, 14, 30"
              className={cn("mt-1 w-full font-mono", inputCls)}
            />
          </div>
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-600 px-4 py-2 font-semibold text-white hover:bg-surgical-700"
        >
          {savedFlag && <Check className="h-3.5 w-3.5" />}
          {savedFlag ? "Đã lưu cài đặt" : "Lưu cài đặt"}
        </button>
      </form>

      {/* 1.5 Google Drive Integration */}
      <GoogleDriveSettingsCard />

      {/* 1.8 Admin-only: Live Member & Admin Activity + Open Devices */}
      {canManageTrackMembers && (
        <div className="glass-card space-y-4 p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Activity className="h-4 w-4 text-emerald-500" />
                Hoạt động trực tuyến &amp; Thiết bị đang mở
                <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Chỉ Admin
                </span>
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Theo dõi thời gian thực tất cả thành viên và admin khác đang mở web cùng số thiết bị kết nối.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                {onlineMemberCount}/{memberActivityList.length} đang hoạt động
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                <Laptop className="h-3 w-3" />
                {totalOpenDevices} thiết bị đang mở
              </span>
            </div>
          </div>

          {!isSupabaseReady || !authUser ? (
            <p className="rounded-xl border border-amber-300/40 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
              Cần đăng nhập chế độ Cloud (Supabase) để theo dõi trạng thái hoạt động trực tuyến giữa các thiết bị.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: `Tất cả (${memberActivityList.length})` },
                    { id: "online", label: `Đang hoạt động (${onlineMemberCount})` },
                    {
                      id: "offline",
                      label: `Ngoại tuyến (${memberActivityList.length - onlineMemberCount})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActivityFilter(tab.id)}
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-[11px] font-semibold transition",
                      activityFilter === tab.id
                        ? "bg-surgical-600 text-white"
                        : "border border-slate-200 bg-white/70 text-slate-600 hover:bg-slate-100 dark:border-sky-300/20 dark:bg-[#101e34] dark:text-slate-300 dark:hover:bg-[#162846]"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {filteredActivityList.map(
                  ({ member, isOnline, deviceCount, tabCount, devices }) => {
                    const isSelf = member.id === activeMember.id;
                    const roleShort =
                      member.role === "super_admin"
                        ? "Super Admin"
                        : member.role === "track_admin"
                        ? "Admin khối"
                        : "Thành viên";
                    return (
                      <div
                        key={member.id}
                        className={cn(
                          "space-y-2 rounded-xl border p-3 transition",
                          isOnline
                            ? "border-emerald-400/45 bg-emerald-50/40 dark:border-emerald-500/35 dark:bg-emerald-950/20"
                            : "border-slate-200/80 bg-white/60 opacity-80 dark:border-sky-300/15 dark:bg-[#12223c]/60"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="relative flex h-3 w-3 shrink-0">
                              {isOnline && (
                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                              )}
                              <span
                                className="relative inline-flex h-3 w-3 rounded-full border border-white/60"
                                style={{
                                  backgroundColor: isOnline
                                    ? "#10b981"
                                    : member.avatarColor || "#94a3b8",
                                }}
                              />
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate font-bold text-slate-900 dark:text-white">
                                  {member.fullName}
                                </span>
                                {isSelf && (
                                  <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                                    Bạn
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                                <span
                                  className={cn(
                                    "rounded px-1.5 py-0.5 font-semibold",
                                    member.role === "super_admin"
                                      ? "bg-surgical-100 text-surgical-700 dark:bg-sky-500/20 dark:text-sky-200"
                                      : member.role === "track_admin"
                                      ? "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200"
                                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                  )}
                                >
                                  {roleShort}
                                </span>
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800/80">
                                  {TRACK_META[member.track]?.shortLabel || member.track}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            {isOnline ? (
                              <div className="flex flex-col items-end gap-0.5">
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                                  {deviceCount} thiết bị
                                </span>
                                {tabCount > deviceCount && (
                                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                    ({tabCount} tab đang mở)
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                Ngoại tuyến · 0 thiết bị
                              </span>
                            )}
                          </div>
                        </div>

                        {isOnline && devices.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 border-t border-emerald-500/15 pt-2">
                            {devices.map((dev) => {
                              const DevIcon =
                                dev.deviceType === "mobile"
                                  ? Smartphone
                                  : dev.deviceType === "tablet"
                                  ? Tablet
                                  : Laptop;
                              return (
                                <span
                                  key={dev.deviceId}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-white/85 px-2 py-1 text-[10px] font-medium text-slate-700 dark:border-sky-300/20 dark:bg-[#0f1d33] dark:text-slate-200"
                                >
                                  <DevIcon className="h-3 w-3 text-sky-500" />
                                  <span>{dev.deviceLabel}</span>
                                  {dev.tabCount > 1 && (
                                    <span className="text-slate-400">
                                      ({dev.tabCount} tab)
                                    </span>
                                  )}
                                  <span className="text-slate-400">·</span>
                                  <span className="text-emerald-600 dark:text-emerald-400">
                                    {formatActivePathLabel(dev.currentPath)}
                                  </span>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* 2. Member Profiles / Admin Management */}
      <div className="glass-card space-y-4 p-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            {canManageTrackMembers && (
              <ShieldCheck className="h-4 w-4 text-surgical-600 dark:text-sky-400" />
            )}
            {isSuperAdmin
              ? "Quản trị thành viên (Khối Ngoại & Khối Nội)"
              : isTrackAdmin
              ? `Quản trị thành viên ${TRACK_META[activeMember.track].shortLabel}`
              : "Hồ sơ cá nhân của bạn"}
          </h3>
          {canManageTrackMembers && (
            <span className="rounded-full bg-surgical-50 px-2.5 py-0.5 text-[11px] font-semibold text-surgical-700 dark:bg-sky-500/15 dark:text-sky-200">
              {isSuperAdmin
                ? `${state.members.length} thành viên (2 khối)`
                : `${trackMembers.length} thành viên trong khối`}
            </span>
          )}
        </div>

        {isSuperAdmin ? (
          <div className="space-y-4">
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-surgical-700 dark:text-sky-300">
                Khối Ngoại ({ngoaiMembers.length})
              </h4>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {ngoaiMembers.map(renderMemberCard)}
              </div>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-crimson-600 dark:text-rose-300">
                Khối Nội ({noiMembers.length})
              </h4>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {noiMembers.map(renderMemberCard)}
              </div>
            </div>
          </div>
        ) : isTrackAdmin ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {trackMembers.map(renderMemberCard)}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {renderMemberCard(activeMember)}
          </div>
        )}

        {/* Admin: Create New Member Account Form */}
        {canManageTrackMembers && (
          <form
            onSubmit={handleCreateMember}
            className="mt-4 space-y-3 rounded-xl border border-surgical-200 bg-surgical-50/50 p-4 dark:border-sky-400/25 dark:bg-[#12223c]"
          >
            <h4 className="flex items-center gap-1.5 text-xs font-bold text-surgical-800 dark:text-sky-200">
              <UserPlus className="h-4 w-4 text-surgical-600 dark:text-sky-400" />
              Tạo tài khoản cho thành viên mới
            </h4>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-200">
                  Họ tên *
                </label>
                <input
                  required
                  value={newMemFullName}
                  onChange={(e) => setNewMemFullName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className={cn("mt-1 w-full bg-white", compactInputCls)}
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-200">
                  Tên ngắn *
                </label>
                <input
                  required
                  value={newMemShortName}
                  onChange={(e) => setNewMemShortName(e.target.value)}
                  placeholder="Văn A"
                  className={cn("mt-1 w-full bg-white", compactInputCls)}
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-200">
                  Email {isSupabaseReady ? "*" : "(tuỳ chọn)"}
                </label>
                <input
                  type="email"
                  required={isSupabaseReady}
                  value={newMemEmail}
                  onChange={(e) => setNewMemEmail(e.target.value)}
                  placeholder="banmoi@example.com"
                  className={cn("mt-1 w-full bg-white", compactInputCls)}
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-200">
                  Mật khẩu {isSupabaseReady ? "(>= 6 ký tự) *" : "(tuỳ chọn)"}
                </label>
                <input
                  type="password"
                  required={isSupabaseReady}
                  minLength={isSupabaseReady ? 6 : undefined}
                  value={newMemPassword}
                  onChange={(e) => setNewMemPassword(e.target.value)}
                  placeholder="••••••"
                  className={cn("mt-1 w-full bg-white", compactInputCls)}
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-200">
                  Khối thi
                </label>
                {isSuperAdmin ? (
                  <select
                    value={newMemTrack}
                    onChange={(e) =>
                      setNewMemTrack(e.target.value as StudyTrack)
                    }
                    className={cn("mt-1 w-full bg-white", compactInputCls)}
                  >
                    <option value="ngoai">Khối Ngoại</option>
                    <option value="noi">Khối Nội</option>
                  </select>
                ) : (
                  <input
                    disabled
                    value={TRACK_META[activeMember.track].shortLabel}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-slate-600 dark:border-sky-300/20 dark:bg-[#0e1b30] dark:text-slate-300"
                  />
                )}
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-200">
                  Quyền hạn
                </label>
                <select
                  value={newMemRole}
                  onChange={(e) =>
                    setNewMemRole(e.target.value as MemberRole)
                  }
                  className={cn("mt-1 w-full bg-white", compactInputCls)}
                >
                  <option value="member">Thành viên</option>
                  <option value="track_admin">Trưởng khối (Admin)</option>
                  {isSuperAdmin && (
                    <option value="super_admin">Super Admin</option>
                  )}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-200">
                  Màu đại diện
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    value={newMemColor}
                    onChange={(e) => setNewMemColor(e.target.value)}
                    className="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-white p-0.5 dark:border-sky-300/25 dark:bg-[#101e34]"
                  />
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-300">
                    {newMemColor}
                  </span>
                </div>
              </div>
            </div>

            {memberActionMsg && (
              <p
                className={
                  memberActionMsg.type === "ok"
                    ? "font-medium text-emerald-600 dark:text-emerald-400"
                    : "font-medium text-rose-600 dark:text-rose-400"
                }
              >
                {memberActionMsg.text}
              </p>
            )}

            <button
              type="submit"
              disabled={creatingMember}
              className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-600 px-4 py-2 font-semibold text-white hover:bg-surgical-700 disabled:opacity-60"
            >
              {creatingMember ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserPlus className="h-3.5 w-3.5" />
              )}
              Tạo tài khoản mới
            </button>
          </form>
        )}
      </div>

      {/* 3. Account Security & Local Backup (Compact 2-col row) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {isSupabaseReady && authUser && (
          <form
            onSubmit={handleChangePassword}
            className="glass-card space-y-3 p-5 text-xs"
          >
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <KeyRound className="h-4 w-4 text-surgical-600 dark:text-sky-400" />
              Đổi mật khẩu cá nhân
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tài khoản:{" "}
              <strong className="text-slate-800 dark:text-slate-200">
                {authUser.email}
              </strong>
            </p>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Mật khẩu mới (>= 6 ký tự)"
              className={cn("w-full", inputCls)}
            />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Nhập lại mật khẩu mới"
              className={cn("w-full", inputCls)}
            />
            {pwMessage && (
              <p
                className={
                  pwMessage.type === "ok"
                    ? "font-medium text-emerald-600 dark:text-emerald-400"
                    : "font-medium text-rose-600 dark:text-rose-400"
                }
              >
                {pwMessage.text}
              </p>
            )}
            <button
              type="submit"
              disabled={pwLoading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-600 px-4 py-2 font-semibold text-white hover:bg-surgical-700 disabled:opacity-60"
            >
              {pwLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Cập nhật mật khẩu
            </button>
          </form>
        )}

        <div className="glass-card flex flex-col justify-between space-y-3 p-5 text-xs">
          <div className="space-y-1.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Sao lưu dự phòng (.json)
            </h3>
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Dữ liệu đã tự động đồng bộ Cloud. Bạn có thể xuất thêm file JSON lưu máy khi cần.
            </p>
          </div>
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 dark:border-sky-300/25 dark:bg-[#101e34] dark:text-slate-200 dark:hover:bg-[#1b3052]"
              >
                <Download className="h-3.5 w-3.5" />
                Xuất Backup (.json)
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 dark:border-sky-300/25 dark:bg-[#101e34] dark:text-slate-200 dark:hover:bg-[#1b3052]">
                <Upload className="h-3.5 w-3.5" />
                Khôi phục từ file
                <input
                  type="file"
                  accept="application/json"
                  onChange={handleUploadBackup}
                  className="hidden"
                />
              </label>
              {!isSupabaseReady && (
                <button
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        "Khôi phục toàn bộ về dữ liệu mẫu ban đầu của Nụ Trối?"
                      )
                    ) {
                      resetDemoData();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2 font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-500/40 dark:text-rose-300 dark:hover:bg-rose-950/50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset dữ liệu mẫu
                </button>
              )}
            </div>
            {importStatus && (
              <p className="font-medium text-surgical-700 dark:text-sky-300">
                {importStatus}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

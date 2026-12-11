"use client";

import React, { useState } from "react";
import {
  Check,
  CloudUpload,
  Database,
  Download,
  KeyRound,
  Loader2,
  RotateCcw,
  Settings as SettingsIcon,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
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
    updateSettings,
    updateMemberProfile,
    removeMember,
    createMemberAccount,
    changePassword,
    syncSeedToCloud,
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

  // Supabase account & cloud seed state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwLoading, setPwLoading] = useState(false);
  const [pwMessage, setPwMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudMsg, setCloudMsg] = useState<{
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
  const [newMemTrack, setNewMemTrack] = useState<StudyTrack>(activeTrack);
  const [creatingMember, setCreatingMember] = useState(false);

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

  const handleSyncSeedToCloud = async () => {
    setCloudLoading(true);
    setCloudMsg(null);
    const res = await syncSeedToCloud();
    setCloudLoading(false);
    if (res.error) {
      setCloudMsg({ type: "err", text: res.error });
    } else {
      setCloudMsg({
        type: "ok",
        text: "Đã nạp & đồng bộ đề cương 2 khối + Sách Drive lên Supabase!",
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
        className="space-y-2.5 rounded-xl border border-slate-200/80 bg-white/75 p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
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
            className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold dark:border-slate-700 dark:bg-slate-800"
            placeholder="Họ và tên"
          />
          <input
            value={m.shortName}
            onChange={(e) =>
              updateMemberProfile({ ...m, shortName: e.target.value })
            }
            className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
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
            className="min-w-[140px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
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
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-medium dark:border-slate-700 dark:bg-slate-800"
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
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-medium disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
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
              className="rounded-lg border border-slate-200 p-1.5 text-rose-500 transition hover:bg-rose-50 dark:border-slate-700 dark:hover:bg-rose-950/40"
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
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
            <SettingsIcon className="h-5 w-5 text-surgical-600" />
            Cài đặt Nhóm &amp; Kết nối Supabase
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Quản lý kỳ thi, thông tin cá nhân, phân quyền theo khối &amp; đồng
            bộ Cloud.
          </p>
        </div>

        <span
          className={cn(
            "inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold",
            isSuperAdmin
              ? "border-surgical-300 bg-surgical-50 text-surgical-800 dark:border-surgical-800 dark:bg-surgical-900/50 dark:text-surgical-200"
              : isTrackAdmin
              ? "border-crimson-500/30 bg-crimson-600/10 text-crimson-700 dark:text-crimson-400"
              : "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          )}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          {myRoleBadge}
        </span>
      </div>

      {/* Supabase Account & Cloud Sync (when signed in) */}
      {isSupabaseReady && authUser && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <form
            onSubmit={handleChangePassword}
            className="glass-card space-y-3 p-5 text-xs"
          >
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <KeyRound className="h-4 w-4 text-surgical-600" />
              Đổi mật khẩu cá nhân
            </h3>
            <p className="text-[11px] text-slate-500">
              Tài khoản đang đăng nhập:{" "}
              <strong className="text-slate-800 dark:text-slate-200">
                {authUser.email}
              </strong>
            </p>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Mật khẩu mới (>= 6 ký tự)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Nhập lại mật khẩu mới"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-700 px-4 py-2 font-semibold text-white hover:bg-surgical-800 disabled:opacity-60"
            >
              {pwLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Cập nhật mật khẩu
            </button>
          </form>

          <div className="glass-card flex flex-col justify-between space-y-3 p-5 text-xs">
            <div className="space-y-2">
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <CloudUpload className="h-4 w-4 text-surgical-600" />
                Đồng bộ dữ liệu gốc lên Supabase
              </h3>
              <p className="leading-relaxed text-slate-500 dark:text-slate-400">
                Nạp hoặc cập nhật bộ đề cương Khối Ngoại &amp; Khối Nội, bài
                soạn mẫu và 51 link sách Google Drive lên PostgreSQL.
              </p>
              {cloudMsg && (
                <p
                  className={
                    cloudMsg.type === "ok"
                      ? "font-medium text-emerald-600 dark:text-emerald-400"
                      : "font-medium text-rose-600 dark:text-rose-400"
                  }
                >
                  {cloudMsg.text}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={cloudLoading}
              onClick={handleSyncSeedToCloud}
              className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {cloudLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CloudUpload className="h-3.5 w-3.5" />
              )}
              Nạp/Đồng bộ dữ liệu lên Cloud
            </button>
          </div>
        </div>
      )}

      {/* General Workspace Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="glass-card space-y-4 p-5 text-xs"
      >
        <h3 className="text-sm font-bold">
          Thông số kỳ thi &amp; Spaced Repetition
        </h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300">
              Tên nhóm
            </label>
            <input
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          {(isSuperAdmin || activeTrack === "ngoai") && (
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Ngày thi Khối Ngoại
              </label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          )}
          {(isSuperAdmin || activeTrack === "noi") && (
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Ngày thi Khối Nội
              </label>
              <input
                type="date"
                value={examDateNoi}
                onChange={(e) => setExamDateNoi(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          )}
          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300">
              Chu kỳ nhắc ôn lại (ngày)
            </label>
            <input
              value={intervalsStr}
              onChange={(e) => setIntervalsStr(e.target.value)}
              placeholder="3, 7, 14, 30"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-700 px-4 py-2 font-semibold text-white hover:bg-surgical-800"
        >
          {savedFlag && <Check className="h-3.5 w-3.5" />}
          {savedFlag ? "Đã lưu cài đặt" : "Lưu cài đặt"}
        </button>
      </form>

      {/* Member Profiles / Admin Management */}
      <div className="glass-card space-y-4 p-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            {canManageTrackMembers && (
              <ShieldCheck className="h-4 w-4 text-surgical-600" />
            )}
            {isSuperAdmin
              ? "Quản trị toàn bộ thành viên (Khối Ngoại & Khối Nội)"
              : isTrackAdmin
              ? `Quản trị thành viên ${TRACK_META[activeMember.track].shortLabel}`
              : "Hồ sơ cá nhân của bạn"}
          </h3>
          {canManageTrackMembers && (
            <span className="rounded-full bg-surgical-50 px-2.5 py-0.5 text-[11px] font-semibold text-surgical-700 dark:bg-surgical-900/50 dark:text-surgical-300">
              {isSuperAdmin
                ? `${state.members.length} thành viên (2 khối)`
                : `${trackMembers.length} thành viên trong khối`}
            </span>
          )}
        </div>

        {isSuperAdmin ? (
          <div className="space-y-4">
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-surgical-700 dark:text-surgical-300">
                Khối Ngoại ({ngoaiMembers.length})
              </h4>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {ngoaiMembers.map(renderMemberCard)}
              </div>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-crimson-600 dark:text-crimson-400">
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
            className="mt-4 space-y-3 rounded-xl border border-surgical-200 bg-surgical-50/40 p-4 dark:border-surgical-800 dark:bg-surgical-950/20"
          >
            <h4 className="flex items-center gap-1.5 text-xs font-bold text-surgical-800 dark:text-surgical-200">
              <UserPlus className="h-4 w-4" />
              + Tạo tài khoản cho thành viên mới
            </h4>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Họ tên *
                </label>
                <input
                  required
                  value={newMemFullName}
                  onChange={(e) => setNewMemFullName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Tên ngắn *
                </label>
                <input
                  required
                  value={newMemShortName}
                  onChange={(e) => setNewMemShortName(e.target.value)}
                  placeholder="Văn A"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Email {isSupabaseReady ? "*" : "(tuỳ chọn)"}
                </label>
                <input
                  type="email"
                  required={isSupabaseReady}
                  value={newMemEmail}
                  onChange={(e) => setNewMemEmail(e.target.value)}
                  placeholder="banmoi@example.com"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Mật khẩu {isSupabaseReady ? "(>= 6 ký tự) *" : "(tuỳ chọn)"}
                </label>
                <input
                  type="password"
                  required={isSupabaseReady}
                  minLength={isSupabaseReady ? 6 : undefined}
                  value={newMemPassword}
                  onChange={(e) => setNewMemPassword(e.target.value)}
                  placeholder="••••••"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Khối thi
                </label>
                {isSuperAdmin ? (
                  <select
                    value={newMemTrack}
                    onChange={(e) =>
                      setNewMemTrack(e.target.value as StudyTrack)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="ngoai">Khối Ngoại</option>
                    <option value="noi">Khối Nội</option>
                  </select>
                ) : (
                  <input
                    disabled
                    value={TRACK_META[activeMember.track].shortLabel}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
                  />
                )}
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Quyền hạn
                </label>
                <select
                  value={newMemRole}
                  onChange={(e) =>
                    setNewMemRole(e.target.value as MemberRole)
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="member">Thành viên</option>
                  <option value="track_admin">Trưởng khối (Admin)</option>
                  {isSuperAdmin && (
                    <option value="super_admin">Super Admin</option>
                  )}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Màu đại diện
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    value={newMemColor}
                    onChange={(e) => setNewMemColor(e.target.value)}
                    className="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-800"
                  />
                  <span className="font-mono text-[11px] text-slate-500">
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-700 px-4 py-2 font-semibold text-white hover:bg-surgical-800 disabled:opacity-60"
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

      {/* Backup & Reset */}
      <div className="glass-card space-y-3 p-5 text-xs">
        <h3 className="text-sm font-bold">Sao lưu &amp; Khôi phục dữ liệu</h3>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất file Backup (.json)
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
            <Upload className="h-3.5 w-3.5" />
            Nhập từ file Backup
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2 font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset dữ liệu mẫu
            </button>
          )}
        </div>
        {importStatus && (
          <p className="font-medium text-surgical-700 dark:text-surgical-300">
            {importStatus}
          </p>
        )}
      </div>

      {/* 3-Step Supabase + Vercel Guide */}
      <div className="glass-card space-y-2.5 p-5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <Database className="h-4 w-4 text-surgical-600" />
            Kết nối Supabase + Vercel (Khối Ngoại &amp; Khối Nội)
          </h3>
          <span className="font-mono text-[11px] text-slate-500">
            {isSupabaseReady ? "Đã cấu hình ENV" : "Đang chạy Local Demo"}
          </span>
        </div>
        <ol className="list-decimal space-y-1.5 pl-5 leading-relaxed text-slate-600 dark:text-slate-300">
          <li>
            Tạo project tại <strong>supabase.com</strong> → mở{" "}
            <strong>SQL Editor</strong> và chạy file{" "}
            <code>supabase/schema.sql</code>.
          </li>
          <li>
            Tạo tài khoản <code>super_admin</code> / <code>track_admin</code>,
            sau đó tạo thành viên theo từng khối ngay trong mục Quản trị ở trên.
          </li>
          <li>
            Thêm <code>NEXT_PUBLIC_SUPABASE_URL</code> và{" "}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> vào{" "}
            <code>.env.local</code> hoặc Vercel Environment Variables.
          </li>
        </ol>
      </div>
    </div>
  );
}

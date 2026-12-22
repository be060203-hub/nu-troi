"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  Copy,
  ExternalLink,
  FolderPlus,
  Loader2,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import {
  clearGoogleDriveToken,
  createGoogleDriveFolder,
  extractDriveFolderId,
  hasActiveGoogleDriveToken,
  loadGoogleDriveConfig,
  preloadGoogleIdentityScript,
  requestGoogleDriveToken,
  saveGoogleDriveConfig,
} from "@/lib/googleDriveUpload";
import { cn } from "@/lib/utils";

export function GoogleDriveSettingsCard() {
  const [clientId, setClientId] = useState("");
  const [folderInput, setFolderInput] = useState("");
  const [shareAnyone, setShareAnyone] = useState(true);
  const [connected, setConnected] = useState(false);
  const [saving, setSaving] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [originUrl, setOriginUrl] = useState("https://be060203-hub.github.io");
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  useEffect(() => {
    preloadGoogleIdentityScript();
    const cfg = loadGoogleDriveConfig();
    setClientId(cfg.clientId);
    setFolderInput(cfg.folderId);
    setShareAnyone(cfg.shareAnyoneWithLink);
    setConnected(hasActiveGoogleDriveToken());
    if (typeof window !== "undefined" && window.location.origin) {
      setOriginUrl(window.location.origin);
    }
  }, []);

  const inputCls =
    "mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-sky-500 dark:border-sky-300/25 dark:bg-[#101e34] dark:text-slate-100";

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const saved = saveGoogleDriveConfig({
      clientId,
      folderId: folderInput,
      shareAnyoneWithLink: shareAnyone,
    });
    setClientId(saved.clientId);
    setFolderInput(saved.folderId);
    setConnected(hasActiveGoogleDriveToken());
    setSaving(false);
    setStatusMsg({
      type: "ok",
      text: saved.clientId
        ? "Đã lưu cấu hình Google Drive trên trình duyệt này!"
        : "Đã xóa cấu hình Google Drive.",
    });
  };

  const handleConnectTest = async () => {
    const cleanId = clientId.trim();
    if (!cleanId) {
      setStatusMsg({
        type: "err",
        text: "Hãy nhập Google OAuth Client ID trước khi kết nối.",
      });
      return;
    }
    saveGoogleDriveConfig({
      clientId: cleanId,
      folderId: folderInput,
      shareAnyoneWithLink: shareAnyone,
    });
    setConnecting(true);
    setStatusMsg(null);
    try {
      await requestGoogleDriveToken(cleanId, { forcePrompt: true });
      setConnected(true);
      setStatusMsg({
        type: "ok",
        text: "Liên kết Google Drive thành công! Giờ bạn có thể tải sách & giáo trình thẳng lên Drive trong mục Tài liệu.",
      });
    } catch (err) {
      setConnected(false);
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Kết nối Google Drive thất bại.",
      });
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    clearGoogleDriveToken();
    setConnected(false);
    setStatusMsg({
      type: "ok",
      text: "Đã ngắt phiên đăng nhập Google Drive hiện tại.",
    });
  };

  const handleCreateFolder = async () => {
    const cleanId = clientId.trim();
    if (!cleanId) {
      setStatusMsg({
        type: "err",
        text: "Hãy nhập Google OAuth Client ID trước khi tạo thư mục.",
      });
      return;
    }
    saveGoogleDriveConfig({
      clientId: cleanId,
      folderId: folderInput,
      shareAnyoneWithLink: shareAnyone,
    });
    setCreatingFolder(true);
    setStatusMsg(null);
    try {
      const folder = await createGoogleDriveFolder("Nụ Trối - Sách & Giáo trình");
      setConnected(true);
      setFolderInput(folder.folderId);
      saveGoogleDriveConfig({
        clientId: cleanId,
        folderId: folder.folderId,
        shareAnyoneWithLink: shareAnyone,
      });
      setStatusMsg({
        type: "ok",
        text: `Đã tạo thư mục "${folder.name}" trên Google Drive và lưu ID tự động! Từ nay sách tải lên sẽ lưu thẳng vào thư mục này.`,
      });
    } catch (err) {
      setConnected(hasActiveGoogleDriveToken());
      setStatusMsg({
        type: "err",
        text:
          err instanceof Error
            ? err.message
            : "Không thể tạo thư mục trên Google Drive.",
      });
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleCopyOrigin = async () => {
    try {
      await navigator.clipboard.writeText(originUrl);
      setCopiedOrigin(true);
      setTimeout(() => setCopiedOrigin(false), 1800);
    } catch {
      // ignore
    }
  };

  const parsedFolderId = extractDriveFolderId(folderInput);

  return (
    <div className="glass-card space-y-4 p-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Cloud className="h-4 w-4 text-sky-500" />
            Liên kết Google Drive (Tự động tải sách &amp; tạo link)
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Khi tải sách/giáo trình trong trang Tài liệu, web sẽ upload thẳng lên Google Drive của bạn (hỗ trợ PDF nặng), tự tạo link và điền sẵn vào bài.
          </p>
        </div>

        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
            connected
              ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
              : clientId.trim()
              ? "border-sky-400/50 bg-sky-500/15 text-sky-700 dark:text-sky-300"
              : "border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
          )}
        >
          <span
            className={cn(
              "h-2 w-2 rounded-full",
              connected
                ? "bg-emerald-500"
                : clientId.trim()
                ? "bg-sky-500"
                : "bg-slate-400"
            )}
          />
          {connected
            ? "Đã đăng nhập Drive"
            : clientId.trim()
            ? "Đã lưu Client ID"
            : "Chưa liên kết"}
        </span>
      </div>

      <form onSubmit={handleSave} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-200">
              Google OAuth Client ID (Web application) *
            </label>
            <input
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="xxxxxxxxxx-xxxx.apps.googleusercontent.com"
              className={cn("font-mono", inputCls)}
            />
          </div>
          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-200">
              Link hoặc ID thư mục Google Drive lưu sách (tùy chọn)
            </label>
            <input
              value={folderInput}
              onChange={(e) => setFolderInput(e.target.value)}
              placeholder="https://drive.google.com/drive/folders/..."
              className={inputCls}
            />
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={creatingFolder || !clientId.trim()}
                onClick={handleCreateFolder}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-500/20 disabled:opacity-50 dark:text-sky-200"
              >
                {creatingFolder ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <FolderPlus className="h-3 w-3" />
                )}
                {creatingFolder
                  ? "Đang tạo thư mục..."
                  : "Tạo thư mục riêng trên Drive"}
              </button>
              {parsedFolderId && (
                <a
                  href={`https://drive.google.com/drive/folders/${parsedFolderId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                >
                  <ExternalLink className="h-3 w-3" />
                  Mở thư mục Drive ({parsedFolderId.slice(0, 10)}…)
                </a>
              )}
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
              Lưu ý: Do dùng quyền tối thiểu <code>drive.file</code>, web chỉ ghi được vào thư mục do chính web tạo (hoặc để trống để lưu vào Drive gốc). Không dán ID thư mục tạo tay nếu gặp lỗi 404.
            </p>
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            checked={shareAnyone}
            onChange={(e) => setShareAnyone(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
          />
          <span>
            Tự động bật quyền <strong>&ldquo;Ai có đường liên kết đều xem được&rdquo;</strong> sau khi tải lên (để các bạn trong nhóm mở link xem ngay).
          </span>
        </label>

        {statusMsg && (
          <p
            className={cn(
              "rounded-lg border px-3 py-2 text-xs font-medium",
              statusMsg.type === "ok"
                ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                : "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
            )}
          >
            {statusMsg.text}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-600 px-3.5 py-2 font-semibold text-white hover:bg-surgical-700 dark:bg-sky-600 dark:hover:bg-sky-500"
          >
            <Check className="h-3.5 w-3.5" />
            Lưu cấu hình
          </button>
          <button
            type="button"
            disabled={connecting}
            onClick={handleConnectTest}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 font-semibold text-sky-700 hover:bg-sky-500/20 disabled:opacity-60 dark:text-sky-200"
          >
            {connecting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" />
            )}
            {connected ? "Đổi tài khoản Google" : "Đăng nhập & Kiểm tra Drive"}
          </button>
          {connected && (
            <button
              type="button"
              onClick={handleDisconnect}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              Ngắt kết nối
            </button>
          )}
        </div>
      </form>

      {/* Collapsible 4-step setup guide */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 dark:border-sky-300/15 dark:bg-[#101e34]/60">
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <span>Hướng dẫn lấy Google OAuth Client ID (chỉ làm 1 lần, miễn phí)</span>
          {showGuide ? (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400" />
          )}
        </button>
        {showGuide && (
          <ol className="list-decimal space-y-1.5 border-t border-slate-200 px-7 py-3 text-[11px] leading-relaxed text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <li>
              Vào{" "}
              <a
                href="https://console.cloud.google.com/apis/library/drive.googleapis.com"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-sky-600 hover:underline dark:text-sky-400"
              >
                Google Cloud Console → Google Drive API
              </a>{" "}
              → tạo Project mới (hoặc chọn sẵn) rồi bấm <strong>Enable</strong>.
            </li>
            <li>
              Vào <strong>Google Auth Platform → Audience</strong> (giao diện cũ: <strong>OAuth consent screen</strong>) → chọn <strong>External</strong> → ở mục <strong>Test users</strong> bấm <strong>+ Add users</strong> → thêm Gmail của bạn rồi bấm <strong>Save</strong> (nếu bỏ sót sẽ gặp lỗi <code>403: access_denied</code>). Hoặc bấm <strong>Publish app</strong> để cho phép mọi Gmail đăng nhập.
            </li>
            <li>
              Vào <strong>Credentials → Create Credentials → OAuth client ID</strong> → chọn <strong>Web application</strong>.
            </li>
            <li>
              Ở mục <strong>Authorized JavaScript origins</strong>, thêm địa chỉ web này:
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <code className="rounded bg-slate-200 px-2 py-0.5 font-mono text-[11px] text-slate-900 dark:bg-slate-800 dark:text-sky-200">
                  {originUrl}
                </code>
                <button
                  type="button"
                  onClick={handleCopyOrigin}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                >
                  {copiedOrigin ? <Check className="h-2.5 w-2.5 text-emerald-500" /> : <Copy className="h-2.5 w-2.5" />}
                  {copiedOrigin ? "Đã copy" : "Copy"}
                </button>
              </div>
              (có thể thêm <code className="font-mono">http://localhost:3000</code> nếu dùng trên máy).
            </li>
            <li>
              Copy <strong>Client ID</strong> dán vào ô phía trên → bấm <strong>Lưu cấu hình</strong> → <strong>Đăng nhập &amp; Kiểm tra Drive</strong>.
            </li>
            <li>
              Nếu muốn gom sách vào 1 thư mục riêng, bấm <strong>Tạo thư mục riêng trên Drive</strong> ở ngay trên (thay vì dán ID thư mục tạo tay).
            </li>
          </ol>
        )}
      </div>
    </div>
  );
}

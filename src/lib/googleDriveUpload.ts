export interface GoogleDriveConfig {
  clientId: string;
  folderId: string;
  shareAnyoneWithLink: boolean;
}

export interface GoogleDriveUploadResult {
  fileId: string;
  name: string;
  webViewLink: string;
  warning?: string;
}

const STORAGE_KEY = "nu-troi-gdrive-config-v1";
const TOKEN_SESSION_KEY = "nu-troi-gdrive-token-v1";
const GIS_SCRIPT_SRC = "https://accounts.google.com/gsi/client";
const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GisTokenResponse) => void;
    error_callback?: (error: { type?: string; message?: string }) => void;
  }) => GisTokenClient;
}

function getGoogleOAuth2(): GoogleAccountsOAuth2 | null {
  if (typeof window === "undefined") return null;
  const g = (window as unknown as { google?: { accounts?: { oauth2?: GoogleAccountsOAuth2 } } })
    .google;
  return g?.accounts?.oauth2 || null;
}

let cachedAccessToken: string | null = null;
let cachedTokenExpiry = 0;
let cachedTokenClientId = "";
let gisLoadPromise: Promise<void> | null = null;

function readSessionToken(expectedClientId: string): string | null {
  if (!expectedClientId) return null;
  if (
    cachedAccessToken &&
    cachedTokenClientId === expectedClientId &&
    Date.now() < cachedTokenExpiry
  ) {
    return cachedAccessToken;
  }
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(TOKEN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      token?: string;
      expiresAt?: number;
      clientId?: string;
    };
    if (
      parsed.token &&
      parsed.clientId === expectedClientId &&
      typeof parsed.expiresAt === "number" &&
      Date.now() < parsed.expiresAt
    ) {
      cachedAccessToken = parsed.token;
      cachedTokenClientId = parsed.clientId;
      cachedTokenExpiry = parsed.expiresAt;
      return parsed.token;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeSessionToken(token: string, clientId: string, expiresAt: number): void {
  cachedAccessToken = token;
  cachedTokenClientId = clientId;
  cachedTokenExpiry = expiresAt;
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(
      TOKEN_SESSION_KEY,
      JSON.stringify({ token, clientId, expiresAt })
    );
  } catch {
    // ignore storage errors
  }
}

/**
 * Extracts a Google Drive Folder ID from either a raw ID or a full Drive folder URL.
 */
export function extractDriveFolderId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  const urlMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParamMatch?.[1]) return idParamMatch[1];
  return trimmed.replace(/[^a-zA-Z0-9_-]/g, "");
}

export function loadGoogleDriveConfig(): GoogleDriveConfig {
  const envClientId = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "").trim();
  const envFolderId = extractDriveFolderId(
    process.env.NEXT_PUBLIC_GOOGLE_DRIVE_FOLDER_ID || ""
  );

  if (typeof window === "undefined") {
    return {
      clientId: envClientId,
      folderId: envFolderId,
      shareAnyoneWithLink: true,
    };
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        clientId: envClientId,
        folderId: envFolderId,
        shareAnyoneWithLink: true,
      };
    }
    const parsed = JSON.parse(raw) as Partial<GoogleDriveConfig>;
    return {
      clientId: (parsed.clientId ?? envClientId).trim(),
      folderId: extractDriveFolderId(parsed.folderId ?? envFolderId),
      shareAnyoneWithLink:
        typeof parsed.shareAnyoneWithLink === "boolean"
          ? parsed.shareAnyoneWithLink
          : true,
    };
  } catch {
    return {
      clientId: envClientId,
      folderId: envFolderId,
      shareAnyoneWithLink: true,
    };
  }
}

export function hasStoredGoogleDriveConfig(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return Boolean(localStorage.getItem(STORAGE_KEY));
  } catch {
    return false;
  }
}

export function applySyncedGoogleDriveConfig(config: GoogleDriveConfig): void {
  const normalized: GoogleDriveConfig = {
    clientId: (config.clientId || "").trim(),
    folderId: extractDriveFolderId(config.folderId || ""),
    shareAnyoneWithLink:
      typeof config.shareAnyoneWithLink === "boolean"
        ? config.shareAnyoneWithLink
        : true,
  };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore storage errors
    }
  }
  if (cachedTokenClientId && cachedTokenClientId !== normalized.clientId) {
    clearGoogleDriveToken();
  }
}

export function saveGoogleDriveConfig(config: GoogleDriveConfig): GoogleDriveConfig {
  const normalized: GoogleDriveConfig = {
    clientId: config.clientId.trim(),
    folderId: extractDriveFolderId(config.folderId),
    shareAnyoneWithLink: config.shareAnyoneWithLink,
  };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(
        new CustomEvent("nu-troi:account-data-changed", {
          detail: { domain: "googleDriveConfig" },
        })
      );
    } catch {
      // ignore storage errors
    }
  }
  if (cachedTokenClientId && cachedTokenClientId !== normalized.clientId) {
    clearGoogleDriveToken();
  }
  return normalized;
}

export function isGoogleDriveConfigured(): boolean {
  return Boolean(loadGoogleDriveConfig().clientId);
}

export function hasActiveGoogleDriveToken(): boolean {
  const cfg = loadGoogleDriveConfig();
  return Boolean(readSessionToken(cfg.clientId));
}

export function clearGoogleDriveToken(): void {
  cachedAccessToken = null;
  cachedTokenExpiry = 0;
  cachedTokenClientId = "";
  if (typeof window !== "undefined") {
    try {
      sessionStorage.removeItem(TOKEN_SESSION_KEY);
    } catch {
      // ignore
    }
  }
}

function loadGisScript(): Promise<void> {
  if (getGoogleOAuth2()) return Promise.resolve();
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      if (getGoogleOAuth2()) {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => {
        gisLoadPromise = null;
        reject(new Error("Không thể tải thư viện Google Sign-In."));
      });
      return;
    }

    const script = document.createElement("script");
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(
        new Error(
          "Không thể tải thư viện Google Sign-In (kiểm tra mạng hoặc trình chặn quảng cáo)."
        )
      );
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

/**
 * Preloads Google Identity Services script ahead of user click so that
 * tokenClient.requestAccessToken() can be invoked synchronously inside a click
 * handler without losing the browser's user-gesture activation (preventing popup blockers).
 */
export function preloadGoogleIdentityScript(): void {
  if (typeof window === "undefined") return;
  loadGisScript().catch(() => {
    // ignore preload errors; surface on actual click
  });
}

function openTokenPopup(
  oauth2: GoogleAccountsOAuth2,
  cleanClientId: string,
  forcePrompt?: boolean
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: cleanClientId,
      scope: DRIVE_FILE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(translateOAuthError(resp.error, resp.error_description))
          );
          return;
        }
        const ttlSec = Math.max(60, (resp.expires_in || 3600) - 180);
        const expiresAt = Date.now() + ttlSec * 1000;
        writeSessionToken(resp.access_token, cleanClientId, expiresAt);
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        if (err?.type === "popup_closed") {
          reject(new Error("Đã đóng cửa sổ đăng nhập Google."));
          return;
        }
        if (
          err?.type === "popup_failed_to_open" ||
          (err?.message || "").toLowerCase().includes("popup")
        ) {
          reject(
            new Error(
              "Trình duyệt đang chặn cửa sổ đăng nhập Google (popup). Hãy bấm vào biểu tượng chặn popup ở góc phải thanh địa chỉ để chọn Cho phép (Allow), rồi bấm kết nối lại."
            )
          );
          return;
        }
        reject(new Error(err?.message || "Không mở được cửa sổ đăng nhập Google."));
      },
    });

    tokenClient.requestAccessToken({
      prompt: forcePrompt ? "select_account" : "",
    });
  });
}

export function requestGoogleDriveToken(
  clientId: string,
  options?: { forcePrompt?: boolean }
): Promise<string> {
  const cleanClientId = clientId.trim();
  if (!cleanClientId) {
    return Promise.reject(
      new Error("Chưa nhập Google OAuth Client ID trong Cài đặt.")
    );
  }

  if (!options?.forcePrompt) {
    const existing = readSessionToken(cleanClientId);
    if (existing) {
      return Promise.resolve(existing);
    }
  }

  // Call synchronously if GIS is already loaded to preserve browser user-gesture!
  const readyOAuth2 = getGoogleOAuth2();
  if (readyOAuth2) {
    return openTokenPopup(readyOAuth2, cleanClientId, options?.forcePrompt);
  }

  return loadGisScript().then(() => {
    const oauth2 = getGoogleOAuth2();
    if (!oauth2) {
      throw new Error("Không khởi tạo được Google OAuth2 client.");
    }
    return openTokenPopup(oauth2, cleanClientId, options?.forcePrompt);
  });
}

function translateOAuthError(error?: string, description?: string): string {
  const code = (error || "").toLowerCase();
  if (code === "access_denied") {
    return "Google từ chối truy cập (403: access_denied). Nếu app đang ở chế độ Testing, hãy vào Google Cloud Console → Google Auth Platform → Audience → Test users để thêm Gmail của bạn (nhớ bấm Save), hoặc bấm Publish app. Nếu đã mở màn hình xin quyền, hãy bấm Cho phép và tích chọn quyền Google Drive.";
  }
  if (code === "invalid_client") {
    return "Google OAuth Client ID không hợp lệ hoặc không thuộc loại Web application. Hãy kiểm tra lại trong Google Cloud Console → Credentials.";
  }
  return (
    description ||
    error ||
    "Chưa được cấp quyền truy cập Google Drive."
  );
}

function parseDriveError(
  status: number,
  bodyText: string,
  options?: { hadFolderId?: boolean }
): string {
  let apiMessage = "";
  let apiReason = "";
  try {
    const parsed = JSON.parse(bodyText) as {
      error?: { message?: string; errors?: Array<{ reason?: string }> };
    };
    apiMessage = parsed?.error?.message || "";
    apiReason = parsed?.error?.errors?.[0]?.reason || "";
  } catch {
    // ignore JSON parse error
  }

  if (status === 401) {
    return "Phiên đăng nhập Google Drive đã hết hạn. Hãy bấm Kết nối lại Google Drive rồi thử tải lên.";
  }

  const lowerMsg = apiMessage.toLowerCase();
  if (
    status === 403 &&
    (apiReason === "accessNotConfigured" ||
      lowerMsg.includes("has not been used in project") ||
      lowerMsg.includes("is disabled"))
  ) {
    return "Google Drive API chưa được bật trong Google Cloud Project này. Hãy vào APIs & Services → Library → tìm 'Google Drive API' và bấm Enable.";
  }
  if (
    status === 403 &&
    (apiReason === "insufficientPermissions" ||
      lowerMsg.includes("insufficient authentication scopes"))
  ) {
    return "Tài khoản chưa cấp đủ quyền Google Drive. Hãy bấm 'Đổi tài khoản Google' (hoặc kết nối lại) và tích chọn ô cấp quyền Google Drive.";
  }
  if (status === 404 && options?.hadFolderId) {
    return "Không tìm thấy hoặc không có quyền ghi vào thư mục Google Drive này (404). Do web dùng quyền bảo mật tối thiểu 'drive.file', web chỉ ghi được vào thư mục do chính web tạo ra — hãy vào Cài đặt bấm 'Tạo thư mục Drive cho Nụ Trối' hoặc để trống ô Thư mục để lưu vào Drive gốc.";
  }
  if (apiMessage) {
    return `Google Drive (${status}): ${apiMessage}`;
  }
  return `Google Drive trả lỗi HTTP ${status}.`;
}

/**
 * Creates a dedicated folder on Google Drive using the app's own drive.file scope.
 * Because the app creates it, uploads into this folder always succeed (no 404).
 */
export async function createGoogleDriveFolder(
  folderName = "Nụ Trối - Sách & Giáo trình"
): Promise<{ folderId: string; name: string; webViewLink: string }> {
  const config = loadGoogleDriveConfig();
  if (!config.clientId) {
    throw new Error(
      "Chưa nhập Google OAuth Client ID. Hãy dán Client ID trước rồi thử lại."
    );
  }

  const token = await requestGoogleDriveToken(config.clientId);
  const res = await fetch(
    "https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify({
        name: folderName.trim() || "Nụ Trối - Sách & Giáo trình",
        mimeType: "application/vnd.google-apps.folder",
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    if (res.status === 401) {
      clearGoogleDriveToken();
    }
    throw new Error(parseDriveError(res.status, errText));
  }

  const data = (await res.json()) as {
    id?: string;
    name?: string;
    webViewLink?: string;
  };
  if (!data.id) {
    throw new Error("Google Drive không trả về mã thư mục vừa tạo.");
  }

  if (config.shareAnyoneWithLink) {
    try {
      await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(data.id)}/permissions`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ role: "reader", type: "anyone" }),
        }
      );
    } catch {
      // best-effort sharing; ignore if domain restricts public sharing
    }
  }

  return {
    folderId: data.id,
    name: data.name || folderName,
    webViewLink:
      data.webViewLink || `https://drive.google.com/drive/folders/${data.id}`,
  };
}

/**
 * Uploads any file directly from the browser to the user's Google Drive using
 * Resumable Upload API (supports large PDFs/books up to hundreds of MB),
 * optionally sets link-sharing permission to "anyone with the link can view",
 * and returns the shareable Google Drive URL.
 */
export async function uploadFileToGoogleDrive(
  file: File,
  onProgress?: (pct: number, statusLabel: string) => void
): Promise<GoogleDriveUploadResult> {
  const config = loadGoogleDriveConfig();
  if (!config.clientId) {
    throw new Error(
      "Chưa liên kết Google Drive. Hãy vào Cài đặt → Liên kết Google Drive để nhập OAuth Client ID."
    );
  }

  onProgress?.(0, "Đang xác thực tài khoản Google Drive...");
  const token = await requestGoogleDriveToken(config.clientId);

  onProgress?.(5, "Đang khởi tạo tải lên Google Drive...");
  const metadata: Record<string, unknown> = {
    name: file.name,
    mimeType: file.type || "application/octet-stream",
  };
  if (config.folderId) {
    metadata.parents = [config.folderId];
  }

  const initRes = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": file.type || "application/octet-stream",
        "X-Upload-Content-Length": String(file.size),
      },
      body: JSON.stringify(metadata),
    }
  );

  if (!initRes.ok) {
    const errText = await initRes.text().catch(() => "");
    if (initRes.status === 401) {
      clearGoogleDriveToken();
    }
    throw new Error(
      parseDriveError(initRes.status, errText, {
        hadFolderId: Boolean(config.folderId),
      })
    );
  }

  const uploadUrl = initRes.headers.get("Location");
  if (!uploadUrl) {
    throw new Error("Không nhận được đường dẫn tải lên từ Google Drive.");
  }

  // Resumable PUT with live progress
  const uploaded = await new Promise<{
    id: string;
    name?: string;
    webViewLink?: string;
  }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl, true);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(95, Math.max(5, Math.round((ev.loaded / ev.total) * 90) + 5));
        const loadedMB = (ev.loaded / (1024 * 1024)).toFixed(1);
        const totalMB = (ev.total / (1024 * 1024)).toFixed(1);
        onProgress?.(pct, `Đang tải lên Drive... ${pct}% (${loadedMB}/${totalMB} MB)`);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText) as {
            id?: string;
            name?: string;
            webViewLink?: string;
          };
          if (!data.id) {
            reject(new Error("Google Drive không trả về mã file."));
            return;
          }
          resolve({
            id: data.id,
            name: data.name,
            webViewLink: data.webViewLink,
          });
        } catch {
          reject(new Error("Không đọc được phản hồi từ Google Drive."));
        }
      } else {
        reject(new Error(parseDriveError(xhr.status, xhr.responseText || "")));
      }
    };

    xhr.onerror = () => {
      reject(new Error("Lỗi kết nối mạng khi tải file lên Google Drive."));
    };

    xhr.send(file);
  });

  let warning: string | undefined;
  if (config.shareAnyoneWithLink) {
    onProgress?.(97, "Đang tạo link chia sẻ Google Drive...");
    try {
      const permRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(uploaded.id)}/permissions`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            role: "reader",
            type: "anyone",
          }),
        }
      );
      if (!permRes.ok) {
        warning =
          "Đã lưu file lên Drive nhưng chưa tự bật chia sẻ công khai — bạn hãy mở Drive để chỉnh quyền xem.";
      }
    } catch {
      warning =
        "Đã lưu file lên Drive nhưng chưa tự bật chia sẻ công khai — bạn hãy mở Drive để chỉnh quyền xem.";
    }
  }

  onProgress?.(100, "Hoàn tất!");
  return {
    fileId: uploaded.id,
    name: uploaded.name || file.name,
    webViewLink:
      uploaded.webViewLink ||
      `https://drive.google.com/file/d/${uploaded.id}/view?usp=sharing`,
    warning,
  };
}

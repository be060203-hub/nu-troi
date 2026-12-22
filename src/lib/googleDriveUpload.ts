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

export function saveGoogleDriveConfig(config: GoogleDriveConfig): GoogleDriveConfig {
  const normalized: GoogleDriveConfig = {
    clientId: config.clientId.trim(),
    folderId: extractDriveFolderId(config.folderId),
    shareAnyoneWithLink: config.shareAnyoneWithLink,
  };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore storage errors
    }
  }
  if (cachedTokenClientId && cachedTokenClientId !== normalized.clientId) {
    cachedAccessToken = null;
    cachedTokenExpiry = 0;
    cachedTokenClientId = "";
  }
  return normalized;
}

export function isGoogleDriveConfigured(): boolean {
  return Boolean(loadGoogleDriveConfig().clientId);
}

export function hasActiveGoogleDriveToken(): boolean {
  const cfg = loadGoogleDriveConfig();
  return Boolean(
    cachedAccessToken &&
      cfg.clientId &&
      cachedTokenClientId === cfg.clientId &&
      Date.now() < cachedTokenExpiry
  );
}

export function clearGoogleDriveToken(): void {
  cachedAccessToken = null;
  cachedTokenExpiry = 0;
  cachedTokenClientId = "";
}

function loadGisScript(): Promise<void> {
  if (getGoogleOAuth2()) return Promise.resolve();
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () =>
        reject(new Error("Không thể tải thư viện Google Sign-In."))
      );
      return;
    }

    const script = document.createElement("script");
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error("Không thể tải thư viện Google Sign-In (kiểm tra mạng hoặc trình chặn quảng cáo)."));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function requestGoogleDriveToken(
  clientId: string,
  options?: { forcePrompt?: boolean }
): Promise<string> {
  const cleanClientId = clientId.trim();
  if (!cleanClientId) {
    throw new Error("Chưa nhập Google OAuth Client ID trong Cài đặt.");
  }

  if (
    !options?.forcePrompt &&
    cachedAccessToken &&
    cachedTokenClientId === cleanClientId &&
    Date.now() < cachedTokenExpiry
  ) {
    return cachedAccessToken;
  }

  await loadGisScript();
  const oauth2 = getGoogleOAuth2();
  if (!oauth2) {
    throw new Error("Không khởi tạo được Google OAuth2 client.");
  }

  return new Promise<string>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: cleanClientId,
      scope: DRIVE_FILE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(
              resp.error_description ||
                resp.error ||
                "Chưa được cấp quyền truy cập Google Drive."
            )
          );
          return;
        }
        cachedAccessToken = resp.access_token;
        cachedTokenClientId = cleanClientId;
        const ttlSec = Math.max(60, (resp.expires_in || 3600) - 180);
        cachedTokenExpiry = Date.now() + ttlSec * 1000;
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        if (err?.type === "popup_closed") {
          reject(new Error("Đã đóng cửa sổ đăng nhập Google."));
          return;
        }
        reject(new Error(err?.message || "Không mở được cửa sổ đăng nhập Google."));
      },
    });

    tokenClient.requestAccessToken({
      prompt: options?.forcePrompt ? "select_account" : "",
    });
  });
}

function parseDriveError(status: number, bodyText: string): string {
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      return `Google Drive (${status}): ${parsed.error.message}`;
    }
  } catch {
    // ignore JSON parse error
  }
  return `Google Drive trả lỗi HTTP ${status}.`;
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
    throw new Error(parseDriveError(initRes.status, errText));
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

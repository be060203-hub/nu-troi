import { NextRequest, NextResponse } from "next/server";

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|svg)(?:[?#]|$)/i;

function isPrivateOrBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "::1" ||
    host.startsWith("fe80:") ||
    host.startsWith("fc") ||
    host.startsWith("fd")
  ) {
    return true;
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }

  return false;
}

function validatePublicHttpUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (isPrivateOrBlockedHost(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function unwrapNotionProxyUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const isNotionHost =
      host === "www.notion.so" ||
      host === "notion.so" ||
      host === "app.notion.com" ||
      host.endsWith(".notion.site");
    if (!isNotionHost || !parsed.pathname.includes("/image/")) {
      return null;
    }
    const idx = parsed.pathname.indexOf("/image/");
    const encodedPart = parsed.pathname.slice(idx + "/image/".length);
    const decoded = decodeURIComponent(encodedPart.split("?")[0] || "");
    if (decoded.startsWith("http://") || decoded.startsWith("https://")) {
      return decoded;
    }
    return null;
  } catch {
    return null;
  }
}

function extFromMime(mime: string, fallbackUrl: string): string {
  const m = mime.toLowerCase();
  if (m.includes("png")) return "png";
  if (m.includes("jpeg") || m.includes("jpg")) return "jpg";
  if (m.includes("webp")) return "webp";
  if (m.includes("gif")) return "gif";
  if (m.includes("svg")) return "svg";
  const match = fallbackUrl.match(IMAGE_EXT_RE);
  return match ? match[1].toLowerCase() : "png";
}

async function fetchImageBytes(targetUrl: string) {
  const res = await fetch(targetUrl, {
    redirect: "follow",
    signal: AbortSignal.timeout(12000),
    headers: {
      "User-Agent": "Mozilla/5.0",
      Accept: "image/*,*/*;q=0.8",
    },
  });
  return res;
}

export async function POST(req: NextRequest) {
  let body: { url?: unknown };
  try {
    body = (await req.json()) as { url?: unknown };
  } catch {
    return NextResponse.json(
      { ok: false, reason: "invalid_json" },
      { status: 400 }
    );
  }

  const rawUrl = typeof body.url === "string" ? body.url.trim() : "";
  const parsed = validatePublicHttpUrl(rawUrl);
  if (!parsed) {
    return NextResponse.json(
      { ok: false, reason: "invalid_or_blocked_url" },
      { status: 400 }
    );
  }

  try {
    let usedUrl = parsed.toString();
    let res = await fetchImageBytes(usedUrl);

    if (!res.ok) {
      const unwrapped = unwrapNotionProxyUrl(usedUrl);
      if (unwrapped) {
        const safeInner = validatePublicHttpUrl(unwrapped);
        if (safeInner) {
          usedUrl = safeInner.toString();
          res = await fetchImageBytes(usedUrl);
        }
      }
    }

    if (!res.ok) {
      return NextResponse.json({
        ok: false,
        reason: "private_or_blocked",
      });
    }

    const rawMime = (res.headers.get("content-type") || "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    const isImageMime =
      rawMime.startsWith("image/") ||
      (rawMime === "application/octet-stream" && IMAGE_EXT_RE.test(usedUrl));

    if (!isImageMime) {
      return NextResponse.json({
        ok: false,
        reason: "private_or_blocked",
      });
    }

    const contentLen = Number(res.headers.get("content-length") || "0");
    if (contentLen > MAX_BYTES) {
      return NextResponse.json({
        ok: false,
        reason: "too_large",
      });
    }

    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > MAX_BYTES) {
      return NextResponse.json({
        ok: false,
        reason: buf.byteLength > MAX_BYTES ? "too_large" : "private_or_blocked",
      });
    }

    const ext = extFromMime(rawMime, usedUrl);
    const mimeType = rawMime.startsWith("image/")
      ? rawMime
      : `image/${ext === "jpg" ? "jpeg" : ext}`;
    const b64 = Buffer.from(buf).toString("base64");

    return NextResponse.json({
      ok: true,
      dataUrl: `data:${mimeType};base64,${b64}`,
      mimeType,
      ext,
    });
  } catch {
    return NextResponse.json({
      ok: false,
      reason: "private_or_blocked",
    });
  }
}

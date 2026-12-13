export interface MedicalSymbolItem {
  symbol: string;
  shortcut?: string;
  label: string;
}

export const MEDICAL_SYMBOLS: MedicalSymbolItem[] = [
  { symbol: "≥", shortcut: ">=", label: "Lớn hơn hoặc bằng" },
  { symbol: "≤", shortcut: "<=", label: "Nhỏ hơn hoặc bằng" },
  { symbol: "≠", shortcut: "!=", label: "Khác" },
  { symbol: "≈", shortcut: "~=", label: "Xấp xỉ" },
  { symbol: "±", shortcut: "+-", label: "Cộng trừ" },
  { symbol: "→", shortcut: "->", label: "Mũi tên phải" },
  { symbol: "←", shortcut: "<-", label: "Mũi tên trái" },
  { symbol: "↔", shortcut: "<->", label: "Mũi tên 2 chiều" },
  { symbol: "⇒", shortcut: "=>", label: "Suy ra" },
  { symbol: "⇔", shortcut: "<=>", label: "Tương đương" },
  { symbol: "↑", shortcut: "\\up", label: "Tăng" },
  { symbol: "↓", shortcut: "\\down", label: "Giảm" },
  { symbol: "°C", shortcut: "oC", label: "Độ C" },
  { symbol: "α", shortcut: "\\alpha", label: "Alpha" },
  { symbol: "β", shortcut: "\\beta", label: "Beta" },
  { symbol: "γ", shortcut: "\\gamma", label: "Gamma" },
  { symbol: "Δ", shortcut: "\\delta", label: "Delta" },
  { symbol: "μ", shortcut: "\\mu", label: "Micro (μ)" },
  { symbol: "×", label: "Dấu nhân" },
  { symbol: "÷", label: "Dấu chia" },
  { symbol: "∞", label: "Vô cực" },
  { symbol: "…", shortcut: "...", label: "Ba chấm" },
  { symbol: "♀", label: "Nữ" },
  { symbol: "♂", label: "Nam" },
];

const AUTO_REPLACE_RULES: Array<[RegExp, string]> = [
  [/<->/g, "↔"],
  [/<=>/g, "⇔"],
  [/>=/g, "≥"],
  [/<=/g, "≤"],
  [/!=/g, "≠"],
  [/~=/g, "≈"],
  [/\+-/g, "±"],
  [/->/g, "→"],
  [/<-/g, "←"],
  [/=>/g, "⇒"],
  [/\\up\b/g, "↑"],
  [/\\down\b/g, "↓"],
  [/\\alpha\b/g, "α"],
  [/\\beta\b/g, "β"],
  [/\\gamma\b/g, "γ"],
  [/\\delta\b/g, "Δ"],
  [/\\mu\b/g, "μ"],
  [/(^|[\s0-9])oC\b/g, "$1°C"],
  [/\.\.\./g, "…"],
];

export function applyMedicalAutoReplace(text: string): string {
  if (!text) return text;
  let result = text;
  for (const [pattern, replacement] of AUTO_REPLACE_RULES) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

export interface DiagramFontOption {
  id: string;
  label: string;
  stack: string;
}

export const DIAGRAM_FONTS: DiagramFontOption[] = [
  {
    id: "be-vietnam-pro",
    label: "Be Vietnam Pro (Chuẩn VN)",
    stack: "'Be Vietnam Pro', 'Noto Sans', system-ui, sans-serif",
  },
  {
    id: "noto-sans",
    label: "Noto Sans (Y khoa & Ký tự)",
    stack: "'Noto Sans', 'Be Vietnam Pro', system-ui, sans-serif",
  },
  {
    id: "roboto",
    label: "Roboto (Hiện đại)",
    stack: "'Roboto', 'Noto Sans', sans-serif",
  },
  {
    id: "nunito",
    label: "Nunito (Bo tròn)",
    stack: "'Nunito', 'Be Vietnam Pro', sans-serif",
  },
  {
    id: "merriweather",
    label: "Merriweather (Có chân)",
    stack: "'Merriweather', 'Times New Roman', serif",
  },
  {
    id: "jetbrains-mono",
    label: "JetBrains Mono (Đơn cách)",
    stack: "'JetBrains Mono', ui-monospace, monospace",
  },
  {
    id: "times",
    label: "Times New Roman",
    stack: "'Times New Roman', 'Merriweather', serif",
  },
  {
    id: "arial",
    label: "Arial / Hệ thống",
    stack: "Arial, 'Noto Sans', system-ui, sans-serif",
  },
];

export const VIETNAMESE_GOOGLE_FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,600;1,700&family=JetBrains+Mono:wght@400;500;600;700&family=Merriweather:ital,wght@0,400;0,700;1,400&family=Noto+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400;1,600&family=Nunito:wght@400;600;700;800&family=Roboto:ital,wght@0,400;0,500;0,700;1,400;1,700&display=swap";

// Common fonts in AI/exported HTML diagrams that break Vietnamese diacritics or are missing in sandboxed iframes
const BROKEN_VN_FONT_REGEX =
  /(["']?)(Inter|Poppins|Montserrat|DM Sans|Plus Jakarta Sans|Space Grotesk|Work Sans|Manrope|Outfit|Raleway|Lato|Open Sans|Source Sans Pro|Source Sans 3|Barlow|Segoe UI|Helvetica Neue|Helvetica|Calibri|Cambria|Trebuchet MS|Verdana|Tahoma|Geneva)\1/gi;

export function normalizeFontNameToId(computedFontFamily: string): string {
  const lower = (computedFontFamily || "").toLowerCase();
  if (lower.includes("noto sans")) return "noto-sans";
  if (lower.includes("roboto")) return "roboto";
  if (lower.includes("nunito")) return "nunito";
  if (lower.includes("merriweather")) return "merriweather";
  if (lower.includes("jetbrains") || lower.includes("mono")) return "jetbrains-mono";
  if (lower.includes("times new roman")) return "times";
  if (lower.includes("arial")) return "arial";
  return "be-vietnam-pro";
}

/**
 * Ensures any HTML diagram has UTF-8 charset, Vietnamese-safe Google Fonts,
 * and replaces broken/missing font names with Vietnamese-safe 'Be Vietnam Pro' / 'Noto Sans'.
 */
export function ensureVietnameseFontsInHtml(html: string): string {
  if (!html || !html.trim()) return html;

  // Replace broken Vietnamese font names inside style blocks and inline font-family attributes
  let fixed = html.replace(
    /(font-family\s*:\s*)([^;}"']+)/gi,
    (_match, prefix: string, value: string) => {
      const cleaned = value.replace(
        BROKEN_VN_FONT_REGEX,
        "'Be Vietnam Pro', 'Noto Sans'"
      );
      return `${prefix}${cleaned}`;
    }
  );

  // Also fix SVG font-family="..." attributes
  fixed = fixed.replace(
    /(font-family\s*=\s*["'])([^"']+)(["'])/gi,
    (_match, open: string, value: string, close: string) => {
      const cleaned = value.replace(
        BROKEN_VN_FONT_REGEX,
        "Be Vietnam Pro, Noto Sans"
      );
      return `${open}${cleaned}${close}`;
    }
  );

  const fontLinkTag = `<link data-nt-vn-fonts="true" rel="stylesheet" href="${VIETNAMESE_GOOGLE_FONTS_HREF}" />`;
  const fallbackStyleTag = `<style data-nt-vn-font-fallback="true">html, body { font-family: 'Be Vietnam Pro', 'Noto Sans', system-ui, sans-serif; }</style>`;

  const hasFontLink = /data-nt-vn-fonts="true"/i.test(fixed);
  const hasFallbackStyle = /data-nt-vn-font-fallback="true"/i.test(fixed);

  const injectParts: string[] = [];
  if (!/<meta[^>]+charset/i.test(fixed)) {
    injectParts.push(`<meta charset="UTF-8" />`);
  }
  if (!hasFontLink) {
    injectParts.push(fontLinkTag);
  }
  if (!hasFallbackStyle) {
    injectParts.push(fallbackStyleTag);
  }

  if (injectParts.length > 0) {
    const snippet = injectParts.join("\n");
    if (/<head[^>]*>/i.test(fixed)) {
      fixed = fixed.replace(/<head[^>]*>/i, (m) => `${m}\n${snippet}`);
    } else if (/<html[^>]*>/i.test(fixed)) {
      fixed = fixed.replace(/<html[^>]*>/i, (m) => `${m}\n<head>\n${snippet}\n</head>`);
    } else {
      fixed = `<!DOCTYPE html>\n<html lang="vi">\n<head>\n${snippet}\n</head>\n<body>\n${fixed}\n</body>\n</html>`;
    }
  }

  return fixed;
}

export function applyGlobalFontToDocument(doc: Document, fontStack: string): void {
  const head = doc.head || doc.documentElement;
  if (!head) return;

  // Ensure Google Fonts link is present
  if (!doc.querySelector('link[data-nt-vn-fonts="true"]')) {
    const link = doc.createElement("link");
    link.setAttribute("data-nt-vn-fonts", "true");
    link.rel = "stylesheet";
    link.href = VIETNAMESE_GOOGLE_FONTS_HREF;
    head.appendChild(link);
  }

  let style = doc.querySelector(
    'style[data-nt-diagram-font="true"]'
  ) as HTMLStyleElement | null;
  if (!style) {
    style = doc.createElement("style");
    style.setAttribute("data-nt-diagram-font", "true");
    head.appendChild(style);
  }
  style.textContent = `
    html, body, body *:not([data-nt-overlay="true"]):not([data-nt-overlay="true"] *), svg text, svg tspan {
      font-family: ${fontStack};
    }
  `;

  // Clear inline fontFamily on elements so the global font applies cleanly everywhere
  doc.querySelectorAll("[style]").forEach((el) => {
    if (el.closest('[data-nt-overlay="true"]')) return;
    const htmlEl = el as HTMLElement;
    if (htmlEl.style && htmlEl.style.fontFamily) {
      htmlEl.style.fontFamily = "";
    }
  });
  doc.querySelectorAll("[font-family]").forEach((el) => {
    if (el.closest('[data-nt-overlay="true"]')) return;
    el.setAttribute("font-family", fontStack.replace(/'/g, ""));
  });
}

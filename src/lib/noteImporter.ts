import type { SupabaseClient } from "@supabase/supabase-js";
import { uploadNoteImage } from "@/lib/supabaseSync";

export interface HighlightPreset {
  label: string;
  value: string;
  rgb: [number, number, number];
}

export const HIGHLIGHT_PALETTE: HighlightPreset[] = [
  { label: "Vàng", value: "#FEF08A", rgb: [254, 240, 138] },
  { label: "Xanh lá", value: "#BBF7D0", rgb: [187, 247, 208] },
  { label: "Xanh dương", value: "#BFDBFE", rgb: [191, 219, 254] },
  { label: "Hồng", value: "#FBCFE8", rgb: [251, 207, 232] },
  { label: "Đỏ nhạt", value: "#FECACA", rgb: [254, 202, 202] },
  { label: "Cam nhạt", value: "#FED7AA", rgb: [254, 215, 170] },
  { label: "Tím", value: "#E9D5FF", rgb: [233, 213, 255] },
  { label: "Xanh ngọc", value: "#99F6E4", rgb: [153, 246, 228] },
  { label: "Xám", value: "#E2E8F0", rgb: [226, 232, 240] },
];

const NOTION_BG_TOKEN_MAP: Record<string, string> = {
  yellow_bg: "#FEF08A",
  green_bg: "#BBF7D0",
  blue_bg: "#BFDBFE",
  pink_bg: "#FBCFE8",
  red_bg: "#FECACA",
  orange_bg: "#FED7AA",
  brown_bg: "#FED7AA",
  purple_bg: "#E9D5FF",
  teal_bg: "#99F6E4",
  gray_bg: "#E2E8F0",
};

const NOTION_TEXT_COLOR_MAP: Record<string, string> = {
  red: "#DC2626",
  blue: "#2563EB",
  green: "#16A34A",
  teal: "#0D9488",
  purple: "#7C3AED",
  orange: "#D97706",
  brown: "#B45309",
  pink: "#DB2777",
  gray: "#64748B",
  yellow: "#CA8A04",
};

function parseRgbString(raw: string): [number, number, number] | null {
  const s = raw.trim().toLowerCase();
  const rgbMatch = s.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/
  );
  if (rgbMatch) {
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }
  const hexMatch = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3) {
      hex = hex
        .split("")
        .map((c) => c + c)
        .join("");
    }
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
    ];
  }
  return null;
}

export function normalizeHighlightColor(rawBg: string): string | null {
  const v = rawBg.trim().toLowerCase();
  if (!v || v === "transparent" || v === "inherit" || v === "initial") {
    return null;
  }
  if (NOTION_BG_TOKEN_MAP[v]) return NOTION_BG_TOKEN_MAP[v];
  if (
    v === "#fff" ||
    v === "#ffffff" ||
    v === "white" ||
    v === "rgb(255, 255, 255)" ||
    v === "rgba(255, 255, 255, 1)" ||
    v === "rgba(0, 0, 0, 0)"
  ) {
    return null;
  }

  // Exact match to our palette
  for (const preset of HIGHLIGHT_PALETTE) {
    if (preset.value.toLowerCase() === v) return preset.value;
  }

  const rgb = parseRgbString(v);
  if (!rgb) return null;

  // Reject near-white or near-black page backgrounds
  const [r, g, b] = rgb;
  if (r > 249 && g > 249 && b > 249) return null;
  if (r < 20 && g < 20 && b < 20) return null;

  // Find closest preset in HIGHLIGHT_PALETTE (handles Notion light & dark mode bg tints)
  let best = HIGHLIGHT_PALETTE[0];
  let bestDist = Infinity;
  for (const preset of HIGHLIGHT_PALETTE) {
    const dr = r - preset.rgb[0];
    const dg = g - preset.rgb[1];
    const db = b - preset.rgb[2];
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      best = preset;
    }
  }
  return best.value;
}

function isMeaningfulTextColor(val: string): boolean {
  const v = val.trim().toLowerCase();
  if (!v || v === "transparent" || v === "inherit" || v === "initial") {
    return false;
  }
  if (
    v === "#fff" ||
    v === "#ffffff" ||
    v === "white" ||
    v === "#000" ||
    v === "#000000" ||
    v === "black" ||
    v === "#37352f" ||
    v === "rgb(0, 0, 0)" ||
    v === "rgb(55, 53, 47)" ||
    v === "rgb(25, 23, 17)" ||
    v === "rgb(255, 255, 255)"
  ) {
    return false;
  }
  if (
    /^rgba\(\s*(0|55|25|255)\s*,\s*(0|53|23|255)\s*,\s*(0|47|17|255)\s*,/.test(v)
  ) {
    return false;
  }
  return true;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function unescapeNotionMarkdown(text: string): string {
  return text.replace(/\\([<>~_*[\]()\\])/g, "$1");
}

function inferCalloutKind(
  colorAttr: string | null,
  textContent: string
): "info" | "warning" | "danger" | "tip" {
  const c = (colorAttr || "").toLowerCase();
  if (c.includes("red") || c.includes("danger")) return "danger";
  if (c.includes("yellow") || c.includes("orange") || c.includes("warn")) {
    return "warning";
  }
  if (c.includes("green") || c.includes("teal") || c.includes("tip")) {
    return "tip";
  }
  const t = textContent.trim();
  if (t.includes("🚨") || t.includes("⛔") || t.includes("❌")) return "danger";
  if (t.includes("📌") || t.includes("⚠️") || t.includes("⚡")) return "warning";
  if (t.includes("💡") || t.includes("✅") || t.includes("🎯")) return "tip";
  return "info";
}

function replaceMathDelimitersInString(text: string): string | null {
  // Quick bailout if no $, \[ or \(
  if (
    !text.includes("$") &&
    !text.includes("\\(") &&
    !text.includes("\\[")
  ) {
    return null;
  }

  let changed = false;
  let out = "";
  let i = 0;

  while (i < text.length) {
    // Escaped \$ -> keep literal
    if (text[i] === "\\" && text[i + 1] === "$") {
      out += "$";
      i += 2;
      changed = true;
      continue;
    }

    // Display \[ ... \]
    if (text[i] === "\\" && text[i + 1] === "[") {
      const end = text.indexOf("\\]", i + 2);
      if (end !== -1) {
        const tex = text.slice(i + 2, end).trim();
        if (tex) {
          out += `<span data-math-inline="true" data-latex="${escapeHtml(tex)}">${escapeHtml(tex)}</span>`;
          i = end + 2;
          changed = true;
          continue;
        }
      }
    }

    // Inline \( ... \)
    if (text[i] === "\\" && text[i + 1] === "(") {
      const end = text.indexOf("\\)", i + 2);
      if (end !== -1) {
        const tex = text.slice(i + 2, end).trim();
        if (tex) {
          out += `<span data-math-inline="true" data-latex="${escapeHtml(tex)}">${escapeHtml(tex)}</span>`;
          i = end + 2;
          changed = true;
          continue;
        }
      }
    }

    // Display $$ ... $$
    if (text[i] === "$" && text[i + 1] === "$") {
      const end = text.indexOf("$$", i + 2);
      if (end !== -1) {
        const tex = text.slice(i + 2, end).trim();
        if (tex) {
          out += `<span data-math-inline="true" data-latex="${escapeHtml(tex)}" data-display-candidate="true">${escapeHtml(tex)}</span>`;
          i = end + 2;
          changed = true;
          continue;
        }
      }
    }

    // Inline $ ... $
    if (text[i] === "$") {
      const prevChar = i > 0 ? text[i - 1] : "";
      const nextChar = text[i + 1] || "";
      if (prevChar !== "\\" && nextChar && !/\s/.test(nextChar) && nextChar !== "$") {
        let j = i + 1;
        let foundEnd = -1;
        while (j < text.length) {
          if (text[j] === "\n") break;
          if (text[j] === "\\" && j + 1 < text.length) {
            j += 2;
            continue;
          }
          if (text[j] === "$") {
            const beforeEnd = text[j - 1];
            const afterEnd = text[j + 1] || "";
            if (!/\s/.test(beforeEnd) && !/\d/.test(afterEnd)) {
              foundEnd = j;
            }
            break;
          }
          j += 1;
        }
        if (foundEnd !== -1) {
          const tex = text.slice(i + 1, foundEnd).trim();
          if (tex) {
            out += `<span data-math-inline="true" data-latex="${escapeHtml(tex)}">${escapeHtml(tex)}</span>`;
            i = foundEnd + 1;
            changed = true;
            continue;
          }
        }
      }
    }

    out += escapeHtml(text[i]);
    i += 1;
  }

  return changed ? out : null;
}

function inlineMarkdownToHtml(text: string): string {
  // Protect inline math & code before markdown formatting
  const placeholders: string[] = [];
  const stash = (html: string) => {
    const idx = placeholders.length;
    placeholders.push(html);
    return `\u0000MATHCODE${idx}\u0000`;
  };

  let raw = text;
  // Inline code `code`
  raw = raw.replace(/`([^`]+)`/g, (_, code) =>
    stash(`<code>${escapeHtml(code)}</code>`)
  );
  // Display $$...$$ inline
  raw = raw.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => {
    const t = String(tex).trim();
    return t
      ? stash(
          `<span data-math-inline="true" data-latex="${escapeHtml(t)}" data-display-candidate="true">${escapeHtml(t)}</span>`
        )
      : "";
  });
  // Inline \(...\)
  raw = raw.replace(/\\\((.+?)\\\)/g, (_, tex) => {
    const t = String(tex).trim();
    return t
      ? stash(
          `<span data-math-inline="true" data-latex="${escapeHtml(t)}">${escapeHtml(t)}</span>`
        )
      : "";
  });
  // Inline $...$
  raw = raw.replace(
    /(?<!\\)\$([^\s$](?:[^$\n]*[^\s$\\])?)\$(?!\d)/g,
    (_, tex) => {
      const t = String(tex).trim();
      return t
        ? stash(
            `<span data-math-inline="true" data-latex="${escapeHtml(t)}">${escapeHtml(t)}</span>`
          )
        : "";
    }
  );

  // Preserve HTML line breaks (<br>, <br/>, <br />, and escaped &lt;br&gt;)
  raw = raw.replace(/(?:<br\s*\/?>|&lt;br\s*\/?&gt;)/gi, () => stash("<br />"));

  // Preserve Notion inline <span color="...">...</span>, <b>, <i>, <u>, <br>
  raw = raw.replace(
    /<span\s+color=["']([^"']+)["']\s*>([\s\S]*?)<\/span>/gi,
    (_, color, inner) => {
      const bg = normalizeHighlightColor(color);
      const txtColor = NOTION_TEXT_COLOR_MAP[color.toLowerCase()];
      if (bg) {
        return stash(
          `<mark data-color="${bg}" style="background-color: ${bg}">${inlineMarkdownToHtml(inner)}</mark>`
        );
      }
      if (txtColor) {
        return stash(
          `<span style="color: ${txtColor}">${inlineMarkdownToHtml(inner)}</span>`
        );
      }
      return inlineMarkdownToHtml(inner);
    }
  );

  let out = escapeHtml(unescapeNotionMarkdown(raw));
  // Images ![alt](url)
  out = out.replace(
    /!\[([^\]]*)\]\(([^)\s]+)\)/g,
    (_, alt, url) => `<img src="${url}" alt="${alt}" referrerpolicy="no-referrer" />`
  );
  // Links [label](url)
  out = out.replace(
    /\[([^\]]+)\]\(([^)\s]+)\)/g,
    (_, label, url) =>
      `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`
  );
  // Highlight ==text==
  out = out.replace(
    /==([^=]+)==/g,
    '<mark data-color="#FEF08A" style="background-color: #FEF08A">$1</mark>'
  );
  // Bold+Italic ***text***
  out = out.replace(
    /\*\*\*([^*\n]+?)\*\*\*/g,
    "<strong><em>$1</em></strong>"
  );
  // Bold **text** or __text__ (allow single * inside **...** so *italic* inside **bold** works)
  out = out.replace(
    /\*\*((?:[^*\n]|\*(?!\*))+?)\*\*/g,
    "<strong>$1</strong>"
  );
  out = out.replace(/__([^_\n]+?)__/g, "<strong>$1</strong>");
  // Italic *text* or _text_
  out = out.replace(/(?<!\*)\*([^*\n]+?)\*(?!\*)/g, "<em>$1</em>");

  // Restore stashed placeholders
  out = out.replace(/\u0000MATHCODE(\d+)\u0000/g, (_, idx) => {
    return placeholders[Number(idx)] || "";
  });

  return out;
}

interface MdListItem {
  indent: number;
  type: "ul" | "ol";
  start?: number;
  text: string;
  children: MdListItem[];
}

function renderMdListNodes(nodes: MdListItem[]): string {
  if (nodes.length === 0) return "";
  const chunks: string[] = [];
  let idx = 0;
  while (idx < nodes.length) {
    const tag = nodes[idx].type;
    const startNum = tag === "ol" ? nodes[idx].start : undefined;
    const group: MdListItem[] = [];
    while (idx < nodes.length && nodes[idx].type === tag) {
      group.push(nodes[idx]);
      idx += 1;
    }
    const inner = group
      .map(
        (n) =>
          `<li><p>${inlineMarkdownToHtml(n.text)}</p>${
            n.children.length > 0 ? renderMdListNodes(n.children) : ""
          }</li>`
      )
      .join("");
    const startAttr =
      tag === "ol" && startNum && startNum > 1 ? ` start="${startNum}"` : "";
    chunks.push(`<${tag}${startAttr}>${inner}</${tag}>`);
  }
  return chunks.join("");
}

const UNICODE_UL_RE = /^(\s*)(?:[-*+•◦▪▫–—➢►❖✓✔⁃∙●○])\s+(.*)$/;
const ORDERED_LIST_RE = /^(\s*)(\d+)[.)]\s+(.*)$/;

function parseNestedMarkdownList(
  lines: string[],
  startIndex: number
): { html: string; nextIndex: number } {
  const root: MdListItem[] = [];
  const stack: Array<{ indent: number; item: MdListItem | null }> = [
    { indent: -1, item: null },
  ];
  let idx = startIndex;

  while (idx < lines.length) {
    const raw = lines[idx];
    const trimmedLine = raw.trim();
    if (!trimmedLine) break;
    if (/^[-*+]\s+\[([ xX])\]\s+/.test(trimmedLine)) break;

    const ulMatch = raw.match(UNICODE_UL_RE);
    const olMatch = !ulMatch ? raw.match(ORDERED_LIST_RE) : null;
    if (!ulMatch && !olMatch) break;

    const leading = (ulMatch ? ulMatch[1] : olMatch![1]).replace(/\t/g, "  ");
    const indent = leading.length;
    const type: "ul" | "ol" = ulMatch ? "ul" : "ol";
    const start = olMatch ? Number(olMatch[2]) : undefined;
    const text = (ulMatch ? ulMatch[2] : olMatch![3]).trim();

    while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
      stack.pop();
    }

    const node: MdListItem = { indent, type, start, text, children: [] };
    const parent = stack[stack.length - 1].item;
    if (parent) {
      parent.children.push(node);
    } else {
      root.push(node);
    }
    stack.push({ indent, item: node });
    idx += 1;
  }

  return { html: renderMdListNodes(root), nextIndex: idx };
}

export function markdownToHtml(md: string): string {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const htmlParts: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      htmlParts.push("<hr />");
      i += 1;
      continue;
    }

    // Multi-line block math $$ ... $$ or \[ ... \]
    if (trimmed.startsWith("$$")) {
      if (trimmed.endsWith("$$") && trimmed.length > 4) {
        const tex = trimmed.slice(2, -2).trim();
        htmlParts.push(
          `<div data-math-block="true" data-latex="${escapeHtml(tex)}">${escapeHtml(tex)}</div>`
        );
        i += 1;
        continue;
      }
      const mathLines: string[] = [];
      const firstAfter = trimmed.slice(2).trim();
      if (firstAfter) mathLines.push(firstAfter);
      i += 1;
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (cur.endsWith("$$")) {
          const before = cur.slice(0, -2).trim();
          if (before) mathLines.push(before);
          i += 1;
          break;
        }
        mathLines.push(lines[i]);
        i += 1;
      }
      const tex = mathLines.join("\n").trim();
      htmlParts.push(
        `<div data-math-block="true" data-latex="${escapeHtml(tex)}">${escapeHtml(tex)}</div>`
      );
      continue;
    }

    if (trimmed.startsWith("\\[")) {
      if (trimmed.endsWith("\\]") && trimmed.length > 4) {
        const tex = trimmed.slice(2, -2).trim();
        htmlParts.push(
          `<div data-math-block="true" data-latex="${escapeHtml(tex)}">${escapeHtml(tex)}</div>`
        );
        i += 1;
        continue;
      }
      const mathLines: string[] = [];
      const firstAfter = trimmed.slice(2).trim();
      if (firstAfter) mathLines.push(firstAfter);
      i += 1;
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (cur.endsWith("\\]")) {
          const before = cur.slice(0, -2).trim();
          if (before) mathLines.push(before);
          i += 1;
          break;
        }
        mathLines.push(lines[i]);
        i += 1;
      }
      const tex = mathLines.join("\n").trim();
      htmlParts.push(
        `<div data-math-block="true" data-latex="${escapeHtml(tex)}">${escapeHtml(tex)}</div>`
      );
      continue;
    }

    // Notion <callout ...>...</callout> or <aside>...</aside>
    if (/^<(callout|aside)\b[^>]*>/i.test(trimmed)) {
      const tagMatch = trimmed.match(/^<(callout|aside)\b([^>]*)>/i);
      const tagName = (tagMatch?.[1] || "aside").toLowerCase();
      const attrs = tagMatch?.[2] || "";
      const colorMatch = attrs.match(/color=["']([^"']+)["']/i);
      const blockLines: string[] = [];
      const afterOpen = trimmed.replace(/^<(callout|aside)\b[^>]*>/i, "").trim();
      if (afterOpen) blockLines.push(afterOpen);
      i += 1;
      const closeRe = new RegExp(`</${tagName}>`, "i");
      while (i < lines.length && !closeRe.test(lines[i])) {
        blockLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && closeRe.test(lines[i])) {
        const beforeClose = lines[i].replace(closeRe, "").trim();
        if (beforeClose) blockLines.push(beforeClose);
        i += 1;
      }
      const innerHtml = markdownToHtml(blockLines.join("\n"));
      const kind = inferCalloutKind(colorMatch?.[1] || null, blockLines.join(" "));
      htmlParts.push(`<div data-callout="${kind}">${innerHtml || "<p></p>"}</div>`);
      continue;
    }

    // Notion <details><summary>...</summary>...</details>
    if (/^<details\b[^>]*>/i.test(trimmed)) {
      const blockLines: string[] = [trimmed];
      i += 1;
      while (i < lines.length && !/<\/details>/i.test(lines[i])) {
        blockLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) {
        blockLines.push(lines[i]);
        i += 1;
      }
      const rawDetails = blockLines.join("\n");
      const sumMatch = rawDetails.match(/<summary>([\s\S]*?)<\/summary>/i);
      const title = (sumMatch?.[1] || "Mục thu gọn").trim();
      const bodyRaw = rawDetails
        .replace(/^<details\b[^>]*>/i, "")
        .replace(/<\/details>$/i, "")
        .replace(/<summary>[\s\S]*?<\/summary>/i, "")
        .trim();
      const bodyHtml = markdownToHtml(bodyRaw);
      htmlParts.push(
        `<details data-toggle="true" open="true"><summary>${inlineMarkdownToHtml(title)}</summary><div data-toggle-content="true">${bodyHtml || "<p></p>"}</div></details>`
      );
      continue;
    }

    // Notion <image source="...">caption</image>
    if (/^<image\b[^>]*source=["']([^"']+)["'][^>]*>/i.test(trimmed)) {
      const m = trimmed.match(/^<image\b[^>]*source=["']([^"']+)["'][^>]*>/i);
      const src = m?.[1] || "";
      const imgLines: string[] = [];
      const afterOpen = trimmed.replace(/^<image\b[^>]*>/i, "").trim();
      if (afterOpen) imgLines.push(afterOpen);
      if (!/<\/image>/i.test(trimmed)) {
        i += 1;
        while (i < lines.length && !/<\/image>/i.test(lines[i])) {
          imgLines.push(lines[i].trim());
          i += 1;
        }
        if (i < lines.length) {
          const before = lines[i].replace(/<\/image>/i, "").trim();
          if (before) imgLines.push(before);
          i += 1;
        }
      } else {
        i += 1;
      }
      const caption = imgLines
        .join(" ")
        .replace(/<\/image>/gi, "")
        .trim();
      const isAttach =
        src.startsWith("attachment:") ||
        src.startsWith("notion-file-block://") ||
        src.startsWith("blob:");
      const fileMatch = src.match(/[?&]name=([^&]+)/i);
      const fileName = fileMatch ? decodeURIComponent(fileMatch[1]) : "";
      htmlParts.push(
        `<img src="${escapeHtml(src)}" alt="${escapeHtml(caption)}" referrerpolicy="no-referrer"${isAttach ? ' data-notion-attachment="true"' : ""}${fileName ? ` data-filename="${escapeHtml(fileName)}"` : ""} />`
      );
      if (caption) {
        htmlParts.push(`<p><em>${inlineMarkdownToHtml(caption)}</em></p>`);
      }
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      htmlParts.push(
        `<h${level}>${inlineMarkdownToHtml(headingMatch[2].trim())}</h${level}>`
      );
      i += 1;
      continue;
    }

    // Callout / Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      const firstLineRaw = (quoteLines[0] || "").trim();
      const firstLineClean = unescapeNotionMarkdown(firstLineRaw)
        .replace(/^(?:\*\*|__|[*_])+\s*/, "")
        .replace(/\s*(?:\*\*|__|[*_])+$/, "");
      const calloutMatch =
        firstLineClean.match(
          /^\[!(NOTE|INFO|WARNING|TIP|CAUTION|DANGER)\](?:\*\*|__|[*_])*\s*(.*)$/i
        ) ||
        firstLineRaw.match(
          /^(?:\*\*|__|[*_])*\\?\[!(NOTE|INFO|WARNING|TIP|CAUTION|DANGER)\\?\](?:\*\*|__|[*_])*\s*(.*)$/i
        );
      if (calloutMatch) {
        const rawKind = calloutMatch[1].toUpperCase();
        const kind =
          rawKind === "WARNING"
            ? "warning"
            : rawKind === "TIP"
              ? "tip"
              : rawKind === "CAUTION" || rawKind === "DANGER"
                ? "danger"
                : "info";
        const firstRest = calloutMatch[2]
          .replace(/^(?:\*\*|__|[*_])+\s*$/, "")
          .trim();
        const innerMd = [firstRest, ...quoteLines.slice(1)]
          .join("\n")
          .trim();
        const body = innerMd ? markdownToHtml(innerMd) : "<p></p>";
        htmlParts.push(`<div data-callout="${kind}">${body}</div>`);
      } else {
        const detectedKind = detectBlockquoteCalloutKind(firstLineClean);
        const innerMd = quoteLines.join("\n").trim();
        const body = innerMd ? markdownToHtml(innerMd) : "<p></p>";
        if (detectedKind) {
          htmlParts.push(`<div data-callout="${detectedKind}">${body}</div>`);
        } else {
          htmlParts.push(`<blockquote>${body}</blockquote>`);
        }
      }
      continue;
    }

    // Standalone [!DANGER] / [!WARNING] / [!TIP] / [!INFO] / [!NOTE] / [!CAUTION] block without '>'
    const standaloneCalloutMatch = unescapeNotionMarkdown(trimmed)
      .replace(/^(?:\*\*|__|[*_])+\s*/, "")
      .match(/^\[!(NOTE|INFO|WARNING|TIP|CAUTION|DANGER)\](?:\*\*|__|[*_])*\s*(.*)$/i);
    if (standaloneCalloutMatch) {
      const rawKind = standaloneCalloutMatch[1].toUpperCase();
      const kind =
        rawKind === "WARNING"
          ? "warning"
          : rawKind === "TIP"
            ? "tip"
            : rawKind === "CAUTION" || rawKind === "DANGER"
              ? "danger"
              : "info";
      const firstRest = standaloneCalloutMatch[2]
        .replace(/^(?:\*\*|__|[*_])+\s*$/, "")
        .trim();
      const blockLines: string[] = [];
      if (firstRest) blockLines.push(firstRest);
      i += 1;
      while (
        i < lines.length &&
        lines[i].trim() !== "" &&
        !/^(#{1,4}\s+|>\s?|(-{3,}|\*{3,}|_{3,})$|\||\$\$|\\\[|<(callout|aside|details|image)\b)/i.test(
          lines[i].trim()
        ) &&
        !/^(?:\*\*|__|[*_])*\\?\[!(NOTE|INFO|WARNING|TIP|CAUTION|DANGER)\\?\]/i.test(
          lines[i].trim()
        )
      ) {
        blockLines.push(lines[i]);
        i += 1;
      }
      const innerMd = blockLines.join("\n").trim();
      const body = innerMd ? markdownToHtml(innerMd) : "<p></p>";
      htmlParts.push(`<div data-callout="${kind}">${body}</div>`);
      continue;
    }

    // GFM Table
    if (
      trimmed.startsWith("|") &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const parseCells = (row: string) =>
        row
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());

      const headers = parseCells(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(parseCells(lines[i]));
        i += 1;
      }
      const thead = `<thead><tr>${headers
        .map((h) => `<th><p>${inlineMarkdownToHtml(h)}</p></th>`)
        .join("")}</tr></thead>`;
      const tbody =
        rows.length > 0
          ? `<tbody>${rows
              .map(
                (r) =>
                  `<tr>${headers
                    .map(
                      (_, idx) =>
                        `<td><p>${inlineMarkdownToHtml(r[idx] || "")}</p></td>`
                    )
                    .join("")}</tr>`
              )
              .join("")}</tbody>`
          : "";
      htmlParts.push(`<table>${thead}${tbody}</table>`);
      continue;
    }

    // Task list (- [ ] or - [x])
    if (/^[-*+]\s+\[([ xX])\]\s+/.test(trimmed)) {
      const items: Array<{ checked: boolean; text: string }> = [];
      while (i < lines.length) {
        const m = lines[i].trim().match(/^[-*+]\s+\[([ xX])\]\s+(.*)$/);
        if (!m) break;
        items.push({
          checked: m[1].toLowerCase() === "x",
          text: m[2].trim(),
        });
        i += 1;
      }
      htmlParts.push(
        `<ul data-type="taskList">${items
          .map(
            (it) =>
              `<li data-type="taskItem" data-checked="${it.checked ? "true" : "false"}"><label><input type="checkbox"${it.checked ? " checked" : ""} /><span></span></label><div><p>${inlineMarkdownToHtml(it.text)}</p></div></li>`
          )
          .join("")}</ul>`
      );
      continue;
    }

    // Nested Unordered or Ordered list (preserves indentation hierarchy & Unicode bullets)
    if (UNICODE_UL_RE.test(line) || ORDERED_LIST_RE.test(line)) {
      const { html, nextIndex } = parseNestedMarkdownList(lines, i);
      if (html) {
        htmlParts.push(html);
        i = nextIndex;
        continue;
      }
    }

    // Regular paragraph: emit each non-empty line as its own separate <p> block
    // so every imported paragraph/sub-point can be selected & dragged independently
    htmlParts.push(`<p>${inlineMarkdownToHtml(trimmed)}</p>`);
    i += 1;
  }

  return htmlParts.join("");
}

const ALLOWED_TAGS = new Set([
  "P",
  "BR",
  "H1",
  "H2",
  "H3",
  "H4",
  "STRONG",
  "B",
  "EM",
  "I",
  "U",
  "S",
  "DEL",
  "SUB",
  "SUP",
  "MARK",
  "SPAN",
  "A",
  "UL",
  "OL",
  "LI",
  "INPUT",
  "LABEL",
  "BLOCKQUOTE",
  "PRE",
  "CODE",
  "HR",
  "TABLE",
  "THEAD",
  "TBODY",
  "TR",
  "TH",
  "TD",
  "IMG",
  "DIV",
  "DETAILS",
  "SUMMARY",
]);

function extractKatexElements(doc: Document) {
  // 1. Process block/display equations first so inner .katex isn't extracted twice
  const displaySelectors = [
    ".katex-display",
    ".notion-equation-block",
    "[data-math-block='true']",
  ];
  doc.querySelectorAll(displaySelectors.join(",")).forEach((el) => {
    const tex =
      el.querySelector('annotation[encoding="application/x-tex"]')?.textContent ||
      el.getAttribute("data-latex") ||
      el.getAttribute("data-equation") ||
      el.getAttribute("alttext") ||
      el.textContent ||
      "";
    const cleanTex = tex.trim();
    if (!cleanTex) return;
    const block = doc.createElement("div");
    block.setAttribute("data-math-block", "true");
    block.setAttribute("data-latex", cleanTex);
    block.textContent = cleanTex;
    el.replaceWith(block);
  });

  // 2. Process remaining inline equations (.katex, [data-equation], math)
  const inlineSelectors = [
    ".katex",
    ".notion-equation",
    "[data-equation]",
    "[data-math-inline='true']",
    "math",
  ];
  doc.querySelectorAll(inlineSelectors.join(",")).forEach((el) => {
    if (el.closest("[data-math-block]") || el.closest("[data-math-inline]")) {
      return;
    }
    const tex =
      el.querySelector('annotation[encoding="application/x-tex"]')?.textContent ||
      el.getAttribute("data-latex") ||
      el.getAttribute("data-equation") ||
      el.getAttribute("alttext") ||
      el.textContent ||
      "";
    const cleanTex = tex.trim();
    if (!cleanTex) return;
    const span = doc.createElement("span");
    span.setAttribute("data-math-inline", "true");
    span.setAttribute("data-latex", cleanTex);
    span.textContent = cleanTex;
    el.replaceWith(span);
  });
}

function stripLiteralMarkerFromNode(
  node: Element,
  marker: "<aside>" | "</aside>"
) {
  const walker = node.ownerDocument.createTreeWalker(
    node,
    NodeFilter.SHOW_TEXT
  );
  const textNodes: Text[] = [];
  let cur = walker.nextNode();
  while (cur) {
    textNodes.push(cur as Text);
    cur = walker.nextNode();
  }
  for (const tn of textNodes) {
    if ((tn.nodeValue || "").includes(marker)) {
      tn.nodeValue = (tn.nodeValue || "").replace(marker, "");
    }
  }
  // Clean leading <br> left after stripping <aside>
  while (
    node.firstChild &&
    ((node.firstChild.nodeType === Node.ELEMENT_NODE &&
      (node.firstChild as Element).tagName === "BR") ||
      (node.firstChild.nodeType === Node.TEXT_NODE &&
        !(node.firstChild.nodeValue || "").trim()))
  ) {
    node.removeChild(node.firstChild);
  }
}

const CALLOUT_TAG_RE = /^\s*\\?\[!(NOTE|INFO|WARNING|TIP|CAUTION|DANGER)\\?\]\s*/i;
const BULLET_LINE_RE = /^\s*(?:[-*+•◦▪▫–—➢►❖✓✔⁃∙●○])\s+/;

function mapCalloutTagToKind(tag: string): "info" | "warning" | "danger" | "tip" {
  const upper = tag.toUpperCase();
  if (upper === "WARNING") return "warning";
  if (upper === "TIP") return "tip";
  if (upper === "CAUTION" || upper === "DANGER") return "danger";
  return "info";
}

const CALLOUT_EMOJI_RE =
  /^\s*(?:[*_`]+\s*)*(?:(🚨|⛔|❌|🔥|❗|🛑)|(📌|⚠️|⚠|⚡|📍|🔔|🚩)|(💡|✅|🎯|✨|🌱|💊|🩺)|(ℹ️|ℹ|📝|📋|🧠|📖|🔍|📎|⭐))/u;
const CALLOUT_KEYWORD_RE =
  /^\s*(?:[*_`]+\s*)*(?:(cảnh\s+báo|nguy\s+hiểm|chống\s+chỉ\s+định|báo\s+động\s+đỏ|cấm\s+chỉ\s+định|tuyệt\s+đối\s+không)|(lưu\s+ý|chú\s+ý|quan\s+trọng|ghi\s+nhớ|điểm\s+nóng|bẫy\s+thi|dễ\s+nhầm|cần\s+nhớ)|(mẹo|kinh\s+nghiệm|gợi\s+ý|bí\s+kíp|tóm\s+tắt\s+nhanh|quy\s+tắc\s+nhanh)|(ghi\s+chú|rec\s+bài\s+giảng|rec\s+y\d|rec\s+gv|thông\s+tin\s+thêm|bổ\s+sung|giải\s+thích))\b/i;

function detectBlockquoteCalloutKind(
  firstLineText: string
): "info" | "warning" | "danger" | "tip" | null {
  const text = firstLineText.trim();
  if (!text) return null;
  const emojiMatch = text.match(CALLOUT_EMOJI_RE);
  if (emojiMatch) {
    if (emojiMatch[1]) return "danger";
    if (emojiMatch[2]) return "warning";
    if (emojiMatch[3]) return "tip";
    return "info";
  }
  const kwMatch = text.match(CALLOUT_KEYWORD_RE);
  if (kwMatch) {
    if (kwMatch[1]) return "danger";
    if (kwMatch[2]) return "warning";
    if (kwMatch[3]) return "tip";
    return "info";
  }
  return null;
}

function stripLeadingPatternFromElement(el: Element, pattern: RegExp) {
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let cur = walker.nextNode() as Text | null;
  while (cur) {
    const val = cur.nodeValue || "";
    if (!val.trim()) {
      cur = walker.nextNode() as Text | null;
      continue;
    }
    if (pattern.test(val)) {
      cur.nodeValue = val.replace(pattern, "");
    }
    break;
  }
  // Remove empty leading inline wrappers or <br>
  while (el.firstChild) {
    const fc = el.firstChild;
    if (fc.nodeType === Node.TEXT_NODE && !(fc.nodeValue || "").trim()) {
      el.removeChild(fc);
    } else if (
      fc.nodeType === Node.ELEMENT_NODE &&
      ((fc as Element).tagName === "BR" ||
        (!(fc as Element).textContent?.trim() &&
          !(fc as Element).querySelector("img, [data-math-inline], [data-math-block]")))
    ) {
      el.removeChild(fc);
    } else {
      break;
    }
  }
}

function splitParagraphOnBrIfBulletLines(doc: Document, container: Element) {
  for (const child of Array.from(container.children)) {
    if (child.tagName.toUpperCase() !== "P") continue;
    const brs = child.querySelectorAll("br");
    if (brs.length === 0) continue;
    // Check if splitting by <br> produces bullet lines
    const rawParts = child.innerHTML.split(/<br\s*\/?>/i);
    if (rawParts.length <= 1) continue;
    const hasBullet = rawParts.some((part) => {
      const tmp = doc.createElement("div");
      tmp.innerHTML = part;
      return BULLET_LINE_RE.test(tmp.textContent || "");
    });
    if (!hasBullet) continue;
    const frag = doc.createDocumentFragment();
    for (const part of rawParts) {
      const p = doc.createElement("p");
      p.innerHTML = part.trim();
      if (p.textContent?.trim() || p.querySelector("img, [data-math-inline]")) {
        frag.appendChild(p);
      }
    }
    child.replaceWith(frag);
  }
}

function convertMarkdownBulletParagraphsToUl(doc: Document, container: Element) {
  splitParagraphOnBrIfBulletLines(doc, container);
  const children = Array.from(container.children);
  let i = 0;
  while (i < children.length) {
    const el = children[i];
    if (
      el.tagName.toUpperCase() === "P" &&
      BULLET_LINE_RE.test(el.textContent || "")
    ) {
      const ul = doc.createElement("ul");
      container.insertBefore(ul, el);
      while (
        i < children.length &&
        children[i].tagName.toUpperCase() === "P" &&
        BULLET_LINE_RE.test(children[i].textContent || "")
      ) {
        const p = children[i];
        stripLeadingPatternFromElement(p, BULLET_LINE_RE);
        const li = doc.createElement("li");
        li.appendChild(p);
        ul.appendChild(li);
        i += 1;
      }
    } else {
      i += 1;
    }
  }
}

function convertAsideAndCalloutNodes(doc: Document) {
  // 0. Upgrade <blockquote> starting with [!DANGER], [!WARNING], [!TIP], [!INFO], [!NOTE], [!CAUTION]
  //    or starting with callout emojis/Vietnamese keywords (e.g. "📌 Ghi chú Rec bài giảng...")
  Array.from(doc.querySelectorAll("blockquote")).forEach((bq) => {
    const rawText = bq.textContent || "";
    const match = rawText.match(CALLOUT_TAG_RE);
    let kind: "info" | "warning" | "danger" | "tip" | null = null;
    if (match) {
      kind = mapCalloutTagToKind(match[1]);
      stripLeadingPatternFromElement(bq, CALLOUT_TAG_RE);
      // Remove leading empty <p> if [!DANGER] was on its own line
      while (
        bq.firstElementChild &&
        bq.firstElementChild.tagName.toUpperCase() === "P" &&
        !(bq.firstElementChild.textContent || "").trim() &&
        !bq.firstElementChild.querySelector("img, table, [data-math-inline], [data-math-block]")
      ) {
        bq.firstElementChild.remove();
      }
    } else {
      const firstLine = (
        bq.firstElementChild?.textContent ||
        rawText.split(/\r?\n/)[0] ||
        ""
      ).trim();
      kind = detectBlockquoteCalloutKind(firstLine);
    }
    if (!kind) return;
    convertMarkdownBulletParagraphsToUl(doc, bq);
    const div = doc.createElement("div");
    div.setAttribute("data-callout", kind);
    while (bq.firstChild) {
      div.appendChild(bq.firstChild);
    }
    if (!div.innerHTML.trim()) {
      div.innerHTML = "<p></p>";
    }
    bq.replaceWith(div);
  });

  // 0b. Upgrade standalone <p> starting with [!DANGER], [!WARNING], etc. (outside callouts/code)
  Array.from(doc.body.querySelectorAll("p")).forEach((p) => {
    if (p.closest("[data-callout], blockquote, pre, code")) return;
    const match = (p.textContent || "").match(CALLOUT_TAG_RE);
    if (!match) return;
    const kind = mapCalloutTagToKind(match[1]);
    stripLeadingPatternFromElement(p, CALLOUT_TAG_RE);
    const div = doc.createElement("div");
    div.setAttribute("data-callout", kind);
    const clonedP = p.cloneNode(true) as Element;
    div.appendChild(clonedP);
    convertMarkdownBulletParagraphsToUl(doc, div);
    if (!div.innerHTML.trim()) {
      div.innerHTML = "<p></p>";
    }
    p.replaceWith(div);
  });

  // Real <aside> and <callout> tags
  doc.querySelectorAll("aside, callout").forEach((el) => {
    const colorAttr = el.getAttribute("color");
    const kind = inferCalloutKind(colorAttr, el.textContent || "");
    const div = doc.createElement("div");
    div.setAttribute("data-callout", kind);
    div.innerHTML = el.innerHTML;
    el.replaceWith(div);
  });

  // Literal &lt;aside&gt; ... &lt;/aside&gt; text blocks (Notion clipboard bug)
  const containers: Element[] = [
    doc.body,
    ...Array.from(doc.body.querySelectorAll("div, details")),
  ];

  for (const container of containers) {
    const children = Array.from(container.children);
    let idx = 0;
    while (idx < children.length) {
      const startEl = children[idx];
      const startText = (startEl.textContent || "").trim();
      if (!startText.startsWith("<aside>")) {
        idx += 1;
        continue;
      }

      // Single element containing both <aside> and </aside>
      if (startText.includes("</aside>")) {
        stripLiteralMarkerFromNode(startEl, "<aside>");
        stripLiteralMarkerFromNode(startEl, "</aside>");
        const div = doc.createElement("div");
        div.setAttribute(
          "data-callout",
          inferCalloutKind(null, startEl.textContent || "")
        );
        div.appendChild(startEl.cloneNode(true));
        startEl.replaceWith(div);
        idx += 1;
        continue;
      }

      // Multi-sibling <aside> ... </aside>
      let endIdx = -1;
      for (let j = idx + 1; j < children.length; j += 1) {
        if ((children[j].textContent || "").includes("</aside>")) {
          endIdx = j;
          break;
        }
      }

      if (endIdx === -1) {
        idx += 1;
        continue;
      }

      const collected = children.slice(idx, endIdx + 1);
      const combinedText = collected.map((c) => c.textContent || "").join(" ");
      const kind = inferCalloutKind(null, combinedText);
      const calloutDiv = doc.createElement("div");
      calloutDiv.setAttribute("data-callout", kind);

      container.insertBefore(calloutDiv, startEl);
      for (const item of collected) {
        stripLiteralMarkerFromNode(item, "<aside>");
        stripLiteralMarkerFromNode(item, "</aside>");
        if (
          (item.textContent || "").trim() ||
          item.querySelector("img, table, [data-math-inline], [data-math-block]")
        ) {
          calloutDiv.appendChild(item);
        } else {
          item.remove();
        }
      }

      idx = endIdx + 1;
    }
  }
}

function normalizeToggleDetails(doc: Document) {
  // Convert Notion toggle wrappers if present
  doc.querySelectorAll(".notion-toggle-block").forEach((el) => {
    if (el.tagName.toUpperCase() === "DETAILS") return;
    const details = doc.createElement("details");
    details.setAttribute("data-toggle", "true");
    details.setAttribute("open", "true");
    const first = el.firstElementChild;
    const summary = doc.createElement("summary");
    summary.innerHTML = first ? first.innerHTML : "Mục thu gọn";
    const body = doc.createElement("div");
    body.setAttribute("data-toggle-content", "true");
    Array.from(el.children)
      .slice(1)
      .forEach((child) => body.appendChild(child));
    if (!body.innerHTML.trim()) body.innerHTML = "<p></p>";
    details.appendChild(summary);
    details.appendChild(body);
    el.replaceWith(details);
  });

  // Normalize all <details> elements
  doc.querySelectorAll("details").forEach((details) => {
    details.setAttribute("data-toggle", "true");
    details.setAttribute("open", "true");
    let summary = details.querySelector(":scope > summary");
    if (!summary) {
      summary = doc.createElement("summary");
      summary.textContent = "Mục thu gọn";
      details.prepend(summary);
    }
    let contentDiv = details.querySelector(":scope > div[data-toggle-content]");
    if (!contentDiv) {
      contentDiv = doc.createElement("div");
      contentDiv.setAttribute("data-toggle-content", "true");
      const rest = Array.from(details.childNodes).filter((n) => n !== summary);
      rest.forEach((n) => contentDiv!.appendChild(n));
      if (!contentDiv.innerHTML.trim()) {
        contentDiv.innerHTML = "<p></p>";
      }
      details.appendChild(contentDiv);
    }
  });
}

function parseImageFilename(src: string, alt?: string | null): string {
  if (src.startsWith("attachment:")) {
    const parts = src.split(":");
    const last = parts[parts.length - 1];
    if (last && last.includes(".")) return decodeURIComponent(last);
  }
  const nameParam = src.match(/[?&]name=([^&]+)/i);
  if (nameParam) return decodeURIComponent(nameParam[1]);
  const cleanUrl = src.split("?")[0] || "";
  const seg = cleanUrl.split("/").pop() || "";
  if (seg && seg.includes(".")) return decodeURIComponent(seg);
  return (alt || "").trim() || "image.png";
}

function normalizeLiteralBrTagsInDom(doc: Document) {
  const literalBrRe = /(?:<br\s*\/?>|&lt;br\s*\/?&gt;)/gi;
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let cur = walker.nextNode();
  while (cur) {
    const parentEl = cur.parentElement;
    if (
      parentEl &&
      !parentEl.closest(
        "code, pre, [data-math-inline], [data-math-block], script, style"
      ) &&
      cur.nodeValue &&
      /(?:<br\s*\/?>|&lt;br\s*\/?&gt;)/i.test(cur.nodeValue)
    ) {
      textNodes.push(cur as Text);
    }
    cur = walker.nextNode();
  }

  for (const tn of textNodes) {
    const val = tn.nodeValue || "";
    const parts = val.split(literalBrRe);
    if (parts.length <= 1) continue;
    const frag = doc.createDocumentFragment();
    parts.forEach((part, idx) => {
      if (part) frag.appendChild(doc.createTextNode(part));
      if (idx < parts.length - 1) {
        frag.appendChild(doc.createElement("br"));
      }
    });
    tn.replaceWith(frag);
  }
}

function normalizeTextDelimitersInDom(doc: Document) {
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let cur = walker.nextNode();
  while (cur) {
    const parentEl = cur.parentElement;
    if (
      parentEl &&
      !parentEl.closest(
        "code, pre, [data-math-inline], [data-math-block], script, style"
      )
    ) {
      textNodes.push(cur as Text);
    }
    cur = walker.nextNode();
  }

  for (const tn of textNodes) {
    const val = tn.nodeValue || "";
    const replacedHtml = replaceMathDelimitersInString(val);
    if (!replacedHtml) continue;
    const tpl = doc.createElement("template");
    tpl.innerHTML = replacedHtml;
    const parent = tn.parentNode;
    if (!parent) continue;
    const frag = tpl.content;
    parent.replaceChild(frag, tn);
  }

  // Promote standalone <p><span data-display-candidate="true">...</span></p> to block math
  doc.querySelectorAll("p").forEach((p) => {
    if (
      p.children.length === 1 &&
      p.firstElementChild?.getAttribute("data-display-candidate") === "true" &&
      (p.textContent || "").trim() ===
        (p.firstElementChild.textContent || "").trim()
    ) {
      const tex =
        p.firstElementChild.getAttribute("data-latex") ||
        p.firstElementChild.textContent ||
        "";
      const div = doc.createElement("div");
      div.setAttribute("data-math-block", "true");
      div.setAttribute("data-latex", tex);
      div.textContent = tex;
      p.replaceWith(div);
    } else {
      p.querySelectorAll("[data-display-candidate]").forEach((s) =>
        s.removeAttribute("data-display-candidate")
      );
    }
  });
}

function normalizeLeftoverMarkdownBoldInDom(doc: Document) {
  const blocks = Array.from(
    doc.body.querySelectorAll("p, h1, h2, h3, h4, summary, li")
  );

  for (const block of blocks) {
    if (!block.isConnected) continue;
    if (block.closest("code, pre, [data-math-inline], [data-math-block]")) {
      continue;
    }
    if (!block.textContent || !block.textContent.includes("**")) continue;

    const collectTextNodes = (): Text[] => {
      const list: Text[] = [];
      const walker = doc.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      let cur = walker.nextNode();
      while (cur) {
        const parentEl = cur.parentElement;
        if (
          parentEl &&
          !parentEl.closest(
            "code, pre, [data-math-inline], [data-math-block], script, style"
          )
        ) {
          if (block.tagName.toUpperCase() === "LI") {
            const nestedBlock = parentEl.closest(
              "p, ul, ol, div, blockquote, table"
            );
            if (nestedBlock && nestedBlock !== block && block.contains(nestedBlock)) {
              cur = walker.nextNode();
              continue;
            }
          }
          list.push(cur as Text);
        }
        cur = walker.nextNode();
      }
      return list;
    };

    let guard = 0;
    while (guard < 40) {
      guard += 1;
      const textNodes = collectTextNodes();
      let startNode: Text | null = null;
      let startOffset = -1;
      let endNode: Text | null = null;
      let endOffset = -1;

      for (let ti = 0; ti < textNodes.length; ti += 1) {
        const tn = textNodes[ti];
        const val = tn.nodeValue || "";
        const idx = val.indexOf("**");
        if (idx === -1) continue;
        if (idx > 0 && val[idx - 1] === "\\") continue;

        // Search for closing ** in remaining text of same node or subsequent nodes
        const sameIdx = val.indexOf("**", idx + 2);
        if (sameIdx !== -1 && (sameIdx > idx + 2)) {
          startNode = tn;
          startOffset = idx;
          endNode = tn;
          endOffset = sameIdx;
          break;
        }
        for (let tj = ti + 1; tj < textNodes.length; tj += 1) {
          const tn2 = textNodes[tj];
          const val2 = tn2.nodeValue || "";
          const idx2 = val2.indexOf("**");
          if (idx2 !== -1 && !(idx2 > 0 && val2[idx2 - 1] === "\\")) {
            startNode = tn;
            startOffset = idx;
            endNode = tn2;
            endOffset = idx2;
            break;
          }
        }
        if (startNode && endNode) break;
      }

      if (!startNode || !endNode) break;

      try {
        const range = doc.createRange();
        range.setStart(startNode, startOffset);
        range.setEnd(endNode, endOffset + 2);
        const frag = range.extractContents();

        const fragWalker = doc.createTreeWalker(frag, NodeFilter.SHOW_TEXT);
        const fragTexts: Text[] = [];
        let ft = fragWalker.nextNode();
        while (ft) {
          fragTexts.push(ft as Text);
          ft = fragWalker.nextNode();
        }
        if (fragTexts.length > 0) {
          const first = fragTexts[0];
          if ((first.nodeValue || "").startsWith("**")) {
            first.nodeValue = (first.nodeValue || "").slice(2);
          }
          const last = fragTexts[fragTexts.length - 1];
          if ((last.nodeValue || "").endsWith("**")) {
            last.nodeValue = (last.nodeValue || "").slice(0, -2);
          }
        }

        const hasContent =
          Boolean((frag.textContent || "").trim()) ||
          Boolean(frag.querySelector("[data-math-inline], img"));
        if (hasContent) {
          const strong = doc.createElement("strong");
          strong.appendChild(frag);
          range.insertNode(strong);
        } else {
          range.insertNode(frag);
          break;
        }
      } catch {
        break;
      }
    }
  }
}

function normalizeWordAndNotionLists(doc: Document) {
  // A. Convert Microsoft Word MsoListParagraph / mso-list paragraphs into nested <ul>/<ol>
  const containers: Element[] = [
    doc.body,
    ...Array.from(doc.body.querySelectorAll("div, td, th, section, article")),
  ];

  const getWordListMeta = (
    el: Element
  ): { level: number; ordered: boolean; start?: number } | null => {
    if (el.tagName.toUpperCase() !== "P") return null;
    const styleAttr = el.getAttribute("style") || "";
    const classAttr = el.getAttribute("class") || "";
    const hasMsoList =
      /mso-list\s*:/i.test(styleAttr) || /\bMsoListParagraph/i.test(classAttr);
    if (!hasMsoList) return null;

    const lvlMatch = styleAttr.match(/level(\d+)/i);
    let level = lvlMatch ? Math.max(1, Number(lvlMatch[1])) : 1;
    if (!lvlMatch) {
      const mlMatch = styleAttr.match(/margin-left\s*:\s*([\d.]+)(pt|px|in|cm)/i);
      if (mlMatch) {
        const val = Number(mlMatch[1]);
        const unit = mlMatch[2].toLowerCase();
        const pt =
          unit === "in" ? val * 72 : unit === "cm" ? val * 28.35 : unit === "px" ? val * 0.75 : val;
        level = Math.max(1, Math.round(pt / 36));
      }
    }

    // Inspect mso-list:Ignore marker span to decide ordered vs unordered
    let markerText = "";
    el.querySelectorAll("span").forEach((sp) => {
      const spStyle = sp.getAttribute("style") || "";
      if (/mso-list\s*:\s*ignore/i.test(spStyle)) {
        markerText += sp.textContent || "";
      }
    });
    const trimmedMarker = markerText.replace(/\u00a0/g, " ").trim();
    const numMatch = trimmedMarker.match(/^(\d+)[.)]/);
    const ordered =
      Boolean(numMatch) ||
      /^[a-zA-Z][.)]$/.test(trimmedMarker) ||
      /^[ivxlcdm]+[.)]$/i.test(trimmedMarker);
    const start = numMatch ? Number(numMatch[1]) : undefined;
    return { level, ordered, start };
  };

  for (const container of containers) {
    const children = Array.from(container.children);
    let i = 0;
    while (i < children.length) {
      const firstMeta = getWordListMeta(children[i]);
      if (!firstMeta) {
        i += 1;
        continue;
      }

      const run: Array<{
        el: Element;
        level: number;
        ordered: boolean;
        start?: number;
      }> = [];
      while (i < children.length) {
        const meta = getWordListMeta(children[i]);
        if (!meta) break;
        run.push({ el: children[i], ...meta });
        i += 1;
      }

      const anchor = run[0].el;
      const rootFrag = doc.createDocumentFragment();
      const stack: Array<{
        level: number;
        listEl: HTMLElement;
        lastLi: HTMLLIElement | null;
        ordered: boolean;
      }> = [];

      for (const item of run) {
        // Strip mso-list:Ignore spans from paragraph
        item.el.querySelectorAll("span").forEach((sp) => {
          if (/mso-list\s*:\s*ignore/i.test(sp.getAttribute("style") || "")) {
            sp.remove();
          }
        });
        stripLeadingPatternFromElement(
          item.el,
          /^\s*(?:[-*+•◦▪▫–—➢►❖✓✔⁃∙●○o]|\d+[.)])\s+/
        );

        const p = doc.createElement("p");
        p.innerHTML = item.el.innerHTML.trim();
        const li = doc.createElement("li");
        li.appendChild(p);

        while (stack.length > 0 && stack[stack.length - 1].level > item.level) {
          stack.pop();
        }

        if (
          stack.length > 0 &&
          stack[stack.length - 1].level === item.level &&
          stack[stack.length - 1].ordered !== item.ordered
        ) {
          stack.pop();
        }

        if (stack.length === 0 || stack[stack.length - 1].level < item.level) {
          const newList = doc.createElement(item.ordered ? "ol" : "ul");
          if (item.ordered && item.start && item.start > 1) {
            newList.setAttribute("start", String(item.start));
          }
          if (stack.length > 0 && stack[stack.length - 1].lastLi) {
            stack[stack.length - 1].lastLi!.appendChild(newList);
          } else {
            rootFrag.appendChild(newList);
          }
          stack.push({
            level: item.level,
            listEl: newList,
            lastLi: null,
            ordered: item.ordered,
          });
        }

        const top = stack[stack.length - 1];
        top.listEl.appendChild(li);
        top.lastLi = li;
      }

      container.insertBefore(rootFrag, anchor);
      for (const item of run) {
        item.el.remove();
      }
    }
  }

  // B. Fix Notion sibling nested lists: <ul><li>A</li><ul><li>B</li></ul></ul> -> move <ul> inside preceding <li>
  doc.querySelectorAll("ul, ol").forEach((list) => {
    const directChildren = Array.from(list.children);
    for (const child of directChildren) {
      const tag = child.tagName.toUpperCase();
      if (tag === "UL" || tag === "OL") {
        const prev = child.previousElementSibling;
        if (prev && prev.tagName.toUpperCase() === "LI") {
          prev.appendChild(child);
        } else {
          const li = doc.createElement("li");
          li.appendChild(doc.createElement("p"));
          li.appendChild(child);
          list.insertBefore(li, child.nextSibling);
        }
      }
    }
  });

  // B2. Merge consecutive <ol> lists split by sibling <ul> sub-lists (e.g. Notion/Markdown exports
  // producing <ol><li>1</li></ol><ul>...</ul><ol><li>1</li></ol> which resets numbering to 1., 1., 1.)
  const isPlainUl = (el: Element | null): el is HTMLElement =>
    Boolean(
      el &&
        el.tagName.toUpperCase() === "UL" &&
        el.getAttribute("data-type") !== "taskList"
    );
  const isContinuationOl = (el: Element | null): el is HTMLElement => {
    if (!el || el.tagName.toUpperCase() !== "OL") return false;
    const startAttr = el.getAttribute("start");
    if (startAttr && Number(startAttr) > 1) return false;
    return true;
  };
  const mergeBrokenOrderedListsIn = (container: Element) => {
    let child = container.firstElementChild;
    while (child) {
      if (child.tagName.toUpperCase() === "OL") {
        const currentOl = child;
        let mergedAny = false;
        while (true) {
          const next = currentOl.nextElementSibling;
          if (!next) break;

          // Case 1: Directly adjacent <ol> + <ol>
          if (isContinuationOl(next)) {
            while (next.firstChild) currentOl.appendChild(next.firstChild);
            next.remove();
            mergedAny = true;
            continue;
          }

          // Case 2: <ol> followed by one or more <ul> sub-lists and then another <ol>
          if (isPlainUl(next)) {
            const interveningUls: HTMLElement[] = [];
            let probe: Element | null = next;
            while (isPlainUl(probe)) {
              interveningUls.push(probe);
              probe = probe.nextElementSibling;
            }
            if (isContinuationOl(probe)) {
              const lastLi = Array.from(currentOl.children)
                .reverse()
                .find((c) => c.tagName.toUpperCase() === "LI");
              if (lastLi) {
                for (const ul of interveningUls) {
                  lastLi.appendChild(ul);
                }
              }
              while (probe.firstChild) currentOl.appendChild(probe.firstChild);
              probe.remove();
              mergedAny = true;
              continue;
            }
            // If we already merged earlier items in this <ol> chain, also nest the trailing <ul>
            // belonging to the final numbered item so all items share identical indentation
            if (mergedAny) {
              const lastLi = Array.from(currentOl.children)
                .reverse()
                .find((c) => c.tagName.toUpperCase() === "LI");
              if (lastLi) {
                for (const ul of interveningUls) {
                  lastLi.appendChild(ul);
                }
              }
            }
          }
          break;
        }
      }
      // Recurse into nested containers (callouts, toggles, columns, table cells, list items)
      if (child.firstElementChild) {
        mergeBrokenOrderedListsIn(child);
      }
      child = child.nextElementSibling;
    }
  };
  mergeBrokenOrderedListsIn(doc.body);

  // C. Convert plain <div> direct children inside non-task <li> into <p> so TipTap keeps exact list hierarchy
  doc.querySelectorAll("li").forEach((li) => {
    if (li.getAttribute("data-type") === "taskItem") return;
    Array.from(li.children).forEach((child) => {
      if (
        child.tagName.toUpperCase() === "DIV" &&
        !child.hasAttribute("data-callout") &&
        !child.hasAttribute("data-math-block") &&
        !child.hasAttribute("data-embed-block") &&
        !child.hasAttribute("data-html-diagram") &&
        !child.hasAttribute("data-columns")
      ) {
        const hasBlockChild = Boolean(
          child.querySelector("p, ul, ol, table, blockquote, div, pre, h1, h2, h3, h4")
        );
        if (!hasBlockChild) {
          const p = doc.createElement("p");
          p.innerHTML = child.innerHTML;
          child.replaceWith(p);
        } else {
          const frag = doc.createDocumentFragment();
          while (child.firstChild) frag.appendChild(child.firstChild);
          child.replaceWith(frag);
        }
      }
    });
  });

  // D. Convert consecutive bullet-prefixed <p> lines (from PDF/Notion plain copy) into <ul>
  convertMarkdownBulletParagraphsToUl(doc, doc.body);
}

export function sanitizePastedHtml(
  rawHtml: string,
  options?: { splitBr?: boolean }
): string {
  const shouldSplitBr = options?.splitBr !== false;
  if (!rawHtml || !rawHtml.trim()) return "";
  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return rawHtml;
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, "text/html");

  // Remove dangerous or noisy tags
  doc
    .querySelectorAll("script, style, meta, link, title, head, noscript, iframe")
    .forEach((el) => el.remove());

  // 1. Extract KaTeX / MathML BEFORE stripping unknown tags!
  extractKatexElements(doc);

  // 1b. Convert literal "<br>" / "&lt;br&gt;" text nodes (outside code/math) into real <br> elements
  normalizeLiteralBrTagsInDom(doc);

  // 2. Unwrap Google Docs docs-internal-guid wrappers
  doc.querySelectorAll('[id^="docs-internal-guid"]').forEach((el) => {
    if (el.tagName === "B" && el.parentNode) {
      while (el.firstChild) {
        el.parentNode.insertBefore(el.firstChild, el);
      }
      el.remove();
    }
  });

  // 3. Convert <aside>, <callout>, and literal &lt;aside&gt; blocks
  convertAsideAndCalloutNodes(doc);

  // 4. Normalize <details> toggles
  normalizeToggleDetails(doc);

  // 4b. Normalize Word MsoListParagraph, Notion sibling lists, and PDF bullet paragraphs
  normalizeWordAndNotionLists(doc);

  // 5. Walk and clean attributes
  const allElements = Array.from(doc.body.querySelectorAll("*"));
  for (const el of allElements) {
    if (!el.isConnected) continue;
    const tag = el.tagName.toUpperCase();

    if (!ALLOWED_TAGS.has(tag)) {
      if (
        tag === "SECTION" ||
        tag === "ARTICLE" ||
        tag === "MAIN" ||
        tag === "HEADER" ||
        tag === "FIGURE"
      ) {
        const div = doc.createElement("div");
        div.innerHTML = el.innerHTML;
        el.replaceWith(div);
      } else if (tag === "FIGCAPTION") {
        const p = doc.createElement("p");
        const em = doc.createElement("em");
        em.innerHTML = el.innerHTML;
        p.appendChild(em);
        el.replaceWith(p);
      } else {
        const parent = el.parentNode;
        if (parent) {
          while (el.firstChild) {
            parent.insertBefore(el.firstChild, el);
          }
          el.remove();
        }
      }
      continue;
    }

    const htmlEl = el as HTMLElement;
    const inlineColor = htmlEl.style?.color || "";
    const inlineBg = htmlEl.style?.backgroundColor || "";
    const inlineTextAlign = htmlEl.style?.textAlign || "";
    const inlineFontWeight = (htmlEl.style?.fontWeight || "").trim().toLowerCase();
    const inlineFontStyle = (htmlEl.style?.fontStyle || "").trim().toLowerCase();
    const inlineTextDeco = (
      htmlEl.style?.textDecoration ||
      htmlEl.style?.textDecorationLine ||
      ""
    )
      .trim()
      .toLowerCase();
    const olStartAttr = tag === "OL" ? el.getAttribute("start") : null;
    const commentIdAttr = tag === "SPAN" ? el.getAttribute("data-comment-id") : null;
    const commentsAttr = tag === "SPAN" ? el.getAttribute("data-comments") : null;
    const colorAttr = el.getAttribute("color");
    const calloutAttr = el.getAttribute("data-callout");
    const calloutEmojiAttr = el.getAttribute("data-callout-emoji");
    const columnsAttr = el.getAttribute("data-columns");
    const colItemAttr = el.getAttribute("data-column-item");
    const toggleAttr = el.getAttribute("data-toggle");
    const headingLevelAttr = el.getAttribute("data-heading-level");
    const toggleContentAttr = el.getAttribute("data-toggle-content");
    const openAttr = el.getAttribute("open");
    const mathInlineAttr = el.getAttribute("data-math-inline");
    const mathBlockAttr = el.getAttribute("data-math-block");
    const latexAttr = el.getAttribute("data-latex");
    const embedBlockAttr = el.getAttribute("data-embed-block");
    const embedKindAttr = el.getAttribute("data-embed-kind");
    const embedUrlAttr = el.getAttribute("data-embed-url");
    const embedTitleAttr = el.getAttribute("data-embed-title");
    const embedDescAttr = el.getAttribute("data-embed-desc");
    const htmlDiagramAttr = el.getAttribute("data-html-diagram");
    const diagramTitleAttr = el.getAttribute("data-diagram-title");
    const diagramHeightAttr = el.getAttribute("data-diagram-height");
    const diagramHtmlAttr = el.getAttribute("data-diagram-html");
    const colspan = el.getAttribute("colspan");
    const rowspan = el.getAttribute("rowspan");
    const colwidth = el.getAttribute("colwidth");
    const cellBgAttr = el.getAttribute("data-bg");
    const href = el.getAttribute("href");
    const rawSrc =
      el.getAttribute("src") ||
      el.getAttribute("data-src") ||
      (el.getAttribute("srcset") || "").split(",")[0]?.trim().split(/\s+/)[0] ||
      "";
    const alt = el.getAttribute("alt");
    const dataFilename = el.getAttribute("data-filename");
    const dataAlign = el.getAttribute("data-align");
    const dataAnnotations = el.getAttribute("data-annotations");
    const dataWidth = el.getAttribute("data-width") || htmlEl.style?.width || "";
    const dataTypeAttr = el.getAttribute("data-type");
    const dataCheckedAttr = el.getAttribute("data-checked");
    const dataIndentAttr = el.getAttribute("data-indent");
    const inputTypeAttr = el.getAttribute("type");
    const isInputChecked =
      tag === "INPUT" &&
      ((el as HTMLInputElement).checked || el.hasAttribute("checked"));

    // Strip all attributes first
    for (const attr of Array.from(el.attributes)) {
      el.removeAttribute(attr.name);
    }

    if (tag === "A" && href) {
      el.setAttribute("href", href);
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "noopener noreferrer");
    }

    if (tag === "P" && dataIndentAttr) {
      el.setAttribute("data-indent", dataIndentAttr);
    }
    if (tag === "UL" && dataTypeAttr === "taskList") {
      el.setAttribute("data-type", "taskList");
    }
    if (tag === "LI" && dataTypeAttr === "taskItem") {
      el.setAttribute("data-type", "taskItem");
      el.setAttribute(
        "data-checked",
        dataCheckedAttr === "true" ? "true" : "false"
      );
    }
    if (tag === "INPUT") {
      el.setAttribute("type", inputTypeAttr || "checkbox");
      if (isInputChecked) {
        el.setAttribute("checked", "checked");
      }
    }

    if (tag === "IMG" && rawSrc) {
      let src = rawSrc.trim();
      if (src.startsWith("/image/")) {
        src = `https://www.notion.so${src}`;
      }
      el.setAttribute("src", src);
      el.setAttribute("referrerpolicy", "no-referrer");
      if (alt) el.setAttribute("alt", alt);
      if (
        dataAlign === "left" ||
        dataAlign === "center" ||
        dataAlign === "right"
      ) {
        el.setAttribute("data-align", dataAlign);
      }
      if (dataWidth && !dataWidth.includes("auto")) {
        el.setAttribute("data-width", dataWidth.trim());
      }
      if (dataAnnotations) {
        el.setAttribute("data-annotations", dataAnnotations);
      }
      if (
        src.startsWith("attachment:") ||
        src.startsWith("notion-file-block://") ||
        src.startsWith("blob:")
      ) {
        el.setAttribute("data-notion-attachment", "true");
        el.setAttribute(
          "data-filename",
          dataFilename || parseImageFilename(src, alt)
        );
      } else if (dataFilename) {
        el.setAttribute("data-filename", dataFilename);
      }
    }

    if ((tag === "TD" || tag === "TH") && colspan) {
      el.setAttribute("colspan", colspan);
    }
    if ((tag === "TD" || tag === "TH") && rowspan) {
      el.setAttribute("rowspan", rowspan);
    }
    if ((tag === "TD" || tag === "TH") && colwidth) {
      el.setAttribute("colwidth", colwidth);
    }
    if ((tag === "TD" || tag === "TH") && cellBgAttr) {
      el.setAttribute("data-bg", cellBgAttr);
    }
    if (tag === "DIV" && calloutAttr) {
      el.setAttribute("data-callout", calloutAttr);
      if (calloutEmojiAttr) {
        el.setAttribute("data-callout-emoji", calloutEmojiAttr);
      }
    }
    if (tag === "DIV" && embedBlockAttr) {
      el.setAttribute("data-embed-block", "true");
      if (embedKindAttr) el.setAttribute("data-embed-kind", embedKindAttr);
      if (embedUrlAttr) el.setAttribute("data-embed-url", embedUrlAttr);
      if (embedTitleAttr) el.setAttribute("data-embed-title", embedTitleAttr);
      if (embedDescAttr) el.setAttribute("data-embed-desc", embedDescAttr);
    }
    if (tag === "DIV" && htmlDiagramAttr) {
      el.setAttribute("data-html-diagram", "true");
      if (diagramTitleAttr) el.setAttribute("data-diagram-title", diagramTitleAttr);
      if (diagramHeightAttr) el.setAttribute("data-diagram-height", diagramHeightAttr);
      if (diagramHtmlAttr) el.setAttribute("data-diagram-html", diagramHtmlAttr);
    }
    if (tag === "DIV" && columnsAttr) {
      el.setAttribute("data-columns", columnsAttr);
    }
    if (tag === "DIV" && colItemAttr) {
      el.setAttribute("data-column-item", colItemAttr);
    }
    if (tag === "DETAILS" && (toggleAttr || el.querySelector("summary"))) {
      el.setAttribute("data-toggle", "true");
      if (openAttr !== null) el.setAttribute("open", openAttr || "true");
      if (headingLevelAttr === "2" || headingLevelAttr === "3") {
        el.setAttribute("data-heading-level", headingLevelAttr);
      }
    }
    if (tag === "DIV" && toggleContentAttr) {
      el.setAttribute("data-toggle-content", "true");
    }
    if (tag === "OL" && olStartAttr && /^\d+$/.test(olStartAttr)) {
      const startNum = Number(olStartAttr);
      if (startNum > 1) {
        el.setAttribute("start", String(startNum));
      }
    }

    if (tag === "SPAN" && commentIdAttr) {
      el.setAttribute("data-comment-id", commentIdAttr);
      el.setAttribute("data-comments", commentsAttr || "[]");
      el.setAttribute("class", "notion-comment-mark");
    }

    if (tag === "SPAN" && mathInlineAttr) {
      el.setAttribute("data-math-inline", "true");
      if (latexAttr) el.setAttribute("data-latex", latexAttr);
    }
    if (tag === "DIV" && mathBlockAttr) {
      el.setAttribute("data-math-block", "true");
      if (latexAttr) el.setAttribute("data-latex", latexAttr);
    }

    // Preserve text color, highlight, text-align, cell background, & image width
    const keptStyles: string[] = [];
    if (tag === "IMG" && dataWidth && !dataWidth.includes("auto")) {
      keptStyles.push(`width: ${dataWidth.trim()}`);
    }
    if (
      (tag === "P" || tag === "H1" || tag === "H2" || tag === "H3" || tag === "H4") &&
      (inlineTextAlign === "left" ||
        inlineTextAlign === "center" ||
        inlineTextAlign === "right" ||
        inlineTextAlign === "justify")
    ) {
      keptStyles.push(`text-align: ${inlineTextAlign}`);
    }
    if ((tag === "TD" || tag === "TH") && cellBgAttr) {
      keptStyles.push(`background-color: ${cellBgAttr}`);
    }
    const mappedTextColor =
      colorAttr && NOTION_TEXT_COLOR_MAP[colorAttr.toLowerCase()]
        ? NOTION_TEXT_COLOR_MAP[colorAttr.toLowerCase()]
        : inlineColor;

    if (mappedTextColor && isMeaningfulTextColor(mappedTextColor)) {
      keptStyles.push(`color: ${mappedTextColor}`);
    }

    const rawBgCandidate =
      inlineBg ||
      (colorAttr && colorAttr.toLowerCase().endsWith("_bg") ? colorAttr : "");
    const normalizedBg = rawBgCandidate
      ? normalizeHighlightColor(rawBgCandidate)
      : null;

    if (tag === "MARK" && normalizedBg) {
      el.setAttribute("data-color", normalizedBg);
      keptStyles.push(`background-color: ${normalizedBg}`);
    } else if (tag === "MARK" && !normalizedBg) {
      el.setAttribute("data-color", "#FEF08A");
      keptStyles.push("background-color: #FEF08A");
    } else if (tag === "SPAN" && normalizedBg) {
      const mark = doc.createElement("mark");
      mark.setAttribute("data-color", normalizedBg);
      mark.setAttribute("style", `background-color: ${normalizedBg}`);
      mark.innerHTML = el.innerHTML;
      if (keptStyles.length > 0) {
        const span = doc.createElement("span");
        span.setAttribute("style", keptStyles.join("; "));
        span.appendChild(mark);
        el.replaceWith(span);
      } else {
        el.replaceWith(mark);
      }
      continue;
    }

    if (keptStyles.length > 0) {
      el.setAttribute("style", keptStyles.join("; "));
    }

    // Preserve inline CSS bold / italic / underline / strikethrough from Notion, Word, Google Docs
    if (
      tag === "SPAN" &&
      !mathInlineAttr &&
      !commentIdAttr &&
      (inlineFontWeight || inlineFontStyle || inlineTextDeco)
    ) {
      const isBold =
        inlineFontWeight === "bold" ||
        inlineFontWeight === "bolder" ||
        (Number(inlineFontWeight) >= 600 && Number(inlineFontWeight) <= 900);
      const isItalic = inlineFontStyle === "italic" || inlineFontStyle === "oblique";
      const isUnderline = inlineTextDeco.includes("underline");
      const isStrike = inlineTextDeco.includes("line-through");

      if (isBold || isItalic || isUnderline || isStrike) {
        const wrapInside = (wrapperTag: string) => {
          const w = doc.createElement(wrapperTag);
          while (el.firstChild) w.appendChild(el.firstChild);
          el.appendChild(w);
        };
        if (isBold && !el.closest("strong, b, h1, h2, h3, h4")) wrapInside("strong");
        if (isItalic && !el.closest("em, i")) wrapInside("em");
        if (isUnderline && !el.closest("u")) wrapInside("u");
        if (isStrike && !el.closest("s, del")) wrapInside("s");
      }
    }
  }

  // 6. Split <p> containing <br> into separate <p> blocks on import/paste so every line is its own block
  if (shouldSplitBr) {
    Array.from(doc.body.querySelectorAll("p")).forEach((p) => {
      if (p.closest("pre, code")) return;
      if (!p.querySelector("br")) return;
      const rawParts = p.innerHTML.split(/<br\s*\/?>/i);
      if (rawParts.length <= 1) return;
      const styleAttr = p.getAttribute("style");
      const frag = doc.createDocumentFragment();
      for (const part of rawParts) {
        const nextP = doc.createElement("p");
        if (styleAttr) nextP.setAttribute("style", styleAttr);
        nextP.innerHTML = part.trim();
        if (
          nextP.textContent?.trim() ||
          nextP.querySelector("img, [data-math-inline], [data-math-block]")
        ) {
          frag.appendChild(nextP);
        }
      }
      if (frag.childNodes.length > 0) {
        p.replaceWith(frag);
      }
    });
  }

  // 7. Convert remaining $...$, $$...$$, \(...\), \[...\] in text nodes
  normalizeTextDelimitersInDom(doc);

  // 8. Convert leftover literal **...** in text/inline nodes (e.g. when ** spans across <em> or math spans)
  normalizeLeftoverMarkdownBoldInDom(doc);

  return doc.body.innerHTML.trim();
}

export function normalizeNoteHtml(rawHtml: string): string {
  return sanitizePastedHtml(rawHtml, { splitBr: false });
}

function dataUrlToFile(dataUrl: string, filename: string): File {
  const [header, b64] = dataUrl.split(",");
  const mimeMatch = header.match(/data:([^;]+)/);
  const mime = mimeMatch ? mimeMatch[1] : "image/png";
  const binStr = atob(b64 || "");
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i += 1) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return new File([bytes], filename, { type: mime });
}

export interface MirrorImagesResult {
  html: string;
  mirroredCount: number;
  failedCount: number;
  attachmentCount: number;
  replacements: Array<{ oldSrc: string; newSrc: string }>;
}

export async function mirrorAndUploadImagesInHtml(
  html: string,
  client: SupabaseClient | null
): Promise<MirrorImagesResult> {
  if (!html || typeof window === "undefined" || typeof DOMParser === "undefined") {
    return {
      html,
      mirroredCount: 0,
      failedCount: 0,
      attachmentCount: 0,
      replacements: [],
    };
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  const imgs = Array.from(doc.querySelectorAll("img"));

  let mirroredCount = 0;
  let failedCount = 0;
  let attachmentCount = 0;
  const replacements: Array<{ oldSrc: string; newSrc: string }> = [];

  for (const img of imgs) {
    const src = (img.getAttribute("src") || "").trim();
    if (!src) continue;

    if (src.includes("supabase.co/storage/v1/object/public/note-images")) {
      continue;
    }

    if (
      src.startsWith("attachment:") ||
      src.startsWith("notion-file-block://") ||
      src.startsWith("blob:")
    ) {
      img.setAttribute("data-notion-attachment", "true");
      if (!img.getAttribute("data-filename")) {
        img.setAttribute(
          "data-filename",
          parseImageFilename(src, img.getAttribute("alt"))
        );
      }
      attachmentCount += 1;
      continue;
    }

    if (src.startsWith("data:image/")) {
      if (client && src.length > 30000) {
        try {
          const filename = parseImageFilename(src, img.getAttribute("alt"));
          const file = dataUrlToFile(src, filename);
          const publicUrl = await uploadNoteImage(client, file);
          img.setAttribute("src", publicUrl);
          replacements.push({ oldSrc: src, newSrc: publicUrl });
          mirroredCount += 1;
        } catch {
          // Keep inline dataUrl fallback
        }
      }
      continue;
    }

    if (src.startsWith("http://") || src.startsWith("https://")) {
      try {
        const res = await fetch("/api/mirror-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: src }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          dataUrl?: string;
          ext?: string;
        };
        if (res.ok && data.ok && data.dataUrl) {
          let finalUrl = data.dataUrl;
          if (client) {
            try {
              const file = dataUrlToFile(
                data.dataUrl,
                `notion_${Date.now()}.${data.ext || "png"}`
              );
              finalUrl = await uploadNoteImage(client, file);
            } catch {
              finalUrl = data.dataUrl;
            }
          }
          img.setAttribute("src", finalUrl);
          img.removeAttribute("data-notion-attachment");
          replacements.push({ oldSrc: src, newSrc: finalUrl });
          mirroredCount += 1;
        } else {
          failedCount += 1;
        }
      } catch {
        failedCount += 1;
      }
    }
  }

  return {
    html: doc.body.innerHTML.trim(),
    mirroredCount,
    failedCount,
    attachmentCount,
    replacements,
  };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Không đọc được ảnh từ file."));
    reader.readAsDataURL(blob);
  });
}

async function parseNotionZipToHtml(
  file: File,
  client: SupabaseClient | null
): Promise<string> {
  const { default: JSZip } = await import("jszip");
  type ZipObject = Awaited<ReturnType<typeof JSZip.loadAsync>>["files"][string];
  const zip = await JSZip.loadAsync(file);
  const imageEntries = new Map<string, ZipObject>();
  let mainHtmlEntry: ZipObject | null = null;
  let mainMdEntry: ZipObject | null = null;

  zip.forEach((relativePath, entry) => {
    if (entry.dir) return;
    const lower = relativePath.toLowerCase();
    if (/\.(png|jpe?g|webp|gif|svg)$/.test(lower)) {
      const normalized = decodeURIComponent(lower).replace(/^\.\//, "");
      const basename = normalized.split("/").pop() || normalized;
      imageEntries.set(normalized, entry);
      if (!imageEntries.has(basename)) {
        imageEntries.set(basename, entry);
      }
    } else if (!mainHtmlEntry && /\.(html|htm)$/.test(lower)) {
      mainHtmlEntry = entry;
    } else if (!mainMdEntry && /\.(md|markdown)$/.test(lower)) {
      mainMdEntry = entry;
    }
  });

  let rawHtml = "";
  if (mainHtmlEntry) {
    const htmlText = await (mainHtmlEntry as ZipObject).async("string");
    rawHtml = sanitizePastedHtml(htmlText);
  } else if (mainMdEntry) {
    const mdText = await (mainMdEntry as ZipObject).async("string");
    rawHtml = sanitizePastedHtml(markdownToHtml(mdText));
  } else {
    throw new Error(
      "File .zip không chứa file .html hoặc .md từ Notion Export."
    );
  }

  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return rawHtml;
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, "text/html");
  const imgs = Array.from(doc.querySelectorAll("img"));

  for (const img of imgs) {
    const src = (img.getAttribute("src") || "").trim();
    if (!src || src.startsWith("http") || src.startsWith("data:")) continue;
    const decoded = decodeURIComponent(src.split("?")[0] || "")
      .toLowerCase()
      .replace(/^\.\//, "");
    const base = decoded.split("/").pop() || decoded;
    const entry = imageEntries.get(decoded) || imageEntries.get(base);
    if (!entry) continue;

    const blob = await entry.async("blob");
    const ext = base.split(".").pop() || "png";
    const imgFile = new File([blob], base || `notion.${ext}`, {
      type: blob.type || `image/${ext === "jpg" ? "jpeg" : ext}`,
    });

    let finalUrl = "";
    if (client) {
      try {
        finalUrl = await uploadNoteImage(client, imgFile);
      } catch {
        finalUrl = await blobToDataUrl(blob);
      }
    } else {
      finalUrl = await blobToDataUrl(blob);
    }

    img.setAttribute("src", finalUrl);
    img.removeAttribute("data-notion-attachment");
  }

  const mirrored = await mirrorAndUploadImagesInHtml(
    doc.body.innerHTML.trim(),
    client
  );
  return mirrored.html;
}

export async function parseUploadedFileToHtml(
  file: File,
  client: SupabaseClient | null = null
): Promise<string> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";

  if (ext === "zip") {
    return parseNotionZipToHtml(file, client);
  }

  if (ext === "docx") {
    const mammoth = await import("mammoth");
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.convertToHtml({ arrayBuffer });
    return sanitizePastedHtml(result.value || "");
  }

  if (ext === "html" || ext === "htm") {
    const text = await file.text();
    const cleaned = sanitizePastedHtml(text);
    const mirrored = await mirrorAndUploadImagesInHtml(cleaned, client);
    return mirrored.html;
  }

  if (ext === "md" || ext === "markdown" || ext === "txt") {
    const text = await file.text();
    return sanitizePastedHtml(markdownToHtml(text));
  }

  throw new Error(
    "Định dạng file chưa hỗ trợ. Vui lòng chọn file .zip (Notion Export), .docx, .html, .md hoặc .txt."
  );
}

const NUMBERED_HEADING_RE =
  /^(?:[IVX]{1,4}\.|[0-9]{1,2}(?:\.[0-9]{1,2})?\.|Phần\s+[0-9IVX]+[:.]|Chương\s+[0-9IVX]+[:.])\s+\S+/i;

function isHeadingParagraph(el: Element): string | null {
  const tag = el.tagName.toUpperCase();
  if (tag === "H1" || tag === "H2") {
    const text = (el.textContent || "").trim();
    return text || null;
  }
  if (tag === "P") {
    const text = (el.textContent || "").trim();
    if (!text || text.length > 110) return null;
    if (NUMBERED_HEADING_RE.test(text)) {
      return text;
    }
    const firstChild = el.firstElementChild;
    if (
      el.children.length === 1 &&
      firstChild &&
      (firstChild.tagName === "STRONG" || firstChild.tagName === "B") &&
      (firstChild.textContent || "").trim() === text &&
      text.length <= 80 &&
      !text.endsWith(".")
    ) {
      return text;
    }
  }
  return null;
}

export function splitHtmlIntoToggleSections(
  cleanHtml: string
): Array<{ title: string; contentHtml: string }> {
  const trimmed = cleanHtml.trim();
  if (!trimmed) return [];

  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return [{ title: "Nội dung bài học", contentHtml: trimmed }];
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(trimmed, "text/html");
  const children = Array.from(doc.body.children);

  if (children.length === 0) {
    return [{ title: "Nội dung bài học", contentHtml: trimmed }];
  }

  const hasMajorHeadings = children.some((c) => {
    const t = c.tagName.toUpperCase();
    return t === "H1" || t === "H2";
  });

  const sections: Array<{ title: string; parts: string[] }> = [];
  let current: { title: string; parts: string[] } | null = null;

  for (const child of children) {
    // Only promote top-level <details> into top-level sections when there are NO H1/H2 headings
    if (child.tagName.toUpperCase() === "DETAILS" && !hasMajorHeadings) {
      const summary = child.querySelector("summary");
      const title = (summary?.textContent || "Mục chi tiết").trim();
      const bodyDiv = child.querySelector(":scope > div[data-toggle-content]");
      let bodyHtml = "";
      if (bodyDiv) {
        bodyHtml = bodyDiv.innerHTML.trim();
      } else {
        const clone = child.cloneNode(true) as Element;
        clone.querySelector("summary")?.remove();
        bodyHtml = clone.innerHTML.trim();
      }
      sections.push({ title, parts: [bodyHtml] });
      current = null;
      continue;
    }

    const headingTitle = isHeadingParagraph(child);
    if (headingTitle) {
      current = { title: headingTitle, parts: [] };
      sections.push(current);
      continue;
    }

    if (!current) {
      current = { title: "Tổng quan", parts: [] };
      sections.push(current);
    }
    current.parts.push(child.outerHTML);
  }

  const result = sections
    .map((s) => ({
      title: s.title,
      contentHtml: s.parts.filter(Boolean).join(""),
    }))
    .filter((s) => s.title || s.contentHtml);

  if (result.length === 0) {
    return [{ title: "Nội dung bài học", contentHtml: trimmed }];
  }

  return result;
}

function htmlToPlainLines(html: string): string[] {
  if (!html) return [];
  const text = html
    .replace(/<\/(p|li|h1|h2|h3|h4|tr|div|blockquote|summary)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

  return text
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export function summarizeHtmlDiff(prevHtml: string, nextHtml: string): string {
  const prevLines = htmlToPlainLines(prevHtml);
  const nextLines = htmlToPlainLines(nextHtml);

  const prevWords = prevLines.join(" ").split(/\s+/).filter(Boolean).length;
  const nextWords = nextLines.join(" ").split(/\s+/).filter(Boolean).length;

  if (prevLines.length === 0 && nextLines.length > 0) {
    return `Thêm mới nội dung (${nextWords} từ)`;
  }
  if (nextLines.length === 0) {
    return "Xóa nội dung mục";
  }

  const prevSet = new Set(prevLines);
  const addedLines = nextLines.filter((l) => !prevSet.has(l));

  if (addedLines.length === 1) {
    const snippet =
      addedLines[0].length > 55
        ? `${addedLines[0].slice(0, 55)}…`
        : addedLines[0];
    return `Cập nhật ý: "${snippet}"`;
  }

  if (addedLines.length > 1) {
    const firstSnippet =
      addedLines[0].length > 42
        ? `${addedLines[0].slice(0, 42)}…`
        : addedLines[0];
    const delta = nextWords - prevWords;
    const deltaText = delta > 0 ? `+${delta} từ` : `${delta} từ`;
    return `Sửa ${addedLines.length} ý (${deltaText}): "${firstSnippet}"`;
  }

  const delta = nextWords - prevWords;
  return delta === 0
    ? "Định dạng lại nội dung"
    : `Chỉnh sửa nội dung (${delta > 0 ? `+${delta}` : delta} từ)`;
}

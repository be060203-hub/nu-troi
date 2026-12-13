"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Bold,
  Check,
  CopyPlus,
  Download,
  FileCode2,
  Maximize2,
  MousePointerClick,
  Pencil,
  Save,
  Trash2,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

export function encodeHtmlBase64(html: string): string {
  if (!html) return "";
  try {
    const bytes = new TextEncoder().encode(html);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  } catch {
    return "";
  }
}

export function decodeHtmlBase64(b64: string): string {
  if (!b64) return "";
  try {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder("utf-8").decode(bytes);
  } catch {
    return b64;
  }
}

export interface HtmlDiagramBlockProps {
  title: string;
  height: number;
  encodedHtml: string;
  selected?: boolean;
  onUpdate: (attrs: {
    title?: string;
    height?: number;
    encodedHtml?: string;
  }) => void;
  onDelete: () => void;
}

const TEXT_SWATCHES = [
  "#0f172a",
  "#1e40af",
  "#047857",
  "#b91c1c",
  "#7c3aed",
  "#ffffff",
];

const BG_SWATCHES = [
  "#ffffff",
  "#eff6ff",
  "#ecfdf5",
  "#fef3c7",
  "#ffe4e6",
  "#f3e8ff",
];

const HEIGHT_PRESETS = [400, 540, 700, 880];

function isSvgElement(el: Element | null): el is SVGElement {
  return Boolean(el && el.namespaceURI === "http://www.w3.org/2000/svg");
}

function isSvgTextElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  return tag === "text" || tag === "tspan";
}

function rgbToHex(color: string, fallback = "#0f172a"): string {
  if (!color) return fallback;
  const trimmed = color.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    return (
      "#" +
      trimmed[1] +
      trimmed[1] +
      trimmed[2] +
      trimmed[2] +
      trimmed[3] +
      trimmed[3]
    );
  }
  const m = trimmed.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!m) return fallback;
  const toHex = (n: string) =>
    Math.max(0, Math.min(255, Number(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(m[1])}${toHex(m[2])}${toHex(m[3])}`;
}

function getEditableText(el: Element): string {
  if (isSvgTextElement(el)) {
    return (el.textContent || "").trim();
  }
  // If element has simple text (no nested complex block children), return textContent
  const hasBlockChildren = Array.from(el.children).some((c) =>
    /^(div|section|article|table|ul|ol|svg|header|footer|main)$/i.test(c.tagName)
  );
  if (!hasBlockChildren) {
    return (el.textContent || "").trim();
  }
  // Otherwise grab direct text nodes
  const direct = Array.from(el.childNodes)
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent || "")
    .join("")
    .trim();
  return direct;
}

function setEditableText(el: Element, value: string): void {
  if (isSvgTextElement(el)) {
    const tspans = el.querySelectorAll("tspan");
    if (tspans.length === 1 && el.tagName.toLowerCase() === "text") {
      tspans[0].textContent = value;
    } else {
      el.textContent = value;
    }
    return;
  }
  const hasBlockChildren = Array.from(el.children).some((c) =>
    /^(div|section|article|table|ul|ol|svg|header|footer|main)$/i.test(c.tagName)
  );
  if (!hasBlockChildren && el.children.length === 0) {
    el.textContent = value;
    return;
  }
  const textNode = Array.from(el.childNodes).find(
    (n) => n.nodeType === Node.TEXT_NODE && (n.textContent || "").trim().length > 0
  );
  if (textNode) {
    textNode.textContent = value;
  } else if (!hasBlockChildren) {
    el.textContent = value;
  } else {
    el.prepend(el.ownerDocument.createTextNode(value));
  }
}

export function HtmlDiagramBlock({
  title,
  height,
  encodedHtml,
  selected,
  onUpdate,
  onDelete,
}: HtmlDiagramBlockProps) {
  const rawHtml = useMemo(() => decodeHtmlBase64(encodedHtml), [encodedHtml]);

  const [visualEditMode, setVisualEditMode] = useState(false);
  const [editSessionHtml, setEditSessionHtml] = useState("");
  const [fullscreen, setFullscreen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  // Selected element state inside visual editor
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedIsSvg, setSelectedIsSvg] = useState(false);
  const [selectedIsSvgText, setSelectedIsSvgText] = useState(false);
  const [elemText, setElemText] = useState("");
  const [elemTextColor, setElemTextColor] = useState("#0f172a");
  const [elemBgColor, setElemBgColor] = useState("#ffffff");
  const [elemBorderColor, setElemBorderColor] = useState("#94a3b8");
  const [elemFontSize, setElemFontSize] = useState<number>(14);
  const [elemBold, setElemBold] = useState(false);
  const [undoCount, setUndoCount] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const selectedElRef = useRef<Element | null>(null);
  const undoStackRef = useRef<string[]>([]);

  const handleLoadHtmlFile = async (file: File) => {
    if (!file) return;
    const text = await file.text();
    if (!text.trim()) return;
    const cleanTitle = file.name.replace(/\.(html?|htm)$/i, "");
    const nextTitle =
      !title || title === "Sơ đồ HTML" ? cleanTitle : title;
    onUpdate({
      encodedHtml: encodeHtmlBase64(text),
      title: nextTitle,
    });
    setVisualEditMode(false);
  };

  const handleDownloadHtml = () => {
    if (!rawHtml) return;
    const blob = new Blob([rawHtml], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = (title || "so-do-html")
      .toLowerCase()
      .replace(/[^a-z0-9\u00C0-\u1EF9]+/gi, "-")
      .replace(/^-|-$/g, "");
    a.href = url;
    a.download = `${safeName || "so-do-html"}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const serializeCleanIframeHtml = useCallback((): string | null => {
    const doc = iframeRef.current?.contentDocument;
    if (!doc || !doc.documentElement) return null;
    const clone = doc.documentElement.cloneNode(true) as HTMLElement;
    clone.querySelectorAll("style[data-nt-editor-style]").forEach((s) => s.remove());
    clone.querySelectorAll("[data-nt-selected]").forEach((el) => {
      el.removeAttribute("data-nt-selected");
    });
    clone.querySelectorAll("[data-nt-hover]").forEach((el) => {
      el.removeAttribute("data-nt-hover");
    });
    clone.querySelectorAll("[data-nt-editable]").forEach((el) => {
      el.removeAttribute("data-nt-editable");
      el.removeAttribute("contenteditable");
    });
    return `<!DOCTYPE html>\n${clone.outerHTML}`;
  }, []);

  const pushUndoSnapshot = useCallback(() => {
    const snap = serializeCleanIframeHtml();
    if (!snap) return;
    undoStackRef.current.push(snap);
    if (undoStackRef.current.length > 25) {
      undoStackRef.current.shift();
    }
    setUndoCount(undoStackRef.current.length);
  }, [serializeCleanIframeHtml]);

  const syncInspectorFromElement = useCallback((el: Element | null) => {
    selectedElRef.current = el;
    if (!el) {
      setSelectedTag(null);
      return;
    }
    const win = el.ownerDocument?.defaultView;
    const cs = win ? win.getComputedStyle(el) : null;
    const svg = isSvgElement(el);
    const svgTxt = isSvgTextElement(el);

    setSelectedTag(el.tagName.toLowerCase());
    setSelectedIsSvg(svg);
    setSelectedIsSvgText(svgTxt);
    setElemText(getEditableText(el));

    if (svg) {
      if (svgTxt) {
        setElemTextColor(rgbToHex(cs?.fill || el.getAttribute("fill") || "", "#0f172a"));
      } else {
        setElemBgColor(rgbToHex(cs?.fill || el.getAttribute("fill") || "", "#eff6ff"));
      }
      setElemBorderColor(
        rgbToHex(cs?.stroke || el.getAttribute("stroke") || "", "#64748b")
      );
    } else {
      setElemTextColor(rgbToHex(cs?.color || "", "#0f172a"));
      setElemBgColor(rgbToHex(cs?.backgroundColor || "", "#ffffff"));
      setElemBorderColor(rgbToHex(cs?.borderColor || "", "#cbd5e1"));
    }

    const fs = cs ? parseFloat(cs.fontSize) : 14;
    setElemFontSize(Number.isFinite(fs) ? Math.round(fs) : 14);
    const fw = cs?.fontWeight || "400";
    setElemBold(fw === "bold" || Number(fw) >= 600);
  }, []);

  const attachVisualEditorToIframe = useCallback(() => {
    if (!visualEditMode) return;
    const iframe = iframeRef.current;
    const doc = iframe?.contentDocument;
    if (!doc || !doc.body) return;

    // Inject lightweight highlight style for direct editing
    if (!doc.querySelector("style[data-nt-editor-style]")) {
      const style = doc.createElement("style");
      style.setAttribute("data-nt-editor-style", "true");
      style.textContent = `
        [data-nt-hover="true"] {
          outline: 1.5px dashed #38bdf8 !important;
          outline-offset: 2px !important;
          cursor: pointer !important;
        }
        [data-nt-selected="true"] {
          outline: 2.5px solid #2563eb !important;
          outline-offset: 2px !important;
        }
      `;
      (doc.head || doc.documentElement).appendChild(style);
    }

    let hoveredEl: Element | null = null;

    const handleMouseOver = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target || target === doc.body || target === doc.documentElement) return;
      if (hoveredEl && hoveredEl !== target) {
        hoveredEl.removeAttribute("data-nt-hover");
      }
      hoveredEl = target;
      target.setAttribute("data-nt-hover", "true");
    };

    const handleMouseOut = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (target) target.removeAttribute("data-nt-hover");
    };

    const handleClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target || target === doc.body || target === doc.documentElement) return;
      e.preventDefault();
      e.stopPropagation();

      if (selectedElRef.current && selectedElRef.current !== target) {
        selectedElRef.current.removeAttribute("data-nt-selected");
        if (selectedElRef.current.getAttribute("data-nt-editable") === "true") {
          selectedElRef.current.removeAttribute("contenteditable");
          selectedElRef.current.removeAttribute("data-nt-editable");
        }
      }

      target.setAttribute("data-nt-selected", "true");
      syncInspectorFromElement(target);
    };

    const handleDblClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || target === doc.body || target === doc.documentElement) return;
      if (isSvgElement(target)) return; // SVG text is edited cleanly via toolbar input
      e.preventDefault();
      e.stopPropagation();
      pushUndoSnapshot();
      target.setAttribute("contenteditable", "true");
      target.setAttribute("data-nt-editable", "true");
      target.focus();
    };

    const handleInput = () => {
      if (selectedElRef.current) {
        setElemText(getEditableText(selectedElRef.current));
      }
    };

    doc.addEventListener("mouseover", handleMouseOver, true);
    doc.addEventListener("mouseout", handleMouseOut, true);
    doc.addEventListener("click", handleClick, true);
    doc.addEventListener("dblclick", handleDblClick, true);
    doc.addEventListener("input", handleInput, true);

    return () => {
      doc.removeEventListener("mouseover", handleMouseOver, true);
      doc.removeEventListener("mouseout", handleMouseOut, true);
      doc.removeEventListener("click", handleClick, true);
      doc.removeEventListener("dblclick", handleDblClick, true);
      doc.removeEventListener("input", handleInput, true);
    };
  }, [visualEditMode, pushUndoSnapshot, syncInspectorFromElement]);

  useEffect(() => {
    if (!visualEditMode) return;
    const cleanup = attachVisualEditorToIframe();
    return () => {
      if (cleanup) cleanup();
    };
  }, [visualEditMode, editSessionHtml, attachVisualEditorToIframe]);

  const enterVisualEdit = () => {
    undoStackRef.current = [];
    setUndoCount(0);
    setSelectedTag(null);
    selectedElRef.current = null;
    setEditSessionHtml(rawHtml);
    setVisualEditMode(true);
  };

  const cancelVisualEdit = () => {
    setVisualEditMode(false);
    setSelectedTag(null);
    selectedElRef.current = null;
    undoStackRef.current = [];
    setUndoCount(0);
  };

  const saveVisualEdit = () => {
    const clean = serializeCleanIframeHtml();
    if (clean) {
      onUpdate({ encodedHtml: encodeHtmlBase64(clean) });
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2200);
    }
    setVisualEditMode(false);
    setSelectedTag(null);
    selectedElRef.current = null;
    undoStackRef.current = [];
    setUndoCount(0);
  };

  const handleUndo = () => {
    const prev = undoStackRef.current.pop();
    setUndoCount(undoStackRef.current.length);
    if (!prev) return;
    selectedElRef.current = null;
    setSelectedTag(null);
    setEditSessionHtml(prev);
  };

  const applyTextChange = (val: string) => {
    const el = selectedElRef.current;
    if (!el) return;
    setElemText(val);
    setEditableText(el, val);
  };

  const applyTextColor = (color: string) => {
    const el = selectedElRef.current;
    if (!el) return;
    pushUndoSnapshot();
    setElemTextColor(color);
    if (isSvgElement(el)) {
      el.setAttribute("fill", color);
      (el as SVGElement).style.fill = color;
    } else {
      (el as HTMLElement).style.color = color;
    }
  };

  const applyBgColor = (color: string) => {
    const el = selectedElRef.current;
    if (!el) return;
    pushUndoSnapshot();
    setElemBgColor(color);
    if (isSvgElement(el)) {
      el.setAttribute("fill", color);
      (el as SVGElement).style.fill = color;
    } else {
      (el as HTMLElement).style.backgroundColor = color;
    }
  };

  const applyBorderColor = (color: string) => {
    const el = selectedElRef.current;
    if (!el) return;
    pushUndoSnapshot();
    setElemBorderColor(color);
    if (isSvgElement(el)) {
      el.setAttribute("stroke", color);
      (el as SVGElement).style.stroke = color;
    } else {
      (el as HTMLElement).style.borderColor = color;
    }
  };

  const stepFontSize = (delta: number) => {
    const el = selectedElRef.current;
    if (!el) return;
    pushUndoSnapshot();
    const next = Math.max(8, Math.min(72, elemFontSize + delta));
    setElemFontSize(next);
    (el as HTMLElement | SVGElement).style.fontSize = `${next}px`;
  };

  const toggleBold = () => {
    const el = selectedElRef.current;
    if (!el) return;
    pushUndoSnapshot();
    const next = !elemBold;
    setElemBold(next);
    (el as HTMLElement | SVGElement).style.fontWeight = next ? "700" : "400";
  };

  const duplicateSelected = () => {
    const el = selectedElRef.current;
    if (!el || !el.parentElement) return;
    pushUndoSnapshot();
    const clone = el.cloneNode(true) as Element;
    clone.removeAttribute("data-nt-selected");
    clone.removeAttribute("data-nt-hover");
    if (isSvgElement(clone)) {
      const existing = clone.getAttribute("transform") || "";
      clone.setAttribute("transform", `${existing} translate(20, 20)`.trim());
    }
    el.parentElement.insertBefore(clone, el.nextSibling);
  };

  const deleteSelected = () => {
    const el = selectedElRef.current;
    if (!el || !el.parentElement) return;
    pushUndoSnapshot();
    el.remove();
    selectedElRef.current = null;
    setSelectedTag(null);
  };

  return (
    <div
      contentEditable={false}
      className={cn(
        "my-3 overflow-hidden rounded-2xl border bg-white shadow-sm transition dark:bg-slate-900",
        selected
          ? "border-surgical-500 ring-2 ring-surgical-500/20"
          : "border-slate-200 dark:border-slate-700"
      )}
    >
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".html,.htm"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleLoadHtmlFile(f);
          e.target.value = "";
        }}
      />

      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/70">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300">
            <FileCode2 className="h-3.5 w-3.5" />
          </span>
          <input
            type="text"
            value={title}
            onChange={(e) => onUpdate({ title: e.target.value })}
            placeholder="Tên sơ đồ HTML..."
            className="min-w-0 flex-1 bg-transparent text-xs font-bold text-slate-800 outline-none placeholder:text-slate-400 focus:underline dark:text-slate-100"
          />
          {savedToast && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
              <Check className="h-3 w-3" /> Đã lưu sơ đồ
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {rawHtml && !visualEditMode && (
            <button
              type="button"
              onClick={enterVisualEdit}
              className="inline-flex items-center gap-1 rounded-lg bg-surgical-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm hover:bg-surgical-700"
            >
              <Pencil className="h-3 w-3" />
              Sửa trực tiếp trên sơ đồ
            </button>
          )}
          {visualEditMode && (
            <>
              <button
                type="button"
                disabled={undoCount === 0}
                onClick={handleUndo}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                title="Hoàn tác thao tác vừa sửa"
              >
                <Undo2 className="h-3 w-3" />
                Hoàn tác
              </button>
              <button
                type="button"
                onClick={saveVisualEdit}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm hover:bg-emerald-700"
              >
                <Save className="h-3 w-3" />
                Lưu sơ đồ
              </button>
              <button
                type="button"
                onClick={cancelVisualEdit}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                Hủy
              </button>
            </>
          )}

          {rawHtml && !visualEditMode && (
            <>
              <select
                value={height}
                onChange={(e) => onUpdate({ height: Number(e.target.value) })}
                title="Chiều cao khung sơ đồ"
                className="rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-[11px] font-medium text-slate-600 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                {HEIGHT_PRESETS.map((h) => (
                  <option key={h} value={h}>
                    Cao {h}px
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Thay bằng file sơ đồ .html khác"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <Upload className="h-3 w-3" />
                Đổi file
              </button>
              <button
                type="button"
                onClick={() => setFullscreen(true)}
                title="Xem toàn màn hình"
                className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleDownloadHtml}
                title="Tải về file .html"
                className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onDelete}
            title="Xóa khối sơ đồ"
            className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Visual Direct Editor Toolbar */}
      {visualEditMode && (
        <div className="border-b border-sky-200 bg-sky-50/90 px-3 py-2 text-xs dark:border-sky-900 dark:bg-sky-950/50">
          {!selectedTag ? (
            <div className="flex items-center gap-2 text-[11px] font-medium text-sky-800 dark:text-sky-200">
              <MousePointerClick className="h-4 w-4 shrink-0 text-sky-600" />
              <span>
                Bấm trực tiếp vào bất kỳ <strong>chữ, ô, hộp hoặc hình khối</strong> nào trên sơ đồ bên dưới để chỉnh sửa trực quan (click đúp vào chữ HTML để gõ trực tiếp). Sau khi xong, bấm <strong>Lưu sơ đồ</strong>.
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-md bg-sky-600 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                {selectedTag}
              </span>

              {/* Text editor */}
              <input
                type="text"
                value={elemText}
                onFocus={() => pushUndoSnapshot()}
                onChange={(e) => applyTextChange(e.target.value)}
                placeholder="Sửa nội dung chữ..."
                className="min-w-[160px] flex-1 rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-xs text-slate-900 outline-none focus:border-sky-500 dark:border-sky-800 dark:bg-slate-900 dark:text-white"
              />

              {/* Text color (HTML or SVG text) */}
              {(!selectedIsSvg || selectedIsSvgText) && (
                <div className="flex items-center gap-1" title="Màu chữ">
                  <span className="text-[10px] font-semibold text-slate-500">Chữ:</span>
                  {TEXT_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => applyTextColor(c)}
                      className="h-4 w-4 rounded-full border border-slate-300 transition hover:scale-110"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input
                    type="color"
                    value={elemTextColor}
                    onChange={(e) => applyTextColor(e.target.value)}
                    className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                </div>
              )}

              {/* Fill / Background color */}
              {(!selectedIsSvg || !selectedIsSvgText) && (
                <div className="flex items-center gap-1" title="Màu nền / Tô khối">
                  <span className="text-[10px] font-semibold text-slate-500">Nền:</span>
                  {BG_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => applyBgColor(c)}
                      className="h-4 w-4 rounded border border-slate-300 transition hover:scale-110"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input
                    type="color"
                    value={elemBgColor}
                    onChange={(e) => applyBgColor(e.target.value)}
                    className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                </div>
              )}

              {/* Border / Stroke color */}
              <div className="flex items-center gap-1" title="Màu viền / Nét vẽ">
                <span className="text-[10px] font-semibold text-slate-500">Viền:</span>
                <input
                  type="color"
                  value={elemBorderColor}
                  onChange={(e) => applyBorderColor(e.target.value)}
                  className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                />
              </div>

              {/* Font size & Bold */}
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-1 py-0.5 dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => stepFontSize(-2)}
                  className="rounded px-1.5 py-0.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  title="Giảm cỡ chữ"
                >
                  A-
                </button>
                <span className="font-mono text-[10px] text-slate-500">
                  {elemFontSize}
                </span>
                <button
                  type="button"
                  onClick={() => stepFontSize(2)}
                  className="rounded px-1.5 py-0.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  title="Tăng cỡ chữ"
                >
                  A+
                </button>
                <button
                  type="button"
                  onClick={toggleBold}
                  className={cn(
                    "rounded p-1 transition",
                    elemBold
                      ? "bg-sky-600 text-white"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  )}
                  title="In đậm"
                >
                  <Bold className="h-3 w-3" />
                </button>
              </div>

              {/* Duplicate & Delete element */}
              <button
                type="button"
                onClick={duplicateSelected}
                title="Nhân đôi phần tử đang chọn"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <CopyPlus className="h-3 w-3" />
                Nhân đôi
              </button>
              <button
                type="button"
                onClick={deleteSelected}
                title="Xóa phần tử đang chọn khỏi sơ đồ"
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <Trash2 className="h-3 w-3" />
                Xóa ô này
              </button>
            </div>
          )}
        </div>
      )}

      {/* Body: Upload dropzone OR Interactive Iframe */}
      {!rawHtml ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingFile(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleLoadHtmlFile(file);
          }}
          className={cn(
            "flex flex-col items-center justify-center gap-2.5 p-8 text-center transition",
            isDraggingFile
              ? "bg-sky-50 dark:bg-sky-950/40"
              : "bg-slate-50/40 dark:bg-slate-950/30"
          )}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-100 text-sky-600 dark:bg-sky-900/50 dark:text-sky-300">
            <Upload className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
              Tải lên sơ đồ định dạng .html
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Kéo thả file <code>.html</code> vào đây hoặc bấm nút chọn file — sau khi tải lên bạn có thể bấm trực tiếp vào chữ &amp; ô trên sơ đồ để sửa mà không cần đụng code.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-surgical-700"
          >
            <Upload className="h-3.5 w-3.5" />
            Chọn file sơ đồ (.html)
          </button>
        </div>
      ) : (
        <div className="relative bg-white">
          <iframe
            ref={iframeRef}
            title={title || "Sơ đồ HTML"}
            srcDoc={visualEditMode ? editSessionHtml : rawHtml}
            onLoad={() => {
              if (visualEditMode) attachVisualEditorToIframe();
            }}
            sandbox="allow-same-origin allow-scripts"
            style={{ height: `${height || 540}px` }}
            className="block w-full border-0 bg-white"
          />
        </div>
      )}

      {/* Fullscreen Preview Modal */}
      {fullscreen &&
        rawHtml &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[120] flex flex-col bg-slate-950/85 p-3 backdrop-blur-sm sm:p-5">
            <div className="mb-2 flex items-center justify-between rounded-xl bg-slate-900 px-4 py-2.5 text-white">
              <div className="flex items-center gap-2 text-xs font-bold">
                <FileCode2 className="h-4 w-4 text-sky-400" />
                <span>{title || "Sơ đồ HTML"}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadHtml}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Tải về .html
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreen(false)}
                  className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <iframe
              title={title || "Sơ đồ HTML toàn màn hình"}
              srcDoc={rawHtml}
              sandbox="allow-same-origin allow-scripts"
              className="flex-1 w-full rounded-xl border border-slate-700 bg-white"
            />
          </div>,
          document.body
        )}
    </div>
  );
}

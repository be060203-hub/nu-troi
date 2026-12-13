"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  Bold,
  Check,
  Circle,
  CopyPlus,
  Download,
  FileCode2,
  Italic,
  Layers,
  Maximize2,
  Minimize2,
  MousePointerClick,
  Pencil,
  Redo2,
  RotateCcw,
  Square,
  StickyNote,
  Trash2,
  Type,
  Underline,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  applyGlobalFontToDocument,
  applyMedicalAutoReplace,
  DIAGRAM_FONTS,
  ensureVietnameseFontsInHtml,
  MEDICAL_SYMBOLS,
  normalizeFontNameToId,
} from "@/lib/medicalSymbols";
import {
  applyElementTransform,
  attachPowerPointCanvas,
  getEditableText,
  insertDiagramElement,
  isSvgElement,
  isSvgTextElement,
  parseElementTransform,
  resetElementTransform,
  rgbToHex,
  setEditableText,
  type DiagramShapeKind,
  type PowerPointCanvasController,
} from "@/lib/diagramCanvasEngine";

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

export function HtmlDiagramBlock({
  title,
  height,
  encodedHtml,
  selected,
  onUpdate,
  onDelete,
}: HtmlDiagramBlockProps) {
  const rawHtml = useMemo(
    () => ensureVietnameseFontsInHtml(decodeHtmlBase64(encodedHtml)),
    [encodedHtml]
  );

  const [visualEditMode, setVisualEditMode] = useState(false);
  const [editFullscreen, setEditFullscreen] = useState(false);
  const [editSessionHtml, setEditSessionHtml] = useState("");
  const [editSessionVersion, setEditSessionVersion] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [symbolMenuOpen, setSymbolMenuOpen] = useState(false);
  const [diagramFontId, setDiagramFontId] = useState<string>("be-vietnam-pro");

  // Selected element state inside visual editor
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedIsSvg, setSelectedIsSvg] = useState(false);
  const [selectedIsSvgText, setSelectedIsSvgText] = useState(false);
  const [selectedIsArrow, setSelectedIsArrow] = useState(false);
  const [canSelectParent, setCanSelectParent] = useState(false);
  const [elemText, setElemText] = useState("");
  const [elemTextColor, setElemTextColor] = useState("#0f172a");
  const [elemBgColor, setElemBgColor] = useState("#ffffff");
  const [elemBorderColor, setElemBorderColor] = useState("#94a3b8");
  const [elemFontSize, setElemFontSize] = useState<number>(14);
  const [elemFontId, setElemFontId] = useState<string>("be-vietnam-pro");
  const [elemBold, setElemBold] = useState(false);
  const [elemItalic, setElemItalic] = useState(false);
  const [elemUnderline, setElemUnderline] = useState(false);
  const [elemAlign, setElemAlign] = useState<"left" | "center" | "right">("left");
  const [undoCount, setUndoCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const selectedElRef = useRef<Element | null>(null);
  const canvasCtrlRef = useRef<PowerPointCanvasController | null>(null);
  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedHtmlRef = useRef<string>("");
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  const handleLoadHtmlFile = async (file: File) => {
    if (!file) return;
    const text = await file.text();
    if (!text.trim()) return;
    const fixedHtml = ensureVietnameseFontsInHtml(text);
    const cleanTitle = file.name.replace(/\.(html?|htm)$/i, "");
    const nextTitle =
      !title || title === "Sơ đồ HTML" ? cleanTitle : title;
    onUpdate({
      encodedHtml: encodeHtmlBase64(fixedHtml),
      title: nextTitle,
    });
    setVisualEditMode(false);
    setEditFullscreen(false);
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
    clone.querySelectorAll("[data-nt-overlay]").forEach((el) => el.remove());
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

  const flushAutoSave = useCallback(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    const clean = serializeCleanIframeHtml();
    if (!clean || clean === lastSavedHtmlRef.current) return;
    lastSavedHtmlRef.current = clean;
    onUpdateRef.current({ encodedHtml: encodeHtmlBase64(clean) });
    setAutoSaveStatus("saved");
  }, [serializeCleanIframeHtml]);

  const scheduleAutoSave = useCallback(() => {
    setAutoSaveStatus("saving");
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = setTimeout(() => {
      autoSaveTimerRef.current = null;
      const clean = serializeCleanIframeHtml();
      if (!clean) return;
      if (clean !== lastSavedHtmlRef.current) {
        lastSavedHtmlRef.current = clean;
        onUpdateRef.current({ encodedHtml: encodeHtmlBase64(clean) });
      }
      setAutoSaveStatus("saved");
    }, 600);
  }, [serializeCleanIframeHtml]);

  // Flush any pending auto-save on unmount
  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
        const clean = serializeCleanIframeHtml();
        if (clean && clean !== lastSavedHtmlRef.current) {
          lastSavedHtmlRef.current = clean;
          onUpdateRef.current({ encodedHtml: encodeHtmlBase64(clean) });
        }
      }
    };
  }, [serializeCleanIframeHtml]);

  const pushUndoSnapshot = useCallback(() => {
    const snap = serializeCleanIframeHtml();
    if (!snap) return;
    undoStackRef.current.push(snap);
    if (undoStackRef.current.length > 30) {
      undoStackRef.current.shift();
    }
    redoStackRef.current = [];
    setUndoCount(undoStackRef.current.length);
    setRedoCount(0);
  }, [serializeCleanIframeHtml]);

  const syncInspectorFromElement = useCallback((el: Element | null) => {
    selectedElRef.current = el;
    if (!el) {
      setSelectedTag(null);
      setCanSelectParent(false);
      setSelectedIsArrow(false);
      return;
    }
    const doc = el.ownerDocument;
    const win = doc?.defaultView;
    const cs = win ? win.getComputedStyle(el) : null;
    const svg = isSvgElement(el);
    const svgTxt = isSvgTextElement(el);
    const isArrow = el.getAttribute("data-nt-shape") === "arrow";

    setSelectedTag(isArrow ? "mũi tên" : el.tagName.toLowerCase());
    setSelectedIsSvg(svg);
    setSelectedIsSvgText(svgTxt);
    setSelectedIsArrow(isArrow);
    setCanSelectParent(
      Boolean(
        el.parentElement &&
          el.parentElement !== doc?.body &&
          el.parentElement !== doc?.documentElement
      )
    );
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
    setElemFontId(normalizeFontNameToId(cs?.fontFamily || ""));
    const fw = cs?.fontWeight || "400";
    setElemBold(fw === "bold" || Number(fw) >= 600);
    setElemItalic(cs?.fontStyle === "italic");
    setElemUnderline((cs?.textDecorationLine || "").includes("underline"));
    const ta = cs?.textAlign || "left";
    setElemAlign(ta === "center" ? "center" : ta === "right" ? "right" : "left");
  }, []);

  const handleUndo = useCallback(() => {
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    const current = serializeCleanIframeHtml();
    if (current) {
      redoStackRef.current.push(current);
      if (redoStackRef.current.length > 30) redoStackRef.current.shift();
    }
    setUndoCount(undoStackRef.current.length);
    setRedoCount(redoStackRef.current.length);
    selectedElRef.current = null;
    setSelectedTag(null);
    setEditSessionHtml(prev);
    setEditSessionVersion((v) => v + 1);
    lastSavedHtmlRef.current = prev;
    onUpdateRef.current({ encodedHtml: encodeHtmlBase64(prev) });
    setAutoSaveStatus("saved");
  }, [serializeCleanIframeHtml]);

  const handleRedo = useCallback(() => {
    const next = redoStackRef.current.pop();
    if (!next) return;
    const current = serializeCleanIframeHtml();
    if (current) {
      undoStackRef.current.push(current);
      if (undoStackRef.current.length > 30) undoStackRef.current.shift();
    }
    setUndoCount(undoStackRef.current.length);
    setRedoCount(redoStackRef.current.length);
    selectedElRef.current = null;
    setSelectedTag(null);
    setEditSessionHtml(next);
    setEditSessionVersion((v) => v + 1);
    lastSavedHtmlRef.current = next;
    onUpdateRef.current({ encodedHtml: encodeHtmlBase64(next) });
    setAutoSaveStatus("saved");
  }, [serializeCleanIframeHtml]);

  const duplicateSelected = useCallback(() => {
    const el = selectedElRef.current;
    if (!el || !el.parentElement) return;
    pushUndoSnapshot();
    const clone = el.cloneNode(true) as Element;
    clone.removeAttribute("data-nt-selected");
    clone.removeAttribute("data-nt-hover");
    clone.removeAttribute("data-nt-editable");
    clone.removeAttribute("contenteditable");
    const cur = parseElementTransform(clone);
    applyElementTransform(clone, { tx: cur.tx + 24, ty: cur.ty + 24 });
    el.parentElement.insertBefore(clone, el.nextSibling);
    canvasCtrlRef.current?.selectElement(clone);
    scheduleAutoSave();
  }, [pushUndoSnapshot, scheduleAutoSave]);

  const deleteSelected = useCallback(() => {
    const el = selectedElRef.current;
    if (!el || !el.parentElement) return;
    pushUndoSnapshot();
    el.remove();
    canvasCtrlRef.current?.selectElement(null);
    scheduleAutoSave();
  }, [pushUndoSnapshot, scheduleAutoSave]);

  const attachVisualEditorToIframe = useCallback(() => {
    if (!visualEditMode) return undefined;
    const iframe = iframeRef.current;
    const doc = iframe?.contentDocument;
    if (!doc || !doc.body) return undefined;

    canvasCtrlRef.current?.cleanup();
    const ctrl = attachPowerPointCanvas(doc, {
      onSelect: (el) => syncInspectorFromElement(el),
      onBeforeMutate: () => pushUndoSnapshot(),
      onAfterMutate: () => scheduleAutoSave(),
      onTextInput: (el) => setElemText(getEditableText(el)),
      onRequestUndo: () => handleUndo(),
      onRequestRedo: () => handleRedo(),
      onRequestDuplicate: () => duplicateSelected(),
      onRequestDelete: () => deleteSelected(),
    });
    canvasCtrlRef.current = ctrl;

    return () => {
      ctrl.cleanup();
      if (canvasCtrlRef.current === ctrl) {
        canvasCtrlRef.current = null;
      }
    };
  }, [
    visualEditMode,
    syncInspectorFromElement,
    pushUndoSnapshot,
    scheduleAutoSave,
    handleUndo,
    handleRedo,
    duplicateSelected,
    deleteSelected,
  ]);

  useEffect(() => {
    if (!visualEditMode) return;
    let rafId = 0;
    const tryAttach = () => {
      const doc = iframeRef.current?.contentDocument;
      if (doc && doc.readyState === "complete" && doc.body) {
        attachVisualEditorToIframe();
      }
    };
    rafId = requestAnimationFrame(tryAttach);
    return () => {
      cancelAnimationFrame(rafId);
      canvasCtrlRef.current?.cleanup();
      canvasCtrlRef.current = null;
    };
  }, [visualEditMode, editSessionVersion, attachVisualEditorToIframe]);

  // Refresh overlay when toggling edit fullscreen
  useEffect(() => {
    if (!visualEditMode) return;
    const timer = setTimeout(() => {
      canvasCtrlRef.current?.updateOverlay();
    }, 60);
    return () => clearTimeout(timer);
  }, [editFullscreen, visualEditMode]);

  const enterVisualEdit = () => {
    undoStackRef.current = [];
    redoStackRef.current = [];
    setUndoCount(0);
    setRedoCount(0);
    setSelectedTag(null);
    setSymbolMenuOpen(false);
    setAutoSaveStatus("idle");
    selectedElRef.current = null;
    lastSavedHtmlRef.current = rawHtml;
    setEditSessionHtml(rawHtml);
    setEditSessionVersion((v) => v + 1);
    setVisualEditMode(true);
  };

  const finishVisualEdit = () => {
    flushAutoSave();
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2200);
    canvasCtrlRef.current?.cleanup();
    canvasCtrlRef.current = null;
    setVisualEditMode(false);
    setEditFullscreen(false);
    setSymbolMenuOpen(false);
    setSelectedTag(null);
    selectedElRef.current = null;
    undoStackRef.current = [];
    redoStackRef.current = [];
    setUndoCount(0);
    setRedoCount(0);
    setAutoSaveStatus("idle");
  };

  const handleInsertShape = (kind: DiagramShapeKind) => {
    const doc = iframeRef.current?.contentDocument;
    if (!doc || !doc.body) return;
    pushUndoSnapshot();
    const created = insertDiagramElement(doc, kind);
    canvasCtrlRef.current?.selectElement(created);
    scheduleAutoSave();
  };

  const handleSelectParent = () => {
    const el = selectedElRef.current;
    const doc = el?.ownerDocument;
    if (!el || !el.parentElement || !doc) return;
    if (el.parentElement === doc.body || el.parentElement === doc.documentElement) return;
    canvasCtrlRef.current?.selectElement(el.parentElement);
  };

  const applyTextChange = (val: string) => {
    const el = selectedElRef.current;
    if (!el) return;
    const nextVal = applyMedicalAutoReplace(val);
    setElemText(nextVal);
    setEditableText(el, nextVal);
    canvasCtrlRef.current?.updateOverlay();
    scheduleAutoSave();
  };

  const insertSymbol = (symbol: string) => {
    // 1. If user is editing inline inside the iframe, insert at caret there
    if (canvasCtrlRef.current?.insertSymbolIntoActive(symbol)) {
      setSymbolMenuOpen(false);
      return;
    }
    const el = selectedElRef.current;
    if (!el) return;
    pushUndoSnapshot();
    const input = textInputRef.current;
    if (input && typeof input.selectionStart === "number") {
      const start = input.selectionStart;
      const end = input.selectionEnd ?? start;
      const nextVal = elemText.slice(0, start) + symbol + elemText.slice(end);
      setElemText(nextVal);
      setEditableText(el, nextVal);
      requestAnimationFrame(() => {
        input.focus();
        const pos = start + symbol.length;
        input.setSelectionRange(pos, pos);
      });
    } else {
      const nextVal = `${elemText}${symbol}`;
      setElemText(nextVal);
      setEditableText(el, nextVal);
    }
    canvasCtrlRef.current?.updateOverlay();
    scheduleAutoSave();
    setSymbolMenuOpen(false);
  };

  const applyFontFamily = (fontId: string) => {
    const el = selectedElRef.current;
    const font = DIAGRAM_FONTS.find((f) => f.id === fontId);
    if (!el || !font) return;
    pushUndoSnapshot();
    setElemFontId(fontId);
    if (isSvgElement(el)) {
      el.setAttribute("font-family", font.stack.replace(/'/g, ""));
      (el as SVGElement).style.fontFamily = font.stack;
      el.querySelectorAll("text, tspan").forEach((child) => {
        child.setAttribute("font-family", font.stack.replace(/'/g, ""));
        (child as SVGElement).style.fontFamily = font.stack;
      });
    } else {
      (el as HTMLElement).style.fontFamily = font.stack;
    }
    canvasCtrlRef.current?.updateOverlay();
    scheduleAutoSave();
  };

  const applyDiagramFont = (fontId: string) => {
    const doc = iframeRef.current?.contentDocument;
    const font = DIAGRAM_FONTS.find((f) => f.id === fontId);
    if (!doc || !font) return;
    pushUndoSnapshot();
    setDiagramFontId(fontId);
    setElemFontId(fontId);
    applyGlobalFontToDocument(doc, font.stack);
    canvasCtrlRef.current?.updateOverlay();
    scheduleAutoSave();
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
    scheduleAutoSave();
  };

  const applyBgColor = (color: string) => {
    const el = selectedElRef.current;
    if (!el) return;
    pushUndoSnapshot();
    setElemBgColor(color === "transparent" ? "#ffffff" : color);
    if (isSvgElement(el)) {
      el.setAttribute("fill", color === "transparent" ? "none" : color);
      (el as SVGElement).style.fill = color === "transparent" ? "none" : color;
    } else {
      (el as HTMLElement).style.backgroundColor = color;
    }
    scheduleAutoSave();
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
      const htmlEl = el as HTMLElement;
      if (!htmlEl.style.borderWidth && !htmlEl.style.border) {
        htmlEl.style.border = `2px solid ${color}`;
      } else {
        htmlEl.style.borderColor = color;
      }
    }
    scheduleAutoSave();
  };

  const stepFontSize = (delta: number) => {
    const el = selectedElRef.current;
    if (!el) return;
    pushUndoSnapshot();
    const next = Math.max(8, Math.min(72, elemFontSize + delta));
    setElemFontSize(next);
    (el as HTMLElement | SVGElement).style.fontSize = `${next}px`;
    canvasCtrlRef.current?.updateOverlay();
    scheduleAutoSave();
  };

  const toggleBold = () => {
    const el = selectedElRef.current;
    if (!el) return;
    pushUndoSnapshot();
    const next = !elemBold;
    setElemBold(next);
    (el as HTMLElement | SVGElement).style.fontWeight = next ? "700" : "400";
    scheduleAutoSave();
  };

  const toggleItalic = () => {
    const el = selectedElRef.current;
    if (!el) return;
    pushUndoSnapshot();
    const next = !elemItalic;
    setElemItalic(next);
    (el as HTMLElement | SVGElement).style.fontStyle = next ? "italic" : "normal";
    scheduleAutoSave();
  };

  const toggleUnderline = () => {
    const el = selectedElRef.current;
    if (!el) return;
    pushUndoSnapshot();
    const next = !elemUnderline;
    setElemUnderline(next);
    (el as HTMLElement | SVGElement).style.textDecoration = next ? "underline" : "none";
    scheduleAutoSave();
  };

  const applyAlign = (align: "left" | "center" | "right") => {
    const el = selectedElRef.current;
    if (!el || isSvgElement(el)) return;
    pushUndoSnapshot();
    setElemAlign(align);
    (el as HTMLElement).style.textAlign = align;
    scheduleAutoSave();
  };

  const adjustLayer = (dir: "front" | "back") => {
    const el = selectedElRef.current;
    if (!el) return;
    pushUndoSnapshot();
    if (isSvgElement(el) && el.parentElement) {
      if (dir === "front") {
        el.parentElement.appendChild(el);
      } else if (el.parentElement.firstChild) {
        el.parentElement.insertBefore(el, el.parentElement.firstChild);
      }
    } else {
      const htmlEl = el as HTMLElement;
      const win = el.ownerDocument?.defaultView;
      const cs = win ? win.getComputedStyle(htmlEl) : null;
      if (cs?.position === "static") {
        htmlEl.style.position = "relative";
      }
      const curZ = parseInt(cs?.zIndex || "1", 10);
      const safeZ = Number.isFinite(curZ) ? curZ : 1;
      htmlEl.style.zIndex = String(
        dir === "front" ? Math.min(999, safeZ + 5) : Math.max(0, safeZ - 5)
      );
    }
    scheduleAutoSave();
  };

  const handleResetTransform = () => {
    const el = selectedElRef.current;
    if (!el) return;
    pushUndoSnapshot();
    resetElementTransform(el);
    canvasCtrlRef.current?.updateOverlay();
    scheduleAutoSave();
  };

  return (
    <div
      contentEditable={false}
      className={cn(
        visualEditMode && editFullscreen
          ? "fixed inset-0 z-[120] flex flex-col bg-slate-950/95 p-2 sm:p-3"
          : cn(
              "my-3 rounded-2xl border bg-white shadow-sm transition dark:bg-slate-900",
              visualEditMode ? "overflow-visible" : "overflow-hidden",
              selected
                ? "border-surgical-500 ring-2 ring-surgical-500/20"
                : "border-slate-200 dark:border-slate-700"
            )
      )}
    >
      <div
        className={cn(
          visualEditMode && editFullscreen
            ? "flex flex-1 flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
            : ""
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/80">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300">
              <FileCode2 className="h-3.5 w-3.5" />
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => onUpdate({ title: e.target.value })}
              placeholder="Tên sơ đồ HTML..."
              className="min-w-0 flex-1 bg-transparent text-xs font-bold text-slate-800 outline-none placeholder:text-slate-400 focus:underline dark:text-slate-100"
            />
            {visualEditMode && autoSaveStatus === "saving" && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
                Đang tự lưu...
              </span>
            )}
            {visualEditMode && autoSaveStatus === "saved" && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                <Check className="h-3 w-3" /> Đã tự động lưu
              </span>
            )}
            {!visualEditMode && savedToast && (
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
                Sửa kiểu PowerPoint
              </button>
            )}
            {visualEditMode && (
              <>
                <button
                  type="button"
                  disabled={undoCount === 0}
                  onClick={handleUndo}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  title="Hoàn tác (Ctrl+Z)"
                >
                  <Undo2 className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={redoCount === 0}
                  onClick={handleRedo}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  title="Làm lại (Ctrl+Y)"
                >
                  <Redo2 className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditFullscreen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  title={editFullscreen ? "Thu nhỏ khung sửa" : "Mở rộng toàn màn hình để kéo thả dễ hơn"}
                >
                  {editFullscreen ? (
                    <>
                      <Minimize2 className="h-3 w-3" />
                      Thu gọn
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3 w-3" />
                      Toàn màn hình
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={finishVisualEdit}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm hover:bg-emerald-700"
                >
                  <Check className="h-3 w-3" />
                  Xong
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
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Upload className="h-3 w-3" />
                  Đổi file
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreen(true)}
                  title="Xem toàn màn hình"
                  className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleDownloadHtml}
                  title="Tải về file .html"
                  className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
              </>
            )}

            {!editFullscreen && (
              <button
                type="button"
                onClick={onDelete}
                title="Xóa khối sơ đồ"
                className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* PowerPoint Ribbon Toolbar */}
        {visualEditMode && (
          <div className="divide-y divide-sky-200/70 border-b border-sky-200 bg-sky-50/90 text-xs dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900/95">
            {/* Row 1: Insert Shapes + Quick Guide */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Chèn:
                </span>
                <button
                  type="button"
                  onClick={() => handleInsertShape("textbox")}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500"
                >
                  <Type className="h-3 w-3 text-sky-500" />
                  Hộp chữ
                </button>
                <button
                  type="button"
                  onClick={() => handleInsertShape("box")}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500"
                >
                  <Square className="h-3 w-3 text-blue-500" />
                  Khối hộp
                </button>
                <button
                  type="button"
                  onClick={() => handleInsertShape("circle")}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500"
                >
                  <Circle className="h-3 w-3 text-emerald-500" />
                  Nhãn bo tròn
                </button>
                <button
                  type="button"
                  onClick={() => handleInsertShape("callout")}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500"
                >
                  <StickyNote className="h-3 w-3 text-amber-500" />
                  Ghi chú
                </button>
                <button
                  type="button"
                  onClick={() => handleInsertShape("arrow")}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500"
                >
                  <ArrowRight className="h-3 w-3 text-indigo-500" />
                  Mũi tên
                </button>

                <span className="mx-0.5 h-4 w-px bg-slate-300/70 dark:bg-slate-700" />

                <label className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Font cả sơ đồ:
                  <select
                    value={diagramFontId}
                    onChange={(e) => applyDiagramFont(e.target.value)}
                    title="Đổi font chuẩn tiếng Việt cho toàn bộ sơ đồ (sửa mọi font bị lỗi)"
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold normal-case text-slate-700 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {DIAGRAM_FONTS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <span className="hidden text-[10px] font-medium text-slate-500 dark:text-slate-400 xl:inline">
                Tự động lưu · Gõ &gt;=, -&gt;, \alpha tự đổi ký tự · Click đúp để sửa chữ
              </span>
            </div>

            {/* Row 2: Selected Element Format Bar */}
            <div className="px-3 py-2">
              {!selectedTag ? (
                <div className="flex items-center gap-2 text-[11px] font-medium text-sky-800 dark:text-sky-200">
                  <MousePointerClick className="h-4 w-4 shrink-0 text-sky-500" />
                  <span>
                    Bấm chọn bất kỳ <strong>ô, hộp, chữ hoặc hình khối</strong> nào bên dưới để kéo thả tự do, đổi kích thước, xoay góc hoặc chỉnh màu sắc như trong PowerPoint.
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-sky-600 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                    {selectedTag}
                  </span>

                  {canSelectParent && (
                    <button
                      type="button"
                      onClick={handleSelectParent}
                      title="Chọn khung/hộp cha bao ngoài để kéo cả khối"
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-white px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-50 dark:border-sky-700 dark:bg-slate-800 dark:text-sky-300 dark:hover:bg-slate-700"
                    >
                      <ArrowUpFromLine className="h-3 w-3" />
                      Chọn khung cha
                    </button>
                  )}

                  {/* Text editor + 24 Medical Symbols */}
                  {!selectedIsArrow && (
                    <div className="relative flex min-w-[160px] flex-1 items-center gap-1">
                      <input
                        ref={textInputRef}
                        type="text"
                        value={elemText}
                        onFocus={() => pushUndoSnapshot()}
                        onChange={(e) => applyTextChange(e.target.value)}
                        placeholder="Sửa nội dung chữ (gõ >=, ->, \alpha)..."
                        className="min-w-[130px] flex-1 rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-xs text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setSymbolMenuOpen((v) => !v)}
                        title="Chèn 24 ký tự y khoa & toán học (≥ ≤ ≠ → ↔ ↑ ↓ °C α β γ Δ μ ...)"
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[11px] font-bold transition",
                          symbolMenuOpen
                            ? "border-sky-500 bg-sky-600 text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        )}
                      >
                        ≥→
                      </button>
                      {symbolMenuOpen && (
                        <div className="absolute right-0 top-full z-[140] mt-1.5 w-[276px] rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
                          <div className="mb-1.5 flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                              24 Ký tự y khoa &amp; Toán
                            </span>
                            <button
                              type="button"
                              onClick={() => setSymbolMenuOpen(false)}
                              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                          <div className="grid grid-cols-4 gap-1">
                            {MEDICAL_SYMBOLS.map((item) => (
                              <button
                                key={item.symbol}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => insertSymbol(item.symbol)}
                                title={
                                  item.shortcut
                                    ? `${item.label} (gõ nhanh: ${item.shortcut})`
                                    : item.label
                                }
                                className="flex flex-col items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50 px-1 py-1.5 transition hover:border-sky-400 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800/80 dark:hover:border-sky-500 dark:hover:bg-sky-950/60"
                              >
                                <span className="text-sm font-bold leading-none text-slate-900 dark:text-white">
                                  {item.symbol}
                                </span>
                                <span className="mt-0.5 font-mono text-[9px] text-slate-400">
                                  {item.shortcut || "—"}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Text / Arrow color */}
                  {(!selectedIsSvg || selectedIsSvgText || selectedIsArrow) && (
                    <div
                      className="flex items-center gap-1"
                      title={selectedIsArrow ? "Màu mũi tên" : "Màu chữ"}
                    >
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        {selectedIsArrow ? "Màu:" : "Chữ:"}
                      </span>
                      {TEXT_SWATCHES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => applyTextColor(c)}
                          className="h-4 w-4 rounded-full border border-slate-300 transition hover:scale-110 dark:border-slate-600"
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
                  {!selectedIsArrow && (!selectedIsSvg || !selectedIsSvgText) && (
                    <div className="flex items-center gap-1" title="Màu nền / Tô khối">
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        Nền:
                      </span>
                      <button
                        type="button"
                        onClick={() => applyBgColor("transparent")}
                        title="Nền trong suốt"
                        className="flex h-4 w-4 items-center justify-center rounded border border-slate-300 bg-white text-[9px] font-bold text-rose-500 hover:scale-110 dark:border-slate-600 dark:bg-slate-800"
                      >
                        /
                      </button>
                      {BG_SWATCHES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => applyBgColor(c)}
                          className="h-4 w-4 rounded border border-slate-300 transition hover:scale-110 dark:border-slate-600"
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
                  {!selectedIsArrow && (
                    <div className="flex items-center gap-1" title="Màu viền / Nét vẽ">
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        Viền:
                      </span>
                      <input
                        type="color"
                        value={elemBorderColor}
                        onChange={(e) => applyBorderColor(e.target.value)}
                        className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                    </div>
                  )}

                  {/* Font family, Font size, Bold, Italic, Underline, Align */}
                  {!selectedIsArrow && (
                    <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-1 py-0.5 dark:border-slate-700 dark:bg-slate-800">
                      <select
                        value={elemFontId}
                        onChange={(e) => applyFontFamily(e.target.value)}
                        title="Chọn font chữ cho phần tử đang chọn"
                        className="max-w-[125px] rounded bg-transparent px-1 py-0.5 text-[11px] font-semibold text-slate-700 outline-none dark:bg-slate-800 dark:text-slate-200"
                      >
                        {DIAGRAM_FONTS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label.split(" (")[0]}
                          </option>
                        ))}
                      </select>
                      <span className="mx-0.5 h-3.5 w-px bg-slate-200 dark:bg-slate-700" />
                      <button
                        type="button"
                        onClick={() => stepFontSize(-2)}
                        className="rounded px-1.5 py-0.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                        title="Giảm cỡ chữ"
                      >
                        A-
                      </button>
                      <span className="px-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-300">
                        {elemFontSize}
                      </span>
                      <button
                        type="button"
                        onClick={() => stepFontSize(2)}
                        className="rounded px-1.5 py-0.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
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
                            : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                        )}
                        title="In đậm"
                      >
                        <Bold className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={toggleItalic}
                        className={cn(
                          "rounded p-1 transition",
                          elemItalic
                            ? "bg-sky-600 text-white"
                            : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                        )}
                        title="In nghiêng"
                      >
                        <Italic className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={toggleUnderline}
                        className={cn(
                          "rounded p-1 transition",
                          elemUnderline
                            ? "bg-sky-600 text-white"
                            : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                        )}
                        title="Gạch chân"
                      >
                        <Underline className="h-3 w-3" />
                      </button>
                      {!selectedIsSvg && (
                        <>
                          <span className="mx-0.5 h-3.5 w-px bg-slate-200 dark:bg-slate-700" />
                          <button
                            type="button"
                            onClick={() => applyAlign("left")}
                            className={cn(
                              "rounded p-1 transition",
                              elemAlign === "left"
                                ? "bg-sky-600 text-white"
                                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                            )}
                            title="Căn trái"
                          >
                            <AlignLeft className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => applyAlign("center")}
                            className={cn(
                              "rounded p-1 transition",
                              elemAlign === "center"
                                ? "bg-sky-600 text-white"
                                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                            )}
                            title="Căn giữa"
                          >
                            <AlignCenter className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => applyAlign("right")}
                            className={cn(
                              "rounded p-1 transition",
                              elemAlign === "right"
                                ? "bg-sky-600 text-white"
                                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                            )}
                            title="Căn phải"
                          >
                            <AlignRight className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {/* Layering (Bring Forward / Send Backward) & Reset Position */}
                  <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-1 py-0.5 dark:border-slate-700 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => adjustLayer("front")}
                      title="Đưa lên trên cùng (Bring Forward)"
                      className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      <Layers className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustLayer("back")}
                      title="Đưa xuống dưới (Send Backward)"
                      className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      <ArrowDownToLine className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={handleResetTransform}
                      title="Đặt lại vị trí & góc xoay ban đầu"
                      className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  </div>

                  {/* Duplicate & Delete element */}
                  <button
                    type="button"
                    onClick={duplicateSelected}
                    title="Nhân đôi phần tử (Ctrl+D)"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <CopyPlus className="h-3 w-3" />
                    Nhân đôi
                  </button>
                  <button
                    type="button"
                    onClick={deleteSelected}
                    title="Xóa phần tử đang chọn (Delete)"
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                    Xóa
                  </button>
                </div>
              )}
            </div>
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
                Kéo thả file <code>.html</code> vào đây hoặc bấm nút chọn file — sau khi tải lên bạn có thể kéo thả, đổi cỡ, xoay, chèn hộp chữ/mũi tên trực tiếp như trong PowerPoint.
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
          <div
            className={cn(
              "relative bg-white",
              visualEditMode && editFullscreen ? "flex-1 min-h-0" : ""
            )}
          >
            <iframe
              key={visualEditMode ? `edit-${editSessionVersion}` : "view"}
              ref={iframeRef}
              title={title || "Sơ đồ HTML"}
              srcDoc={visualEditMode ? editSessionHtml : rawHtml}
              onLoad={() => {
                if (visualEditMode) attachVisualEditorToIframe();
              }}
              sandbox="allow-same-origin allow-scripts"
              style={
                visualEditMode && editFullscreen
                  ? { height: "100%" }
                  : { height: `${height || 540}px` }
              }
              className="block w-full border-0 bg-white"
            />
          </div>
        )}
      </div>

      {/* Fullscreen Preview Modal (View Mode) */}
      {fullscreen &&
        rawHtml &&
        !visualEditMode &&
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
                  onClick={() => {
                    setFullscreen(false);
                    enterVisualEdit();
                    setEditFullscreen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-surgical-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-surgical-700"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Sửa kiểu PowerPoint
                </button>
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

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowUpRight,
  Check,
  Download,
  Eraser,
  Highlighter,
  MessageSquareText,
  MousePointer2,
  Pencil,
  RotateCcw,
  Square,
  Trash2,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type ImageAnnotationTool =
  | "view"
  | "highlight"
  | "rect"
  | "arrow"
  | "pen"
  | "text"
  | "eraser";

export type ImageAnnotation =
  | {
      id: string;
      type: "highlight";
      x: number;
      y: number;
      w: number;
      h: number;
      color: string;
    }
  | {
      id: string;
      type: "rect";
      x: number;
      y: number;
      w: number;
      h: number;
      color: string;
    }
  | {
      id: string;
      type: "arrow";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
    }
  | {
      id: string;
      type: "pen";
      points: Array<{ x: number; y: number }>;
      color: string;
    }
  | {
      id: string;
      type: "text";
      x: number;
      y: number;
      text: string;
      color: string;
    };

export const ANNOTATION_COLORS = [
  { id: "yellow", hex: "#FACC15", label: "Vàng" },
  { id: "red", hex: "#EF4444", label: "Đỏ" },
  { id: "blue", hex: "#3B82F6", label: "Xanh dương" },
  { id: "green", hex: "#22C55E", label: "Xanh lá" },
  { id: "orange", hex: "#F97316", label: "Cam" },
  { id: "pink", hex: "#EC4899", label: "Hồng" },
];

export function parseImageAnnotations(
  raw: string | null | undefined
): ImageAnnotation[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is ImageAnnotation =>
          Boolean(item && typeof item === "object" && typeof item.type === "string")
      );
    }
  } catch {
    // ignore malformed json
  }
  return [];
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return `rgba(250, 204, 21, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Generates static HTML (SVG + text note labels) to overlay annotations
 * on images in Read Mode (RichNoteRenderer).
 */
export function buildAnnotationsOverlayHtml(
  annotations: ImageAnnotation[]
): string {
  if (!annotations || annotations.length === 0) return "";

  const svgParts: string[] = [];
  const textParts: string[] = [];

  annotations.forEach((ann, idx) => {
    if (ann.type === "highlight") {
      svgParts.push(
        `<rect x="${ann.x * 10}" y="${ann.y * 10}" width="${ann.w * 10}" height="${ann.h * 10}" rx="8" fill="${hexToRgba(ann.color, 0.34)}" stroke="${hexToRgba(ann.color, 0.85)}" stroke-width="2.5" />`
      );
    } else if (ann.type === "rect") {
      svgParts.push(
        `<rect x="${ann.x * 10}" y="${ann.y * 10}" width="${ann.w * 10}" height="${ann.h * 10}" rx="8" fill="none" stroke="${ann.color}" stroke-width="5" />`
      );
    } else if (ann.type === "arrow") {
      const markerId = `nt-arrow-${idx}`;
      svgParts.push(
        `<defs><marker id="${markerId}" markerWidth="10" markerHeight="10" refX="7" refY="3.5" orient="auto"><polygon points="0 0, 8 3.5, 0 7" fill="${ann.color}" /></marker></defs>` +
          `<line x1="${ann.x1 * 10}" y1="${ann.y1 * 10}" x2="${ann.x2 * 10}" y2="${ann.y2 * 10}" stroke="${ann.color}" stroke-width="5" stroke-linecap="round" marker-end="url(#${markerId})" />`
      );
    } else if (ann.type === "pen" && ann.points.length > 1) {
      const pts = ann.points
        .map((p) => `${(p.x * 10).toFixed(1)},${(p.y * 10).toFixed(1)}`)
        .join(" ");
      svgParts.push(
        `<polyline points="${pts}" fill="none" stroke="${ann.color}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />`
      );
    } else if (ann.type === "text" && ann.text.trim()) {
      textParts.push(
        `<div class="notion-img-note-pin" style="left:${ann.x}%;top:${ann.y}%;border-color:${ann.color};background:${hexToRgba(ann.color, 0.92)};">${escapeHtmlText(ann.text)}</div>`
      );
    }
  });

  const svgHtml =
    svgParts.length > 0
      ? `<svg class="notion-img-ann-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">${svgParts.join("")}</svg>`
      : "";

  return `<div class="notion-img-ann-layer">${svgHtml}${textParts.join("")}</div>`;
}

export function ImageAnnotationsOverlay({
  annotations,
  draftAnnotation,
  eraserActive,
  onDeleteAnnotation,
  onClickTextNote,
}: {
  annotations: ImageAnnotation[];
  draftAnnotation?: ImageAnnotation | null;
  eraserActive?: boolean;
  onDeleteAnnotation?: (id: string) => void;
  onClickTextNote?: (ann: Extract<ImageAnnotation, { type: "text" }>) => void;
}) {
  const all = draftAnnotation ? [...annotations, draftAnnotation] : annotations;
  if (all.length === 0) return null;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        className="h-full w-full"
      >
        <defs>
          {all.map((ann) =>
            ann.type === "arrow" ? (
              <marker
                key={`m-${ann.id}`}
                id={`arrow-head-${ann.id}`}
                markerWidth="10"
                markerHeight="10"
                refX="7"
                refY="3.5"
                orient="auto"
              >
                <polygon points="0 0, 8 3.5, 0 7" fill={ann.color} />
              </marker>
            ) : null
          )}
        </defs>

        {all.map((ann) => {
          const clickProps =
            eraserActive && onDeleteAnnotation
              ? {
                  className: "pointer-events-auto cursor-pointer hover:opacity-60",
                  onClick: (e: React.MouseEvent) => {
                    e.stopPropagation();
                    onDeleteAnnotation(ann.id);
                  },
                }
              : {};

          if (ann.type === "highlight") {
            return (
              <rect
                key={ann.id}
                x={ann.x * 10}
                y={ann.y * 10}
                width={ann.w * 10}
                height={ann.h * 10}
                rx={8}
                fill={hexToRgba(ann.color, 0.34)}
                stroke={hexToRgba(ann.color, 0.85)}
                strokeWidth={2.5}
                {...clickProps}
              />
            );
          }
          if (ann.type === "rect") {
            return (
              <rect
                key={ann.id}
                x={ann.x * 10}
                y={ann.y * 10}
                width={ann.w * 10}
                height={ann.h * 10}
                rx={8}
                fill="none"
                stroke={ann.color}
                strokeWidth={5}
                {...clickProps}
              />
            );
          }
          if (ann.type === "arrow") {
            return (
              <line
                key={ann.id}
                x1={ann.x1 * 10}
                y1={ann.y1 * 10}
                x2={ann.x2 * 10}
                y2={ann.y2 * 10}
                stroke={ann.color}
                strokeWidth={5}
                strokeLinecap="round"
                markerEnd={`url(#arrow-head-${ann.id})`}
                {...clickProps}
              />
            );
          }
          if (ann.type === "pen" && ann.points.length > 1) {
            const pts = ann.points
              .map((p) => `${(p.x * 10).toFixed(1)},${(p.y * 10).toFixed(1)}`)
              .join(" ");
            return (
              <polyline
                key={ann.id}
                points={pts}
                fill="none"
                stroke={ann.color}
                strokeWidth={5}
                strokeLinecap="round"
                strokeLinejoin="round"
                {...clickProps}
              />
            );
          }
          return null;
        })}
      </svg>

      {all.map((ann) => {
        if (ann.type !== "text" || !ann.text.trim()) return null;
        const interactive = Boolean(
          (eraserActive && onDeleteAnnotation) || onClickTextNote
        );
        return (
          <div
            key={ann.id}
            style={{
              left: `${ann.x}%`,
              top: `${ann.y}%`,
              borderColor: ann.color,
              backgroundColor: hexToRgba(ann.color, 0.92),
            }}
            onClick={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              if (eraserActive && onDeleteAnnotation) {
                onDeleteAnnotation(ann.id);
              } else if (onClickTextNote) {
                onClickTextNote(ann);
              }
            }}
            className={cn(
              "absolute max-w-[220px] -translate-x-1/2 -translate-y-1/2 rounded-md border px-2 py-0.5 text-[11px] font-bold leading-snug text-slate-950 shadow-md",
              interactive ? "pointer-events-auto cursor-pointer hover:scale-105 transition-transform" : "pointer-events-none"
            )}
          >
            {ann.text}
          </div>
        );
      })}
    </div>
  );
}

interface ImageLightboxModalProps {
  src: string;
  alt?: string;
  align?: "left" | "center" | "right";
  width?: string | null;
  annotations?: ImageAnnotation[];
  initialTool?: ImageAnnotationTool;
  editable?: boolean;
  onUpdateAlign?: (align: "left" | "center" | "right") => void;
  onUpdateWidth?: (width: string) => void;
  onUpdateAlt?: (alt: string) => void;
  onUpdateAnnotations?: (annotations: ImageAnnotation[]) => void;
  onClose: () => void;
}

export function ImageLightboxModal({
  src,
  alt = "",
  align = "center",
  width = null,
  annotations: initialAnnotations = [],
  initialTool = "view",
  editable = false,
  onUpdateAlign,
  onUpdateWidth,
  onUpdateAlt,
  onUpdateAnnotations,
  onClose,
}: ImageLightboxModalProps) {
  const [zoom, setZoom] = useState(100);
  const [tool, setTool] = useState<ImageAnnotationTool>(
    editable ? initialTool : "view"
  );
  const [color, setColor] = useState(ANNOTATION_COLORS[0].hex);
  const [annotations, setAnnotations] =
    useState<ImageAnnotation[]>(initialAnnotations);
  const [draftAnn, setDraftAnn] = useState<ImageAnnotation | null>(null);
  const [editingCaption, setEditingCaption] = useState(false);
  const [captionDraft, setCaptionDraft] = useState(alt);
  const [curAlign, setCurAlign] = useState<"left" | "center" | "right">(align);
  const [curWidth, setCurWidth] = useState<string | null>(width);
  const [pendingText, setPendingText] = useState<{
    id: string | null;
    x: number;
    y: number;
    text: string;
    color: string;
  } | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setAnnotations(initialAnnotations);
  }, [initialAnnotations]);

  useEffect(() => {
    setCaptionDraft(alt);
  }, [alt]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (pendingText) {
          setPendingText(null);
        } else if (editingCaption) {
          setEditingCaption(false);
        } else {
          onClose();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && editable) {
        e.preventDefault();
        setAnnotations((prev) => {
          const next = prev.slice(0, -1);
          onUpdateAnnotations?.(next);
          return next;
        });
      } else if (e.key === "+" || e.key === "=") {
        if (document.activeElement?.tagName !== "INPUT") {
          setZoom((z) => Math.min(300, z + 25));
        }
      } else if (e.key === "-") {
        if (document.activeElement?.tagName !== "INPUT") {
          setZoom((z) => Math.max(50, z - 25));
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, pendingText, editingCaption, editable, onUpdateAnnotations]);

  const commitAnnotations = (next: ImageAnnotation[]) => {
    setAnnotations(next);
    onUpdateAnnotations?.(next);
  };

  const getRelativePct = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editable || tool === "view" || tool === "eraser") return;
    e.preventDefault();
    e.stopPropagation();
    const pt = getRelativePct(e);

    if (tool === "text") {
      setPendingText({
        id: null,
        x: pt.x,
        y: pt.y,
        text: "",
        color,
      });
      return;
    }

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragOriginRef.current = pt;
    const id = `ann_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    if (tool === "highlight" || tool === "rect") {
      setDraftAnn({
        id,
        type: tool,
        x: pt.x,
        y: pt.y,
        w: 0,
        h: 0,
        color,
      });
    } else if (tool === "arrow") {
      setDraftAnn({
        id,
        type: "arrow",
        x1: pt.x,
        y1: pt.y,
        x2: pt.x,
        y2: pt.y,
        color,
      });
    } else if (tool === "pen") {
      setDraftAnn({
        id,
        type: "pen",
        points: [pt],
        color,
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draftAnn || !dragOriginRef.current) return;
    const pt = getRelativePct(e);
    const origin = dragOriginRef.current;

    if (draftAnn.type === "highlight" || draftAnn.type === "rect") {
      setDraftAnn({
        ...draftAnn,
        x: Math.min(origin.x, pt.x),
        y: Math.min(origin.y, pt.y),
        w: Math.abs(pt.x - origin.x),
        h: Math.abs(pt.y - origin.y),
      });
    } else if (draftAnn.type === "arrow") {
      setDraftAnn({
        ...draftAnn,
        x2: pt.x,
        y2: pt.y,
      });
    } else if (draftAnn.type === "pen") {
      const last = draftAnn.points[draftAnn.points.length - 1];
      const dist = Math.hypot(pt.x - last.x, pt.y - last.y);
      if (dist >= 0.4) {
        setDraftAnn({
          ...draftAnn,
          points: [...draftAnn.points, pt],
        });
      }
    }
  };

  const handlePointerUp = () => {
    if (!draftAnn) return;
    let valid = false;
    if (draftAnn.type === "highlight" || draftAnn.type === "rect") {
      valid = draftAnn.w >= 1.2 && draftAnn.h >= 1.2;
    } else if (draftAnn.type === "arrow") {
      valid = Math.hypot(draftAnn.x2 - draftAnn.x1, draftAnn.y2 - draftAnn.y1) >= 1.5;
    } else if (draftAnn.type === "pen") {
      valid = draftAnn.points.length >= 2;
    }

    if (valid) {
      commitAnnotations([...annotations, draftAnn]);
    }
    setDraftAnn(null);
    dragOriginRef.current = null;
  };

  const handleSaveTextNote = () => {
    if (!pendingText) return;
    const trimmed = pendingText.text.trim();
    if (!trimmed) {
      if (pendingText.id) {
        commitAnnotations(annotations.filter((a) => a.id !== pendingText.id));
      }
      setPendingText(null);
      return;
    }
    if (pendingText.id) {
      commitAnnotations(
        annotations.map((a) =>
          a.id === pendingText.id && a.type === "text"
            ? { ...a, text: trimmed, color: pendingText.color }
            : a
        )
      );
    } else {
      commitAnnotations([
        ...annotations,
        {
          id: `ann_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: "text",
          x: pendingText.x,
          y: pendingText.y,
          text: trimmed,
          color: pendingText.color,
        },
      ]);
    }
    setPendingText(null);
  };

  const handleDownload = () => {
    const a = document.createElement("a");
    a.href = src;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.download = captionDraft.trim() || "image.png";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const cursorClass = useMemo(() => {
    if (!editable || tool === "view") return "cursor-default";
    if (tool === "eraser") return "cursor-pointer";
    if (tool === "text") return "cursor-text";
    return "cursor-crosshair";
  }, [editable, tool]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[140] flex flex-col bg-slate-950/90 text-slate-100 backdrop-blur-sm"
      onClick={() => {
        if (tool === "view" && !pendingText && !editingCaption) {
          onClose();
        }
      }}
    >
      {/* Top Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-900/90 px-3 py-2 sm:px-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: Caption button / editor */}
        <div className="flex min-w-0 items-center gap-2">
          {editable && onUpdateAlt ? (
            editingCaption ? (
              <div className="flex items-center gap-1.5">
                <input
                  autoFocus
                  type="text"
                  value={captionDraft}
                  onChange={(e) => setCaptionDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      onUpdateAlt(captionDraft.trim());
                      setEditingCaption(false);
                    } else if (e.key === "Escape") {
                      setCaptionDraft(alt);
                      setEditingCaption(false);
                    }
                  }}
                  placeholder="Nhập chú thích ảnh..."
                  className="w-52 rounded-lg border border-sky-400 bg-slate-950 px-2.5 py-1 text-xs text-white outline-none sm:w-72"
                />
                <button
                  type="button"
                  onClick={() => {
                    onUpdateAlt(captionDraft.trim());
                    setEditingCaption(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2 py-1 text-xs font-semibold text-white hover:bg-sky-500"
                >
                  <Check className="h-3.5 w-3.5" /> Lưu
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setEditingCaption(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/15"
              >
                <MessageSquareText className="h-3.5 w-3.5 text-sky-400" />
                <span className="max-w-[180px] truncate">
                  {captionDraft.trim() || "Thêm chú thích"}
                </span>
              </button>
            )
          ) : captionDraft.trim() ? (
            <span className="max-w-[260px] truncate text-xs font-medium text-slate-300">
              {captionDraft}
            </span>
          ) : (
            <span className="text-xs font-semibold text-slate-400">Xem ảnh</span>
          )}
        </div>

        {/* Center: Alignment & Width (when editable) */}
        {editable && (onUpdateAlign || onUpdateWidth) && (
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-slate-950/70 px-1.5 py-1">
            {onUpdateAlign && (
              <>
                {(
                  [
                    { id: "left", icon: AlignLeft, label: "Căn trái" },
                    { id: "center", icon: AlignCenter, label: "Căn giữa" },
                    { id: "right", icon: AlignRight, label: "Căn phải" },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.label}
                      onClick={() => {
                        setCurAlign(opt.id);
                        onUpdateAlign(opt.id);
                      }}
                      className={cn(
                        "rounded-lg p-1.5 transition",
                        curAlign === opt.id
                          ? "bg-sky-500 text-slate-950"
                          : "text-slate-300 hover:bg-white/10"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </>
            )}

            {onUpdateAlign && onUpdateWidth && (
              <span className="mx-1 h-4 w-px bg-white/15" />
            )}

            {onUpdateWidth &&
              ["25%", "50%", "75%", "100%"].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setCurWidth(preset);
                    onUpdateWidth(preset);
                  }}
                  className={cn(
                    "rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold transition",
                    curWidth === preset
                      ? "bg-sky-500 text-slate-950"
                      : "text-slate-300 hover:bg-white/10"
                  )}
                >
                  {preset}
                </button>
              ))}
          </div>
        )}

        {/* Right: Download & Close */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleDownload}
            title="Mở / Tải ảnh gốc"
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/15"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Tải ảnh</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Đóng (Esc)"
            className="rounded-lg border border-white/15 bg-white/10 p-1.5 text-slate-200 hover:bg-rose-500/80 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Annotation Toolbar (when editable) */}
      {editable && onUpdateAnnotations && (
        <div
          className="flex flex-wrap items-center justify-center gap-1.5 border-b border-white/10 bg-slate-900/75 px-3 py-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {(
            [
              { id: "view", icon: MousePointer2, label: "Xem" },
              { id: "highlight", icon: Highlighter, label: "Highlight vùng" },
              { id: "rect", icon: Square, label: "Khung viền" },
              { id: "arrow", icon: ArrowUpRight, label: "Mũi tên" },
              { id: "pen", icon: Pencil, label: "Bút vẽ" },
              { id: "text", icon: Type, label: "Ghi chú chữ" },
              { id: "eraser", icon: Eraser, label: "Xóa nét" },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTool(item.id)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition",
                  tool === item.id
                    ? "bg-amber-400 text-slate-950 shadow-sm"
                    : "bg-white/5 text-slate-200 hover:bg-white/15"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <span className="mx-1 h-4 w-px bg-white/15" />

          {/* Color Swatches */}
          <div className="flex items-center gap-1">
            {ANNOTATION_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                title={c.label}
                onClick={() => setColor(c.hex)}
                style={{ backgroundColor: c.hex }}
                className={cn(
                  "h-5 w-5 rounded-full border-2 transition-transform",
                  color === c.hex
                    ? "scale-115 border-white ring-2 ring-white/40"
                    : "border-transparent opacity-80 hover:opacity-100"
                )}
              />
            ))}
          </div>

          {annotations.length > 0 && (
            <>
              <span className="mx-1 h-4 w-px bg-white/15" />
              <button
                type="button"
                title="Hoàn tác nét cuối (Ctrl+Z)"
                onClick={() => commitAnnotations(annotations.slice(0, -1))}
                className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-xs font-medium text-slate-200 hover:bg-white/15"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Hoàn tác</span>
              </button>
              <button
                type="button"
                title="Xóa toàn bộ highlight & ghi chú trên ảnh"
                onClick={() => commitAnnotations([])}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/35"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Xóa hết</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Main Zoomable Image Viewport */}
      <div
        className="relative flex flex-1 items-center justify-center overflow-auto p-4 sm:p-8"
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            setZoom((z) =>
              Math.max(50, Math.min(300, z + (e.deltaY < 0 ? 15 : -15)))
            );
          }
        }}
      >
        <div
          ref={stageRef}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          style={{
            width: `${zoom}%`,
            maxWidth: zoom <= 100 ? "min(92vw, 1100px)" : "none",
          }}
          className={cn(
            "relative inline-block select-none transition-[width] duration-150",
            cursorClass
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={captionDraft}
            draggable={false}
            referrerPolicy="no-referrer"
            className="block max-h-[76vh] w-full rounded-xl object-contain shadow-2xl"
            style={zoom > 100 ? { maxHeight: "none" } : undefined}
          />

          <ImageAnnotationsOverlay
            annotations={annotations}
            draftAnnotation={draftAnn}
            eraserActive={editable && tool === "eraser"}
            onDeleteAnnotation={(id) =>
              commitAnnotations(annotations.filter((a) => a.id !== id))
            }
            onClickTextNote={
              editable
                ? (ann) =>
                    setPendingText({
                      id: ann.id,
                      x: ann.x,
                      y: ann.y,
                      text: ann.text,
                      color: ann.color,
                    })
                : undefined
            }
          />

          {/* Inline Text Note Input Popover */}
          {pendingText && (
            <div
              style={{
                left: `${Math.min(82, Math.max(18, pendingText.x))}%`,
                top: `${Math.min(85, Math.max(15, pendingText.y))}%`,
              }}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute z-30 w-60 -translate-x-1/2 -translate-y-1/2 rounded-xl border border-amber-400 bg-slate-900 p-2.5 shadow-2xl"
            >
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Ghi chú trên ảnh
              </p>
              <input
                autoFocus
                type="text"
                value={pendingText.text}
                onChange={(e) =>
                  setPendingText({ ...pendingText, text: e.target.value })
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSaveTextNote();
                  } else if (e.key === "Escape") {
                    setPendingText(null);
                  }
                }}
                placeholder="Nhập nội dung ghi chú..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400"
              />
              <div className="mt-2 flex items-center justify-between gap-1">
                {pendingText.id ? (
                  <button
                    type="button"
                    onClick={() => {
                      commitAnnotations(
                        annotations.filter((a) => a.id !== pendingText.id)
                      );
                      setPendingText(null);
                    }}
                    className="rounded-lg px-2 py-1 text-[11px] font-medium text-rose-400 hover:bg-rose-500/20"
                  >
                    Xóa
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPendingText(null)}
                    className="rounded-lg px-2 py-1 text-[11px] text-slate-400 hover:bg-white/10"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveTextNote}
                    className="rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-300"
                  >
                    Lưu
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Floating Zoom Pill Bar (Notion-style) */}
      <div
        className="flex items-center justify-center pb-4 pt-1"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-slate-900/95 px-2.5 py-1.5 shadow-xl">
          <button
            type="button"
            title="Thu nhỏ (-)"
            onClick={() => setZoom((z) => Math.max(50, z - 25))}
            className="rounded-full p-1.5 text-slate-200 hover:bg-white/10"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Đặt lại 100%"
            onClick={() => setZoom(100)}
            className="min-w-[52px] rounded-full px-2 py-0.5 text-center font-mono text-xs font-bold text-slate-100 hover:bg-white/10"
          >
            {zoom}%
          </button>
          <button
            type="button"
            title="Phóng to (+)"
            onClick={() => setZoom((z) => Math.min(300, z + 25))}
            className="rounded-full p-1.5 text-slate-200 hover:bg-white/10"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          {zoom !== 100 && (
            <button
              type="button"
              title="Về kích thước mặc định"
              onClick={() => setZoom(100)}
              className="rounded-full p-1.5 text-slate-300 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

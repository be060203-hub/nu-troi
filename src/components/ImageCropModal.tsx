"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, RotateCw, RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ImageCropModalProps {
  src: string;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => Promise<void> | void;
}

type AspectPreset = "free" | "16:9" | "4:3" | "1:1";

interface CropBox {
  x: number; // 0..1 normalized to rotated image
  y: number;
  w: number;
  h: number;
}

type DragMode = "move" | "nw" | "ne" | "sw" | "se";

const ASPECT_RATIO_MAP: Record<AspectPreset, number | null> = {
  free: null,
  "16:9": 16 / 9,
  "4:3": 4 / 3,
  "1:1": 1,
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function ImageCropModal({
  src,
  onCancel,
  onConfirm,
}: ImageCropModalProps) {
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingImg, setLoadingImg] = useState(true);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [aspect, setAspect] = useState<AspectPreset>("free");
  const [crop, setCrop] = useState<CropBox>({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 });
  const [saving, setSaving] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStateRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    startCrop: CropBox;
    rect: DOMRect;
  } | null>(null);

  // Load image CORS-safely
  useEffect(() => {
    let cancelled = false;
    setLoadingImg(true);
    setLoadError(null);

    const loadImageElement = (url: string, withCors: boolean) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        if (withCors && !url.startsWith("data:") && !url.startsWith("blob:")) {
          img.crossOrigin = "anonymous";
        }
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("load_failed"));
        img.src = url;
      });

    (async () => {
      try {
        const img = await loadImageElement(src, true);
        if (!cancelled) {
          setImgEl(img);
          setLoadingImg(false);
        }
      } catch {
        // Fallback to /api/mirror-image for CORS-free dataUrl
        try {
          const res = await fetch("/api/mirror-image", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: src }),
          });
          const data = (await res.json()) as {
            ok?: boolean;
            dataUrl?: string;
          };
          if (data.ok && data.dataUrl) {
            const img = await loadImageElement(data.dataUrl, false);
            if (!cancelled) {
              setImgEl(img);
              setLoadingImg(false);
              return;
            }
          }
          throw new Error("mirror_failed");
        } catch {
          if (!cancelled) {
            setLoadError(
              "Không thể tải ảnh để cắt (bị chặn CORS hoặc URL không hợp lệ)."
            );
            setLoadingImg(false);
          }
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [src]);

  // Compute rotated image dimensions
  const rotatedDims = React.useMemo(() => {
    if (!imgEl) return { w: 1, h: 1 };
    const isSwapped = rotation === 90 || rotation === 270;
    return {
      w: isSwapped ? imgEl.naturalHeight : imgEl.naturalWidth,
      h: isSwapped ? imgEl.naturalWidth : imgEl.naturalHeight,
    };
  }, [imgEl, rotation]);

  // Adjust crop box when aspect preset changes
  const applyAspectPreset = (nextAspect: AspectPreset) => {
    setAspect(nextAspect);
    const ratio = ASPECT_RATIO_MAP[nextAspect];
    if (!ratio || !imgEl) return;

    // Normalized ratio accounting for rotated image aspect
    const imgRatio = rotatedDims.w / rotatedDims.h;
    const normRatio = ratio / imgRatio;

    setCrop((prev) => {
      let w = prev.w;
      let h = w / normRatio;
      if (h > 0.9) {
        h = 0.9;
        w = h * normRatio;
      }
      if (w > 0.9) {
        w = 0.9;
        h = w / normRatio;
      }
      const x = clamp(prev.x + (prev.w - w) / 2, 0, 1 - w);
      const y = clamp(prev.y + (prev.h - h) / 2, 0, 1 - h);
      return { x, y, w, h };
    });
  };

  // Draw preview canvas
  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgEl) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const maxW = 680;
    const maxH = 420;
    const scale = Math.min(maxW / rotatedDims.w, maxH / rotatedDims.h, 1);
    const cw = Math.max(1, Math.round(rotatedDims.w * scale));
    const ch = Math.max(1, Math.round(rotatedDims.h * scale));

    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }

    ctx.clearRect(0, 0, cw, ch);
    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    const drawW =
      rotation === 90 || rotation === 270 ? ch : cw;
    const drawH =
      rotation === 90 || rotation === 270 ? cw : ch;
    ctx.drawImage(imgEl, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    // Dark overlay outside crop box
    const cx = crop.x * cw;
    const cy = crop.y * ch;
    const cboxW = crop.w * cw;
    const cboxH = crop.h * ch;

    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.58)";
    ctx.beginPath();
    ctx.rect(0, 0, cw, ch);
    ctx.rect(cx, cy, cboxW, cboxH);
    ctx.fill("evenodd");

    // Crop border
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.strokeRect(cx, cy, cboxW, cboxH);

    // Rule-of-thirds grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.38)";
    ctx.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      const gx = cx + (cboxW * i) / 3;
      const gy = cy + (cboxH * i) / 3;
      ctx.beginPath();
      ctx.moveTo(gx, cy);
      ctx.lineTo(gx, cy + cboxH);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx, gy);
      ctx.lineTo(cx + cboxW, gy);
      ctx.stroke();
    }
    ctx.restore();
  }, [imgEl, rotation, rotatedDims, crop]);

  useEffect(() => {
    drawCanvas();
  }, [drawCanvas]);

  const startDrag = (
    mode: DragMode,
    e: React.PointerEvent<HTMLElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    e.preventDefault();
    e.stopPropagation();
    dragStateRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...crop },
      rect: canvas.getBoundingClientRect(),
    };
  };

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;
      const dx = (e.clientX - drag.startX) / Math.max(1, drag.rect.width);
      const dy = (e.clientY - drag.startY) / Math.max(1, drag.rect.height);
      const minSize = 0.08;
      const sc = drag.startCrop;
      const ratio = ASPECT_RATIO_MAP[aspect];
      const normRatio = ratio ? ratio / (rotatedDims.w / rotatedDims.h) : null;

      if (drag.mode === "move") {
        setCrop({
          ...sc,
          x: clamp(sc.x + dx, 0, 1 - sc.w),
          y: clamp(sc.y + dy, 0, 1 - sc.h),
        });
        return;
      }

      let x = sc.x;
      let y = sc.y;
      let w = sc.w;
      let h = sc.h;

      if (drag.mode === "se") {
        w = clamp(sc.w + dx, minSize, 1 - sc.x);
        h = normRatio
          ? clamp(w / normRatio, minSize, 1 - sc.y)
          : clamp(sc.h + dy, minSize, 1 - sc.y);
        if (normRatio) w = h * normRatio;
      } else if (drag.mode === "sw") {
        const right = sc.x + sc.w;
        w = clamp(sc.w - dx, minSize, right);
        h = normRatio
          ? clamp(w / normRatio, minSize, 1 - sc.y)
          : clamp(sc.h + dy, minSize, 1 - sc.y);
        if (normRatio) w = h * normRatio;
        x = right - w;
      } else if (drag.mode === "ne") {
        const bottom = sc.y + sc.h;
        w = clamp(sc.w + dx, minSize, 1 - sc.x);
        h = normRatio
          ? clamp(w / normRatio, minSize, bottom)
          : clamp(sc.h - dy, minSize, bottom);
        if (normRatio) w = h * normRatio;
        y = bottom - h;
      } else if (drag.mode === "nw") {
        const right = sc.x + sc.w;
        const bottom = sc.y + sc.h;
        w = clamp(sc.w - dx, minSize, right);
        h = normRatio
          ? clamp(w / normRatio, minSize, bottom)
          : clamp(sc.h - dy, minSize, bottom);
        if (normRatio) w = h * normRatio;
        x = right - w;
        y = bottom - h;
      }

      setCrop({ x, y, w, h });
    };

    const onPointerUp = () => {
      dragStateRef.current = null;
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [aspect, rotatedDims]);

  const handleConfirmCrop = async () => {
    if (!imgEl || saving) return;
    setSaving(true);
    try {
      // Render full-resolution rotated image onto offscreen canvas
      const rotCanvas = document.createElement("canvas");
      rotCanvas.width = rotatedDims.w;
      rotCanvas.height = rotatedDims.h;
      const rotCtx = rotCanvas.getContext("2d");
      if (!rotCtx) throw new Error("Canvas context unavailable");

      rotCtx.translate(rotatedDims.w / 2, rotatedDims.h / 2);
      rotCtx.rotate((rotation * Math.PI) / 180);
      rotCtx.drawImage(
        imgEl,
        -imgEl.naturalWidth / 2,
        -imgEl.naturalHeight / 2
      );

      // Extract cropped rectangle
      const sx = Math.max(0, Math.round(crop.x * rotatedDims.w));
      const sy = Math.max(0, Math.round(crop.y * rotatedDims.h));
      const sw = Math.max(16, Math.round(crop.w * rotatedDims.w));
      const sh = Math.max(16, Math.round(crop.h * rotatedDims.h));

      const outCanvas = document.createElement("canvas");
      outCanvas.width = sw;
      outCanvas.height = sh;
      const outCtx = outCanvas.getContext("2d");
      if (!outCtx) throw new Error("Output canvas unavailable");

      outCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob((b) => resolve(b), "image/webp", 0.92)
      );
      if (!blob) throw new Error("Không xuất được file ảnh đã cắt.");

      const file = new File([blob], `cropped-${Date.now()}.webp`, {
        type: "image/webp",
      });
      await onConfirm(file);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Lỗi khi cắt ảnh."
      );
    } finally {
      setSaving(false);
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Cắt &amp; Xoay hình ảnh
          </h3>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold text-slate-500">
              Tỷ lệ:
            </span>
            {(
              [
                { id: "free", label: "Tự do" },
                { id: "16:9", label: "16:9" },
                { id: "4:3", label: "4:3" },
                { id: "1:1", label: "1:1" },
              ] as Array<{ id: AspectPreset; label: string }>
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyAspectPreset(p.id)}
                className={cn(
                  "rounded-lg border px-2.5 py-1 font-semibold transition",
                  aspect === p.id
                    ? "border-surgical-600 bg-surgical-600 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setRotation((r) => ((r + 90) % 360) as 0 | 90 | 180 | 270)
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Xoay 90°
            </button>
            <button
              type="button"
              onClick={() => {
                setRotation(0);
                setAspect("free");
                setCrop({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 });
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Đặt lại
            </button>
          </div>
        </div>

        {/* Canvas Workspace */}
        <div className="flex min-h-[300px] items-center justify-center bg-slate-950/90 p-5">
          {loadingImg ? (
            <div className="flex flex-col items-center gap-2 text-xs text-slate-300">
              <Loader2 className="h-6 w-6 animate-spin" />
              <span>Đang tải ảnh...</span>
            </div>
          ) : loadError ? (
            <p className="max-w-md text-center text-xs text-rose-400">
              {loadError}
            </p>
          ) : (
            <div className="relative inline-block select-none">
              <canvas
                ref={canvasRef}
                className="block max-w-full rounded-lg shadow-lg"
              />
              {/* Interactive crop overlay box */}
              <div
                onPointerDown={(e) => startDrag("move", e)}
                style={{
                  left: `${crop.x * 100}%`,
                  top: `${crop.y * 100}%`,
                  width: `${crop.w * 100}%`,
                  height: `${crop.h * 100}%`,
                }}
                className="absolute cursor-move"
              >
                {(["nw", "ne", "sw", "se"] as const).map((corner) => (
                  <button
                    key={corner}
                    type="button"
                    aria-label={`Resize ${corner}`}
                    onPointerDown={(e) => startDrag(corner, e)}
                    className={cn(
                      "absolute h-3.5 w-3.5 rounded-full border-2 border-surgical-700 bg-white shadow",
                      corner === "nw" && "-left-1.5 -top-1.5 cursor-nwse-resize",
                      corner === "ne" && "-right-1.5 -top-1.5 cursor-nesw-resize",
                      corner === "sw" && "-bottom-1.5 -left-1.5 cursor-nesw-resize",
                      corner === "se" && "-bottom-1.5 -right-1.5 cursor-nwse-resize"
                    )}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={loadingImg || Boolean(loadError) || saving}
            onClick={handleConfirmCrop}
            className="inline-flex items-center gap-1.5 rounded-xl bg-surgical-700 px-4 py-2 text-xs font-semibold text-white hover:bg-surgical-800 disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            Áp dụng cắt ảnh
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

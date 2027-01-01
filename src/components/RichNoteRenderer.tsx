"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import katex from "katex";
import { CheckCircle2, MessageSquare, Send, Trash2, X } from "lucide-react";
import { normalizeNoteHtml } from "@/lib/noteImporter";
import {
  detectEmbedInfo,
  parseCommentEntries,
  resolveNoteImageUpload,
  type CommentEntry,
  type EmbedKind,
} from "@/components/editorExtensions";
import { decodeHtmlBase64 } from "@/components/HtmlDiagramBlock";
import {
  ImageLightboxModal,
  buildAnnotationsOverlayHtml,
  parseImageAnnotations,
  type ImageAnnotation,
} from "@/components/ImageLightboxModal";

interface RichNoteRendererProps {
  html: string;
  sectionId?: string;
  className?: string;
  highlightQuery?: string;
  onReplaceImage?: (oldSrc: string, newSrc: string) => void;
  currentMember?: {
    id: string;
    name: string;
    color?: string;
  };
  onUpdateHtml?: (nextHtml: string, summary?: string) => void;
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function buildAttachmentRecoveryHtml(
  src: string,
  filename: string,
  alt: string
): string {
  return `<div class="notion-img-recovery" data-recovery-src="${escapeAttr(src)}">
    <div class="notion-img-recovery-info">
      <strong>Ảnh nội bộ từ Notion: ${escapeAttr(filename || "Chưa có URL công khai")}</strong>
      ${alt ? `<span class="notion-img-recovery-alt">${escapeAttr(alt)}</span>` : ""}
      <span class="notion-img-recovery-hint">Bấm nút bên phải để tải ảnh lên (hoặc dùng Import → Notion Export .zip)</span>
    </div>
    <button type="button" data-replace-img-src="${escapeAttr(src)}" class="notion-img-recovery-btn">Chọn ảnh thay thế</button>
  </div>`;
}

function RichNoteRendererInner({
  html,
  sectionId,
  className,
  highlightQuery,
  onReplaceImage,
  currentMember,
  onUpdateHtml,
}: RichNoteRendererProps) {
  const [mounted, setMounted] = useState(false);
  const [pendingReplaceSrc, setPendingReplaceSrc] = useState<string | null>(
    null
  );
  const [activeComment, setActiveComment] = useState<{
    commentId: string;
    entries: CommentEntry[];
    quotedText: string;
    top: number;
    left: number;
  } | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [lightboxImage, setLightboxImage] = useState<{
    imgIndex: number;
    src: string;
    alt: string;
    align: "left" | "center" | "right";
    width: string | null;
    annotations: ImageAnnotation[];
  } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const renderedHtml = useMemo(() => {
    if (!html) return "";
    if (!mounted || typeof window === "undefined" || typeof DOMParser === "undefined") {
      return html;
    }

    const normalized = normalizeNoteHtml(html);
    const parser = new DOMParser();
    const doc = parser.parseFromString(normalized, "text/html");

    // 1. Render all math nodes via KaTeX
    doc
      .querySelectorAll("[data-math-inline], [data-math-block]")
      .forEach((el) => {
        const isBlock = el.hasAttribute("data-math-block");
        const tex = (
          el.getAttribute("data-latex") ||
          el.textContent ||
          ""
        ).trim();
        if (!tex) return;
        try {
          el.innerHTML = katex.renderToString(tex, {
            displayMode: isBlock,
            throwOnError: false,
            strict: false,
          });
        } catch {
          el.textContent = tex;
        }
      });

    // 1b. Assign deterministic IDs to headings for Document Outline navigation
    if (sectionId) {
      doc.querySelectorAll("h1, h2, h3, h4").forEach((heading, idx) => {
        heading.setAttribute("id", `sec-${sectionId}-h-${idx}`);
      });
    }

    // 2. Harden images, render annotation overlays & enable click-to-zoom lightbox
    doc.querySelectorAll("img").forEach((img, imgIdx) => {
      const src = (img.getAttribute("src") || "").trim();
      const alt = img.getAttribute("alt") || "";
      const filename = img.getAttribute("data-filename") || "";
      const align = img.getAttribute("data-align");
      const width = img.getAttribute("data-width");
      const rawAnnotations = img.getAttribute("data-annotations");
      const parsedAnns = parseImageAnnotations(rawAnnotations);
      img.setAttribute("referrerpolicy", "no-referrer");

      const isAttachment =
        !src ||
        img.getAttribute("data-notion-attachment") === "true" ||
        src.startsWith("attachment:") ||
        src.startsWith("notion-file-block://") ||
        src.startsWith("blob:");

      if (isAttachment) {
        const wrapper = doc.createElement("div");
        wrapper.innerHTML = buildAttachmentRecoveryHtml(src, filename, alt);
        const card = wrapper.firstElementChild;
        if (card) img.replaceWith(card);
        return;
      }

      const figure = doc.createElement("figure");
      figure.className = "notion-img-figure";
      figure.setAttribute(
        "data-align",
        align === "left" || align === "right" ? align : "center"
      );

      const stage = doc.createElement("div");
      stage.className = "notion-img-stage";
      stage.setAttribute("data-lightbox-img-idx", String(imgIdx));
      stage.setAttribute("title", "Bấm vào ảnh để xem rõ hơn, zoom & ghi chú");
      if (width) {
        stage.setAttribute("style", `width: ${width};`);
      }

      const clonedImg = img.cloneNode(true) as HTMLImageElement;
      clonedImg.removeAttribute("style");
      clonedImg.setAttribute("data-lightbox-img-idx", String(imgIdx));
      stage.appendChild(clonedImg);

      if (parsedAnns.length > 0) {
        const overlayWrap = doc.createElement("div");
        overlayWrap.innerHTML = buildAnnotationsOverlayHtml(parsedAnns);
        if (overlayWrap.firstElementChild) {
          stage.appendChild(overlayWrap.firstElementChild);
        }
      }

      figure.appendChild(stage);
      if (alt.trim()) {
        const caption = doc.createElement("figcaption");
        caption.className = "notion-img-caption";
        caption.textContent = alt.trim();
        figure.appendChild(caption);
      }
      img.replaceWith(figure);
    });

    // 3. Ensure task list checkboxes are read-only in Read mode
    doc.querySelectorAll('input[type="checkbox"]').forEach((checkbox) => {
      checkbox.setAttribute("disabled", "true");
    });

    // 3b. Render Callout emoji badge in Read mode
    doc.querySelectorAll("div[data-callout]").forEach((callout) => {
      const emoji = callout.getAttribute("data-callout-emoji");
      if (emoji && !callout.querySelector(":scope > .notion-callout-emoji")) {
        const badge = doc.createElement("span");
        badge.className = "notion-callout-emoji";
        badge.textContent = emoji;
        callout.prepend(badge);
      }
    });

    // 3c. Render Embed / Bookmark blocks in Read mode
    doc.querySelectorAll("div[data-embed-block]").forEach((el) => {
      const url = (el.getAttribute("data-embed-url") || "").trim();
      if (!url) {
        el.remove();
        return;
      }
      const kindAttr = (el.getAttribute("data-embed-kind") || "bookmark") as EmbedKind;
      const title = el.getAttribute("data-embed-title") || "";
      const desc = el.getAttribute("data-embed-desc") || "";
      const info = detectEmbedInfo(url, kindAttr);
      const isIframe =
        info.kind === "youtube" || info.kind === "drive" || info.kind === "pdf";

      const card = doc.createElement("div");
      card.className = "notion-embed-card";

      const header = doc.createElement("div");
      header.className = "notion-embed-header";
      const titleWrap = doc.createElement("div");
      titleWrap.className = "notion-embed-title-wrap";
      const titleEl = doc.createElement("div");
      titleEl.className = "notion-embed-title";
      titleEl.textContent = title || info.domain;
      titleWrap.appendChild(titleEl);
      if (desc) {
        const descEl = doc.createElement("div");
        descEl.className = "notion-embed-desc";
        descEl.textContent = desc;
        titleWrap.appendChild(descEl);
      }
      header.appendChild(titleWrap);

      const link = doc.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "notion-embed-open";
      link.textContent = "Mở liên kết ↗";
      header.appendChild(link);
      card.appendChild(header);

      if (isIframe) {
        const iframe = doc.createElement("iframe");
        iframe.src = info.embedUrl;
        iframe.title = title || "Embedded content";
        iframe.className = "notion-embed-iframe";
        iframe.setAttribute("allowfullscreen", "true");
        card.appendChild(iframe);
      } else {
        const footer = doc.createElement("a");
        footer.href = url;
        footer.target = "_blank";
        footer.rel = "noopener noreferrer";
        footer.className = "notion-embed-url";
        footer.textContent = url;
        card.appendChild(footer);
      }

      el.replaceWith(card);
    });

    // 3d. Render HTML Diagram blocks in Read mode
    doc.querySelectorAll("div[data-html-diagram]").forEach((el) => {
      const encoded = (el.getAttribute("data-diagram-html") || "").trim();
      if (!encoded) {
        el.remove();
        return;
      }
      const title = el.getAttribute("data-diagram-title") || "Sơ đồ HTML";
      const heightNum = Number(el.getAttribute("data-diagram-height")) || 540;
      const decoded = decodeHtmlBase64(encoded);

      const card = doc.createElement("div");
      card.className = "notion-embed-card";

      const header = doc.createElement("div");
      header.className = "notion-embed-header";

      const titleWrap = doc.createElement("div");
      titleWrap.className = "notion-embed-title-wrap";
      const titleEl = doc.createElement("div");
      titleEl.className = "notion-embed-title";
      titleEl.textContent = `📊 ${title}`;
      titleWrap.appendChild(titleEl);
      header.appendChild(titleWrap);

      const dlBtn = doc.createElement("button");
      dlBtn.type = "button";
      dlBtn.className = "notion-embed-open";
      dlBtn.textContent = "Tải về .html ↓";
      dlBtn.setAttribute("data-download-diagram-b64", encoded);
      dlBtn.setAttribute("data-download-diagram-title", title);
      header.appendChild(dlBtn);
      card.appendChild(header);

      const iframe = doc.createElement("iframe");
      iframe.setAttribute("srcdoc", decoded);
      iframe.setAttribute("sandbox", "allow-same-origin allow-scripts");
      iframe.setAttribute("title", title);
      iframe.setAttribute("style", `width:100%;height:${heightNum}px;border:0;display:block;background:#ffffff;`);
      card.appendChild(iframe);

      el.replaceWith(card);
    });

    // 4. Highlight search query hits in Read mode
    const q = highlightQuery?.trim();
    if (q && q.length >= 2) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`(${escaped})`, "gi");
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
      const textNodes: Text[] = [];
      let current: Node | null;
      while ((current = walker.nextNode())) {
        const parent = current.parentElement;
        if (
          parent &&
          !parent.closest(
            ".katex, [data-math-inline], [data-math-block], script, style"
          ) &&
          current.nodeValue &&
          regex.test(current.nodeValue)
        ) {
          textNodes.push(current as Text);
        }
        regex.lastIndex = 0;
      }
      for (const textNode of textNodes) {
        const val = textNode.nodeValue || "";
        const frag = doc.createDocumentFragment();
        let lastIdx = 0;
        let m: RegExpExecArray | null;
        regex.lastIndex = 0;
        while ((m = regex.exec(val)) !== null) {
          if (m.index > lastIdx) {
            frag.appendChild(doc.createTextNode(val.slice(lastIdx, m.index)));
          }
          const mark = doc.createElement("mark");
          mark.className = "search-hit-mark";
          mark.textContent = m[0];
          frag.appendChild(mark);
          lastIdx = m.index + m[0].length;
        }
        if (lastIdx < val.length) {
          frag.appendChild(doc.createTextNode(val.slice(lastIdx)));
        }
        textNode.replaceWith(frag);
      }

      // Auto-open any nested <details> toggle containing a search hit
      doc.querySelectorAll("details").forEach((detailsEl) => {
        if (detailsEl.querySelector("mark.search-hit-mark")) {
          detailsEl.setAttribute("open", "true");
        }
      });
    }

    // Wrap tables in a horizontal scroll container so wide tables never get clipped in split view
    doc.querySelectorAll("table").forEach((tableEl) => {
      if (tableEl.parentElement?.classList.contains("note-table-scroll")) return;
      const wrapper = doc.createElement("div");
      wrapper.className = "note-table-scroll";
      tableEl.parentNode?.insertBefore(wrapper, tableEl);
      wrapper.appendChild(tableEl);
    });

    return doc.body.innerHTML;
  }, [html, sectionId, mounted, highlightQuery]);

  // Runtime image error fallback (e.g. expired Notion signed URL)
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const handleImgError = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLImageElement)) return;
      const src = target.getAttribute("src") || "";
      const alt = target.getAttribute("alt") || "";
      const filename =
        target.getAttribute("data-filename") ||
        src.split("?")[0].split("/").pop() ||
        "image.png";
      const wrapper = document.createElement("div");
      wrapper.innerHTML = buildAttachmentRecoveryHtml(src, filename, alt);
      const card = wrapper.firstElementChild;
      if (card) target.replaceWith(card);
    };

    root.addEventListener("error", handleImgError, true);
    return () => root.removeEventListener("error", handleImgError, true);
  }, [renderedHtml]);

  const updateReadModeComment = (
    commentId: string,
    nextEntries: CommentEntry[],
    summary: string
  ) => {
    if (!onUpdateHtml || typeof DOMParser === "undefined") return;
    const parser = new DOMParser();
    const doc = parser.parseFromString(html || "", "text/html");
    const spans = Array.from(
      doc.querySelectorAll(`span[data-comment-id="${commentId}"]`)
    );
    if (spans.length === 0) return;

    if (nextEntries.length === 0) {
      for (const sp of spans) {
        const parent = sp.parentNode;
        if (!parent) continue;
        while (sp.firstChild) parent.insertBefore(sp.firstChild, sp);
        sp.remove();
      }
      setActiveComment(null);
    } else {
      const encoded = JSON.stringify(nextEntries);
      for (const sp of spans) {
        sp.setAttribute("data-comments", encoded);
      }
      setActiveComment((prev) =>
        prev && prev.commentId === commentId
          ? { ...prev, entries: nextEntries }
          : prev
      );
    }
    onUpdateHtml(doc.body.innerHTML, summary);
  };

  const updateReadModeImage = (
    imgIndex: number,
    updates: {
      align?: "left" | "center" | "right";
      width?: string;
      alt?: string;
      annotations?: ImageAnnotation[];
    },
    summary: string
  ) => {
    if (!onUpdateHtml || typeof DOMParser === "undefined") return;
    const parser = new DOMParser();
    const doc = parser.parseFromString(html || "", "text/html");
    const imgs = doc.querySelectorAll("img");
    const target = imgs[imgIndex];
    if (!target) return;
    if (updates.align !== undefined) {
      target.setAttribute("data-align", updates.align);
    }
    if (updates.width !== undefined) {
      target.setAttribute("data-width", updates.width);
      target.setAttribute("style", `width: ${updates.width};`);
    }
    if (updates.alt !== undefined) {
      if (updates.alt.trim()) target.setAttribute("alt", updates.alt.trim());
      else target.removeAttribute("alt");
    }
    if (updates.annotations !== undefined) {
      if (updates.annotations.length > 0) {
        target.setAttribute("data-annotations", JSON.stringify(updates.annotations));
      } else {
        target.removeAttribute("data-annotations");
      }
    }
    setLightboxImage((prev) =>
      prev && prev.imgIndex === imgIndex
        ? {
            ...prev,
            align: updates.align ?? prev.align,
            width: updates.width ?? prev.width,
            alt: updates.alt ?? prev.alt,
            annotations: updates.annotations ?? prev.annotations,
          }
        : prev
    );
    onUpdateHtml(doc.body.innerHTML, summary);
  };

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const commentSpan = (e.target as HTMLElement).closest(
      "span[data-comment-id]"
    ) as HTMLElement | null;
    if (commentSpan) {
      const commentId = commentSpan.getAttribute("data-comment-id") || "";
      if (commentId) {
        const entries = parseCommentEntries(
          commentSpan.getAttribute("data-comments")
        );
        const allSame = containerRef.current?.querySelectorAll(
          `span[data-comment-id="${commentId}"]`
        );
        const quoted = allSame
          ? Array.from(allSame)
              .map((el) => el.textContent || "")
              .join("")
              .trim()
          : (commentSpan.textContent || "").trim();
        const rect = commentSpan.getBoundingClientRect();
        const popWidth = 320;
        const left = Math.min(
          window.innerWidth - popWidth - 12,
          Math.max(12, rect.left)
        );
        const top = Math.min(
          window.innerHeight - 280,
          Math.max(68, rect.bottom + 8)
        );
        setReplyDraft("");
        setActiveComment({
          commentId,
          entries,
          quotedText: quoted.slice(0, 140),
          top,
          left,
        });
        return;
      }
    }

    const dlBtn = (e.target as HTMLElement).closest(
      "[data-download-diagram-b64]"
    ) as HTMLElement | null;
    if (dlBtn) {
      e.preventDefault();
      e.stopPropagation();
      const b64 = dlBtn.getAttribute("data-download-diagram-b64") || "";
      const title = dlBtn.getAttribute("data-download-diagram-title") || "so-do-html";
      const raw = decodeHtmlBase64(b64);
      if (raw) {
        const blob = new Blob([raw], { type: "text/html;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        const safeName = title
          .toLowerCase()
          .replace(/[^a-z0-9\u00C0-\u1EF9]+/gi, "-")
          .replace(/^-|-$/g, "");
        a.href = url;
        a.download = `${safeName || "so-do-html"}.html`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
      return;
    }

    const btn = (e.target as HTMLElement).closest(
      "[data-replace-img-src]"
    ) as HTMLElement | null;
    if (btn && onReplaceImage) {
      const oldSrc = btn.getAttribute("data-replace-img-src") || "";
      setPendingReplaceSrc(oldSrc);
      fileInputRef.current?.click();
      return;
    }

    const stageEl = (e.target as HTMLElement).closest(
      "[data-lightbox-img-idx]"
    ) as HTMLElement | null;
    if (stageEl) {
      const imgEl =
        stageEl instanceof HTMLImageElement
          ? stageEl
          : (stageEl.querySelector("img") as HTMLImageElement | null);
      if (imgEl && imgEl.getAttribute("src")) {
        const idxNum = Number(stageEl.getAttribute("data-lightbox-img-idx") || 0);
        const rawAlign = imgEl.getAttribute("data-align");
        setLightboxImage({
          imgIndex: Number.isFinite(idxNum) ? idxNum : 0,
          src: imgEl.getAttribute("src") || "",
          alt: imgEl.getAttribute("alt") || "",
          align: rawAlign === "left" || rawAlign === "right" ? rawAlign : "center",
          width: imgEl.getAttribute("data-width") || null,
          annotations: parseImageAnnotations(imgEl.getAttribute("data-annotations")),
        });
        return;
      }
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || pendingReplaceSrc === null || !onReplaceImage) return;
    try {
      const url = await resolveNoteImageUpload(file);
      if (url) {
        onReplaceImage(pendingReplaceSrc, url);
      }
    } finally {
      setPendingReplaceSrc(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />
      <div
        ref={containerRef}
        onClick={handleContainerClick}
        className={className}
        dangerouslySetInnerHTML={{ __html: renderedHtml }}
      />

      {lightboxImage && (
        <ImageLightboxModal
          src={lightboxImage.src}
          alt={lightboxImage.alt}
          align={lightboxImage.align}
          width={lightboxImage.width}
          annotations={lightboxImage.annotations}
          editable={Boolean(onUpdateHtml)}
          onUpdateAlign={
            onUpdateHtml
              ? (nextAlign) =>
                  updateReadModeImage(lightboxImage.imgIndex, { align: nextAlign }, "Căn chỉnh lề ảnh")
              : undefined
          }
          onUpdateWidth={
            onUpdateHtml
              ? (nextWidth) =>
                  updateReadModeImage(lightboxImage.imgIndex, { width: nextWidth }, "Đổi kích thước ảnh")
              : undefined
          }
          onUpdateAlt={
            onUpdateHtml
              ? (nextAlt) =>
                  updateReadModeImage(lightboxImage.imgIndex, { alt: nextAlt }, "Cập nhật chú thích ảnh")
              : undefined
          }
          onUpdateAnnotations={
            onUpdateHtml
              ? (nextAnns) =>
                  updateReadModeImage(
                    lightboxImage.imgIndex,
                    { annotations: nextAnns },
                    "Cập nhật highlight & ghi chú trên ảnh"
                  )
              : undefined
          }
          onClose={() => setLightboxImage(null)}
        />
      )}

      {activeComment &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            style={{ top: activeComment.top, left: activeComment.left }}
            className="fixed z-[125] w-[320px] rounded-xl border border-amber-300/90 bg-white p-3 text-xs shadow-2xl dark:border-amber-600/60 dark:bg-slate-900"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                <MessageSquare className="h-3.5 w-3.5" />
                Bình luận ({activeComment.entries.length})
              </span>
              <div className="flex items-center gap-1">
                {onUpdateHtml && (
                  <button
                    type="button"
                    title="Đánh dấu đã xử lý & gỡ bình luận"
                    onClick={() =>
                      updateReadModeComment(
                        activeComment.commentId,
                        [],
                        "Đánh dấu đã xử lý bình luận"
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    Xong
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveComment(null)}
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {activeComment.quotedText && (
              <p className="mb-2 line-clamp-2 rounded-lg border-l-2 border-amber-400 bg-amber-50/70 px-2 py-1 text-[11px] italic text-slate-600 dark:bg-amber-950/30 dark:text-slate-300">
                “{activeComment.quotedText}”
              </p>
            )}

            <div className="max-h-48 space-y-2 overflow-y-auto pr-0.5">
              {activeComment.entries.map((entry) => (
                <div
                  key={entry.id}
                  className="group/cmt rounded-lg border border-slate-100 bg-slate-50/80 p-2 dark:border-slate-800 dark:bg-slate-950/70"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: entry.authorColor || "#2563EB" }}
                      />
                      <span className="truncate text-[11px] font-bold text-slate-800 dark:text-slate-100">
                        {entry.authorName}
                      </span>
                      <span className="shrink-0 text-[10px] text-slate-400">
                        {new Date(entry.createdAt).toLocaleString("vi-VN", {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    {onUpdateHtml && (
                      <button
                        type="button"
                        title="Xóa bình luận này"
                        onClick={() =>
                          updateReadModeComment(
                            activeComment.commentId,
                            activeComment.entries.filter((e) => e.id !== entry.id),
                            "Xóa bình luận"
                          )
                        }
                        className="rounded p-0.5 text-slate-400 opacity-0 transition hover:text-rose-600 group-hover/cmt:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-700 dark:text-slate-200">
                    {entry.text}
                  </p>
                </div>
              ))}
            </div>

            {onUpdateHtml && (
              <div className="mt-2 flex items-center gap-1.5">
                <input
                  type="text"
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && replyDraft.trim()) {
                      e.preventDefault();
                      const nextEntry: CommentEntry = {
                        id: `c_${Date.now()}`,
                        authorId: currentMember?.id || "member",
                        authorName: currentMember?.name || "Thành viên",
                        authorColor: currentMember?.color || "#2563EB",
                        text: replyDraft.trim(),
                        createdAt: new Date().toISOString(),
                      };
                      updateReadModeComment(
                        activeComment.commentId,
                        [...activeComment.entries, nextEntry],
                        "Trả lời bình luận"
                      );
                      setReplyDraft("");
                    } else if (e.key === "Escape") {
                      setActiveComment(null);
                    }
                  }}
                  placeholder="Trả lời bình luận..."
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={!replyDraft.trim()}
                  onClick={() => {
                    if (!replyDraft.trim()) return;
                    const nextEntry: CommentEntry = {
                      id: `c_${Date.now()}`,
                      authorId: currentMember?.id || "member",
                      authorName: currentMember?.name || "Thành viên",
                      authorColor: currentMember?.color || "#2563EB",
                      text: replyDraft.trim(),
                      createdAt: new Date().toISOString(),
                    };
                    updateReadModeComment(
                      activeComment.commentId,
                      [...activeComment.entries, nextEntry],
                      "Trả lời bình luận"
                    );
                    setReplyDraft("");
                  }}
                  className="rounded-lg bg-amber-500 p-1.5 text-white hover:bg-amber-600 disabled:opacity-40"
                  title="Gửi phản hồi"
                >
                  <Send className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
}

export const RichNoteRenderer = React.memo(RichNoteRendererInner);

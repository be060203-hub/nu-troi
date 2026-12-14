"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import katex from "katex";
import { normalizeNoteHtml } from "@/lib/noteImporter";
import {
  detectEmbedInfo,
  resolveNoteImageUpload,
  type EmbedKind,
} from "@/components/editorExtensions";
import { decodeHtmlBase64 } from "@/components/HtmlDiagramBlock";

interface RichNoteRendererProps {
  html: string;
  sectionId?: string;
  className?: string;
  highlightQuery?: string;
  onReplaceImage?: (oldSrc: string, newSrc: string) => void;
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
}: RichNoteRendererProps) {
  const [mounted, setMounted] = useState(false);
  const [pendingReplaceSrc, setPendingReplaceSrc] = useState<string | null>(
    null
  );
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
      doc.querySelectorAll("h1, h2, h3").forEach((heading, idx) => {
        heading.setAttribute("id", `sec-${sectionId}-h-${idx}`);
      });
    }

    // 2. Harden images & replace private Notion attachment: / blob: images with recovery card
    doc.querySelectorAll("img").forEach((img) => {
      const src = (img.getAttribute("src") || "").trim();
      const alt = img.getAttribute("alt") || "";
      const filename = img.getAttribute("data-filename") || "";
      const align = img.getAttribute("data-align");
      const width = img.getAttribute("data-width");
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

      if (width) {
        img.setAttribute("data-width", width);
        img.setAttribute("style", `width: ${width};`);
      }

      if (alt || align) {
        const figure = doc.createElement("figure");
        figure.className = "notion-img-figure";
        figure.setAttribute(
          "data-align",
          align === "left" || align === "right" ? align : "center"
        );
        const clonedImg = img.cloneNode(true) as HTMLImageElement;
        figure.appendChild(clonedImg);
        if (alt.trim()) {
          const caption = doc.createElement("figcaption");
          caption.className = "notion-img-caption";
          caption.textContent = alt.trim();
          figure.appendChild(caption);
        }
        img.replaceWith(figure);
      }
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

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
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
    if (!btn || !onReplaceImage) return;
    const oldSrc = btn.getAttribute("data-replace-img-src") || "";
    setPendingReplaceSrc(oldSrc);
    fileInputRef.current?.click();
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
    </>
  );
}

export const RichNoteRenderer = React.memo(RichNoteRendererInner);

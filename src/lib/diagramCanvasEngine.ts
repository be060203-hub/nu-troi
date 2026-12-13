import { applyMedicalAutoReplace } from "@/lib/medicalSymbols";

export type DiagramShapeKind = "textbox" | "box" | "callout" | "arrow" | "circle";

export interface ElementTransformState {
  tx: number;
  ty: number;
  rot: number;
  sx: number;
  sy: number;
}

export function isSvgElement(el: Element | null): el is SVGElement {
  return Boolean(el && el.namespaceURI === "http://www.w3.org/2000/svg");
}

export function isSvgTextElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  return tag === "text" || tag === "tspan";
}

export function rgbToHex(color: string, fallback = "#0f172a"): string {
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

export function getEditableText(el: Element): string {
  if (el.getAttribute("data-nt-shape") === "arrow") return "";
  if (isSvgTextElement(el)) {
    return (el.textContent || "").trim();
  }
  const hasBlockChildren = Array.from(el.children).some((c) =>
    /^(div|section|article|table|ul|ol|svg|header|footer|main)$/i.test(c.tagName)
  );
  if (!hasBlockChildren) {
    return (el.textContent || "").trim();
  }
  return Array.from(el.childNodes)
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent || "")
    .join("")
    .trim();
}

export function setEditableText(el: Element, value: string): void {
  if (el.getAttribute("data-nt-shape") === "arrow") return;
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

export function parseElementTransform(el: Element): ElementTransformState {
  const raw = isSvgElement(el)
    ? el.getAttribute("transform") || ""
    : (el as HTMLElement).style.transform || "";

  let tx = 0;
  let ty = 0;
  let rot = 0;
  let sx = 1;
  let sy = 1;

  const tMatch = raw.match(
    /translate\(\s*([+-]?\d*\.?\d+)(?:px)?\s*(?:,\s*([+-]?\d*\.?\d+)(?:px)?)?\s*\)/i
  );
  if (tMatch) {
    tx = parseFloat(tMatch[1]) || 0;
    ty = tMatch[2] !== undefined ? parseFloat(tMatch[2]) || 0 : 0;
  }

  const rMatch = raw.match(/rotate\(\s*([+-]?\d*\.?\d+)(?:deg)?/i);
  if (rMatch) {
    rot = parseFloat(rMatch[1]) || 0;
  }

  const sMatch = raw.match(
    /scale\(\s*([+-]?\d*\.?\d+)(?:\s*,\s*([+-]?\d*\.?\d+))?\s*\)/i
  );
  if (sMatch) {
    sx = parseFloat(sMatch[1]) || 1;
    sy = sMatch[2] !== undefined ? parseFloat(sMatch[2]) || sx : sx;
  }

  return { tx, ty, rot, sx, sy };
}

export function applyElementTransform(
  el: Element,
  t: Partial<ElementTransformState>
): void {
  const cur = parseElementTransform(el);
  const tx = Math.round((t.tx ?? cur.tx) * 10) / 10;
  const ty = Math.round((t.ty ?? cur.ty) * 10) / 10;
  const rot = Math.round((t.rot ?? cur.rot) * 10) / 10;
  const sx = Math.round((t.sx ?? cur.sx) * 1000) / 1000;
  const sy = Math.round((t.sy ?? cur.sy) * 1000) / 1000;

  if (isSvgElement(el)) {
    const parts: string[] = [];
    if (tx !== 0 || ty !== 0) parts.push(`translate(${tx}, ${ty})`);
    if (rot !== 0) parts.push(`rotate(${rot})`);
    if (sx !== 1 || sy !== 1) parts.push(`scale(${sx}, ${sy})`);
    if (parts.length > 0) {
      el.setAttribute("transform", parts.join(" "));
    } else {
      el.removeAttribute("transform");
    }
  } else {
    const htmlEl = el as HTMLElement;
    const parts: string[] = [];
    if (tx !== 0 || ty !== 0) parts.push(`translate(${tx}px, ${ty}px)`);
    if (rot !== 0) parts.push(`rotate(${rot}deg)`);
    if (sx !== 1 || sy !== 1) parts.push(`scale(${sx}, ${sy})`);
    htmlEl.style.transform = parts.join(" ");
  }
}

export function resetElementTransform(el: Element): void {
  applyElementTransform(el, { tx: 0, ty: 0, rot: 0, sx: 1, sy: 1 });
}

function convertScreenDeltaToSvg(
  svgEl: SVGElement,
  dx: number,
  dy: number
): { dx: number; dy: number } {
  const ownerSvg =
    svgEl.tagName.toLowerCase() === "svg"
      ? (svgEl as SVGSVGElement)
      : svgEl.ownerSVGElement;
  if (!ownerSvg) return { dx, dy };
  const ctm = ownerSvg.getScreenCTM();
  if (!ctm || ctm.a === 0 || ctm.d === 0) return { dx, dy };
  return {
    dx: dx / ctm.a,
    dy: dy / ctm.d,
  };
}

export function insertDiagramElement(
  doc: Document,
  kind: DiagramShapeKind
): HTMLElement {
  const win = doc.defaultView;
  if (win) {
    const bodyPos = win.getComputedStyle(doc.body).position;
    if (bodyPos === "static") {
      doc.body.style.position = "relative";
    }
  }

  const scrollX = win?.scrollX || 0;
  const scrollY = win?.scrollY || 0;
  const vw = win?.innerWidth || 720;
  const vh = win?.innerHeight || 480;
  const jitter = Math.round((Math.random() - 0.5) * 32);

  const el = doc.createElement("div");
  el.style.position = "absolute";
  el.style.left = `${Math.max(24, Math.round(scrollX + vw / 2 - 90 + jitter))}px`;
  el.style.top = `${Math.max(24, Math.round(scrollY + vh / 2 - 30 + jitter))}px`;
  el.style.zIndex = "20";
  el.style.boxSizing = "border-box";
  el.style.fontFamily = "'Be Vietnam Pro', 'Noto Sans', system-ui, sans-serif";

  if (kind === "textbox") {
    el.style.minWidth = "150px";
    el.style.padding = "6px 10px";
    el.style.fontSize = "15px";
    el.style.fontWeight = "600";
    el.style.color = "#0f172a";
    el.style.backgroundColor = "transparent";
    el.style.borderRadius = "6px";
    el.textContent = "Hộp chữ mới (click đúp để sửa)";
  } else if (kind === "box") {
    el.style.width = "190px";
    el.style.minHeight = "60px";
    el.style.padding = "10px 14px";
    el.style.display = "flex";
    el.style.alignItems = "center";
    el.style.justifyContent = "center";
    el.style.textAlign = "center";
    el.style.fontSize = "14px";
    el.style.fontWeight = "600";
    el.style.color = "#1e3a8a";
    el.style.backgroundColor = "#eff6ff";
    el.style.border = "2px solid #3b82f6";
    el.style.borderRadius = "12px";
    el.style.boxShadow = "0 4px 12px rgba(15, 23, 42, 0.08)";
    el.textContent = "Khối nội dung mới";
  } else if (kind === "callout") {
    el.style.width = "210px";
    el.style.minHeight = "64px";
    el.style.padding = "10px 14px";
    el.style.fontSize = "13px";
    el.style.fontWeight = "500";
    el.style.color = "#78350f";
    el.style.backgroundColor = "#fef3c7";
    el.style.border = "1.5px solid #f59e0b";
    el.style.borderRadius = "10px";
    el.style.boxShadow = "0 4px 12px rgba(180, 83, 9, 0.12)";
    el.textContent = "💡 Ghi chú quan trọng...";
  } else if (kind === "circle") {
    el.style.width = "150px";
    el.style.height = "54px";
    el.style.padding = "8px 14px";
    el.style.display = "flex";
    el.style.alignItems = "center";
    el.style.justifyContent = "center";
    el.style.textAlign = "center";
    el.style.fontSize = "13px";
    el.style.fontWeight = "700";
    el.style.color = "#065f46";
    el.style.backgroundColor = "#ecfdf5";
    el.style.border = "2px solid #10b981";
    el.style.borderRadius = "9999px";
    el.style.boxShadow = "0 4px 10px rgba(6, 95, 70, 0.1)";
    el.textContent = "Nhãn / Bước";
  } else if (kind === "arrow") {
    el.setAttribute("data-nt-shape", "arrow");
    el.style.width = "130px";
    el.style.height = "34px";
    el.style.display = "flex";
    el.style.alignItems = "center";
    el.style.justifyContent = "center";
    el.style.color = "#2563eb";
    el.innerHTML = `<svg viewBox="0 0 120 32" preserveAspectRatio="none" style="width:100%;height:100%;overflow:visible;pointer-events:none;display:block;"><line x1="2" y1="16" x2="98" y2="16" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><polygon points="94,5 118,16 94,27" fill="currentColor"/></svg>`;
  }

  doc.body.appendChild(el);
  return el;
}

export interface PowerPointCanvasCallbacks {
  onSelect: (el: Element | null) => void;
  onBeforeMutate: () => void;
  onAfterMutate?: () => void;
  onTextInput: (el: Element) => void;
  onRequestUndo: () => void;
  onRequestRedo: () => void;
  onRequestDuplicate: () => void;
  onRequestDelete: () => void;
}

export interface PowerPointCanvasController {
  selectElement: (el: Element | null) => void;
  updateOverlay: () => void;
  insertSymbolIntoActive: (symbol: string) => boolean;
  cleanup: () => void;
}

type HandleDir = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

const HANDLES: Array<{ dir: HandleDir; cursor: string; left: string; top: string }> = [
  { dir: "nw", cursor: "nwse-resize", left: "0%", top: "0%" },
  { dir: "n", cursor: "ns-resize", left: "50%", top: "0%" },
  { dir: "ne", cursor: "nesw-resize", left: "100%", top: "0%" },
  { dir: "e", cursor: "ew-resize", left: "100%", top: "50%" },
  { dir: "se", cursor: "nwse-resize", left: "100%", top: "100%" },
  { dir: "s", cursor: "ns-resize", left: "50%", top: "100%" },
  { dir: "sw", cursor: "nesw-resize", left: "0%", top: "100%" },
  { dir: "w", cursor: "ew-resize", left: "0%", top: "50%" },
];

export function attachPowerPointCanvas(
  doc: Document,
  callbacks: PowerPointCanvasCallbacks
): PowerPointCanvasController {
  const win = doc.defaultView;

  // Inject editor styles once
  if (!doc.querySelector("style[data-nt-editor-style]")) {
    const style = doc.createElement("style");
    style.setAttribute("data-nt-editor-style", "true");
    style.textContent = `
      [data-nt-hover="true"] {
        outline: 1.5px dashed #38bdf8 !important;
        outline-offset: 2px !important;
        cursor: move !important;
      }
      [data-nt-editable="true"] {
        cursor: text !important;
        user-select: text !important;
      }
      [data-nt-overlay="true"] {
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 2147483640;
      }
      [data-nt-sel-box="true"] {
        position: fixed;
        border: 2px solid #2563eb;
        box-shadow: 0 0 0 1px rgba(255,255,255,0.75);
        pointer-events: none;
        box-sizing: border-box;
      }
      [data-nt-handle] {
        position: absolute;
        width: 10px;
        height: 10px;
        background: #ffffff;
        border: 2px solid #2563eb;
        border-radius: 2px;
        transform: translate(-50%, -50%);
        pointer-events: auto;
        box-shadow: 0 1px 3px rgba(0,0,0,0.25);
      }
      [data-nt-handle]:hover {
        background: #2563eb;
        transform: translate(-50%, -50%) scale(1.2);
      }
      [data-nt-rotate-stem="true"] {
        position: absolute;
        left: 50%;
        top: -22px;
        width: 1.5px;
        height: 22px;
        background: #2563eb;
        transform: translateX(-50%);
        pointer-events: none;
      }
      [data-nt-rotate-handle="true"] {
        position: absolute;
        left: 50%;
        top: -28px;
        width: 16px;
        height: 16px;
        border-radius: 9999px;
        background: #ffffff;
        border: 2px solid #2563eb;
        transform: translate(-50%, -50%);
        pointer-events: auto;
        cursor: grab;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 1px 4px rgba(0,0,0,0.25);
        font-size: 10px;
        color: #2563eb;
        font-weight: 700;
        user-select: none;
      }
      [data-nt-rotate-handle="true"]:hover {
        background: #2563eb;
        color: #ffffff;
      }
      [data-nt-hud="true"] {
        position: fixed;
        background: rgba(15, 23, 42, 0.9);
        color: #f8fafc;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 10px;
        font-weight: 600;
        padding: 2px 6px;
        border-radius: 5px;
        pointer-events: none;
        white-space: nowrap;
        box-shadow: 0 2px 6px rgba(0,0,0,0.3);
        display: none;
      }
      [data-nt-guide-h="true"] {
        position: fixed;
        left: 0;
        right: 0;
        height: 1px;
        border-top: 1px dashed #ec4899;
        pointer-events: none;
        display: none;
      }
      [data-nt-guide-v="true"] {
        position: fixed;
        top: 0;
        bottom: 0;
        width: 1px;
        border-left: 1px dashed #ec4899;
        pointer-events: none;
        display: none;
      }
    `;
    (doc.head || doc.documentElement).appendChild(style);
  }

  // Remove any leftover overlay
  doc.querySelectorAll("[data-nt-overlay]").forEach((n) => n.remove());

  // Build PowerPoint Selection Overlay
  const overlay = doc.createElement("div");
  overlay.setAttribute("data-nt-overlay", "true");

  const guideH = doc.createElement("div");
  guideH.setAttribute("data-nt-guide-h", "true");
  overlay.appendChild(guideH);

  const guideV = doc.createElement("div");
  guideV.setAttribute("data-nt-guide-v", "true");
  overlay.appendChild(guideV);

  const selBox = doc.createElement("div");
  selBox.setAttribute("data-nt-sel-box", "true");
  selBox.style.display = "none";

  const rotateStem = doc.createElement("div");
  rotateStem.setAttribute("data-nt-rotate-stem", "true");
  selBox.appendChild(rotateStem);

  const rotateHandle = doc.createElement("div");
  rotateHandle.setAttribute("data-nt-rotate-handle", "true");
  rotateHandle.title = "Kéo để xoay (giữ Shift để xoay theo bước 15°)";
  rotateHandle.textContent = "↻";
  selBox.appendChild(rotateHandle);

  for (const h of HANDLES) {
    const dot = doc.createElement("div");
    dot.setAttribute("data-nt-handle", h.dir);
    dot.style.left = h.left;
    dot.style.top = h.top;
    dot.style.cursor = h.cursor;
    selBox.appendChild(dot);
  }

  const hud = doc.createElement("div");
  hud.setAttribute("data-nt-hud", "true");

  overlay.appendChild(selBox);
  overlay.appendChild(hud);
  doc.body.appendChild(overlay);

  let selectedEl: Element | null = null;
  let hoveredEl: Element | null = null;

  type Interaction =
    | {
        mode: "move";
        el: Element;
        startX: number;
        startY: number;
        origTx: number;
        origTy: number;
        origRect: DOMRect;
        snapTargetsX: number[];
        snapTargetsY: number[];
        moved: boolean;
      }
    | {
        mode: "resize";
        el: Element;
        dir: HandleDir;
        startX: number;
        startY: number;
        origRect: DOMRect;
        origTx: number;
        origTy: number;
        origSvgW: number;
        origSvgH: number;
        origSvgX: number;
        origSvgY: number;
        origSx: number;
        origSy: number;
        moved: boolean;
      }
    | {
        mode: "rotate";
        el: Element;
        cx: number;
        cy: number;
        startAngle: number;
        origRot: number;
        moved: boolean;
      };

  let activeInteraction: Interaction | null = null;

  const hideGuidesAndHud = () => {
    guideH.style.display = "none";
    guideV.style.display = "none";
    hud.style.display = "none";
  };

  const updateOverlay = () => {
    if (!selectedEl || !doc.contains(selectedEl)) {
      selBox.style.display = "none";
      hideGuidesAndHud();
      return;
    }
    const r = selectedEl.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      selBox.style.display = "none";
      return;
    }
    selBox.style.display = "block";
    selBox.style.left = `${r.left - 2}px`;
    selBox.style.top = `${r.top - 2}px`;
    selBox.style.width = `${r.width + 4}px`;
    selBox.style.height = `${r.height + 4}px`;
  };

  const showHud = (text: string, x: number, y: number) => {
    hud.textContent = text;
    hud.style.display = "block";
    hud.style.left = `${Math.max(8, x)}px`;
    hud.style.top = `${Math.max(8, y)}px`;
  };

  const exitInlineTextEdit = (el: Element | null) => {
    if (!el) return;
    if (el.getAttribute("data-nt-editable") === "true") {
      el.removeAttribute("contenteditable");
      el.removeAttribute("data-nt-editable");
    }
  };

  const selectElement = (el: Element | null) => {
    if (selectedEl && selectedEl !== el) {
      selectedEl.removeAttribute("data-nt-selected");
      exitInlineTextEdit(selectedEl);
    }
    selectedEl = el;
    if (selectedEl) {
      selectedEl.setAttribute("data-nt-selected", "true");
    }
    updateOverlay();
    callbacks.onSelect(selectedEl);
  };

  const isOverlayNode = (el: Element | null): boolean => {
    if (!el) return false;
    return Boolean(el.closest("[data-nt-overlay='true']"));
  };

  const resolveSelectableTarget = (raw: Element | null): Element | null => {
    if (!raw || raw === doc.body || raw === doc.documentElement) return null;
    if (isOverlayNode(raw)) return null;
    // If clicking inside an inserted arrow shape, select the arrow wrapper
    const arrowWrapper = raw.closest("[data-nt-shape='arrow']");
    if (arrowWrapper) return arrowWrapper;
    // Smart SVG <g> node selection: if clicking a shape/text inside an SVG group that
    // combines a shape and label (e.g. flowchart node), select the <g> so the whole box moves together
    if (isSvgElement(raw)) {
      const tag = raw.tagName.toLowerCase();
      if (tag === "svg") return null;
      const g = raw.closest("g");
      if (g && g !== raw) {
        const cls = (g.getAttribute("class") || "").toLowerCase();
        const hasShape = Boolean(
          g.querySelector("rect, circle, ellipse, polygon, path")
        );
        const hasText = Boolean(g.querySelector("text, foreignObject"));
        const isNamedNode =
          /\b(node|box|card|step|item|block|label|cluster)\b/.test(cls) ||
          g.hasAttribute("data-node");
        // Avoid grabbing a giant root <g> that wraps the entire diagram
        const gRect = g.getBoundingClientRect();
        const svgRect = g.ownerSVGElement?.getBoundingClientRect();
        const isRootWrapper =
          svgRect &&
          gRect.width > svgRect.width * 0.85 &&
          gRect.height > svgRect.height * 0.85;
        if (!isRootWrapper && (isNamedNode || (hasShape && hasText))) {
          return g;
        }
      }
    }
    return raw;
  };

  const collectSnapTargets = (movingEl: Element) => {
    const xs: number[] = [];
    const ys: number[] = [];
    if (win) {
      xs.push(win.innerWidth / 2);
      ys.push(win.innerHeight / 2);
    }
    const candidates = movingEl.parentElement
      ? Array.from(movingEl.parentElement.children)
      : [];
    let count = 0;
    for (const c of candidates) {
      if (c === movingEl || isOverlayNode(c)) continue;
      if (c.tagName.toLowerCase() === "style" || c.tagName.toLowerCase() === "script") continue;
      const r = c.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      xs.push(r.left, r.left + r.width / 2, r.right);
      ys.push(r.top, r.top + r.height / 2, r.bottom);
      count++;
      if (count >= 40) break;
    }
    return { xs, ys };
  };

  const handleMouseOver = (e: MouseEvent) => {
    if (activeInteraction) return;
    const target = resolveSelectableTarget(e.target as Element | null);
    if (!target) return;
    if (hoveredEl && hoveredEl !== target) {
      hoveredEl.removeAttribute("data-nt-hover");
    }
    hoveredEl = target;
    target.setAttribute("data-nt-hover", "true");
  };

  const handleMouseOut = (e: MouseEvent) => {
    const target = resolveSelectableTarget(e.target as Element | null);
    if (target) target.removeAttribute("data-nt-hover");
  };

  let prevBodyUserSelect = "";
  let svgInlineInput: HTMLInputElement | null = null;

  const closeSvgInlineEditor = (commit: boolean) => {
    if (!svgInlineInput) return;
    const input = svgInlineInput;
    svgInlineInput = null;
    const targetTextEl = (input as unknown as { __ntTarget?: Element }).__ntTarget;
    if (commit && targetTextEl) {
      const nextVal = applyMedicalAutoReplace(input.value);
      setEditableText(targetTextEl, nextVal);
      callbacks.onTextInput(targetTextEl);
      callbacks.onAfterMutate?.();
      updateOverlay();
    }
    input.remove();
  };

  const openSvgInlineEditor = (textEl: Element) => {
    closeSvgInlineEditor(true);
    const r = textEl.getBoundingClientRect();
    const input = doc.createElement("input");
    input.type = "text";
    input.value = getEditableText(textEl);
    input.setAttribute("data-nt-svg-input", "true");
    input.style.position = "fixed";
    input.style.left = `${Math.max(8, r.left - 4)}px`;
    input.style.top = `${Math.max(8, r.top - 4)}px`;
    input.style.minWidth = `${Math.max(120, Math.round(r.width + 24))}px`;
    input.style.height = `${Math.max(26, Math.round(r.height + 8))}px`;
    input.style.padding = "2px 8px";
    input.style.fontFamily = "'Be Vietnam Pro', 'Noto Sans', system-ui, sans-serif";
    input.style.fontSize = "13px";
    input.style.fontWeight = "600";
    input.style.color = "#0f172a";
    input.style.background = "#ffffff";
    input.style.border = "2px solid #2563eb";
    input.style.borderRadius = "6px";
    input.style.boxShadow = "0 4px 14px rgba(15,23,42,0.25)";
    input.style.outline = "none";
    input.style.pointerEvents = "auto";
    input.style.zIndex = "2147483645";
    (input as unknown as { __ntTarget?: Element }).__ntTarget = textEl;

    input.addEventListener("input", () => {
      const replaced = applyMedicalAutoReplace(input.value);
      if (replaced !== input.value) {
        const pos = input.selectionStart ?? replaced.length;
        const delta = input.value.length - replaced.length;
        input.value = replaced;
        const nextPos = Math.max(0, pos - delta);
        input.setSelectionRange(nextPos, nextPos);
      }
    });

    input.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Enter") {
        ev.preventDefault();
        closeSvgInlineEditor(true);
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        closeSvgInlineEditor(false);
      }
    });
    input.addEventListener("blur", () => closeSvgInlineEditor(true));
    overlay.appendChild(input);
    svgInlineInput = input;
    input.focus();
    input.select();
  };

  const handleDragStart = (e: DragEvent) => {
    e.preventDefault();
  };

  const handlePointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const raw = e.target as Element | null;
    if (!raw) return;

    // Ignore clicks on the floating SVG inline text editor
    if (raw.getAttribute("data-nt-svg-input") === "true") return;
    closeSvgInlineEditor(true);

    // 1) Rotate handle
    if (raw.getAttribute("data-nt-rotate-handle") === "true" && selectedEl) {
      e.preventDefault();
      e.stopPropagation();
      const r = selectedEl.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);
      const t = parseElementTransform(selectedEl);
      prevBodyUserSelect = doc.body.style.userSelect;
      doc.body.style.userSelect = "none";
      activeInteraction = {
        mode: "rotate",
        el: selectedEl,
        cx,
        cy,
        startAngle,
        origRot: t.rot,
        moved: false,
      };
      return;
    }

    // 2) Resize handle
    const handleDir = raw.getAttribute("data-nt-handle") as HandleDir | null;
    if (handleDir && selectedEl) {
      e.preventDefault();
      e.stopPropagation();
      const r = selectedEl.getBoundingClientRect();
      const t = parseElementTransform(selectedEl);
      prevBodyUserSelect = doc.body.style.userSelect;
      doc.body.style.userSelect = "none";
      activeInteraction = {
        mode: "resize",
        el: selectedEl,
        dir: handleDir,
        startX: e.clientX,
        startY: e.clientY,
        origRect: r,
        origTx: t.tx,
        origTy: t.ty,
        origSvgW: parseFloat(selectedEl.getAttribute("width") || "0") || r.width,
        origSvgH: parseFloat(selectedEl.getAttribute("height") || "0") || r.height,
        origSvgX: parseFloat(selectedEl.getAttribute("x") || "0") || 0,
        origSvgY: parseFloat(selectedEl.getAttribute("y") || "0") || 0,
        origSx: t.sx,
        origSy: t.sy,
        moved: false,
      };
      return;
    }

    // 3) Blank canvas click -> deselect
    if (raw === doc.body || raw === doc.documentElement || raw.tagName.toLowerCase() === "svg") {
      selectElement(null);
      return;
    }

    const target = resolveSelectableTarget(raw);
    if (!target) return;

    // Allow normal cursor placement if currently typing inside contenteditable
    if (
      target === selectedEl &&
      target.getAttribute("data-nt-editable") === "true"
    ) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    selectElement(target);

    const t = parseElementTransform(target);
    const origRect = target.getBoundingClientRect();
    const snap = collectSnapTargets(target);
    prevBodyUserSelect = doc.body.style.userSelect;
    doc.body.style.userSelect = "none";

    activeInteraction = {
      mode: "move",
      el: target,
      startX: e.clientX,
      startY: e.clientY,
      origTx: t.tx,
      origTy: t.ty,
      origRect,
      snapTargetsX: snap.xs,
      snapTargetsY: snap.ys,
      moved: false,
    };
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (!activeInteraction) return;

    if (activeInteraction.mode === "move") {
      const rawDx = e.clientX - activeInteraction.startX;
      const rawDy = e.clientY - activeInteraction.startY;
      if (!activeInteraction.moved && Math.hypot(rawDx, rawDy) < 3) return;
      if (!activeInteraction.moved) {
        callbacks.onBeforeMutate();
        activeInteraction.moved = true;
      }

      let dx = rawDx;
      let dy = rawDy;
      let snapLineX: number | null = null;
      let snapLineY: number | null = null;

      // Smart snap (disable when holding Alt)
      if (!e.altKey) {
        const SNAP = 5;
        const orig = activeInteraction.origRect;
        const candXs = [
          orig.left + dx,
          orig.left + orig.width / 2 + dx,
          orig.right + dx,
        ];
        let bestDistX = SNAP + 1;
        let adjustX = 0;
        for (const cx of candXs) {
          for (const tx of activeInteraction.snapTargetsX) {
            const dist = Math.abs(cx - tx);
            if (dist < bestDistX) {
              bestDistX = dist;
              adjustX = tx - cx;
              snapLineX = tx;
            }
          }
        }
        if (bestDistX <= SNAP) dx += adjustX;
        else snapLineX = null;

        const candYs = [
          orig.top + dy,
          orig.top + orig.height / 2 + dy,
          orig.bottom + dy,
        ];
        let bestDistY = SNAP + 1;
        let adjustY = 0;
        for (const cy of candYs) {
          for (const ty of activeInteraction.snapTargetsY) {
            const dist = Math.abs(cy - ty);
            if (dist < bestDistY) {
              bestDistY = dist;
              adjustY = ty - cy;
              snapLineY = ty;
            }
          }
        }
        if (bestDistY <= SNAP) dy += adjustY;
        else snapLineY = null;
      }

      if (snapLineX !== null) {
        guideV.style.display = "block";
        guideV.style.left = `${snapLineX}px`;
      } else {
        guideV.style.display = "none";
      }
      if (snapLineY !== null) {
        guideH.style.display = "block";
        guideH.style.top = `${snapLineY}px`;
      } else {
        guideH.style.display = "none";
      }

      if (isSvgElement(activeInteraction.el)) {
        const svgDelta = convertScreenDeltaToSvg(activeInteraction.el, dx, dy);
        applyElementTransform(activeInteraction.el, {
          tx: activeInteraction.origTx + svgDelta.dx,
          ty: activeInteraction.origTy + svgDelta.dy,
        });
      } else {
        applyElementTransform(activeInteraction.el, {
          tx: activeInteraction.origTx + dx,
          ty: activeInteraction.origTy + dy,
        });
      }

      updateOverlay();
      const r = activeInteraction.el.getBoundingClientRect();
      showHud(
        `x: ${Math.round(activeInteraction.origTx + dx)}px, y: ${Math.round(activeInteraction.origTy + dy)}px`,
        r.left,
        r.bottom + 8
      );
      return;
    }

    if (activeInteraction.mode === "resize") {
      const dx = e.clientX - activeInteraction.startX;
      const dy = e.clientY - activeInteraction.startY;
      if (!activeInteraction.moved && Math.hypot(dx, dy) < 2) return;
      if (!activeInteraction.moved) {
        callbacks.onBeforeMutate();
        activeInteraction.moved = true;
      }

      const { el, dir, origRect, origTx, origTy } = activeInteraction;
      let newW = origRect.width;
      let newH = origRect.height;
      let shiftX = 0;
      let shiftY = 0;

      if (dir.includes("e")) newW = Math.max(24, origRect.width + dx);
      if (dir.includes("s")) newH = Math.max(20, origRect.height + dy);
      if (dir.includes("w")) {
        const nextW = Math.max(24, origRect.width - dx);
        shiftX = origRect.width - nextW;
        newW = nextW;
      }
      if (dir.includes("n")) {
        const nextH = Math.max(20, origRect.height - dy);
        shiftY = origRect.height - nextH;
        newH = nextH;
      }

      if (isSvgElement(el)) {
        const tag = el.tagName.toLowerCase();
        const svgDelta = convertScreenDeltaToSvg(el, dx, dy);
        if (tag === "rect" || tag === "image" || tag === "foreignobject") {
          let w = activeInteraction.origSvgW;
          let h = activeInteraction.origSvgH;
          let x = activeInteraction.origSvgX;
          let y = activeInteraction.origSvgY;
          if (dir.includes("e")) w = Math.max(12, w + svgDelta.dx);
          if (dir.includes("s")) h = Math.max(12, h + svgDelta.dy);
          if (dir.includes("w")) {
            const nw = Math.max(12, w - svgDelta.dx);
            x += w - nw;
            w = nw;
          }
          if (dir.includes("n")) {
            const nh = Math.max(12, h - svgDelta.dy);
            y += h - nh;
            h = nh;
          }
          el.setAttribute("width", String(Math.round(w)));
          el.setAttribute("height", String(Math.round(h)));
          if (el.hasAttribute("x")) el.setAttribute("x", String(Math.round(x)));
          if (el.hasAttribute("y")) el.setAttribute("y", String(Math.round(y)));
        } else {
          const sx = Math.max(0.2, activeInteraction.origSx * (newW / Math.max(1, origRect.width)));
          const sy = Math.max(0.2, activeInteraction.origSy * (newH / Math.max(1, origRect.height)));
          applyElementTransform(el, { sx, sy });
        }
      } else {
        const htmlEl = el as HTMLElement;
        htmlEl.style.boxSizing = "border-box";
        if (dir.includes("e") || dir.includes("w")) {
          htmlEl.style.width = `${Math.round(newW)}px`;
          htmlEl.style.maxWidth = "none";
        }
        if (dir.includes("n") || dir.includes("s")) {
          htmlEl.style.height = `${Math.round(newH)}px`;
          htmlEl.style.minHeight = "0";
        }
        if (shiftX !== 0 || shiftY !== 0) {
          applyElementTransform(el, {
            tx: origTx + shiftX,
            ty: origTy + shiftY,
          });
        }
      }

      updateOverlay();
      const r = el.getBoundingClientRect();
      showHud(`${Math.round(r.width)} × ${Math.round(r.height)} px`, r.left, r.bottom + 8);
      return;
    }

    if (activeInteraction.mode === "rotate") {
      if (!activeInteraction.moved) {
        callbacks.onBeforeMutate();
        activeInteraction.moved = true;
      }
      const angle =
        Math.atan2(
          e.clientY - activeInteraction.cy,
          e.clientX - activeInteraction.cx
        ) *
        (180 / Math.PI);
      let nextRot = activeInteraction.origRot + (angle - activeInteraction.startAngle);
      if (e.shiftKey) {
        nextRot = Math.round(nextRot / 15) * 15;
      } else {
        nextRot = Math.round(nextRot);
      }
      applyElementTransform(activeInteraction.el, { rot: nextRot });
      updateOverlay();
      const r = activeInteraction.el.getBoundingClientRect();
      showHud(`${nextRot}°`, r.left + r.width / 2 - 14, r.top - 48);
    }
  };

  const handlePointerUp = () => {
    if (!activeInteraction) return;
    const didMutate = activeInteraction.moved;
    activeInteraction = null;
    doc.body.style.userSelect = prevBodyUserSelect;
    hideGuidesAndHud();
    updateOverlay();
    if (didMutate) {
      callbacks.onAfterMutate?.();
    }
  };

  const handleDblClick = (e: MouseEvent) => {
    const raw = e.target as Element | null;
    if (!raw || isOverlayNode(raw)) return;
    const target = resolveSelectableTarget(raw);
    if (!target) return;
    if (target.getAttribute("data-nt-shape") === "arrow") return;

    // Double-click on SVG <text> or SVG <g> containing <text> -> floating inline editor
    if (isSvgElement(target)) {
      const svgTextTarget = isSvgTextElement(raw)
        ? raw
        : isSvgTextElement(target)
          ? target
          : target.querySelector("text");
      if (svgTextTarget) {
        e.preventDefault();
        e.stopPropagation();
        callbacks.onBeforeMutate();
        selectElement(svgTextTarget);
        openSvgInlineEditor(svgTextTarget);
      }
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    callbacks.onBeforeMutate();
    selectElement(target);
    target.setAttribute("contenteditable", "true");
    target.setAttribute("data-nt-editable", "true");
    (target as HTMLElement).focus();
  };

  const handleInput = () => {
    if (selectedEl) {
      if (selectedEl.getAttribute("data-nt-editable") === "true" && win) {
        const sel = win.getSelection();
        const anchor = sel?.anchorNode;
        if (anchor && anchor.nodeType === Node.TEXT_NODE && anchor.textContent) {
          const orig = anchor.textContent;
          const replaced = applyMedicalAutoReplace(orig);
          if (replaced !== orig) {
            const offset = sel?.anchorOffset ?? replaced.length;
            const delta = orig.length - replaced.length;
            anchor.textContent = replaced;
            try {
              const range = doc.createRange();
              const nextOffset = Math.max(0, Math.min(replaced.length, offset - delta));
              range.setStart(anchor, nextOffset);
              range.collapse(true);
              sel?.removeAllRanges();
              sel?.addRange(range);
            } catch {
              // ignore caret restore error
            }
          }
        }
      }
      callbacks.onTextInput(selectedEl);
      callbacks.onAfterMutate?.();
      updateOverlay();
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    const isTyping = Boolean(
      selectedEl && selectedEl.getAttribute("data-nt-editable") === "true"
    );

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      if (isTyping) return;
      e.preventDefault();
      if (e.shiftKey) callbacks.onRequestRedo();
      else callbacks.onRequestUndo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
      if (isTyping) return;
      e.preventDefault();
      callbacks.onRequestRedo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
      if (isTyping || !selectedEl) return;
      e.preventDefault();
      callbacks.onRequestDuplicate();
      return;
    }
    if (e.key === "Escape") {
      if (isTyping && selectedEl) {
        exitInlineTextEdit(selectedEl);
      } else {
        selectElement(null);
      }
      return;
    }
    if (!selectedEl || isTyping) return;

    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      callbacks.onRequestDelete();
      return;
    }

    const step = e.shiftKey ? 10 : 2;
    if (
      e.key === "ArrowLeft" ||
      e.key === "ArrowRight" ||
      e.key === "ArrowUp" ||
      e.key === "ArrowDown"
    ) {
      e.preventDefault();
      callbacks.onBeforeMutate();
      const cur = parseElementTransform(selectedEl);
      const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
      const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
      applyElementTransform(selectedEl, { tx: cur.tx + dx, ty: cur.ty + dy });
      updateOverlay();
      callbacks.onAfterMutate?.();
    }
  };

  const insertSymbolIntoActive = (symbol: string): boolean => {
    if (svgInlineInput) {
      const start = svgInlineInput.selectionStart ?? svgInlineInput.value.length;
      const end = svgInlineInput.selectionEnd ?? svgInlineInput.value.length;
      svgInlineInput.value =
        svgInlineInput.value.slice(0, start) +
        symbol +
        svgInlineInput.value.slice(end);
      const nextPos = start + symbol.length;
      svgInlineInput.focus();
      svgInlineInput.setSelectionRange(nextPos, nextPos);
      return true;
    }
    if (selectedEl && selectedEl.getAttribute("data-nt-editable") === "true") {
      (selectedEl as HTMLElement).focus();
      try {
        doc.execCommand("insertText", false, symbol);
      } catch {
        setEditableText(selectedEl, `${getEditableText(selectedEl)}${symbol}`);
      }
      callbacks.onTextInput(selectedEl);
      callbacks.onAfterMutate?.();
      updateOverlay();
      return true;
    }
    return false;
  };

  const handleScrollOrResize = () => updateOverlay();

  doc.addEventListener("dragstart", handleDragStart, true);
  doc.addEventListener("mouseover", handleMouseOver, true);
  doc.addEventListener("mouseout", handleMouseOut, true);
  doc.addEventListener("pointerdown", handlePointerDown, true);
  doc.addEventListener("pointermove", handlePointerMove, true);
  doc.addEventListener("pointerup", handlePointerUp, true);
  doc.addEventListener("pointercancel", handlePointerUp, true);
  win?.addEventListener("pointermove", handlePointerMove, true);
  win?.addEventListener("pointerup", handlePointerUp, true);
  doc.addEventListener("dblclick", handleDblClick, true);
  doc.addEventListener("input", handleInput, true);
  doc.addEventListener("keydown", handleKeyDown, true);
  win?.addEventListener("scroll", handleScrollOrResize, true);
  win?.addEventListener("resize", handleScrollOrResize);

  return {
    selectElement,
    updateOverlay,
    insertSymbolIntoActive,
    cleanup: () => {
      closeSvgInlineEditor(false);
      doc.removeEventListener("dragstart", handleDragStart, true);
      doc.removeEventListener("mouseover", handleMouseOver, true);
      doc.removeEventListener("mouseout", handleMouseOut, true);
      doc.removeEventListener("pointerdown", handlePointerDown, true);
      doc.removeEventListener("pointermove", handlePointerMove, true);
      doc.removeEventListener("pointerup", handlePointerUp, true);
      doc.removeEventListener("pointercancel", handlePointerUp, true);
      win?.removeEventListener("pointermove", handlePointerMove, true);
      win?.removeEventListener("pointerup", handlePointerUp, true);
      doc.removeEventListener("dblclick", handleDblClick, true);
      doc.removeEventListener("input", handleInput, true);
      doc.removeEventListener("keydown", handleKeyDown, true);
      win?.removeEventListener("scroll", handleScrollOrResize, true);
      win?.removeEventListener("resize", handleScrollOrResize);
      overlay.remove();
    },
  };
}

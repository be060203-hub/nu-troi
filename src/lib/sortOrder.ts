export type ListSortMode = "topic_group" | "deadline" | "custom";

export interface DeadlineGroup<T> {
  dateISO: string | null;
  items: T[];
  isPastReview?: boolean;
}

export function groupItemsByDeadline<T>(
  items: T[],
  getDeadline: (item: T) => string | null,
  getActiveUntilDate?: (item: T) => string | null
): DeadlineGroup<T>[] {
  const dated = new Map<string, { items: T[]; activeUntil: string }>();
  const undated: T[] = [];

  for (const item of items) {
    const dl = getDeadline(item)?.trim() || null;
    if (!dl) {
      undated.push(item);
    } else {
      const candidateActiveUntil = getActiveUntilDate?.(item)?.trim() || dl;
      const existing = dated.get(dl);
      if (!existing) {
        dated.set(dl, { items: [item], activeUntil: candidateActiveUntil });
      } else {
        existing.items.push(item);
        if (candidateActiveUntil > existing.activeUntil) {
          existing.activeUntil = candidateActiveUntil;
        }
      }
    }
  }

  const now = new Date();
  const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const allDates = Array.from(dated.keys());

  // Sau khi qua ngày sửa đề (activeUntil < todayISO) -> đưa xuống dưới;
  // cả nhóm đang hiệu lực lẫn nhóm đã qua đều xếp deadline mới nhất -> cũ nhất;
  // dưới cùng là các bài chưa có deadline.
  const activeDates = allDates
    .filter((d) => (dated.get(d)?.activeUntil || d) >= todayISO)
    .sort((a, b) => b.localeCompare(a));
  const pastDates = allDates
    .filter((d) => (dated.get(d)?.activeUntil || d) < todayISO)
    .sort((a, b) => b.localeCompare(a));

  const groups: DeadlineGroup<T>[] = [
    ...activeDates.map((dateISO) => ({
      dateISO,
      items: dated.get(dateISO)?.items || [],
      isPastReview: false,
    })),
    ...pastDates.map((dateISO) => ({
      dateISO,
      items: dated.get(dateISO)?.items || [],
      isPastReview: true,
    })),
  ];
  if (undated.length > 0) {
    groups.push({ dateISO: null, items: undated, isPastReview: false });
  }
  return groups;
}

const CUSTOM_ORDER_STORAGE_KEY = "nu-troi-custom-order-v1";

/**
 * Strip leading numeric prefixes like "1. ", "12) ", "Bài 3: " so Vietnamese
 * alphabetical sorting orders by the actual lesson/exam title.
 */
export function stripLeadingNumber(title: string): string {
  const cleaned = (title || "")
    .trim()
    .replace(/^(?:bài\s*)?\d+[\.\)\-:\s]+/i, "")
    .trim();
  return cleaned || (title || "").trim();
}

export function compareVietnameseTitle(a: string, b: string): number {
  const cmp = stripLeadingNumber(a).localeCompare(stripLeadingNumber(b), "vi", {
    numeric: true,
    sensitivity: "base",
  });
  if (cmp !== 0) return cmp;
  return (a || "").localeCompare(b || "", "vi", {
    numeric: true,
    sensitivity: "base",
  });
}

function readAllCustomOrders(): Record<string, string[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CUSTOM_ORDER_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function loadCustomOrder(scopeKey: string): string[] {
  const all = readAllCustomOrders();
  const list = all[scopeKey];
  return Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
}

export function saveCustomOrder(scopeKey: string, ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    const all = readAllCustomOrders();
    const next = { ...all, [scopeKey]: ids };
    window.localStorage.setItem(CUSTOM_ORDER_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(
      new CustomEvent("nu-troi:account-data-changed", {
        detail: { domain: "customOrders" },
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function loadAllCustomOrders(): Record<string, string[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CUSTOM_ORDER_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const result: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(v)) {
        result[k] = v.filter((x): x is string => typeof x === "string");
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function saveAllCustomOrders(
  orders: Record<string, string[]>,
  silent = false
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CUSTOM_ORDER_STORAGE_KEY, JSON.stringify(orders));
    if (!silent) {
      window.dispatchEvent(
        new CustomEvent("nu-troi:account-data-changed", {
          detail: { domain: "customOrders" },
        })
      );
    }
  } catch {
    // ignore storage quota errors
  }
}

export function applyCustomOrder<T extends { id: string }>(
  items: T[],
  orderedIds: string[]
): T[] {
  if (!orderedIds || orderedIds.length === 0) return items;
  const rank = new Map<string, number>();
  orderedIds.forEach((id, idx) => rank.set(id, idx));
  return [...items].sort((a, b) => {
    const ra = rank.has(a.id) ? (rank.get(a.id) as number) : Number.MAX_SAFE_INTEGER;
    const rb = rank.has(b.id) ? (rank.get(b.id) as number) : Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    return 0;
  });
}

export function moveItemInOrder(
  ids: string[],
  draggedId: string,
  targetId: string
): string[] {
  if (draggedId === targetId) return ids;
  const fromIdx = ids.indexOf(draggedId);
  const toIdx = ids.indexOf(targetId);
  if (fromIdx === -1 || toIdx === -1) return ids;
  const next = [...ids];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function shiftItemInOrder(
  ids: string[],
  id: string,
  dir: -1 | 1
): string[] {
  const idx = ids.indexOf(id);
  if (idx === -1) return ids;
  const nextIdx = idx + dir;
  if (nextIdx < 0 || nextIdx >= ids.length) return ids;
  const next = [...ids];
  const [moved] = next.splice(idx, 1);
  next.splice(nextIdx, 0, moved);
  return next;
}

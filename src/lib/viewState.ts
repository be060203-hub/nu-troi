"use client";

import { useEffect, useRef } from "react";

const PREFIX = "nt_view_state_v1:";

export function loadViewState<T>(key: string): Partial<T> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(`${PREFIX}${key}`);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<T>;
  } catch {
    return null;
  }
}

export function saveViewState<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(`${PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function loadScrollY(key: string): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.sessionStorage.getItem(`${PREFIX}scroll:${key}`);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function saveScrollY(key: string, y: number): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      `${PREFIX}scroll:${key}`,
      String(Math.max(0, Math.round(y)))
    );
  } catch {
    // ignore
  }
}

/**
 * Saves scroll position while scrolling and restores the previous scroll
 * position when returning to the page/section.
 */
export function useScrollRestoration(scrollKey: string, ready = true) {
  const restoredForKeyRef = useRef<string | null>(null);
  const lastYRef = useRef<number>(0);

  useEffect(() => {
    if (!ready || !scrollKey) return;
    if (restoredForKeyRef.current === scrollKey) return;

    const targetY = loadScrollY(scrollKey);
    lastYRef.current = targetY;

    let timer1: number | undefined;
    let timer2: number | undefined;

    if (targetY > 0) {
      timer1 = window.setTimeout(() => {
        window.scrollTo({ top: targetY, behavior: "instant" as ScrollBehavior });
      }, 30);
      timer2 = window.setTimeout(() => {
        if (Math.abs(window.scrollY - targetY) > 24) {
          window.scrollTo({ top: targetY, behavior: "instant" as ScrollBehavior });
        }
        restoredForKeyRef.current = scrollKey;
      }, 160);
    } else {
      restoredForKeyRef.current = scrollKey;
    }

    return () => {
      if (timer1) window.clearTimeout(timer1);
      if (timer2) window.clearTimeout(timer2);
    };
  }, [scrollKey, ready]);

  useEffect(() => {
    if (!scrollKey) return;
    let debounceTimer: number | undefined;

    const onScroll = () => {
      if (restoredForKeyRef.current !== scrollKey) return;
      lastYRef.current = window.scrollY;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        saveScrollY(scrollKey, lastYRef.current);
      }, 100);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (debounceTimer) window.clearTimeout(debounceTimer);
      if (restoredForKeyRef.current === scrollKey) {
        saveScrollY(scrollKey, lastYRef.current);
      }
    };
  }, [scrollKey]);
}

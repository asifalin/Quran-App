import { useCallback, useEffect, useRef } from "react";
import { useNavigate, useNavigationType } from "react-router-dom";

const memoryScrollMap = new Map<string, number>();

function readSavedScroll(key: string): number {
  const mem = memoryScrollMap.get(key);
  if (typeof mem === "number" && mem > 0) return mem;
  try {
    const raw = sessionStorage.getItem(`scroll_pos:${key}`);
    if (!raw) return 0;
    const val = Number(raw);
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

function writeSavedScroll(key: string, y: number): void {
  const cleanY = Math.max(0, Math.round(y));
  memoryScrollMap.set(key, cleanY);
  try {
    sessionStorage.setItem(`scroll_pos:${key}`, String(cleanY));
  } catch {
    // ignore storage errors
  }
}

export function useScrollMemory(key: string, isReady = true): void {
  const navigationType = useNavigationType();
  const restoredForKeyRef = useRef<string | null>(null);
  const currentKeyRef = useRef(key);
  currentKeyRef.current = key;

  // Reset restoration flag when route key changes
  useEffect(() => {
    if (restoredForKeyRef.current !== key) {
      restoredForKeyRef.current = null;
    }
  }, [key]);

  // Restore scroll when returning via POP navigation and data is ready
  useEffect(() => {
    if (!isReady) return;
    if (restoredForKeyRef.current === key) return;
    restoredForKeyRef.current = key;

    if (navigationType === "POP") {
      const savedY = readSavedScroll(key);
      if (savedY > 0) {
        const apply = () => window.scrollTo(0, savedY);
        requestAnimationFrame(() => {
          apply();
          window.setTimeout(apply, 60);
        });
        return;
      }
    } else {
      window.scrollTo(0, 0);
    }
  }, [key, isReady, navigationType]);

  // Track scroll continuously while on this view and save on unmount
  useEffect(() => {
    let rafPending = false;
    const onScroll = () => {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        writeSavedScroll(currentKeyRef.current, window.scrollY);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      writeSavedScroll(key, window.scrollY);
      window.removeEventListener("scroll", onScroll);
    };
  }, [key]);
}

export function useSmartBack(fallbackPath: string) {
  const navigate = useNavigate();
  return useCallback(() => {
    const idx =
      typeof window !== "undefined" &&
      window.history.state &&
      typeof window.history.state.idx === "number"
        ? window.history.state.idx
        : 0;
    if (idx > 0) {
      navigate(-1);
    } else {
      navigate(fallbackPath);
    }
  }, [navigate, fallbackPath]);
}

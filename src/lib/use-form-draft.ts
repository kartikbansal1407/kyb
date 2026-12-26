"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Autosaves a form snapshot to localStorage every few seconds, offers to
 * restore an unsaved draft, warns before leaving with unsaved changes, and
 * clears the draft after a successful save.
 */
export function useFormDraft<T>(
  key: string,
  snapshot: T,
  onRestore: (value: T) => void,
  enabled = true
) {
  const [pendingDraft, setPendingDraft] = useState<T | null>(null);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const serialized = JSON.stringify(snapshot);
  const baselineRef = useRef(serialized);
  const pendingRef = useRef(false);
  const clearedRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as T;
        pendingRef.current = true;
        setPendingDraft(parsed);
      }
    } catch {
      // ignore unavailable storage
    }
  }, [key, enabled]);

  useEffect(() => {
    if (!enabled) return;
    const interval = window.setInterval(() => {
      if (pendingRef.current || clearedRef.current) return;
      const current = JSON.stringify(snapshotRef.current);
      if (current === baselineRef.current) return;
      try {
        window.localStorage.setItem(key, current);
      } catch {
        // ignore storage errors
      }
    }, 3000);
    return () => window.clearInterval(interval);
  }, [key, enabled]);

  useEffect(() => {
    if (!enabled) return;
    const handler = (event: BeforeUnloadEvent) => {
      if (pendingRef.current || clearedRef.current) return;
      const current = JSON.stringify(snapshotRef.current);
      if (current === baselineRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [enabled]);

  const restore = useCallback(() => {
    setPendingDraft((draft) => {
      if (draft !== null) onRestore(draft);
      pendingRef.current = false;
      return null;
    });
  }, [onRestore]);

  const discard = useCallback(() => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    pendingRef.current = false;
    baselineRef.current = JSON.stringify(snapshotRef.current);
    setPendingDraft(null);
  }, [key]);

  const clearDraft = useCallback(() => {
    clearedRef.current = true;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    baselineRef.current = JSON.stringify(snapshotRef.current);
  }, [key]);

  return { pendingDraft, restore, discard, clearDraft };
}

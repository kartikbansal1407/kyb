"use client";

import * as React from "react";

type ThemeChoice = "light" | "dark" | "system";

function getSystemDark(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function readStoredTheme(): ThemeChoice {
  if (typeof window === "undefined") return "system";
  try {
    const val = localStorage.getItem("color-scheme");
    if (val === "light" || val === "dark") return val;
  } catch {
    // ignore storage errors
  }
  return "system";
}

function applyTheme(choice: ThemeChoice) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", choice === "system" ? "light dark" : choice);
  }
  try {
    if (choice === "system") {
      localStorage.removeItem("color-scheme");
    } else {
      localStorage.setItem("color-scheme", choice);
    }
  } catch {
    // ignore storage errors
  }
}

export function ThemeToggle() {
  const [choice, setChoice] = React.useState<ThemeChoice>("system");
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
    const stored = readStoredTheme();
    setChoice(stored);
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute("content", stored === "system" ? "light dark" : stored);
    const onStorage = (e: StorageEvent) => {
      if (e.key === "color-scheme") {
        const next = e.newValue === "light" || e.newValue === "dark" ? e.newValue : "system";
        setChoice(next);
        const meta = document.querySelector('meta[name="color-scheme"]');
        if (meta) meta.setAttribute("content", next === "system" ? "light dark" : next);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const cycleTheme = () => {
    const systemDark = getSystemDark();
    const currentlyDark = choice === "dark" || (choice === "system" && systemDark);
    const target: "light" | "dark" = currentlyDark ? "light" : "dark";
    const matchesSystem = (target === "dark") === systemDark;
    const next: ThemeChoice = matchesSystem ? "system" : target;
    setChoice(next);
    applyTheme(next);
  };

  const label = !mounted
    ? "Toggle color theme"
    : choice === "system"
      ? "Theme: System (click to switch)"
      : choice === "dark"
        ? "Theme: Dark (click to switch)"
        : "Theme: Light (click to switch)";

  return (
    <button
      type="button"
      onClick={cycleTheme}
      title={label}
      aria-label={label}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
    >
      {/* Sun icon shown in dark mode, Moon icon shown in light mode */}
      <svg className="h-4 w-4 hidden dark:block" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
      </svg>
      <svg className="h-4 w-4 block dark:hidden" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
      </svg>
    </button>
  );
}

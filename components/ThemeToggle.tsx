"use client";

import { useEffect, useState } from "react";
import { ContrastIcon, MoonIcon, SunIcon } from "./icons";

// The theme button: Device (follows the phone or computer) → Dark → Light → Device.
// The choice is kept in this browser. The small script in app/layout.tsx applies it before the page
// paints, so a dark page never flashes white. The colors themselves are in globals.css.

type Theme = "device" | "dark" | "light";
const NEXT: Record<Theme, Theme> = { device: "dark", dark: "light", light: "device" };
const FADE_MS = 450; // the same as .theme-fading in globals.css
const LABEL: Record<Theme, string> = { device: "Same as device", dark: "Dark", light: "Light" };

export function ThemeToggle({ className = "" }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>("device");

  useEffect(() => {
    const saved = document.documentElement.dataset.theme;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the choice is only known in the browser
    if (saved === "dark" || saved === "light") setTheme(saved);
  }, []);

  // The color of the browser's bars follows the page
  useEffect(() => {
    const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
    metas.forEach((meta) => {
      if (!meta.dataset.original) meta.dataset.original = meta.content;
      meta.content = theme === "dark" ? "#0f0f10" : theme === "light" ? "#f5f5f3" : meta.dataset.original;
    });
  }, [theme]);

  function change() {
    const next = NEXT[theme];
    setTheme(next);
    // Colors fade to the new theme, only during this change (not while the page loads or hovering later)
    const root = document.documentElement;
    root.classList.add("theme-fading");
    window.setTimeout(() => root.classList.remove("theme-fading"), FADE_MS);
    if (next === "device") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = next;
    try {
      if (next === "device") localStorage.removeItem("spotly-theme");
      else localStorage.setItem("spotly-theme", next);
    } catch {
      // Storage blocked (private mode): it still works until the page closes
    }
  }

  const Icon = theme === "dark" ? MoonIcon : theme === "light" ? SunIcon : ContrastIcon;
  return (
    <button
      type="button"
      onClick={change}
      aria-label={`Theme: ${LABEL[theme]}. Tap to change.`}
      title={`Theme: ${LABEL[theme]}`}
      className={`size-11 shrink-0 place-items-center rounded-full border border-line bg-card transition hover:bg-chip ${className || "grid"}`}
    >
      <Icon className="size-5" />
    </button>
  );
}

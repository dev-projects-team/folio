"use client";

import { useEffect, useSyncExternalStore } from "react";

// Light / dark / system. The choice is saved in localStorage; "system" follows the OS setting live.
// app/layout.tsx runs THEME_SCRIPT before first paint, so a reload never flashes the wrong theme.
export type ThemePref = "light" | "dark" | "system";
const KEY = "folio:theme";
const DARK_MQ = "(prefers-color-scheme: dark)";

export const THEME_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="dark"||(t!=="light"&&matchMedia("${DARK_MQ}").matches))document.documentElement.classList.add("dark")}catch(e){}`;

function subscribe(cb: () => void) {
  const mq = window.matchMedia(DARK_MQ);
  mq.addEventListener("change", cb);
  window.addEventListener("storage", cb);
  window.addEventListener(KEY, cb);
  return () => {
    mq.removeEventListener("change", cb);
    window.removeEventListener("storage", cb);
    window.removeEventListener(KEY, cb);
  };
}
const readPref = (): ThemePref => {
  const v = localStorage.getItem(KEY);
  return v === "light" || v === "dark" ? v : "system";
};
const readResolved = () => {
  const p = readPref();
  return p === "system" ? (window.matchMedia(DARK_MQ).matches ? "dark" : "light") : p;
};

export function useTheme() {
  const pref = useSyncExternalStore(subscribe, readPref, () => "system" as ThemePref);
  const resolved = useSyncExternalStore(subscribe, readResolved, () => "light" as const);
  // Keep the <html> class in step (OS change while "system", or a choice made in another tab).
  useEffect(() => {
    document.documentElement.classList.toggle("dark", resolved === "dark");
  }, [resolved]);
  const setPref = (p: ThemePref) => {
    if (p === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, p);
    window.dispatchEvent(new Event(KEY));
  };
  return { pref, resolved, setPref };
}

const ICONS: Record<ThemePref, React.ReactNode> = {
  light: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" /></>,
  dark: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  system: <><rect x="3" y="4.5" width="18" height="12" rx="2" /><path d="M8.5 20h7M12 16.5V20" /></>,
};
const LABEL: Record<ThemePref, string> = { light: "Light", dark: "Dark", system: "System" };
const ORDER: ThemePref[] = ["light", "dark", "system"];

function Glyph({ name }: { name: ThemePref }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="h-4 w-4 shrink-0">
      {ICONS[name]}
    </svg>
  );
}

// Sidebar control: three segments when the sidebar is open, one cycling button in the icon rail.
export function ThemeToggle({ compact }: { compact?: boolean }) {
  const { pref, setPref } = useTheme();
  if (compact) {
    const next = ORDER[(ORDER.indexOf(pref) + 1) % ORDER.length];
    return (
      <button onClick={() => setPref(next)} title={`Theme: ${LABEL[pref]} (click for ${LABEL[next]})`} aria-label={`Theme: ${LABEL[pref]}. Switch to ${LABEL[next]}`}
        className="flex h-7 w-full items-center justify-center rounded-md text-stone-400 transition-colors hover:bg-stone-200/60 hover:text-stone-700">
        <Glyph name={pref} />
      </button>
    );
  }
  return (
    <div role="radiogroup" aria-label="Theme" className="flex rounded-lg bg-stone-200/50 p-0.5">
      {ORDER.map((t) => (
        <button key={t} role="radio" aria-checked={pref === t} onClick={() => setPref(t)} title={LABEL[t]}
          className={`flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md text-[12px] font-medium transition-[background-color,color,box-shadow] duration-150
            ${pref === t ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"}`}>
          <Glyph name={t} />
          {LABEL[t]}
        </button>
      ))}
    </div>
  );
}

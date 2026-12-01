import React, { useState } from "react";
import { flushSync } from "react-dom";
import { Sparkles, Moon } from "lucide-react";
import { prefersReducedMotion } from "./spells";

const STORAGE_KEY = "wedding_lumos";

export const isLumosOn = () =>
  typeof document !== "undefined" && document.documentElement.classList.contains("lumos");

const saveChoice = (on) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    /* preference only */
  }
};

// Lumos / Nox: a circle of light grows out of (or shrinks back into) the
// wand button, using the View Transitions API where available.
const switchTheme = (on, origin, onDone) => {
  const root = document.documentElement;
  const apply = () => {
    root.classList.toggle("lumos", on);
    saveChoice(on);
    onDone?.(on);
  };
  if (typeof document.startViewTransition !== "function") {
    apply();
    return;
  }
  const x = origin?.x ?? window.innerWidth / 2;
  const y = origin?.y ?? 0;
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  root.style.setProperty("--lumos-x", `${x}px`);
  root.style.setProperty("--lumos-y", `${y}px`);
  root.style.setProperty("--lumos-r", `${Math.ceil(r)}px`);
  const cls = prefersReducedMotion() ? "vt-lumos-fade" : on ? "vt-lumos" : "vt-nox";
  root.classList.add(cls);
  try {
    const t = document.startViewTransition(() => flushSync(apply));
    t.finished.finally(() => root.classList.remove(cls));
  } catch {
    root.classList.remove(cls);
    apply();
  }
};

/**
 * Lumos / Nox toggle. Lumos: light spreads out of the button and the site
 * turns from dark to light mode. Nox draws the light back into the button.
 */
export const LumosButton = ({ className = "" }) => {
  const [on, setOn] = useState(isLumosOn);

  const cast = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const origin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    switchTheme(!on, origin, setOn);
  };

  return (
    <>
      <button
        type="button"
        onClick={cast}
        aria-pressed={on}
        aria-label={on ? "Nox: switch to dark mode" : "Lumos: switch to light mode"}
        title={on ? "Nox – return to the night" : "Lumos – light up the portal"}
        className={`lumos-button py-2 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
          on
            ? "bg-slate-900 border-[#D4AF37]/60 text-amber-300"
            : "bg-slate-900 hover:bg-slate-800 border-[#D4AF37]/40 text-amber-200"
        } ${className}`}
      >
        {on ? <Moon className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
        <span className="hidden sm:inline font-garamond italic text-sm">{on ? "Nox" : "Lumos"}</span>
      </button>
    </>
  );
};

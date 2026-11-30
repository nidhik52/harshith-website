import React, { useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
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

// A silver stag drawn as one glowing silhouette (body, head, antlers, legs).
const Stag = () => (
  <svg viewBox="0 -24 440 340" aria-hidden="true">
    <defs>
      <radialGradient id="patronus-fill" cx="0.55" cy="0.45" r="0.7">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
        <stop offset="0.55" stopColor="#d6ebff" stopOpacity="0.75" />
        <stop offset="1" stopColor="#8fc3ff" stopOpacity="0.35" />
      </radialGradient>
      <filter id="patronus-glow" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="5" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
    <g filter="url(#patronus-glow)" fill="url(#patronus-fill)" stroke="#e8f4ff" strokeOpacity="0.9" strokeLinecap="round" strokeLinejoin="round">
      {/* back legs */}
      <g className="stag-back-legs" strokeWidth="6" fill="none" stroke="url(#patronus-fill)">
        <path d="M148 176 C140 196 132 212 126 226 L112 254" />
        <path d="M166 180 C172 200 172 216 168 230 L160 262" />
      </g>
      {/* front legs */}
      <g className="stag-front-legs" strokeWidth="6" fill="none" stroke="url(#patronus-fill)">
        <path d="M300 176 L310 214 L330 236 L340 254" />
        <path d="M286 180 L284 222 L290 262" />
      </g>
      {/* body */}
      <path strokeWidth="1.5" d="M128 146 C134 122 176 114 222 118 C256 121 280 114 300 120 C322 128 330 150 322 168 C314 184 296 188 276 184 C254 180 236 172 214 174 C190 176 168 186 150 182 C132 178 124 164 128 146 Z" />
      {/* tail */}
      <path strokeWidth="1.5" d="M124 140 C110 134 104 126 108 116 C116 122 122 128 128 134 Z" />
      {/* neck & head */}
      <path strokeWidth="1.5" d="M298 128 C306 102 318 82 330 68 L338 58 C348 52 360 56 372 63 C381 68 383 75 376 79 C366 83 355 83 348 87 C342 104 332 124 320 142 Z" />
      {/* ear */}
      <path strokeWidth="1.5" d="M338 60 L324 44 L346 53 Z" />
      {/* antlers */}
      <g fill="none" stroke="url(#patronus-fill)" strokeWidth="5">
        <path d="M338 56 C330 32 318 14 298 0" />
        <path d="M330 38 C340 28 345 16 343 4" />
        <path d="M320 22 C326 12 328 2 324 -8" />
        <path d="M309 9 C304 0 296 -6 288 -10" />
        <path d="M346 56 C346 32 354 14 370 0" />
        <path d="M349 36 C360 32 368 24 373 14" />
        <path d="M358 18 C366 12 372 4 374 -6" />
      </g>
      {/* eye glint */}
      <circle cx="356" cy="66" r="2.2" fill="#ffffff" stroke="none" />
    </g>
  </svg>
);

const motes = Array.from({ length: 18 }, (_, i) => ({
  left: `${8 + ((i * 53) % 84)}%`,
  top: `${30 + ((i * 37) % 45)}%`,
  dx: `${((i * 29) % 60) - 30}px`,
  dy: `${-40 - ((i * 17) % 80)}px`,
  delay: `${900 + ((i * 70) % 900)}ms`
}));

// Expecto Patronum: the stag gallops across the whole screen, then
// dissolves into motes of light. Calls onFade just before it vanishes.
const PatronusOverlay = ({ onFade, onDone }) => {
  // Keep the latest callbacks without restarting the timers on re-render.
  const callbacks = useRef({ onFade, onDone });
  useEffect(() => {
    callbacks.current = { onFade, onDone };
  });
  useEffect(() => {
    const fade = setTimeout(() => callbacks.current.onFade(), 1550);
    const done = setTimeout(() => callbacks.current.onDone(), 2350);
    return () => {
      clearTimeout(fade);
      clearTimeout(done);
    };
  }, []);

  return createPortal(
    <div className="patronus-layer" aria-hidden="true" data-testid="patronus">
      <div className="patronus-radiance" />
      <div className="patronus-stag">
        <Stag />
      </div>
      {motes.map((m, i) => (
        <span
          key={i}
          className="patronus-mote"
          style={{ left: m.left, top: m.top, "--dx": m.dx, "--dy": m.dy, animationDelay: m.delay }}
        />
      ))}
    </div>,
    document.body
  );
};

/**
 * Lumos / Nox toggle. Lumos summons the stag patronus; as it fades, light
 * spreads from the button and the site turns from dark to light mode.
 * Nox draws the light back into the button.
 */
export const LumosButton = ({ className = "" }) => {
  const [on, setOn] = useState(isLumosOn);
  const [casting, setCasting] = useState(null); // { origin } while the patronus runs

  const cast = (event) => {
    if (casting) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const origin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    if (on) {
      switchTheme(false, origin, setOn);
      return;
    }
    if (prefersReducedMotion()) {
      switchTheme(true, origin, setOn);
      return;
    }
    setCasting({ origin });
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
      {casting && (
        <PatronusOverlay
          onFade={() => switchTheme(true, casting.origin, setOn)}
          onDone={() => setCasting(null)}
        />
      )}
    </>
  );
};

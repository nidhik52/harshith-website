import React, { useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Sparkles, Moon } from "lucide-react";
import { track } from "../../services/telemetry";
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

// The stag patronus: a stag standing three-quarters towards the viewer, made
// of glowing blue-white mist. SVG turbulence makes its edges smoke and drift;
// the displacement grows while it forms and again as it dissolves.
const STAG_MS = 4000; // whole appearance
const FADE_AT = 2300; // light starts spreading as the stag begins to dissolve

const ANTLERS = [
  // left beam and tines
  "M148 118 C138 96 120 84 106 62 C97 47 94 31 98 14",
  "M118 84 C104 80 92 72 82 58",
  "M107 64 C95 58 88 46 86 32",
  "M100 40 C108 30 111 20 108 6",
  "M139 103 C127 101 119 95 114 86",
  // right beam and tines
  "M168 118 C176 94 196 82 210 60 C219 45 222 29 218 12",
  "M197 84 C211 80 223 71 230 57",
  "M209 64 C221 57 227 45 228 31",
  "M216 40 C208 30 205 19 208 5",
  "M177 103 C189 101 197 95 202 86"
];
const BODY = [
  // neck, chest and body (behind the head, turning away to the right)
  "M146 166 C137 190 135 216 141 241 C147 263 161 275 181 277 C207 281 237 277 255 269 C273 262 283 250 283 235 C283 217 271 205 252 201 C226 197 202 201 186 189 C177 181 173 170 171 160 Z",
  // legs: front pair, then hind pair
  "M146 262 C144 290 146 306 149 320 C146 340 146 356 147 372 L142 395 L156 396 L156 372 C157 356 157 340 158 322 C161 306 165 288 168 268 Z",
  "M177 272 C179 296 181 310 184 324 C182 342 183 356 184 368 L180 392 L194 392 L193 368 C193 354 192 340 193 326 C196 308 196 292 194 274 Z",
  "M232 262 C242 288 244 310 236 330 C233 346 235 362 238 378 L234 386 L248 386 L247 378 C245 362 244 346 246 332 C257 310 259 286 258 258 Z",
  "M260 252 C272 282 274 304 266 324 C262 340 265 356 269 372 L266 380 L280 380 L279 372 C276 356 274 342 276 328 C286 306 288 280 282 248 Z",
  // tail
  "M280 224 C290 220 296 226 292 236 C288 242 282 240 280 234 Z"
];
const HEAD = [
  "M140 120 C150 111 170 113 177 124 C181 139 173 157 167 172 C163 183 152 185 148 177 C141 161 134 138 140 120 Z",
  "M142 129 C126 122 113 126 107 135 C119 139 132 139 142 137 Z",
  "M175 129 C189 121 201 123 207 131 C197 137 185 139 175 137 Z"
];
// Energy lines running through the mist (drawn faint inside the body).
const VEINS = [
  "M150 180 C156 214 168 240 196 252 C222 262 246 252 266 236",
  "M160 200 C176 222 206 230 236 222",
  "M152 286 C152 320 152 350 151 380",
  "M187 290 C188 320 189 346 189 378",
  "M245 290 C240 318 244 340 245 370",
  "M270 280 C272 306 274 330 276 364"
];
// Smoke wisps curling around the stag.
const WISPS = [
  "M60 300 C40 250 70 210 50 160 C36 124 60 96 52 60",
  "M250 120 C290 140 300 180 280 210 C262 236 300 262 290 300",
  "M110 400 C90 370 120 340 100 310",
  "M300 360 C330 330 310 300 330 270",
  "M200 40 C230 60 236 90 216 112",
  "M40 380 C80 360 70 330 110 316",
  "M130 30 C110 50 120 80 100 96",
  "M170 200 C200 186 230 196 262 180 C286 168 300 150 318 154",
  "M140 250 C110 240 92 256 70 246",
  "M220 300 C236 330 228 360 246 392",
  "M120 160 C96 150 84 128 62 124",
  "M260 210 C288 206 302 228 326 222",
  "M196 330 C206 360 196 380 210 404"
];

const Stag = () => (
  <svg viewBox="20 -10 300 420" aria-hidden="true">
    <defs>
      <radialGradient id="patronus-fill" cx="0.45" cy="0.4" r="0.75">
        <stop offset="0" stopColor="#eef7ff" stopOpacity="0.85" />
        <stop offset="0.5" stopColor="#8cc4ff" stopOpacity="0.55" />
        <stop offset="1" stopColor="#3b78d8" stopOpacity="0.4" />
      </radialGradient>
      <filter id="patronus-smoke" x="-40%" y="-40%" width="180%" height="180%">
        <feTurbulence type="fractalNoise" baseFrequency="0.022 0.04" numOctaves="3" seed="7" result="noise">
          <animate attributeName="baseFrequency" dur={`${STAG_MS}ms`} values="0.022 0.04;0.03 0.055;0.022 0.04" fill="freeze" />
        </feTurbulence>
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="10" xChannelSelector="R" yChannelSelector="G" result="smoky">
          <animate attributeName="scale" dur={`${STAG_MS}ms`} keyTimes="0;0.26;0.56;1" values="70;6;6;26" calcMode="spline" keySplines="0.2 0 0.2 1;0 0 1 1;0.4 0 0.6 1" fill="freeze" />
        </feDisplacementMap>
        {/* patchy inner mist: the body thins and thickens like drifting smoke */}
        <feTurbulence type="fractalNoise" baseFrequency="0.055" numOctaves="4" seed="3" result="grain" />
        <feColorMatrix in="grain" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  2.2 0 0 0 -0.75" result="grainA" />
        <feComposite in="smoky" in2="grainA" operator="arithmetic" k1="1.1" k2="0.42" k3="0" k4="0" result="textured" />
        <feGaussianBlur in="textured" stdDeviation="7" result="halo" />
        <feGaussianBlur in="textured" stdDeviation="1.1" result="soft" />
        <feMerge>
          <feMergeNode in="halo" />
          <feMergeNode in="halo" />
          <feMergeNode in="soft" />
        </feMerge>
      </filter>
      <filter id="patronus-wisp" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="2.2" />
      </filter>
    </defs>

    <g className="stag-wisps" fill="none" stroke="#9fd0ff" strokeLinecap="round" filter="url(#patronus-wisp)">
      {WISPS.map((d, i) => (
        <path key={i} d={d} strokeWidth={i > 6 ? 1.2 : i % 2 ? 2 : 3} style={{ animationDelay: `${i * 90}ms` }} />
      ))}
    </g>

    <g className="stag-figure" filter="url(#patronus-smoke)">
      <g fill="url(#patronus-fill)" stroke="#f2f9ff" strokeWidth="2.4" strokeOpacity="0.95">
        {BODY.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
      <g fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="2.2" strokeLinecap="round">
        {VEINS.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
      <g className="stag-head">
        <g fill="none" stroke="#8cc4ff" strokeOpacity="0.7" strokeWidth="5.5" strokeLinecap="round" transform="translate(158 118) scale(1.3 1.22) translate(-158 -118)">
          {ANTLERS.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
        <g fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.9" transform="translate(158 118) scale(1.3 1.22) translate(-158 -118)">
          {ANTLERS.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
        <g fill="url(#patronus-fill)" stroke="#eaf5ff" strokeWidth="1.4" strokeOpacity="0.85">
          {HEAD.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
        <circle cx="150" cy="140" r="2" fill="#ffffff" />
        <circle cx="168" cy="140" r="2" fill="#ffffff" />
      </g>
    </g>
  </svg>
);

const motes = Array.from({ length: 26 }, (_, i) => ({
  left: `${38 + ((i * 53) % 26)}%`,
  top: `${22 + ((i * 37) % 60)}%`,
  dx: `${((i * 29) % 90) - 45}px`,
  dy: `${-50 - ((i * 17) % 110)}px`,
  delay: `${i < 10 ? (i * 60) % 600 : 2300 + ((i * 83) % 1300)}ms`
}));

// Expecto Patronum: mist gathers into the stag, it dips its antlers and
// stands in the light, then dissolves as Lumos lights the page.
const PatronusOverlay = ({ onFade, onDone }) => {
  // Keep the latest callbacks without restarting the timers on re-render.
  const callbacks = useRef({ onFade, onDone });
  useEffect(() => {
    callbacks.current = { onFade, onDone };
  });
  useEffect(() => {
    const fade = setTimeout(() => callbacks.current.onFade(), FADE_AT);
    const done = setTimeout(() => callbacks.current.onDone(), STAG_MS + 120);
    return () => {
      clearTimeout(fade);
      clearTimeout(done);
    };
  }, []);

  return createPortal(
    <div className="patronus-layer" aria-hidden="true" data-testid="patronus" style={{ "--stag-ms": `${STAG_MS}ms` }}>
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
    track(on ? "nox" : "lumos");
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

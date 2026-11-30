import React, { useEffect, useRef } from "react";
import { prefersReducedMotion } from "./spells";

// Catmull-Rom interpolation through the waypoints, t in [0, 1].
const pointAt = (pts, t) => {
  const n = pts.length - 1;
  const x = Math.min(Math.max(t, 0), 1) * n;
  const i = Math.min(Math.floor(x), n - 1);
  const u = x - i;
  const p0 = pts[Math.max(i - 1, 0)];
  const p1 = pts[i];
  const p2 = pts[i + 1];
  const p3 = pts[Math.min(i + 2, n)];
  const c = (a, b, c2, d) =>
    0.5 * (2 * b + (-a + c2) * u + (2 * a - 5 * b + 4 * c2 - d) * u * u + (-a + 3 * b - 3 * c2 + d) * u * u * u);
  return { x: c(p0.x, p1.x, p2.x, p3.x), y: c(p0.y, p1.y, p2.y, p3.y) };
};

// The snitch hovers mid-flight before darting away (a plateau in its timeline).
const snitchTime = (t) => (t < 0.42 ? t * (0.5 / 0.42) : t < 0.56 ? 0.5 + (t - 0.42) * 0.07 : 0.51 + ((t - 0.56) / 0.44) * 0.49);

const randomPath = (w, h) => {
  const ltr = Math.random() > 0.5;
  const xs = [-0.12, 0.15, 0.38, 0.55, 0.72, 0.9, 1.12];
  return xs.map((fx, i) => ({
    x: (ltr ? fx : 1 - fx) * w,
    y: h * (0.16 + Math.random() * 0.58) + (i === 0 || i === xs.length - 1 ? 0 : Math.sin(i * 1.7) * 30)
  }));
};

const Snitch = () => (
  <svg viewBox="-24 -14 48 28" width="46" height="27" aria-hidden="true">
    <g className="snitch-wing snitch-wing-l">
      <path d="M-5 -2 C-12 -12 -22 -12 -23 -6 C-18 -6 -13 -3 -6 1 Z" fill="#f4f1e6" stroke="#cfc6a8" strokeWidth="0.5" />
      <path d="M-8 -4 L-20 -7 M-9 -2 L-19 -4" stroke="#bdb293" strokeWidth="0.4" />
    </g>
    <g className="snitch-wing snitch-wing-r">
      <path d="M5 -2 C12 -12 22 -12 23 -6 C18 -6 13 -3 6 1 Z" fill="#f4f1e6" stroke="#cfc6a8" strokeWidth="0.5" />
      <path d="M8 -4 L20 -7 M9 -2 L19 -4" stroke="#bdb293" strokeWidth="0.4" />
    </g>
    <circle r="6.5" fill="url(#snitch-gold)" stroke="#8a6424" strokeWidth="0.6" />
    <path d="M-6 0 C-3 -2 3 -2 6 0 M-4.5 3 C-1 1.5 1 1.5 4.5 3 M0 -6.5 C-2 -2 -2 2 0 6.5" fill="none" stroke="#8a6424" strokeWidth="0.45" />
    <circle cx="-2" cy="-2.4" r="1.6" fill="#fff6d1" opacity="0.9" />
    <defs>
      <radialGradient id="snitch-gold" cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#fff3b0" />
        <stop offset="0.45" stopColor="#f2c14e" />
        <stop offset="1" stopColor="#a87512" />
      </radialGradient>
    </defs>
  </svg>
);

// A young seeker on a broomstick: cloak, red-and-gold scarf, round glasses.
const Seeker = () => (
  <svg viewBox="-16 0 136 72" width="150" height="80" aria-hidden="true">
    {/* broom */}
    <path d="M-12 44 L6 49 L6 53 L-14 58 Z" fill="#b38b48" stroke="#6b4a1c" strokeWidth="0.8" />
    <path d="M-12 47 L4 50 M-12 52 L4 51 M-12 56 L4 52" stroke="#7a5626" strokeWidth="0.7" />
    <path d="M4 51 L116 41" stroke="#5a3a1e" strokeWidth="3.4" strokeLinecap="round" />
    {/* cloak */}
    <path className="seeker-cloak" d="M70 25 C58 24 40 22 22 30 C30 33 34 38 30 46 C44 40 56 40 64 44 Z" fill="#141a28" stroke="#D4AF37" strokeOpacity="0.55" strokeWidth="0.7" />
    {/* legs */}
    <path d="M58 44 L66 55 L77 57" fill="none" stroke="#1b2233" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    {/* torso */}
    <path d="M56 44 C60 34 68 27 78 24 L82 30 C74 34 68 40 64 47 Z" fill="#1d2536" stroke="#D4AF37" strokeOpacity="0.55" strokeWidth="0.7" />
    {/* scarf */}
    <path className="seeker-scarf" d="M78 25 C70 22 62 20 54 22 L56 26 C63 25 70 26 77 29 Z" fill="#8d1c1c" />
    <path className="seeker-scarf" d="M66 21.6 L67 25.6 M60 21.6 L61 25.6" stroke="#e1b23e" strokeWidth="1.8" />
    {/* reaching arm */}
    <path d="M79 28 L94 30 L104 27" fill="none" stroke="#1d2536" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="105" cy="27" r="2.3" fill="#e9c9a6" />
    {/* head */}
    <circle cx="84" cy="18" r="6.4" fill="#e9c9a6" />
    <path d="M77 17 C77 10 84 8 90 11 C88 12 88 14 90 15 C86 14 82 13 79 18 Z" fill="#1a120c" />
    <circle cx="87.5" cy="18.4" r="2.1" fill="none" stroke="#1a120c" strokeWidth="0.8" />
    <circle cx="83" cy="18.6" r="2.1" fill="none" stroke="#1a120c" strokeWidth="0.8" />
  </svg>
);

/**
 * Every 25–45 s the Golden Snitch darts across the screen along an erratic
 * path, hovers for a moment and zips away, with a seeker on a broom in pursuit.
 * Purely decorative: no pointer events, paused when reduced motion is
 * preferred, a dialog is open, or the tab is hidden.
 */
export const GoldenSnitch = () => {
  const snitchRef = useRef(null);
  const seekerRef = useRef(null);

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    let raf = 0;
    let timer = 0;
    let cancelled = false;

    const schedule = (delay) => {
      timer = window.setTimeout(chase, delay);
    };

    const hide = () => {
      if (snitchRef.current) snitchRef.current.style.opacity = "0";
      if (seekerRef.current) seekerRef.current.style.opacity = "0";
    };

    function chase() {
      if (cancelled) return;
      if (document.hidden || document.querySelector("[aria-modal='true'], [data-testid='patronus']")) {
        schedule(8000);
        return;
      }
      const w = window.innerWidth;
      const h = window.innerHeight;
      const small = w < 640;
      const pts = randomPath(w, h);
      const duration = small ? 5200 : 6400;
      const start = performance.now();
      const snitch = snitchRef.current;
      const seeker = seekerRef.current;
      if (!snitch || !seeker) return;
      const scale = small ? 0.7 : 1;
      snitch.style.opacity = "1";
      seeker.style.opacity = "1";

      const frame = (now) => {
        const t = (now - start) / duration;
        if (t >= 1.2) {
          hide();
          schedule(25000 + Math.random() * 20000);
          return;
        }
        const st = snitchTime(Math.min(t, 1));
        const s = pointAt(pts, st);
        const jitter = Math.sin(now / 55) * 3 + Math.sin(now / 23) * 1.5;
        snitch.style.transform = `translate3d(${s.x - 23}px, ${s.y - 13 + jitter}px, 0) scale(${scale})`;

        const kt = Math.max(0, Math.min(1, (t - 0.12) / 1.02));
        const k = pointAt(pts, kt);
        const k2 = pointAt(pts, Math.min(1, kt + 0.01));
        const dx = k2.x - k.x;
        const dy = k2.y - k.y;
        const facingLeft = dx < 0;
        const tilt = Math.max(-22, Math.min(22, (Math.atan2(dy, Math.abs(dx) || 1) * 180) / Math.PI));
        seeker.style.transform = `translate3d(${k.x - 128}px, ${k.y - 40}px, 0) scale(${facingLeft ? -scale : scale}, ${scale}) rotate(${tilt}deg)`;
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    }

    schedule(6000);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, []);

  return (
    <div className="snitch-layer" aria-hidden="true">
      <div ref={seekerRef} className="snitch-seeker" data-testid="seeker">
        <Seeker />
      </div>
      <div ref={snitchRef} className="snitch-ball" data-testid="snitch">
        <Snitch />
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from "react";
import { parseWeddingDate, splitRemaining } from "../utils/countdown";

/*
 * Muhurtham countdown: an original golden "eye" amulet holding a green time
 * stone, with a metallic digital countdown beneath it.
 * Tap the amulet: the crossing golden strands swing aside, the inner sphere
 * parts and the stone blazes green. Tap again: it closes and the glow fades.
 */

const C = { x: 200, y: 152 };
const RING_R = 86;

// Six golden strands crossing the window. Each runs from one point on the
// ring, bows past the centre and ends on the far side.
const STRANDS = [0, 60, 120, 180, 240, 300].map((deg, i) => {
  const a = (deg * Math.PI) / 180;
  const b = a + (200 * Math.PI) / 180;
  const ctrl = a + (110 * Math.PI) / 180;
  const p = (ang, r) => ({ x: C.x + Math.cos(ang) * r, y: C.y + Math.sin(ang) * r });
  const s = p(a, RING_R - 2);
  const e = p(b, RING_R - 2);
  const q = p(ctrl, 30);
  return {
    d: `M${s.x.toFixed(1)} ${s.y.toFixed(1)} Q${q.x.toFixed(1)} ${q.y.toFixed(1)} ${e.x.toFixed(1)} ${e.y.toFixed(1)}`,
    pivot: s,
    // swing each strand away from the centre, alternating direction for a woven look
    open: i % 2 === 0 ? -62 : -58
  };
});

const RAYS = Array.from({ length: 12 }, (_, i) => i * 30);
const MOTES = Array.from({ length: 10 }, (_, i) => ({ a: i * 36, r: 46 + (i % 3) * 10, d: `${(i * 0.37) % 3}s` }));

const pad = (n) => String(n).padStart(2, "0");

export const AgamottoCountdown = ({ target: rawTarget }) => {
  const target = useMemo(() => parseWeddingDate(rawTarget), [rawTarget]);
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const valid = Number.isFinite(target);
  const remaining = valid ? target - now : 0;
  const arrived = valid && remaining <= 0;
  const t = splitRemaining(remaining);

  const dateLine = valid
    ? new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: "Asia/Kolkata"
      }).format(target) + " IST"
    : "";

  const units = [
    ["Days", t.days],
    ["Hours", t.hours],
    ["Mins", t.minutes],
    ["Secs", t.seconds]
  ];

  return (
    <figure className={`agamotto ${open ? "is-open" : ""}`}>
      <figcaption className="agm-title">{arrived ? "Shubha Vivaha" : "The Auspicious Muhurtham Begins In"}</figcaption>

      <button
        type="button"
        className="agm-eye"
        aria-pressed={open}
        aria-label={open ? "Close the amulet" : "Open the amulet to reveal the time stone"}
        onClick={() => setOpen((o) => !o)}
      >
        <svg viewBox="0 0 400 300" aria-hidden="true">
          <defs>
            <linearGradient id="agm-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#f4dc93" />
              <stop offset="0.35" stopColor="#c89a3e" />
              <stop offset="0.7" stopColor="#7d5719" />
              <stop offset="1" stopColor="#d9b05a" />
            </linearGradient>
            <linearGradient id="agm-gold-dark" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#8a6524" />
              <stop offset="1" stopColor="#3e2a0b" />
            </linearGradient>
            <radialGradient id="agm-sphere" cx="0.35" cy="0.3" r="0.8">
              <stop offset="0" stopColor="#ffeeb0" />
              <stop offset="0.4" stopColor="#c9993f" />
              <stop offset="1" stopColor="#4a320d" />
            </radialGradient>
            <radialGradient id="agm-stone" cx="0.4" cy="0.35" r="0.75">
              <stop offset="0" stopColor="#eaffd9" />
              <stop offset="0.25" stopColor="#7dff9e" />
              <stop offset="0.6" stopColor="#18c15a" />
              <stop offset="1" stopColor="#04461f" />
            </radialGradient>
            <radialGradient id="agm-aura" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0" stopColor="#7dffa6" stopOpacity="0.9" />
              <stop offset="0.35" stopColor="#2bd46b" stopOpacity="0.45" />
              <stop offset="1" stopColor="#0b6b33" stopOpacity="0" />
            </radialGradient>
            <filter id="agm-blur" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="6" />
            </filter>
            <filter id="agm-soft" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="1.4" />
            </filter>
            <clipPath id="agm-window">
              <circle cx={C.x} cy={C.y} r={RING_R} />
            </clipPath>
          </defs>

          {/* green light that floods out when the stone wakes */}
          <circle className="agm-aura" cx={C.x} cy={C.y} r="150" fill="url(#agm-aura)" />
          <g className="agm-rays" style={{ transformOrigin: `${C.x}px ${C.y}px` }}>
            {RAYS.map((a) => (
              <path
                key={a}
                d={`M${C.x} ${C.y} L${C.x + 170} ${C.y - 7} L${C.x + 170} ${C.y + 7} Z`}
                fill="#8dffb0"
                opacity="0.18"
                transform={`rotate(${a} ${C.x} ${C.y})`}
                filter="url(#agm-blur)"
              />
            ))}
          </g>

          {/* cord and bail */}
          <path d="M150 0 C160 30 168 46 176 62" stroke="#2a1d0e" strokeWidth="7" fill="none" strokeLinecap="round" />
          <path d="M250 0 C240 30 232 46 224 62" stroke="#2a1d0e" strokeWidth="7" fill="none" strokeLinecap="round" />
          <rect x="168" y="50" width="16" height="26" rx="4" fill="url(#agm-gold)" stroke="#3e2a0b" transform="rotate(-18 176 63)" />
          <rect x="216" y="50" width="16" height="26" rx="4" fill="url(#agm-gold)" stroke="#3e2a0b" transform="rotate(18 224 63)" />

          {/* eye-shaped casing */}
          <path d="M22 152 C78 58 322 58 378 152 C322 246 78 246 22 152 Z" fill="url(#agm-gold-dark)" stroke="#2a1b06" strokeWidth="2" />
          <path d="M34 152 C88 70 312 70 366 152 C312 234 88 234 34 152 Z" fill="url(#agm-gold)" stroke="#3e2a0b" strokeWidth="1.5" />
          <path d="M50 152 C100 86 300 86 350 152 C300 218 100 218 50 152 Z" fill="none" stroke="#5a3d12" strokeWidth="1.2" strokeDasharray="2 5" />
          {/* engraved scrolls on the lids */}
          {[-1, 1].map((s) => (
            <g key={s} fill="none" stroke="#6b4a15" strokeWidth="1.6" strokeLinecap="round">
              <path d={`M${C.x + s * 112} ${C.y - 22} c${s * 14} 6 ${s * 18} 18 ${s * 10} 28 c${-s * 8} 10 ${-s * 20} 6 ${-s * 18} -4`} />
              <path d={`M${C.x + s * 138} ${C.y - 8} c${s * 8} 4 ${s * 10} 12 ${s * 4} 18`} />
              <circle cx={C.x + s * 150} cy={C.y} r="6" fill="url(#agm-sphere)" stroke="#3e2a0b" />
            </g>
          ))}

          {/* window ring */}
          <circle cx={C.x} cy={C.y} r={RING_R + 9} fill="none" stroke="url(#agm-gold)" strokeWidth="9" />
          <circle cx={C.x} cy={C.y} r={RING_R + 13.5} fill="none" stroke="#3e2a0b" strokeWidth="1.2" />
          <circle cx={C.x} cy={C.y} r={RING_R} fill="#081109" stroke="#2a1b06" strokeWidth="2" />

          <g clipPath="url(#agm-window)">
            {/* the time stone */}
            <circle className="agm-stone-glow" cx={C.x} cy={C.y} r="44" fill="url(#agm-aura)" />
            <circle className="agm-stone" cx={C.x} cy={C.y} r="27" fill="url(#agm-stone)" />
            <g className="agm-facets" fill="none" stroke="#d8ffe6" strokeOpacity="0.45" strokeWidth="0.8">
              <path d={`M${C.x} ${C.y - 24} L${C.x + 21} ${C.y - 12} L${C.x + 21} ${C.y + 12} L${C.x} ${C.y + 24} L${C.x - 21} ${C.y + 12} L${C.x - 21} ${C.y - 12} Z`} />
              <path d={`M${C.x - 21} ${C.y - 12} L${C.x} ${C.y} L${C.x + 21} ${C.y - 12} M${C.x} ${C.y} L${C.x} ${C.y + 24}`} />
            </g>
            {MOTES.map((m, i) => (
              <circle
                key={i}
                className="agm-mote"
                cx={C.x + Math.cos((m.a * Math.PI) / 180) * m.r}
                cy={C.y + Math.sin((m.a * Math.PI) / 180) * m.r}
                r="1.6"
                fill="#c6ffd8"
                style={{ animationDelay: m.d }}
              />
            ))}

            {/* inner sphere: two halves that part like an iris */}
            <g className="agm-half left" style={{ transformOrigin: `${C.x - 34}px ${C.y}px` }}>
              <path d={`M${C.x} ${C.y - 34} A34 34 0 0 0 ${C.x} ${C.y + 34} Z`} fill="url(#agm-sphere)" stroke="#3e2a0b" strokeWidth="1" />
              <path d={`M${C.x - 24} ${C.y - 18} A30 30 0 0 0 ${C.x - 24} ${C.y + 18}`} fill="none" stroke="#7d5719" strokeWidth="1" />
            </g>
            <g className="agm-half right" style={{ transformOrigin: `${C.x + 34}px ${C.y}px` }}>
              <path d={`M${C.x} ${C.y - 34} A34 34 0 0 1 ${C.x} ${C.y + 34} Z`} fill="url(#agm-sphere)" stroke="#3e2a0b" strokeWidth="1" />
              <path d={`M${C.x + 24} ${C.y - 18} A30 30 0 0 1 ${C.x + 24} ${C.y + 18}`} fill="none" stroke="#7d5719" strokeWidth="1" />
            </g>

            {/* golden strands that swing aside */}
            <g className="agm-cage" style={{ transformOrigin: `${C.x}px ${C.y}px` }}>
              {STRANDS.map((s, i) => (
                <g
                  key={i}
                  className="agm-strand"
                  style={{ transformOrigin: `${s.pivot.x}px ${s.pivot.y}px`, "--agm-open": `${s.open}deg`, transitionDelay: `${i * 45}ms` }}
                >
                  <path d={s.d} fill="none" stroke="#2a1b06" strokeWidth="8.5" strokeLinecap="round" />
                  <path d={s.d} fill="none" stroke="url(#agm-gold)" strokeWidth="6" strokeLinecap="round" />
                  <path d={s.d} fill="none" stroke="#fff3c4" strokeWidth="1" strokeOpacity="0.55" strokeLinecap="round" filter="url(#agm-soft)" />
                </g>
              ))}
            </g>
          </g>
          <circle cx={C.x} cy={C.y} r={RING_R} fill="none" stroke="#c89a3e" strokeWidth="1.2" />
        </svg>
        <span className="agm-hint" aria-hidden="true">{open ? "Tap to close" : "Tap the eye to awaken the stone"}</span>
      </button>

      {/* metallic digital countdown */}
      <div className="agm-timer" role="timer" aria-label={arrived ? "The Muhurtham has begun." : `${t.days} days, ${t.hours} hours and ${t.minutes} minutes until the Muhurtham.`}>
        {arrived ? (
          <span className="agm-digits">Married!</span>
        ) : (
          units.map(([label, value], i) => (
            <React.Fragment key={label}>
              {i > 0 && <span className="agm-colon" aria-hidden="true">:</span>}
              <span className="agm-unit">
                <span key={value} className="agm-digits">{pad(value)}</span>
                <span className="agm-label">{label}</span>
              </span>
            </React.Fragment>
          ))
        )}
      </div>
      {dateLine && <p className="agm-date">{dateLine}</p>}
    </figure>
  );
};

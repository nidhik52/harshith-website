import React, { useEffect, useMemo, useState } from "react";
import { parseWeddingDate, splitRemaining } from "../utils/countdown";

/*
 * Enchanted brass Muhurtham clock, modelled on a candle-lit Hogwarts desk
 * clock: iron rim, bronze band of glowing runes, gimbal ring, turning gears,
 * a glowing hourglass, fiery digits with rising sparks, and a wooden base with
 * three enamelled medallions above brass plaques.
 */

const CX = 200;
const CY = 182;

// Elder Futhark runes drawn as strokes in a 6×10 box (font-independent).
const RUNES = {
  F: "M1 0V10M1 2L5 0M1 5L5 3",
  U: "M1 10V0L5 3V10",
  A: "M1 0V10M1 2L5 4M1 5L5 7",
  R: "M1 10V0L4.5 2.5L1 5L5 10",
  K: "M5 1L1 5L5 9",
  G: "M1 1L5 9M5 1L1 9",
  V: "M1 10V0L4.5 2.5L1 5",
  H: "M1 0V10M5 0V10M1 3L5 7",
  N: "M3 0V10M1 3L5 7",
  I: "M3 0V10",
  P: "M1 0V10M1 0L4 2M1 10L4 8",
  S: "M4.5 0L1 4L5 6L1.5 10",
  T: "M3 0V10M3 0L0.5 3M3 0L5.5 3",
  B: "M1 0V10L4.5 7.5L1 5L4.5 2.5Z",
  E: "M1 10V0L3 3L5 0V10",
  M: "M1 10V0L5 6M5 10V0L1 6",
  L: "M2 10V0L5 3",
  D: "M1 0L5 10V0L1 10Z",
  O: "M3 0L5.5 4L1 10M3 0L0.5 4L5 10",
  "✦": "M3 2L4 5L3 8L2 5Z"
};
const RUNE_WORDS = "HARSHITH ✦ NIDHI ✦ SHUBHA VIVAHA ✦ KUNDAPURA ✦ DANDELI ✦".replace(/ /g, "");

// Gear outline (alternating tooth/root radii) as a path.
const gearPath = (cx, cy, outer, inner, teeth) => {
  const pts = [];
  const step = (Math.PI * 2) / (teeth * 4);
  for (let i = 0; i < teeth * 4; i += 1) {
    const r = i % 4 < 2 ? outer : inner;
    const a = i * step;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join(" L")} Z`;
};

const pad = (n) => String(n).padStart(2, "0");

// Embossed emblems for the three medallions (coast, forest, sacred fire).
const EMBLEMS = {
  wave: "M-13 4 C-9 -4 -4 -4 0 2 C4 8 9 8 13 0 M-13 10 C-9 2 -4 2 0 8 C4 14 9 14 13 6 M-8 -6 C-4 -12 4 -12 8 -6",
  leaf: "M0 -14 C10 -8 10 6 0 13 C-10 6 -10 -8 0 -14 Z M0 -12 V12 M0 -4 L6 -9 M0 2 L-6 -3 M0 7 L5 3",
  flame: "M0 -15 C6 -8 9 -2 7 5 C6 10 3 13 0 13 C-3 13 -6 10 -7 5 C-9 -2 -3 -6 0 -15 Z M0 -3 C3 1 3 6 0 9 C-3 6 -3 1 0 -3 Z"
};

const Medallion = ({ x, face, rim, emblem, value, max, label }) => (
  <g>
    <circle cx={x} cy="402" r="31" fill="url(#hc-brass)" stroke="#2c1d08" strokeWidth="1.4" />
    <circle cx={x} cy="402" r="26.5" fill="none" stroke="#5a3d12" strokeWidth="1" />
    {/* bezel indices turn with the unit they show */}
    <g className="hc-bezel" style={{ transform: `rotate(${(value / max) * 360}deg)`, transformOrigin: `${x}px 402px` }}>
      {Array.from({ length: 12 }, (_, i) => (
        <circle key={i} cx={x} cy="373.5" r={i === 0 ? 1.8 : 0.9} fill={i === 0 ? "#fff1c2" : "#7a5a20"} transform={`rotate(${i * 30} ${x} 402)`} />
      ))}
    </g>
    <circle cx={x} cy="402" r="23" fill={`url(#${face})`} stroke={rim} strokeWidth="1.2" />
    <path d={EMBLEMS[emblem]} transform={`translate(${x} 402)`} fill="none" stroke="#f0cf8a" strokeOpacity="0.85" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <path d={EMBLEMS[emblem]} transform={`translate(${x} 403)`} fill="none" stroke="#000" strokeOpacity="0.35" strokeWidth="1.6" strokeLinecap="round" />
    {/* plaque */}
    <rect x={x - 40} y="442" width="80" height="20" rx="2" fill="url(#hc-plaque)" stroke="#5b4214" strokeWidth="0.9" />
    <circle cx={x - 35.5} cy="452" r="1.3" fill="#5b4214" />
    <circle cx={x + 35.5} cy="452" r="1.3" fill="#5b4214" />
    <text x={x} y="456.5" textAnchor="middle" className="hc-plaque">{label}</text>
  </g>
);

export const HogwartsClock = ({ target: rawTarget }) => {
  const target = useMemo(() => parseWeddingDate(rawTarget), [rawTarget]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const valid = Number.isFinite(target);
  const remaining = valid ? target - now : 0;
  const arrived = valid && remaining <= 0;
  const t = splitRemaining(remaining);

  // Hourglass: the top bulb drains over each minute.
  const top = arrived ? 0 : t.seconds / 60;
  const topLevel = 112 + (1 - top) * 58;
  const pile = 6 + (1 - top) * 50;

  const runes = useMemo(() => {
    const r = 141;
    const n = RUNE_WORDS.length;
    return Array.from(RUNE_WORDS).map((ch, i) => {
      const a = (i / n) * 360;
      return { d: RUNES[ch] || RUNES["✦"], a, r };
    });
  }, []);

  const gearA = useMemo(() => gearPath(140, 190, 52, 44, 16), []);
  const gearB = useMemo(() => gearPath(262, 172, 42, 35, 13), []);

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

  const label = arrived
    ? "The Muhurtham has begun."
    : `${t.days} days, ${t.hours} hours and ${t.minutes} minutes until the Muhurtham.`;

  return (
    <figure className="hogwarts-clock stay-dark" role="timer" aria-label={label}>
      <figcaption className="hc-title">{arrived ? "Shubha Vivaha" : "The Auspicious Muhurtham Begins In"}</figcaption>
      <svg viewBox="0 0 400 478" className="hc-svg" aria-hidden="true">
        <defs>
          <linearGradient id="hc-brass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#e9cf86" />
            <stop offset="0.3" stopColor="#b88d3c" />
            <stop offset="0.65" stopColor="#7a5520" />
            <stop offset="1" stopColor="#c9a052" />
          </linearGradient>
          <linearGradient id="hc-plaque" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f0dc9a" />
            <stop offset="1" stopColor="#b8923f" />
          </linearGradient>
          <linearGradient id="hc-iron" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#6d6f74" />
            <stop offset="0.5" stopColor="#3a3b3f" />
            <stop offset="1" stopColor="#1e1f22" />
          </linearGradient>
          <linearGradient id="hc-bronze-band" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#6a4a1f" />
            <stop offset="0.5" stopColor="#3f2a10" />
            <stop offset="1" stopColor="#5d4019" />
          </linearGradient>
          <linearGradient id="hc-wood" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7a4d29" />
            <stop offset="0.45" stopColor="#53321a" />
            <stop offset="1" stopColor="#2b190c" />
          </linearGradient>
          <linearGradient id="hc-wood-top" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8f5d34" />
            <stop offset="1" stopColor="#5e3a1d" />
          </linearGradient>
          <linearGradient id="hc-panel" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#a8823c" />
            <stop offset="0.5" stopColor="#7d5e27" />
            <stop offset="1" stopColor="#5a4219" />
          </linearGradient>
          <radialGradient id="hc-face-copper" cx="0.4" cy="0.35" r="0.75">
            <stop offset="0" stopColor="#c27a52" />
            <stop offset="1" stopColor="#5e2a16" />
          </radialGradient>
          <radialGradient id="hc-face-emerald" cx="0.4" cy="0.35" r="0.75">
            <stop offset="0" stopColor="#3f8a5c" />
            <stop offset="1" stopColor="#123823" />
          </radialGradient>
          <radialGradient id="hc-face-bronze" cx="0.4" cy="0.35" r="0.75">
            <stop offset="0" stopColor="#b8814c" />
            <stop offset="1" stopColor="#56331a" />
          </radialGradient>
          <linearGradient id="hc-sand" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffe9a8" />
            <stop offset="1" stopColor="#f0a23a" />
          </linearGradient>
          <linearGradient id="hc-fire" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff4c2" />
            <stop offset="0.45" stopColor="#ffc24d" />
            <stop offset="1" stopColor="#ff6a1a" />
          </linearGradient>
          <radialGradient id="hc-glow" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#ffb347" stopOpacity="0.5" />
            <stop offset="1" stopColor="#ffb347" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="hc-glass" cx="0.4" cy="0.3" r="0.8">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.3" />
            <stop offset="1" stopColor="#c9dfe9" stopOpacity="0.06" />
          </radialGradient>
          <filter id="hc-ember" x="-20%" y="-60%" width="140%" height="220%">
            <feGaussianBlur stdDeviation="2.6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="hc-rune-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="1.4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <clipPath id="hc-glass-clip">
            <path d="M176 108 C176 140 192 162 198 182 C192 202 176 224 176 256 L224 256 C224 224 208 202 202 182 C208 162 224 140 224 108 Z" />
          </clipPath>
        </defs>

        {/* candle-light glow */}
        <circle cx={CX} cy={CY + 20} r="190" fill="url(#hc-glow)" />

        {/* angular brass side stands with hinge knobs */}
        <path d="M70 368 L52 238 C50 214 52 196 60 186 L84 186 C78 198 78 214 80 236 L104 368 Z" fill="url(#hc-brass)" stroke="#3a2a10" strokeWidth="1.2" />
        <path d="M66 300 C66 270 70 250 76 236" fill="none" stroke="#3a2a10" strokeWidth="5" strokeLinecap="round" opacity="0.55" />
        <path d="M330 368 L348 238 C350 214 348 196 340 186 L316 186 C322 198 322 214 320 236 L296 368 Z" fill="url(#hc-brass)" stroke="#3a2a10" strokeWidth="1.2" />
        <path d="M334 300 C334 270 330 250 324 236" fill="none" stroke="#3a2a10" strokeWidth="5" strokeLinecap="round" opacity="0.55" />
        <circle cx="52" cy="182" r="9" fill="url(#hc-brass)" stroke="#3a2a10" />
        <circle cx="52" cy="182" r="3.5" fill="#3a2a10" />
        <circle cx="348" cy="182" r="9" fill="url(#hc-brass)" stroke="#3a2a10" />
        <circle cx="348" cy="182" r="3.5" fill="#3a2a10" />

        {/* gears behind the hourglass */}
        <g className="hc-gear-a">
          <path d={gearA} fill="url(#hc-brass)" stroke="#4a3412" strokeWidth="1" />
          <circle cx="140" cy="190" r="32" fill="#1d1309" opacity="0.6" />
          {[0, 45, 90, 135].map((a) => (
            <rect key={a} x="138" y="150" width="4" height="80" rx="2" fill="url(#hc-brass)" transform={`rotate(${a} 140 190)`} />
          ))}
          <circle cx="140" cy="190" r="9" fill="url(#hc-brass)" stroke="#3a2a10" />
        </g>
        <g className="hc-gear-b">
          <path d={gearB} fill="url(#hc-brass)" stroke="#4a3412" strokeWidth="1" />
          <circle cx="262" cy="172" r="25" fill="#1d1309" opacity="0.6" />
          {[0, 60, 120].map((a) => (
            <rect key={a} x="260" y="141" width="4" height="62" rx="2" fill="url(#hc-brass)" transform={`rotate(${a} 262 172)`} />
          ))}
          <circle cx="262" cy="172" r="7" fill="url(#hc-brass)" stroke="#3a2a10" />
        </g>

        {/* iron rim + bronze band of glowing runes */}
        <circle cx={CX} cy={CY} r="160" fill="none" stroke="url(#hc-iron)" strokeWidth="13" />
        <circle cx={CX} cy={CY} r="166.5" fill="none" stroke="#111" strokeWidth="1" opacity="0.7" />
        {Array.from({ length: 24 }, (_, i) => (
          <circle key={i} cx={CX} cy={CY - 160} r="1.6" fill="#9a9ca2" transform={`rotate(${i * 15} ${CX} ${CY})`} />
        ))}
        <circle cx={CX} cy={CY} r="141" fill="none" stroke="url(#hc-bronze-band)" strokeWidth="24" />
        <circle cx={CX} cy={CY} r="153" fill="none" stroke="#c9a052" strokeWidth="1.4" />
        <circle cx={CX} cy={CY} r="129" fill="none" stroke="#c9a052" strokeWidth="1.4" />
        <g className="hc-runes" filter="url(#hc-rune-glow)">
          {runes.map((g, i) => (
            <path
              key={i}
              d={g.d}
              transform={`rotate(${g.a} ${CX} ${CY}) translate(${CX - 3} ${CY - g.r - 5})`}
              fill="none"
              stroke="#ffbe5c"
              strokeWidth="1.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </g>
        {/* crown hinge at the top of the ring */}
        <rect x="188" y="12" width="24" height="16" rx="3" fill="url(#hc-brass)" stroke="#3a2a10" />
        <rect x="194" y="6" width="12" height="8" rx="2" fill="url(#hc-brass)" stroke="#3a2a10" />

        {/* tilted gimbal ring */}
        <ellipse cx={CX} cy={CY} rx="118" ry="44" transform={`rotate(-24 ${CX} ${CY})`} fill="none" stroke="url(#hc-brass)" strokeWidth="6" opacity="0.9" />
        <ellipse cx={CX} cy={CY} rx="118" ry="44" transform={`rotate(-24 ${CX} ${CY})`} fill="none" stroke="#2c1d08" strokeWidth="1" opacity="0.6" />

        {/* hourglass */}
        <g>
          <ellipse cx={CX} cy="182" rx="40" ry="80" fill="url(#hc-glow)" />
          <path d="M176 108 C176 140 192 162 198 182 C192 202 176 224 176 256 L224 256 C224 224 208 202 202 182 C208 162 224 140 224 108 Z" fill="url(#hc-glass)" stroke="#e2eef5" strokeOpacity="0.55" strokeWidth="1.2" />
          <g clipPath="url(#hc-glass-clip)">
            <rect x="172" y={topLevel} width="56" height={184 - topLevel} fill="url(#hc-sand)" />
            <path d={`M172 258 L172 ${258 - pile * 0.45} Q200 ${258 - pile * 1.35} 228 ${258 - pile * 0.45} L228 258 Z`} fill="url(#hc-sand)" />
            {!arrived && <line className="hc-stream" x1="200" y1="180" x2="200" y2={258 - pile * 1.1} stroke="#ffe08a" strokeWidth="1.8" strokeDasharray="3 3" />}
          </g>
          <rect x="164" y="96" width="72" height="12" rx="3" fill="url(#hc-brass)" stroke="#3a2a10" />
          <rect x="160" y="91" width="80" height="6" rx="2" fill="url(#hc-brass)" stroke="#3a2a10" />
          <rect x="164" y="256" width="72" height="12" rx="3" fill="url(#hc-brass)" stroke="#3a2a10" />
          <rect x="160" y="267" width="80" height="6" rx="2" fill="url(#hc-brass)" stroke="#3a2a10" />
          {[168, 229].map((x) => (
            <g key={x}>
              <rect x={x} y="108" width="4" height="148" fill="url(#hc-brass)" />
              <circle cx={x + 2} cy="130" r="2.6" fill="url(#hc-brass)" />
              <circle cx={x + 2} cy="182" r="2.6" fill="url(#hc-brass)" />
              <circle cx={x + 2} cy="234" r="2.6" fill="url(#hc-brass)" />
            </g>
          ))}
        </g>

        {/* fiery digits with rising sparks */}
        <g>
          <path d="M92 300 L308 300 L298 346 L102 346 Z" fill="#160b05" opacity="0.92" />
          {Array.from({ length: 16 }, (_, i) => (
            <circle
              key={i}
              className="hc-spark"
              cx={104 + ((i * 53) % 192)}
              cy={346 - ((i * 7) % 10)}
              r={0.9 + (i % 3) * 0.5}
              fill={i % 2 ? "#ffd27a" : "#ff8a2a"}
              style={{ animationDelay: `${(i * 173) % 1600}ms` }}
            />
          ))}
          {arrived ? (
            <text x={CX} y="335" textAnchor="middle" className="hc-digits small" fill="url(#hc-fire)" filter="url(#hc-ember)">Married!</text>
          ) : (
            <text x={CX} y="337" textAnchor="middle" className="hc-digits" fill="url(#hc-fire)" filter="url(#hc-ember)">
              {`${pad(t.days)}:${pad(t.hours)}:${pad(t.minutes)}:${pad(t.seconds)}`}
            </text>
          )}
        </g>

        {/* wooden base: top face, brass front panel, medallions, knobs, plaques */}
        <path d="M44 362 L356 362 L344 352 L56 352 Z" fill="url(#hc-wood-top)" stroke="#1c1006" strokeWidth="1" />
        <rect x="40" y="361" width="320" height="110" rx="6" fill="url(#hc-wood)" stroke="#1c1006" strokeWidth="1.5" />
        <rect x="52" y="370" width="296" height="64" rx="4" fill="url(#hc-panel)" stroke="#3a2a10" strokeWidth="1" />
        {[58, 342].map((x) => [376, 428].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.8" fill="#e9cf86" />))}
        <Medallion x={112} face="hc-face-copper" rim="#3a1a0a" emblem="wave" value={t.hours} max={24} label="Hours" />
        <Medallion x={200} face="hc-face-emerald" rim="#0b2416" emblem="leaf" value={t.minutes} max={60} label="Minutes" />
        <Medallion x={288} face="hc-face-bronze" rim="#3a210c" emblem="flame" value={t.seconds} max={60} label="Seconds" />
        {[156, 244].map((x) => (
          <g key={x}>
            <rect x={x - 6} y="398" width="12" height="12" rx="2" fill="#3a2a10" />
            <circle cx={x} cy="404" r="7" fill="url(#hc-brass)" stroke="#2c1d08" />
            <circle cx={x - 2} cy="402" r="2" fill="#fff1c2" opacity="0.7" />
          </g>
        ))}
      </svg>

      {/* candles either side, as in the study */}
      <span className="hc-candle left" aria-hidden="true"><i /></span>
      <span className="hc-candle right" aria-hidden="true"><i /></span>

      {dateLine && <p className="hc-date">{dateLine}</p>}
    </figure>
  );
};

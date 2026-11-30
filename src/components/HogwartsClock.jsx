import React, { useEffect, useMemo, useState } from "react";
import { parseWeddingDate, splitRemaining } from "../utils/countdown";

const CX = 180;
const CY = 170;
const RUNE_R = 122;
const RUNE_TEXT = "✦ HARSHITH ✦ NIDHI ✦ XIII · XII · MMXXVI ✦ SHUBHA VIVAHA ✦ FROM THE COAST TO THE GHATS ";

// Builds a gear outline (alternating tooth/root radii) as an SVG path.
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

// A medallion gauge on the clock's base with a needle for one unit.
const Medallion = ({ x, face, value, max, label }) => (
  <g>
    <circle cx={x} cy="392" r="25" fill="url(#hc-brass)" stroke="#3a2a12" strokeWidth="1.2" />
    <circle cx={x} cy="392" r="20" fill={face} stroke="#1c1208" strokeWidth="1" />
    {Array.from({ length: 12 }, (_, i) => (
      <line
        key={i}
        x1={x}
        y1="374.5"
        x2={x}
        y2={i % 3 === 0 ? "378.5" : "377"}
        stroke="#f6dfa0"
        strokeWidth={i % 3 === 0 ? 1.4 : 0.8}
        transform={`rotate(${i * 30} ${x} 392)`}
      />
    ))}
    <g className="hc-needle" style={{ transform: `rotate(${(value / max) * 360}deg)`, transformOrigin: `${x}px 392px` }}>
      <path d={`M${x} 377 L${x + 2.2} 392 L${x - 2.2} 392 Z`} fill="#fbe7a6" />
    </g>
    <circle cx={x} cy="392" r="3" fill="url(#hc-brass)" stroke="#3a2a12" strokeWidth="0.8" />
    <rect x={x - 32} y="424" width="64" height="17" rx="2.5" fill="url(#hc-brass)" stroke="#5b4214" strokeWidth="0.8" />
    <text x={x} y="436.5" textAnchor="middle" className="hc-plaque">{label}</text>
  </g>
);

/**
 * Muhurtham countdown as an enchanted brass clock: rotating rune ring,
 * turning gears, an hourglass that drains every minute, glowing ember digits
 * and three medallion dials on a wooden base.
 */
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

  // Sand: the top bulb empties over each minute.
  const top = arrived ? 0 : t.seconds / 60;
  const bottom = 1 - top;
  const topLevel = 92 + (1 - top) * 66; // y of the sand surface in the top bulb
  const pile = 6 + bottom * 58; // height of the pile in the bottom bulb

  const gearA = useMemo(() => gearPath(112, 178, 46, 39, 14), []);
  const gearB = useMemo(() => gearPath(250, 162, 38, 32, 11), []);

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
      <svg viewBox="0 0 360 452" className="hc-svg" aria-hidden="true">
        <defs>
          <linearGradient id="hc-brass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f3dc96" />
            <stop offset="0.35" stopColor="#c9a24a" />
            <stop offset="0.7" stopColor="#8a6424" />
            <stop offset="1" stopColor="#d8b45c" />
          </linearGradient>
          <linearGradient id="hc-iron" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#5b5f66" />
            <stop offset="1" stopColor="#2a2c31" />
          </linearGradient>
          <linearGradient id="hc-wood" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#6b4426" />
            <stop offset="0.5" stopColor="#4a2d17" />
            <stop offset="1" stopColor="#2e1b0d" />
          </linearGradient>
          <linearGradient id="hc-sand" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffe7a3" />
            <stop offset="1" stopColor="#e7a83b" />
          </linearGradient>
          <radialGradient id="hc-glow" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#ffb347" stopOpacity="0.45" />
            <stop offset="1" stopColor="#ffb347" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="hc-glass" cx="0.4" cy="0.3" r="0.8">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
            <stop offset="1" stopColor="#b9d6e8" stopOpacity="0.06" />
          </radialGradient>
          <filter id="hc-ember" x="-20%" y="-60%" width="140%" height="220%">
            <feGaussianBlur stdDeviation="2.4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <clipPath id="hc-glass-clip">
            <path d="M154 90 C154 124 171 152 178 170 C171 188 154 216 154 250 L206 250 C206 216 189 188 182 170 C189 152 206 124 206 90 Z" />
          </clipPath>
          <path id="hc-rune-path" d={`M ${CX - RUNE_R} ${CY} a ${RUNE_R} ${RUNE_R} 0 1 1 ${RUNE_R * 2} 0 a ${RUNE_R} ${RUNE_R} 0 1 1 ${-RUNE_R * 2} 0`} />
        </defs>

        {/* candle-light glow behind the clock */}
        <circle cx={CX} cy={CY} r="170" fill="url(#hc-glow)" />

        {/* stand uprights */}
        <path d="M78 352 C60 300 40 240 44 170 L58 170 C56 236 74 296 96 352 Z" fill="url(#hc-brass)" stroke="#4a3412" strokeWidth="1" />
        <path d="M282 352 C300 300 320 240 316 170 L302 170 C304 236 286 296 264 352 Z" fill="url(#hc-brass)" stroke="#4a3412" strokeWidth="1" />
        <circle cx="40" cy="170" r="8" fill="url(#hc-brass)" stroke="#4a3412" />
        <circle cx="320" cy="170" r="8" fill="url(#hc-brass)" stroke="#4a3412" />

        {/* turning gears */}
        <g className="hc-gear-a">
          <path d={gearA} fill="url(#hc-brass)" stroke="#5b4214" strokeWidth="1" opacity="0.92" />
          <circle cx="112" cy="178" r="26" fill="#22170b" opacity="0.55" />
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <rect key={a} x="110" y="146" width="4" height="64" fill="url(#hc-brass)" transform={`rotate(${a} 112 178)`} />
          ))}
          <circle cx="112" cy="178" r="6" fill="url(#hc-brass)" stroke="#4a3412" />
        </g>
        <g className="hc-gear-b">
          <path d={gearB} fill="url(#hc-brass)" stroke="#5b4214" strokeWidth="1" opacity="0.92" />
          <circle cx="250" cy="162" r="21" fill="#22170b" opacity="0.55" />
          {[0, 72, 144, 216, 288].map((a) => (
            <rect key={a} x="248" y="137" width="4" height="50" fill="url(#hc-brass)" transform={`rotate(${a} 250 162)`} />
          ))}
          <circle cx="250" cy="162" r="5" fill="url(#hc-brass)" stroke="#4a3412" />
        </g>

        {/* rune ring */}
        <circle cx={CX} cy={CY} r="134" fill="none" stroke="url(#hc-iron)" strokeWidth="6" />
        <circle cx={CX} cy={CY} r="122" fill="none" stroke="url(#hc-brass)" strokeWidth="19" />
        <circle cx={CX} cy={CY} r="111" fill="none" stroke="#3a2a12" strokeWidth="1.2" />
        <circle cx={CX} cy={CY} r="133" fill="none" stroke="#3a2a12" strokeWidth="1" />
        <g className="hc-runes">
          <text className="hc-rune-text" dy="4">
            <textPath href="#hc-rune-path" textLength={Math.round(2 * Math.PI * RUNE_R) - 6} lengthAdjust="spacing">
              {RUNE_TEXT}
            </textPath>
          </text>
        </g>
        {/* inner gimbal */}
        <ellipse cx={CX} cy={CY} rx="64" ry="104" fill="none" stroke="url(#hc-brass)" strokeWidth="4" opacity="0.85" />

        {/* hourglass */}
        <g>
          <path d="M154 90 C154 124 171 152 178 170 C171 188 154 216 154 250 L206 250 C206 216 189 188 182 170 C189 152 206 124 206 90 Z" fill="url(#hc-glass)" stroke="#d9e8f2" strokeOpacity="0.55" strokeWidth="1.2" />
          <g clipPath="url(#hc-glass-clip)">
            <rect className="hc-sand" x="150" y={topLevel} width="60" height={170 - topLevel} fill="url(#hc-sand)" />
            <path className="hc-sand" d={`M150 252 L150 ${252 - pile * 0.45} Q180 ${252 - pile * 1.35} 210 ${252 - pile * 0.45} L210 252 Z`} fill="url(#hc-sand)" />
            {!arrived && <line className="hc-stream" x1="180" y1="168" x2="180" y2={252 - pile * 1.1} stroke="#ffe08a" strokeWidth="1.6" strokeDasharray="3 3" />}
          </g>
          <rect x="140" y="80" width="80" height="11" rx="3" fill="url(#hc-brass)" stroke="#4a3412" />
          <rect x="140" y="249" width="80" height="11" rx="3" fill="url(#hc-brass)" stroke="#4a3412" />
          <rect x="143" y="90" width="4" height="160" fill="url(#hc-brass)" />
          <rect x="213" y="90" width="4" height="160" fill="url(#hc-brass)" />
          <circle cx="145" cy="85" r="3" fill="#f3dc96" />
          <circle cx="215" cy="85" r="3" fill="#f3dc96" />
        </g>

        {/* glowing ember digits */}
        <rect x="58" y="296" width="244" height="50" rx="9" fill="#120a05" stroke="url(#hc-brass)" strokeWidth="1.5" />
        {arrived ? (
          <text x={CX} y="330" textAnchor="middle" className="hc-digits small" filter="url(#hc-ember)">Married!</text>
        ) : (
          <>
            <text x={CX} y="327" textAnchor="middle" className="hc-digits" filter="url(#hc-ember)">
              {`${pad(t.days)}:${pad(t.hours)}:${pad(t.minutes)}:${pad(t.seconds)}`}
            </text>
            {[["Days", 94], ["Hrs", 148], ["Min", 205], ["Sec", 261]].map(([l, x]) => (
              <text key={l} x={x} y="341" textAnchor="middle" className="hc-digit-label">{l}</text>
            ))}
          </>
        )}

        {/* wooden base with medallion dials */}
        <rect x="30" y="352" width="300" height="96" rx="9" fill="url(#hc-wood)" stroke="#1c1006" strokeWidth="1.5" />
        <rect x="36" y="356" width="288" height="7" rx="3" fill="url(#hc-brass)" opacity="0.9" />
        <Medallion x={100} face="#6e1c1c" value={t.hours} max={24} label="Hours" />
        <Medallion x={180} face="#174a33" value={t.minutes} max={60} label="Minutes" />
        <Medallion x={260} face="#6a4220" value={t.seconds} max={60} label="Seconds" />
        <circle cx="140" cy="392" r="6" fill="url(#hc-brass)" stroke="#3a2a12" />
        <circle cx="220" cy="392" r="6" fill="url(#hc-brass)" stroke="#3a2a12" />
      </svg>
      {dateLine && <p className="hc-date">{dateLine}</p>}
    </figure>
  );
};

import React, { useEffect, useMemo, useState } from "react";
import { parseWeddingDate, splitRemaining } from "../utils/countdown";

/*
 * The Muhurtham clock: the painted mother-of-pearl clock face
 * (public/muhurtham-clock.webp). Its blue hands tick to the current time in
 * India (IST), and the countdown to the Muhurtham runs live along both curved
 * bands of the dial.
 */

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const PIVOT = { x: 514, y: 506 }; // the brass boss at the centre of the dial (image pixels)

// Circles the two text bands follow, fitted to the painted dial (image pixels).
const UPPER = { cx: 511.75, cy: 526.15, r: 242 };
const LOWER = { cx: 515.5, cy: 481.7, r: 245 };

const arc = ({ cx, cy, r }, fromDeg, toDeg, sweep) => {
  const pt = (deg) => {
    const a = (deg * Math.PI) / 180;
    return `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
  };
  return `M${pt(fromDeg)} A${r} ${r} 0 0 ${sweep} ${pt(toDeg)}`;
};
const UPPER_PATH = arc(UPPER, -172, -8, 1); // left to right over the top
const LOWER_PATH = arc(LOWER, 152, 28, 0); // left to right along the bottom

const pad = (n) => String(n).padStart(2, "0");

// Breguet-style blued-steel hands, drawn pointing to 12 around (0, 0).
// Each part is drawn three times: a dark outline, the blue steel, then a
// bright edge highlight, so the hands stand out on the pearl and the blue.
const HOUR_PARTS = {
  fill: ["M-10 34 L-7 -88 L-3.5 -104 L3.5 -104 L7 -88 L10 34 Z", "M-8 -140 L0 -196 L8 -140 L0 -132 Z"],
  line: [
    "M0 -100 C-30 -98 -38 -130 -18 -136 C-4 -140 2 -124 -10 -120",
    "M0 -100 C30 -98 38 -130 18 -136 C4 -140 -2 -124 10 -120",
    "M0 -104 L0 -140"
  ],
  rings: [{ cy: -60, r: 9 }]
};
const MINUTE_PARTS = {
  fill: ["M-8 44 L-6 -60 L6 -60 L8 44 Z", "M-5 -88 L-3.5 -205 L3.5 -205 L5 -88 Z", "M-6 -238 L0 -300 L6 -238 L0 -233 Z"],
  line: [],
  rings: [
    { cy: -74, r: 13 },
    { cy: -220, r: 15 }
  ]
};

const HandShape = ({ parts }) => (
  <>
    {[
      { stroke: "#04122e", width: 4.5, fill: "#04122e" },
      { stroke: "url(#mclock-blue)", width: 0, fill: "url(#mclock-blue)" },
      { stroke: "#a9cdff", width: 1.2, fill: "none", opacity: 0.85 }
    ].map((pass, i) => (
      <g key={i} opacity={pass.opacity}>
        {parts.fill.map((d) => (
          <path key={d} d={d} fill={pass.fill} stroke={pass.width ? pass.stroke : "none"} strokeWidth={pass.width} strokeLinejoin="round" />
        ))}
        {parts.line.map((d) => (
          <path
            key={d}
            d={d}
            fill="none"
            stroke={i === 0 ? "#04122e" : i === 1 ? "url(#mclock-blue)" : "#a9cdff"}
            strokeWidth={i === 0 ? 11 : i === 1 ? 6.5 : 1.2}
            strokeLinecap="round"
          />
        ))}
        {parts.rings.map((r) => (
          <circle
            key={r.cy}
            cx="0"
            cy={r.cy}
            r={r.r}
            fill="none"
            stroke={i === 0 ? "#04122e" : i === 1 ? "url(#mclock-blue)" : "#a9cdff"}
            strokeWidth={i === 0 ? 11 : i === 1 ? 6.5 : 1.2}
          />
        ))}
      </g>
    ))}
  </>
);

const Hand = ({ className, angle, children }) => (
  <g className={className} style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${PIVOT.x}px ${PIVOT.y}px` }}>
    <g transform={`translate(${PIVOT.x} ${PIVOT.y})`}>{children}</g>
  </g>
);

export const MuhurthamClock = ({ target: rawTarget }) => {
  const target = useMemo(() => parseWeddingDate(rawTarget), [rawTarget]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    // Tick on the second boundary so the hand and the digits move together.
    let timer = 0;
    const tick = () => {
      setNow(Date.now());
      timer = window.setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    };
    timer = window.setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    return () => clearTimeout(timer);
  }, []);

  const valid = Number.isFinite(target);
  const remaining = valid ? target - now : 0;
  const arrived = valid && remaining <= 0;
  const t = splitRemaining(remaining);

  // IST clock hands. Angles keep growing (never wrap) so the hands never spin backwards.
  // Measured from the 12-hour cycle the page opened in, so the numbers stay small.
  const istSeconds = Math.floor((now + IST_OFFSET_MS) / 1000);
  const [cycleStart] = useState(() => Math.floor(istSeconds / 43200) * 43200);
  const elapsed = istSeconds - cycleStart;
  const secAngle = elapsed * 6;
  const minAngle = elapsed * 0.1; // 360° per 3600 s
  const hourAngle = elapsed * (360 / 43200);
  const ist = new Date(istSeconds * 1000);
  const istLabel = `${pad(ist.getUTCHours() % 12 || 12)}:${pad(ist.getUTCMinutes())} ${ist.getUTCHours() < 12 ? "AM" : "PM"} IST`;

  const band = arrived ? "Shubha Vivaha · The Muhurtham is here" : `${t.days} Days | ${t.hours} Hrs | ${t.minutes} Mins | ${t.seconds} Secs`;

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

  return (
    <figure className="mclock">
      <figcaption className="mclock-title">{arrived ? "Shubha Vivaha" : "The Auspicious Muhurtham Begins In"}</figcaption>

      <div
        className="mclock-face"
        role="timer"
        aria-label={
          arrived
            ? "The Muhurtham has begun."
            : `${t.days} days, ${t.hours} hours and ${t.minutes} minutes until the Muhurtham. The clock shows the time in India, ${istLabel}.`
        }
      >
        <img src="/muhurtham-clock.webp" alt="" width="1024" height="1024" decoding="async" draggable="false" />
        <svg viewBox="0 0 1024 1024" aria-hidden="true">
          <defs>
            <path id="mclock-upper" d={UPPER_PATH} />
            <path id="mclock-lower" d={LOWER_PATH} />
            <linearGradient id="mclock-blue" gradientUnits="userSpaceOnUse" x1="-12" y1="0" x2="12" y2="0">
              <stop offset="0" stopColor="#1546a8" />
              <stop offset="0.45" stopColor="#4f9bff" />
              <stop offset="0.55" stopColor="#2f78e8" />
              <stop offset="1" stopColor="#123b8f" />
            </linearGradient>
            <radialGradient id="mclock-dome" cx="0.35" cy="0.3" r="0.8">
              <stop offset="0" stopColor="#8cc0ff" />
              <stop offset="0.5" stopColor="#2a6be0" />
              <stop offset="1" stopColor="#0b2a6b" />
            </radialGradient>
            <filter id="mclock-shadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="3" dy="5" stdDeviation="4" floodColor="#000" floodOpacity="0.45" />
            </filter>
          </defs>

          {/* live countdown along both bands of the dial */}
          <text className="mclock-band upper">
            <textPath href="#mclock-upper" startOffset="50%" textAnchor="middle">
              {band}
            </textPath>
          </text>
          <text className="mclock-band lower">
            <textPath href="#mclock-lower" startOffset="50%" textAnchor="middle">
              {band}
            </textPath>
          </text>

          {/* blued-steel hands showing the time in India */}
          <g filter="url(#mclock-shadow)">
            <Hand className="mclock-hand hour" angle={hourAngle}>
              <HandShape parts={HOUR_PARTS} />
            </Hand>
            <Hand className="mclock-hand minute" angle={minAngle}>
              <HandShape parts={MINUTE_PARTS} />
            </Hand>
            <Hand className="mclock-hand second" angle={secAngle}>
              <path d="M0 78 L0 -335" stroke="#04122e" strokeWidth="7" strokeLinecap="round" />
              <path d="M0 78 L0 -335" stroke="#3f8cff" strokeWidth="3.5" strokeLinecap="round" />
              <circle cx="0" cy="58" r="11" fill="none" stroke="#04122e" strokeWidth="8" />
              <circle cx="0" cy="58" r="11" fill="none" stroke="#3f8cff" strokeWidth="4" />
            </Hand>
          </g>
          <circle cx={PIVOT.x} cy={PIVOT.y} r="19" fill="#04122e" />
          <circle cx={PIVOT.x} cy={PIVOT.y} r="16" fill="url(#mclock-dome)" />
          <circle cx={PIVOT.x - 5} cy={PIVOT.y - 5} r="4" fill="#d6e8ff" opacity="0.8" />
        </svg>
      </div>

      {dateLine && <p className="mclock-date">{dateLine}</p>}
    </figure>
  );
};

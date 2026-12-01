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
const UPPER_PATH = arc(UPPER, -165, -15, 1); // left to right over the top
const LOWER_PATH = arc(LOWER, 152, 28, 0); // left to right along the bottom

const pad = (n) => String(n).padStart(2, "0");

const Hand = ({ className, angle, children }) => (
  <g className={className} style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${PIVOT.x}px ${PIVOT.y}px` }}>
    {children}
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
            <linearGradient id="mclock-blue" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#123d8a" />
              <stop offset="0.5" stopColor="#3d8bff" />
              <stop offset="1" stopColor="#123d8a" />
            </linearGradient>
            <radialGradient id="mclock-cap" cx="0.35" cy="0.3" r="0.8">
              <stop offset="0" stopColor="#fff1c1" />
              <stop offset="0.5" stopColor="#c99b45" />
              <stop offset="1" stopColor="#5a3d12" />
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
              <path
                d={`M${PIVOT.x} ${PIVOT.y + 34} L${PIVOT.x - 11} ${PIVOT.y - 40} L${PIVOT.x} ${PIVOT.y - 175} L${PIVOT.x + 11} ${PIVOT.y - 40} Z`}
                fill="url(#mclock-blue)"
                stroke="#0b2456"
                strokeWidth="2.5"
              />
            </Hand>
            <Hand className="mclock-hand minute" angle={minAngle}>
              <path
                d={`M${PIVOT.x} ${PIVOT.y + 44} L${PIVOT.x - 8} ${PIVOT.y - 50} L${PIVOT.x} ${PIVOT.y - 285} L${PIVOT.x + 8} ${PIVOT.y - 50} Z`}
                fill="url(#mclock-blue)"
                stroke="#0b2456"
                strokeWidth="2.5"
              />
            </Hand>
            <Hand className="mclock-hand second" angle={secAngle}>
              <path d={`M${PIVOT.x} ${PIVOT.y + 70} L${PIVOT.x} ${PIVOT.y - 330}`} stroke="#3d8bff" strokeWidth="4" strokeLinecap="round" />
              <circle cx={PIVOT.x} cy={PIVOT.y + 62} r="9" fill="#3d8bff" stroke="#0b2456" strokeWidth="2" />
            </Hand>
          </g>
          <circle cx={PIVOT.x} cy={PIVOT.y} r="17" fill="url(#mclock-cap)" stroke="#3d2a0b" strokeWidth="2" />
          <circle cx={PIVOT.x} cy={PIVOT.y} r="7" fill="#3d8bff" stroke="#0b2456" strokeWidth="1.5" />
        </svg>
      </div>

      {dateLine && <p className="mclock-date">{dateLine}</p>}
    </figure>
  );
};

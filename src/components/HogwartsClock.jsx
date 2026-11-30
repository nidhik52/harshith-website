import React, { useEffect, useMemo, useState } from "react";
import { parseWeddingDate, splitRemaining } from "../utils/countdown";

/*
 * Live magical Muhurtham clock.
 * The painted clock (public/hogwarts-clock.jpg, 1024×572) is the stage; every
 * moving part is drawn on top in the photo's own pixel coordinates, so the
 * motion lines up exactly with the painting:
 *   – the two painted gears are cut out and really turn
 *   – a band of light sweeps round the rune ring and runes glint
 *   – sand streams through the hourglass, which breathes with light
 *   – the painted "25:00" becomes a live, flickering ember countdown with sparks
 *   – the medallions catch a moving glint; the seconds medallion pulses each tick
 *   – candle and fireplace glows flicker
 */

const PHOTO = "/hogwarts-clock.jpg";
const VIEW = { x: 320, y: 0, w: 520, h: 572 }; // the clock itself, cropped from the scene

const RING = { cx: 573, cy: 166, r: 117 };
const GEARS = [
  { cx: 507, cy: 195, r: 41, speed: "hc-turn-slow", reverse: false },
  { cx: 638, cy: 195, r: 43, speed: "hc-turn", reverse: true }
];
const MEDALLIONS = [
  { cx: 410, cy: 418, r: 37, cls: "lc-glint-a" },
  { cx: 528, cy: 420, r: 37, cls: "lc-glint-b" },
  { cx: 660, cy: 420, r: 37, cls: "lc-glint-c" }
];
const GLOWS = [
  { cx: 355, cy: 48, r: 26, cls: "lc-flicker-a" }, // candle behind the clock
  { cx: 790, cy: 300, r: 70, cls: "lc-flicker-b" }, // fireplace
  { cx: 571, cy: 262, r: 34, cls: "lc-breathe" } // sand pile glow
];

const pad = (n) => String(n).padStart(2, "0");

const SPARKS = Array.from({ length: 18 }, (_, i) => ({
  x: 458 + ((i * 47) % 160),
  y: 352 - ((i * 13) % 14),
  r: 0.9 + (i % 3) * 0.55,
  delay: `${(i * 211) % 1800}ms`,
  dur: `${1400 + ((i * 97) % 900)}ms`,
  hot: i % 2 === 0
}));

const MOTES = Array.from({ length: 8 }, (_, i) => ({
  x: 552 + ((i * 11) % 38),
  y: 120 + ((i * 17) % 60),
  delay: `${(i * 330) % 2600}ms`
}));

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
    <figure className="hogwarts-clock live-clock stay-dark" role="timer" aria-label={label}>
      <figcaption className="hc-title">{arrived ? "Shubha Vivaha" : "The Auspicious Muhurtham Begins In"}</figcaption>
      <svg
        className="hc-svg"
        viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          {GEARS.map((g, i) => (
            <clipPath key={i} id={`lc-gear-clip-${i}`}>
              <circle cx={g.cx} cy={g.cy} r={g.r} />
            </clipPath>
          ))}
          <radialGradient id="lc-gear-fade">
            <stop offset="0.82" stopColor="#fff" stopOpacity="1" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          {GEARS.map((g, i) => (
            <mask key={i} id={`lc-gear-mask-${i}`} maskUnits="userSpaceOnUse" x={g.cx - g.r} y={g.cy - g.r} width={g.r * 2} height={g.r * 2}>
              <circle cx={g.cx} cy={g.cy} r={g.r} fill="url(#lc-gear-fade)" />
            </mask>
          ))}
          <radialGradient id="lc-warm">
            <stop offset="0" stopColor="#ffd27a" stopOpacity="0.85" />
            <stop offset="0.5" stopColor="#ff9a3c" stopOpacity="0.35" />
            <stop offset="1" stopColor="#ff7a1a" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="lc-plate" cx="0.5" cy="0.55" r="0.65">
            <stop offset="0" stopColor="#3a1606" />
            <stop offset="0.6" stopColor="#1c0b04" />
            <stop offset="1" stopColor="#120804" stopOpacity="0.85" />
          </radialGradient>
          <linearGradient id="lc-fire" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff6cf" />
            <stop offset="0.45" stopColor="#ffc95a" />
            <stop offset="1" stopColor="#ff6a1a" />
          </linearGradient>
          <linearGradient id="lc-sheen" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#fff3cf" stopOpacity="0.3" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <filter id="lc-ember" x="-30%" y="-80%" width="160%" height="260%">
            <feGaussianBlur stdDeviation="2.4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="lc-soft" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3.5" />
          </filter>
          <filter id="lc-glow" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="2" />
          </filter>
          {MEDALLIONS.map((m, i) => (
            <clipPath key={i} id={`lc-med-clip-${i}`}>
              <circle cx={m.cx} cy={m.cy} r={m.r} />
            </clipPath>
          ))}
        </defs>

        {/* the painted clock */}
        <image href={PHOTO} x="0" y="0" width="1024" height="572" preserveAspectRatio="none" />

        {/* flickering candle / fireplace light */}
        {GLOWS.map((g, i) => (
          <circle key={i} className={g.cls} cx={g.cx} cy={g.cy} r={g.r} fill="url(#lc-warm)" style={{ mixBlendMode: "screen" }} />
        ))}

        {/* the painted gears, cut out and turning */}
        {GEARS.map((g, i) => (
          <g key={i} mask={`url(#lc-gear-mask-${i})`}>
            <g className={`lc-gear ${g.speed} ${g.reverse ? "reverse" : ""}`} style={{ transformOrigin: `${g.cx}px ${g.cy}px` }}>
              <g clipPath={`url(#lc-gear-clip-${i})`}>
                <image href={PHOTO} x="0" y="0" width="1024" height="572" preserveAspectRatio="none" />
              </g>
            </g>
          </g>
        ))}

        {/* light sweeping round the rune ring, plus glinting runes */}
        <g style={{ mixBlendMode: "screen" }}>
          <circle
            className="lc-rune-sweep"
            cx={RING.cx}
            cy={RING.cy}
            r={RING.r}
            fill="none"
            stroke="#ffb54d"
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray={`${Math.round(2 * Math.PI * RING.r * 0.16)} ${Math.round(2 * Math.PI * RING.r)}`}
            filter="url(#lc-soft)"
            opacity="0.55"
            style={{ transformOrigin: `${RING.cx}px ${RING.cy}px` }}
          />
          {Array.from({ length: 10 }, (_, i) => {
            const a = (i / 10) * Math.PI * 2 + 0.3;
            return (
              <circle
                key={i}
                className="lc-rune-glint"
                cx={RING.cx + Math.cos(a) * RING.r}
                cy={RING.cy + Math.sin(a) * RING.r}
                r="3.2"
                fill="#ffd58a"
                filter="url(#lc-glow)"
                style={{ animationDelay: `${(i * 470) % 4000}ms` }}
              />
            );
          })}
        </g>

        {/* hourglass: streaming sand, drifting glints, breathing glow */}
        <g style={{ mixBlendMode: "screen" }}>
          <ellipse className="lc-breathe" cx="571" cy="168" rx="34" ry="78" fill="url(#lc-warm)" opacity="0.35" />
          <line className="lc-sand" x1="571" y1="197" x2="571" y2="262" stroke="#ffe6a0" strokeWidth="2" strokeDasharray="2.5 3.5" strokeLinecap="round" />
          <line className="lc-sand slow" x1="572.2" y1="200" x2="572.2" y2="262" stroke="#ffcf73" strokeWidth="1" strokeDasharray="1.5 5" opacity="0.8" />
          {MOTES.map((m, i) => (
            <circle key={i} className="lc-mote" cx={m.x} cy={m.y} r="1.3" fill="#fff1c4" style={{ animationDelay: m.delay }} />
          ))}
        </g>

        {/* medallions catching the light; seconds medallion pulses each tick */}
        {MEDALLIONS.map((m, i) => (
          <g key={i} clipPath={`url(#lc-med-clip-${i})`} style={{ mixBlendMode: "screen" }}>
            <rect className={`lc-glint ${m.cls}`} x={m.cx - 70} y={m.cy - m.r} width="40" height={m.r * 2} fill="url(#lc-sheen)" transform={`rotate(20 ${m.cx} ${m.cy})`} />
          </g>
        ))}
        <circle key={`tick-${t.seconds}`} className="lc-tick" cx={MEDALLIONS[2].cx} cy={MEDALLIONS[2].cy} r={MEDALLIONS[2].r} fill="url(#lc-warm)" style={{ mixBlendMode: "screen" }} />

        {/* live ember countdown over the painted digits */}
        <g>
          <rect x="452" y="292" width="172" height="70" rx="10" fill="url(#lc-plate)" filter="url(#lc-soft)" />
          <rect x="458" y="297" width="160" height="60" rx="7" fill="#170904" opacity="0.92" />
          {SPARKS.map((s, i) => (
            <circle
              key={i}
              className="lc-spark"
              cx={s.x}
              cy={s.y}
              r={s.r}
              fill={s.hot ? "#ffd27a" : "#ff8a2a"}
              style={{ animationDelay: s.delay, animationDuration: s.dur }}
            />
          ))}
          {arrived ? (
            <text x="538" y="338" textAnchor="middle" className="lc-digits small" fill="url(#lc-fire)" filter="url(#lc-ember)">Married!</text>
          ) : (
            <>
              <text x="538" y="313" textAnchor="middle" className="lc-days">{t.days} {t.days === 1 ? "DAY" : "DAYS"}</text>
              <text x="538" y="346" textAnchor="middle" className="lc-digits" fill="url(#lc-fire)" filter="url(#lc-ember)">
                {`${pad(t.hours)}:${pad(t.minutes)}:${pad(t.seconds)}`}
              </text>
            </>
          )}
        </g>
      </svg>
      {dateLine && <p className="hc-date">{dateLine}</p>}
    </figure>
  );
};

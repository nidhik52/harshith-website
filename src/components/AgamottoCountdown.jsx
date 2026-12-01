import React, { useEffect, useMemo, useState } from "react";
import { parseWeddingDate, splitRemaining } from "../utils/countdown";

/*
 * Muhurtham countdown: a golden eye amulet holding a green time stone, with
 * the countdown beneath it.
 * Tap the amulet: the claw tendrils swing aside, the brass orb's lids part and
 * the stone blazes green. Tap again: it closes and the glow fades.
 */

const C = { x: 200, y: 170 };
const RING_R = 104; // the open window inside the big ring
const ORB_R = 42;

const p = (deg, r) => {
  const a = (deg * Math.PI) / 180;
  return { x: C.x + Math.cos(a) * r, y: C.y + Math.sin(a) * r };
};
const f = (pt) => `${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;

// Cubic bezier helpers for the almond casing (upper half; the lower half mirrors it).
const bez = (P, t) => {
  const u = 1 - t;
  const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return { x: k.reduce((s, c, i) => s + c * P[i][0], 0), y: k.reduce((s, c, i) => s + c * P[i][1], 0) };
};
const lens = (x0, top) => [
  [x0, C.y],
  [x0 + 58, top],
  [400 - x0 - 58, top],
  [400 - x0, C.y]
];
const lensPath = (x0, top) => {
  const bottom = 2 * C.y - top;
  return `M${x0} ${C.y} C${x0 + 58} ${top} ${342 - x0} ${top} ${400 - x0} ${C.y} C${342 - x0} ${bottom} ${x0 + 58} ${bottom} ${x0} ${C.y} Z`;
};
const OUTER = lens(6, 4);
const MID = lens(26, 30);
const INNER = lens(46, 56);
const mirror = (pt) => ({ x: pt.x, y: 2 * C.y - pt.y });

// Engraved cells on the sculpted lids: ribs between the outer and middle
// bands, with a small scroll in each cell (only the parts beside the ring show).
const SIDE_T = [0.02, 0.07, 0.12, 0.17, 0.22, 0.27, 0.32];
const RIB_T = [...SIDE_T, ...SIDE_T.map((t) => 1 - t)];
const RIBS = RIB_T.flatMap((t) => {
  const a = bez(OUTER, t);
  const b = bez(MID, t);
  const c = bez(INNER, t);
  return [
    `M${f(a)} L${f(b)}`,
    `M${f(mirror(a))} L${f(mirror(b))}`,
    `M${f(b)} L${f(c)}`,
    `M${f(mirror(b))} L${f(mirror(c))}`
  ];
});
const SCROLLS = RIB_T.slice(0, -1)
  .filter((t, i) => i !== SIDE_T.length - 1)
  .flatMap((t) => {
    const m = bez(OUTER, t + 0.025);
    const n = bez(MID, t + 0.025);
    const q = { x: (m.x + n.x) / 2, y: (m.y + n.y) / 2 };
    const d = (pt) => `M${(pt.x - 4).toFixed(1)} ${pt.y.toFixed(1)} c2 -5 7 -4 6 0 c-1 3 -4 3 -4 1`;
    return [d(q), d(mirror(q))];
  });

// Claw tendrils: sinuous, knuckled arms that reach from the ring over the orb.
const TENDRILS = [
  { from: -62, via: [-10, 60], to: 118, open: -58 },
  { from: 18, via: [70, 64], to: 196, open: -52 },
  { from: 96, via: [150, 58], to: 262, open: -60 },
  { from: 168, via: [222, 66], to: 20, open: -54 },
  { from: 236, via: [290, 60], to: 74, open: -56 }
].map((t) => {
  const s = p(t.from, RING_R + 2);
  const c1 = p(t.from + 24, RING_R - 22);
  const c2 = p(t.via[0], t.via[1]);
  const mid = p(t.via[0] + 40, ORB_R + 8);
  const c3 = p(t.via[0] + 80, ORB_R - 6);
  const e = p(t.to, ORB_R - 10);
  return {
    d: `M${f(s)} C${f(c1)} ${f(c2)} ${f(mid)} S${f(c3)} ${f(e)}`,
    knuckles: [0.3, 0.68].map((u) => bez([s, c1, c2, mid].map((q) => [q.x, q.y]), u)).concat(mid),
    pivot: s,
    open: t.open
  };
});

const RAYS = Array.from({ length: 12 }, (_, i) => i * 30);
const MOTES = Array.from({ length: 10 }, (_, i) => ({ a: i * 36, r: 50 + (i % 3) * 14, d: `${(i * 0.37) % 3}s` }));
const RING_STUDS = Array.from({ length: 24 }, (_, i) => p(i * 15 + 7.5, RING_R + 13));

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
    ["Minutes", t.minutes],
    ["Seconds", t.seconds]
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
        <svg viewBox="0 0 400 340" aria-hidden="true">
          <defs>
            <linearGradient id="agm-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#f6e2a0" />
              <stop offset="0.3" stopColor="#c99b45" />
              <stop offset="0.65" stopColor="#7a5520" />
              <stop offset="1" stopColor="#d6ad60" />
            </linearGradient>
            <linearGradient id="agm-brass" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#c9a052" />
              <stop offset="0.45" stopColor="#8a6428" />
              <stop offset="1" stopColor="#3d2a0e" />
            </linearGradient>
            <radialGradient id="agm-lid" cx="0.5" cy="0.35" r="0.75">
              <stop offset="0" stopColor="#e6c57a" />
              <stop offset="0.55" stopColor="#9c7431" />
              <stop offset="1" stopColor="#3f2b0d" />
            </radialGradient>
            <linearGradient id="agm-claw" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#efe3bf" />
              <stop offset="0.5" stopColor="#a8935c" />
              <stop offset="1" stopColor="#5c4a24" />
            </linearGradient>
            <radialGradient id="agm-sphere" cx="0.38" cy="0.3" r="0.8">
              <stop offset="0" stopColor="#fff0b8" />
              <stop offset="0.35" stopColor="#d2a54c" />
              <stop offset="0.75" stopColor="#7a5418" />
              <stop offset="1" stopColor="#36230a" />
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
            <radialGradient id="agm-well" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0.5" stopColor="#0d0f0a" />
              <stop offset="1" stopColor="#2b2210" />
            </radialGradient>
            <filter id="agm-blur" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="6" />
            </filter>
            <filter id="agm-soft" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="1.2" />
            </filter>
            <clipPath id="agm-window">
              <circle cx={C.x} cy={C.y} r={RING_R} />
            </clipPath>
          </defs>

          {/* green light that floods out when the stone wakes */}
          <circle className="agm-aura" cx={C.x} cy={C.y} r="165" fill="url(#agm-aura)" />
          <g className="agm-rays" style={{ transformOrigin: `${C.x}px ${C.y}px` }}>
            {RAYS.map((a) => (
              <path
                key={a}
                d={`M${C.x} ${C.y} L${C.x + 190} ${C.y - 7} L${C.x + 190} ${C.y + 7} Z`}
                fill="#8dffb0"
                opacity="0.18"
                transform={`rotate(${a} ${C.x} ${C.y})`}
                filter="url(#agm-blur)"
              />
            ))}
          </g>

          {/* cord and the two tubular bails */}
          <path d="M140 0 C150 18 156 28 164 40" stroke="#1f160b" strokeWidth="7" fill="none" strokeLinecap="round" />
          <path d="M260 0 C250 18 244 28 236 40" stroke="#1f160b" strokeWidth="7" fill="none" strokeLinecap="round" />
          {[
            [166, -24],
            [234, 24]
          ].map(([x, r]) => (
            <g key={x} transform={`rotate(${r} ${x} 52)`}>
              <rect x={x - 8} y="30" width="16" height="36" rx="5" fill="url(#agm-gold)" stroke="#2e1f08" strokeWidth="1.2" />
              <path d={`M${x - 8} 40 h16 M${x - 8} 46 h16 M${x - 8} 56 h16`} stroke="#5a3d12" strokeWidth="1" />
            </g>
          ))}

          {/* sculpted almond casing: thick engraved lids either side of the ring */}
          <path d={lensPath(6, 4)} fill="url(#agm-brass)" stroke="#24180a" strokeWidth="2.5" />
          <path d={lensPath(26, 30)} fill="url(#agm-lid)" stroke="#3a280c" strokeWidth="1.6" />
          <path d={lensPath(46, 56)} fill="url(#agm-brass)" stroke="#2e1f08" strokeWidth="1.4" />
          <g fill="none" stroke="#3a270b" strokeWidth="1.3" strokeLinecap="round">
            {RIBS.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
          <g fill="none" stroke="#4d3510" strokeWidth="1.1" strokeLinecap="round" opacity="0.9">
            {SCROLLS.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
          <path d={lensPath(26, 30)} fill="none" stroke="#f3d690" strokeOpacity="0.35" strokeWidth="1" transform="translate(0 -1.5)" />
          {/* pointed tips */}
          {[-1, 1].map((s) => (
            <g key={s}>
              <path d={`M${C.x + s * 194} ${C.y} l${-s * 16} -9 l${-s * 4} 9 l${s * 4} 9 Z`} fill="url(#agm-gold)" stroke="#2e1f08" strokeWidth="1" />
              <circle cx={C.x + s * 168} cy={C.y} r="5" fill="url(#agm-sphere)" stroke="#2e1f08" strokeWidth="1" />
            </g>
          ))}

          {/* the window: a dark well behind the orb */}
          <circle cx={C.x} cy={C.y} r={RING_R} fill="url(#agm-well)" />

          <g clipPath="url(#agm-window)">
            {/* inner gimbal ring, slightly tilted */}
            <ellipse cx={C.x} cy={C.y} rx={RING_R - 14} ry={RING_R - 6} fill="none" stroke="#6e5021" strokeWidth="4" transform={`rotate(-24 ${C.x} ${C.y})`} />
            <ellipse cx={C.x} cy={C.y} rx={RING_R - 14} ry={RING_R - 6} fill="none" stroke="#d7b46a" strokeOpacity="0.5" strokeWidth="1" transform={`rotate(-24 ${C.x} ${C.y})`} />

            {/* the time stone, hidden inside the orb */}
            <circle className="agm-stone-glow" cx={C.x} cy={C.y} r="58" fill="url(#agm-aura)" />
            <circle className="agm-stone" cx={C.x} cy={C.y} r="30" fill="url(#agm-stone)" />
            <g className="agm-facets" fill="none" stroke="#d8ffe6" strokeOpacity="0.45" strokeWidth="0.8">
              <path d={`M${C.x} ${C.y - 26} L${C.x + 23} ${C.y - 13} L${C.x + 23} ${C.y + 13} L${C.x} ${C.y + 26} L${C.x - 23} ${C.y + 13} L${C.x - 23} ${C.y - 13} Z`} />
              <path d={`M${C.x - 23} ${C.y - 13} L${C.x} ${C.y} L${C.x + 23} ${C.y - 13} M${C.x} ${C.y} L${C.x} ${C.y + 26}`} />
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

            {/* brass orb: upper and lower lids that part like an eye opening */}
            <g className="agm-half top" style={{ transformOrigin: `${C.x}px ${C.y - ORB_R}px` }}>
              <path d={`M${C.x - ORB_R} ${C.y} A${ORB_R} ${ORB_R} 0 0 1 ${C.x + ORB_R} ${C.y} Q${C.x} ${C.y + 7} ${C.x - ORB_R} ${C.y} Z`} fill="url(#agm-sphere)" stroke="#2e1f08" strokeWidth="1.2" />
              <path d={`M${C.x - ORB_R + 6} ${C.y - 16} Q${C.x} ${C.y - 26} ${C.x + ORB_R - 6} ${C.y - 16}`} fill="none" stroke="#5a3d12" strokeWidth="1.2" />
              <path d={`M${C.x - ORB_R + 12} ${C.y - 8} Q${C.x} ${C.y - 15} ${C.x + ORB_R - 12} ${C.y - 8}`} fill="none" stroke="#5a3d12" strokeWidth="0.9" strokeDasharray="1.5 3" />
            </g>
            <g className="agm-half bottom" style={{ transformOrigin: `${C.x}px ${C.y + ORB_R}px` }}>
              <path d={`M${C.x - ORB_R} ${C.y} Q${C.x} ${C.y + 7} ${C.x + ORB_R} ${C.y} A${ORB_R} ${ORB_R} 0 0 1 ${C.x - ORB_R} ${C.y} Z`} fill="url(#agm-sphere)" stroke="#2e1f08" strokeWidth="1.2" />
              <path d={`M${C.x - ORB_R + 7} ${C.y + 18} Q${C.x} ${C.y + 27} ${C.x + ORB_R - 7} ${C.y + 18}`} fill="none" stroke="#5a3d12" strokeWidth="1.2" />
              <path d={`M${C.x - ORB_R} ${C.y} Q${C.x} ${C.y + 7} ${C.x + ORB_R} ${C.y}`} fill="none" stroke="#1d1305" strokeWidth="2" />
            </g>

            {/* claw tendrils that swing aside */}
            <g className="agm-cage" style={{ transformOrigin: `${C.x}px ${C.y}px` }}>
              {TENDRILS.map((s, i) => (
                <g
                  key={i}
                  className="agm-strand"
                  style={{ transformOrigin: `${s.pivot.x}px ${s.pivot.y}px`, "--agm-open": `${s.open}deg`, transitionDelay: `${i * 50}ms` }}
                >
                  <path d={s.d} fill="none" stroke="#1d1305" strokeWidth="6" strokeLinecap="round" />
                  <path d={s.d} fill="none" stroke="url(#agm-claw)" strokeWidth="4" strokeLinecap="round" />
                  <path d={s.d} fill="none" stroke="#fffbe8" strokeWidth="1.1" strokeOpacity="0.55" strokeLinecap="round" filter="url(#agm-soft)" />
                  {s.knuckles.map((k, j) => (
                    <circle key={j} cx={k.x} cy={k.y} r="2.8" fill="url(#agm-claw)" stroke="#1d1305" strokeWidth="1" />
                  ))}
                </g>
              ))}
            </g>
          </g>

          {/* the big front ring, studded and bevelled */}
          <circle cx={C.x} cy={C.y} r={RING_R + 12} fill="none" stroke="#1d1305" strokeWidth="22" />
          <circle cx={C.x} cy={C.y} r={RING_R + 12} fill="none" stroke="url(#agm-gold)" strokeWidth="18" />
          <circle cx={C.x} cy={C.y} r={RING_R + 5} fill="none" stroke="#4d3510" strokeWidth="1" />
          <circle cx={C.x} cy={C.y} r={RING_R + 19} fill="none" stroke="#4d3510" strokeWidth="1" />
          {RING_STUDS.map((pt, i) => (
            <circle key={i} cx={pt.x} cy={pt.y} r="1.8" fill="#f6e2a0" stroke="#4d3510" strokeWidth="0.6" />
          ))}
          <circle cx={C.x} cy={C.y} r={RING_R + 1} fill="none" stroke="#1d1305" strokeWidth="2" />
          <path d={`M${f(p(200, RING_R + 17))} A${RING_R + 17} ${RING_R + 17} 0 0 1 ${f(p(290, RING_R + 17))}`} fill="none" stroke="#fff3c4" strokeOpacity="0.5" strokeWidth="2" filter="url(#agm-soft)" />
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

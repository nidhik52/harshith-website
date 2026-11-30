import React, { useEffect, useMemo, useState } from "react";
import { parseWeddingDate, splitRemaining } from "../utils/countdown";

const RADIUS = 30;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const TICKS = Array.from({ length: 12 }, (_, i) => i * 30);

// One celestial dial: a faint track, twelve hour-ticks, and a gilded arc
// that drains as the unit counts down.
const Dial = ({ value, max, label, hue, id, wraps = true }) => {
  const fraction = Math.min(1, Math.max(0, value / max));
  // When a unit wraps (0 -> 59) jump to full instead of sweeping backwards.
  const wrapped = wraps && value === max - 1;

  return (
    <div className="dial" style={{ "--dial-hue": hue }}>
      <div className="dial-face">
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <defs>
            <linearGradient id={`dial-grad-${id}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff3c4" />
              <stop offset="0.55" stopColor="#D4AF37" />
              <stop offset="1" stopColor={hue} />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="37" className="dial-rim" />
          {TICKS.map((deg) => (
            <line
              key={deg}
              x1="40"
              y1="5.5"
              x2="40"
              y2={deg % 90 === 0 ? 9.5 : 8}
              className={deg % 90 === 0 ? "dial-tick major" : "dial-tick"}
              transform={`rotate(${deg} 40 40)`}
            />
          ))}
          <circle cx="40" cy="40" r={RADIUS} className="dial-track" />
          <circle
            cx="40"
            cy="40"
            r={RADIUS}
            className={`dial-arc ${wrapped ? "no-sweep" : ""}`}
            stroke={`url(#dial-grad-${id})`}
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
            transform="rotate(-90 40 40)"
          />
          {/* the spark that rides the tip of the arc */}
          <circle
            cx="40"
            cy={40 - RADIUS}
            r="2.2"
            className="dial-spark"
            transform={`rotate(${fraction * 360} 40 40)`}
          />
        </svg>
        <span key={value} className="dial-value">
          {String(value).padStart(2, "0")}
        </span>
      </div>
      <span className="dial-label">{label}</span>
    </div>
  );
};

export const CountdownDials = ({ weddingDate, title = "The Auspicious Muhurtham Begins In" }) => {
  const target = useMemo(() => parseWeddingDate(weddingDate), [weddingDate]);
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

  // Announce at most once a minute for screen readers.
  const spoken = arrived
    ? "The Muhurtham has begun."
    : `${t.days} days, ${t.hours} hours and ${t.minutes} minutes to go.`;

  return (
    <div className="countdown-card" role="timer" aria-label={`${title}: ${spoken}`}>
      <span className="countdown-corner tl" aria-hidden="true">✦</span>
      <span className="countdown-corner tr" aria-hidden="true">✦</span>
      <span className="countdown-corner bl" aria-hidden="true">✦</span>
      <span className="countdown-corner br" aria-hidden="true">✦</span>

      <p className="countdown-title">{arrived ? "Shubha Vivaha" : title}</p>

      {arrived ? (
        <p className="countdown-arrived">The Muhurtham has begun. Harshith &amp; Nidhi are married!</p>
      ) : (
        <div className="countdown-dials" aria-hidden="true">
          <Dial id="d" value={t.days} max={Math.max(100, t.days)} label="Days" hue="#E8B04B" wraps={false} />
          <Dial id="h" value={t.hours} max={24} label="Hours" hue="#5B9BD5" />
          <Dial id="m" value={t.minutes} max={60} label="Minutes" hue="#5FAF7A" />
          <Dial id="s" value={t.seconds} max={60} label="Seconds" hue="#F3E9D2" />
        </div>
      )}

      {dateLine && <p className="countdown-date">{dateLine}</p>}
    </div>
  );
};

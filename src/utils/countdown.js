// Countdown helpers shared by the hero dials and tests.

// Dates saved without a zone (e.g. "2026-12-13T12:30:00") are the Muhurtham
// time in India, so every guest counts down to the same instant.
export const parseWeddingDate = (value) => {
  const text = String(value || "").trim();
  if (!text) return NaN;
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(text);
  return Date.parse(hasZone ? text : `${text}+05:30`);
};

export const splitRemaining = (ms) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60
  };
};

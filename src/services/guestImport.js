// Bulk guest import and login generation helpers (Admin Suite).
import { USERNAME_PATTERN } from "./accounts";

const YES = /^(y|yes|true|1|invited|ticked)$/i;

/**
 * Makes names unique: a repeated name gets " 2", " 3", … (also against names
 * already on the guest list), e.g. a second "Ditvi" becomes "Ditvi 2".
 */
export const uniqueNames = (names, existing = []) => {
  const taken = new Set(existing.map((n) => String(n).trim().toLowerCase()));
  return names.map((raw) => {
    const name = String(raw).trim().replace(/\s+/g, " ");
    let candidate = name;
    for (let k = 2; taken.has(candidate.toLowerCase()); k += 1) candidate = `${name} ${k}`;
    taken.add(candidate.toLowerCase());
    return candidate;
  });
};

/**
 * Parses pasted lines: Name, Phone, Side, GuestsCount, City, Category, Invited
 * (only Name is required). Blank lines are ignored; names are made unique.
 */
export const parseBulkGuests = (text, existingNames = []) => {
  const rows = String(text || "")
    .split(/\r?\n/)
    .map((line) => line.split(",").map((p) => p.trim()))
    .filter((parts) => parts[0]);
  const names = uniqueNames(rows.map((p) => p[0]), existingNames);
  return rows.map((p, i) => ({
    name: names[i],
    phone: p[1] || "",
    side: p[2] || "Both Sides",
    guestsCount: Number(p[3]) || 1,
    city: p[4] || "Karnataka",
    category: p[5] || "Guest",
    isInvited: YES.test(p[6] || "")
  }));
};

/** A readable username from a name: "Nitin P" → "nitin_p", "Ditvi 2" → "ditvi_2". */
export const usernameFromName = (name) => {
  let u = String(name || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 34);
  if (!/^[a-z0-9]/.test(u)) u = `guest${u ? `_${u}` : ""}`;
  if (u.length < 3) u = `${u}_guest`;
  return u;
};

/** The first of base, base_2, base_3, … that is not taken (and is a valid username). */
export const uniqueUsername = (base, taken) => {
  const has = (u) => taken.has(u);
  let candidate = base;
  for (let k = 2; has(candidate) || !USERNAME_PATTERN.test(candidate); k += 1) {
    candidate = `${base.slice(0, 34)}_${k}`;
    if (k > 999) throw new Error(`No free username for ${base}`);
  }
  return candidate;
};

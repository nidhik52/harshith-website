// Seeding of default content and safe migration of legacy browser data
// (localStorage, used by the previous version of the portal) into Firestore.
//
// Safety guarantees:
//  * Existing Firestore documents are never overwritten unless `overwrite` is set.
//  * Local data is never deleted automatically; it can be cleared only after
//    the migrated documents have been verified to exist in Firestore.
//  * Each collection is migrated independently, so a failure in one does not
//    stop the others, and re-running is idempotent (already-present docs are skipped).
import { doc, getDoc, setDoc, serverTimestamp, collection, getDocs } from "firebase/firestore";
import {
  WEDDING_DETAILS,
  INITIAL_EVENTS,
  INITIAL_GAME_ROUNDS,
  INITIAL_PLAYERS,
  INITIAL_INVITEES,
  INITIAL_FINANCES,
  INITIAL_PHOTOS
} from "../data/mockData";
import { COL, SITE_DOCS, sanitize, writeInChunks } from "./weddingData";
import { parseDriveLink } from "./photoService";

export const LEGACY_KEYS = {
  details: "wedding_details_v3",
  events: "wedding_events",
  photos: "wedding_photos",
  players: "wedding_players",
  gameRounds: "wedding_game_rounds",
  teamBonuses: "wedding_team_bonuses",
  invitees: "wedding_invitees",
  finances: "wedding_finances",
  users: "wedding_users",
  rsvps: "wedding_rsvps"
};

export const MIGRATION_MARKER_KEY = "wedding_firebase_migration_v1";

const safeParse = (raw) => {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};

const storageOrNull = () => {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
};

/** Reads every legacy key. Returns null when nothing usable was found. */
export const readLegacyData = (storage = storageOrNull()) => {
  if (!storage) return null;
  const out = {};
  let found = false;
  Object.entries(LEGACY_KEYS).forEach(([name, key]) => {
    let raw = null;
    try {
      raw = storage.getItem(key);
    } catch {
      raw = null;
    }
    if (raw === null) return;
    const value = safeParse(raw);
    const isObject = value && typeof value === "object" && !Array.isArray(value);
    if (["details", "teamBonuses"].includes(name) ? isObject : Array.isArray(value)) {
      out[name] = value;
      found = true;
    }
  });
  return found ? out : null;
};

export const summarizeLegacyData = (legacy) =>
  legacy
    ? Object.fromEntries(
        Object.entries(legacy).map(([name, value]) => [name, Array.isArray(value) ? value.length : 1])
      )
    : {};

export const readMigrationMarker = (storage = storageOrNull()) => {
  try {
    return safeParse(storage?.getItem(MIGRATION_MARKER_KEY)) || null;
  } catch {
    return null;
  }
};

export const writeMigrationMarker = (marker, storage = storageOrNull()) => {
  try {
    storage?.setItem(MIGRATION_MARKER_KEY, JSON.stringify(marker));
  } catch {
    /* storage unavailable – marker is a convenience only */
  }
};

/** Deletes legacy keys (only call after verification). The marker is kept. */
export const clearLegacyData = (storage = storageOrNull()) => {
  Object.values(LEGACY_KEYS).forEach((key) => {
    try {
      storage?.removeItem(key);
    } catch {
      /* ignore */
    }
  });
  ["wedding_current_user", "wedding_registered_user"].forEach((key) => {
    try {
      storage?.removeItem(key);
    } catch {
      /* ignore */
    }
  });
};

// ---------- Normalisers ----------
const validId = (id) => typeof id === "string" && /^[A-Za-z0-9_.-]{1,120}$/.test(id) && id !== "." && id !== "..";

const normalizePhoto = (photo, index) => {
  const drive = parseDriveLink(photo.url);
  const base = {
    title: String(photo.title || "Untitled memory").slice(0, 140),
    category: photo.category || "Lovely Memories",
    caption: String(photo.caption || "").slice(0, 500),
    url: String(photo.url || ""),
    order: index
  };
  if (photo.mapUrl) base.mapUrl = photo.mapUrl;
  if (drive?.kind === "file") return { ...base, source: "drive", driveId: drive.id, originalUrl: photo.url };
  if (drive?.kind === "folder") return { ...base, source: "drive-folder", driveId: drive.id };
  return { ...base, source: "url" };
};

const normalizePlayer = (player) => ({
  name: String(player.name || "Guest"),
  side: player.side === "bride" ? "bride" : "groom",
  team: player.team || (player.side === "bride" ? "Team Forest (Bride)" : "Team Coastal (Groom)"),
  city: player.city || "",
  score: Math.round(Number(player.score) || 0),
  completedRounds: Array.isArray(player.completedRounds) ? player.completedRounds : [],
  registeredAt: player.registeredAt || null
});

// Default events/photos were previously merged with saved overrides at load time.
const mergeWithDefaults = (defaults, saved = []) => {
  const merged = defaults.map((d) => ({ ...d, ...(saved.find((s) => s.id === d.id) || {}) }));
  const custom = saved.filter((s) => !defaults.some((d) => d.id === s.id));
  return [...merged, ...custom];
};

/** Turns legacy (or default) data into a list of planned document writes. */
export const planDocuments = (source) => {
  const plan = [];
  const add = (collectionName, id, data) => {
    if (!validId(String(id))) return;
    plan.push({ name: collectionName, id: String(id), data });
  };

  if (source.details) add(COL.site, SITE_DOCS.details, { ...WEDDING_DETAILS, ...source.details });
  if (source.teamBonuses) {
    add(COL.site, SITE_DOCS.teamBonuses, {
      groom: Number(source.teamBonuses.groom) || 0,
      bride: Number(source.teamBonuses.bride) || 0
    });
  }
  (source.events || []).forEach((evt, index) => {
    const { id, ...rest } = evt;
    add(COL.events, id, { ...rest, order: index });
  });
  (source.photos || []).forEach((photo, index) => add(COL.photos, photo.id, normalizePhoto(photo, index)));
  (source.gameRounds || []).forEach((round, index) => {
    const { id, ...rest } = round;
    add(COL.gameRounds, id, { ...rest, order: index });
  });
  (source.players || []).forEach((player) => add(COL.players, player.id, normalizePlayer(player)));
  (source.invitees || []).forEach(({ id, ...rest }) => add(COL.invitees, id, rest));
  (source.finances || []).forEach(({ id, ...rest }) => add(COL.finances, id, rest));
  (source.rsvps || []).forEach(({ id, ...rest }) => add(COL.rsvps, id, rest));
  return plan;
};

export const defaultContent = () => ({
  details: WEDDING_DETAILS,
  teamBonuses: { groom: 50, bride: 40 },
  events: INITIAL_EVENTS,
  photos: INITIAL_PHOTOS,
  gameRounds: INITIAL_GAME_ROUNDS,
  players: INITIAL_PLAYERS,
  invitees: INITIAL_INVITEES,
  finances: INITIAL_FINANCES
});

const markSeeded = (db, uid, source) =>
  setDoc(
    doc(db, COL.site, SITE_DOCS.meta),
    { seededAt: serverTimestamp(), seededBy: uid || null, seedSource: source, schemaVersion: 1 },
    { merge: true }
  );

/** First-run: writes the bundled default content (only into missing documents). */
export const seedDefaults = async (db, uid) => {
  const plan = planDocuments(defaultContent());
  const result = await applyPlan(db, plan, { overwrite: false });
  await markSeeded(db, uid, "defaults");
  return result;
};

/**
 * Applies planned writes. Existing documents are skipped unless `overwrite`.
 * Returns per-collection counts: { written, skipped, failed, errors[] }.
 */
export const applyPlan = async (db, plan, { overwrite = false, onProgress } = {}) => {
  const stats = {};
  const bump = (name, key) => {
    stats[name] = stats[name] || { written: 0, skipped: 0, failed: 0, errors: [] };
    stats[name][key] += 1;
  };

  // Look up which documents already exist (one listing per collection).
  const existing = new Map();
  const names = [...new Set(plan.map((p) => p.name))];
  for (const name of names) {
    try {
      const snap = await getDocs(collection(db, name));
      existing.set(name, new Set(snap.docs.map((d) => d.id)));
    } catch (error) {
      existing.set(name, error);
    }
  }

  const writes = [];
  plan.forEach((item) => {
    const known = existing.get(item.name);
    if (known instanceof Error) {
      bump(item.name, "failed");
      stats[item.name].errors.push(known.message);
      return;
    }
    if (known.has(item.id) && !overwrite) {
      bump(item.name, "skipped");
      return;
    }
    writes.push(item);
  });

  // Write collection by collection so one failure doesn't block the rest.
  let done = 0;
  for (const name of names) {
    const group = writes.filter((w) => w.name === name);
    if (!group.length) continue;
    try {
      await writeInChunks(
        db,
        group.map((w) => ({
          name: w.name,
          id: w.id,
          data: { ...sanitize(w.data), createdAt: serverTimestamp(), updatedAt: serverTimestamp() }
        }))
      );
      group.forEach(() => bump(name, "written"));
    } catch (error) {
      group.forEach(() => bump(name, "failed"));
      stats[name].errors.push(error?.message || String(error));
    }
    done += group.length;
    onProgress?.(done / Math.max(1, writes.length));
  }
  return stats;
};

/** Confirms every planned document now exists in Firestore. */
export const verifyPlan = async (db, plan) => {
  const missing = [];
  const names = [...new Set(plan.map((p) => p.name))];
  for (const name of names) {
    const snap = await getDocs(collection(db, name));
    const ids = new Set(snap.docs.map((d) => d.id));
    plan.filter((p) => p.name === name && !ids.has(p.id)).forEach((p) => missing.push(`${p.name}/${p.id}`));
  }
  return { ok: missing.length === 0, missing, checked: plan.length };
};

/**
 * Full migration of this browser's legacy data.
 * Legacy events/photos are merged with the defaults exactly like the old app did.
 */
export const migrateLegacyData = async ({ db, uid, legacy, overwrite = false, createAccount, onProgress }) => {
  const source = {
    ...legacy,
    events: legacy.events ? mergeWithDefaults(INITIAL_EVENTS, legacy.events) : undefined,
    photos: legacy.photos ? mergeWithDefaults(INITIAL_PHOTOS, legacy.photos) : undefined
  };
  const plan = planDocuments(source);
  const stats = await applyPlan(db, plan, { overwrite, onProgress });

  // Optional: create Firebase Auth accounts for legacy guest logins.
  const accounts = { created: 0, skipped: 0, failed: 0, errors: [] };
  if (createAccount && Array.isArray(legacy.users)) {
    for (const user of legacy.users) {
      if (user.role === "admin") {
        accounts.skipped += 1;
        continue;
      }
      try {
        await createAccount({
          username: user.username,
          password: user.password,
          name: user.name,
          role: "guest",
          side: user.side,
          phone: user.phone,
          assignedRoom: user.assignedRoom
        });
        accounts.created += 1;
      } catch (error) {
        if (/already taken/i.test(error.message)) accounts.skipped += 1;
        else {
          accounts.failed += 1;
          accounts.errors.push(`${user.username}: ${error.message}`);
        }
      }
    }
  }

  const verification = await verifyPlan(db, plan);
  const meta = await getDoc(doc(db, COL.site, SITE_DOCS.meta));
  if (!meta.exists() || !meta.data().seededAt) await markSeeded(db, uid, "migration");

  const record = {
    ranAt: new Date().toISOString(),
    ranBy: uid || null,
    overwrite,
    stats: Object.fromEntries(
      Object.entries(stats).map(([k, v]) => [k, { written: v.written, skipped: v.skipped, failed: v.failed }])
    ),
    accounts: { created: accounts.created, skipped: accounts.skipped, failed: accounts.failed },
    verified: verification.ok,
    missingCount: verification.missing.length
  };
  const migrationId = `local-${Date.now()}`;
  await setDoc(doc(db, COL.migrations, migrationId), { ...record, createdAt: serverTimestamp() }).catch(() => {});
  writeMigrationMarker({ ...record, migrationId });
  return { ...record, migrationId, details: stats, accountErrors: accounts.errors, missing: verification.missing };
};

export const exportLegacyJson = (legacy) =>
  JSON.stringify({ exportedAt: new Date().toISOString(), format: "wedding-portal-legacy-v1", data: legacy }, null, 2);

/** Parses an exported file (or a raw object of legacy keys). */
export const parseLegacyJson = (text) => {
  const parsed = JSON.parse(text);
  const data = parsed?.format === "wedding-portal-legacy-v1" ? parsed.data : parsed;
  if (!data || typeof data !== "object") throw new Error("This file does not contain portal data.");
  const out = {};
  Object.keys(LEGACY_KEYS).forEach((name) => {
    if (data[name] !== undefined) out[name] = data[name];
  });
  if (!Object.keys(out).length) throw new Error("No recognised portal data found in this file.");
  return out;
};

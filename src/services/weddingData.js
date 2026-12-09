// Firestore data access for the wedding portal.
// Every function takes the Firestore instance as its first argument so the
// same code runs against production, the emulator and the test-suite.
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  serverTimestamp,
  increment,
  arrayUnion,
  query,
  where,
  limit
} from "firebase/firestore";

// ---- Collection names (single source of truth) ----
export const COL = {
  site: "site",               // details, teamBonuses, meta
  events: "events",
  photos: "photos",
  gameRounds: "gameRounds",
  players: "players",
  members: "members",         // uid -> profile + role (admin | guest)
  memberSecrets: "memberSecrets", // uid -> initial password (admin-only, for sharing credentials)
  invitees: "invitees",
  finances: "finances",
  rsvps: "rsvps",             // historical RSVP data, preserved but no longer used in the UI
  migrations: "migrations"
};

export const SITE_DOCS = { details: "details", teamBonuses: "teamBonuses", meta: "meta", games: "games" };

// Firestore rejects `undefined` and functions; strip them and Date -> ISO.
export const sanitize = (value) => {
  if (value === undefined || typeof value === "function") return undefined;
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(sanitize).filter((v) => v !== undefined);
  // Keep Firestore sentinels / special objects untouched.
  if (Object.getPrototypeOf(value) !== Object.prototype) return value;
  const out = {};
  Object.entries(value).forEach(([k, v]) => {
    const clean = sanitize(v);
    if (clean !== undefined) out[k] = clean;
  });
  return out;
};

const byOrder = (a, b) => {
  const ao = Number.isFinite(a.order) ? a.order : Number.MAX_SAFE_INTEGER;
  const bo = Number.isFinite(b.order) ? b.order : Number.MAX_SAFE_INTEGER;
  if (ao !== bo) return ao - bo;
  return String(a.id).localeCompare(String(b.id));
};

const newestFirst = (a, b) => {
  const at = a.createdAtMs || 0;
  const bt = b.createdAtMs || 0;
  if (at !== bt) return bt - at;
  return byOrder(a, b);
};

const snapshotToList = (snap) =>
  snap.docs.map((d) => {
    const data = d.data();
    const createdAtMs = data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.parse(data.createdAt || "") || 0;
    const { createdAt: _c, updatedAt: _u, ...rest } = data;
    return { ...rest, id: d.id, createdAtMs };
  });

// ---------- Subscriptions ----------
export const subscribeCollection = (db, name, onData, onError, sort = byOrder) =>
  onSnapshot(
    collection(db, name),
    (snap) => onData(snapshotToList(snap).sort(sort), snap),
    onError
  );

export const subscribePhotos = (db, onData, onError) =>
  subscribeCollection(db, COL.photos, onData, onError, newestFirst);

export const subscribeSite = (db, onData, onError) =>
  onSnapshot(
    collection(db, COL.site),
    (snap) => {
      const out = {};
      snap.docs.forEach((d) => {
        out[d.id] = d.data();
      });
      onData(out, snap);
    },
    onError
  );

export const subscribeDoc = (db, path, onData, onError) =>
  onSnapshot(doc(db, ...path), (snap) => onData(snap.exists() ? { id: snap.id, ...snap.data() } : null), onError);

// ---------- Generic CRUD ----------
export const upsertDoc = (db, name, id, data) =>
  setDoc(doc(db, name, id), sanitize({ ...data, updatedAt: serverTimestamp() }), { merge: true });

export const createDoc = (db, name, id, data) =>
  setDoc(doc(db, name, id), sanitize({ ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));

export const patchDoc = (db, name, id, data) =>
  updateDoc(doc(db, name, id), sanitize({ ...data, updatedAt: serverTimestamp() }));

export const removeDoc = (db, name, id) => deleteDoc(doc(db, name, id));

// Writes an ordered array as a collection (used by events editors).
// Documents missing from the new array are deleted.
export const saveOrderedCollection = async (db, name, items, previous = []) => {
  const batch = writeBatch(db);
  const keep = new Set();
  items.forEach((item, index) => {
    const { id, createdAtMs: _ignored, ...data } = item;
    keep.add(id);
    batch.set(doc(db, name, id), sanitize({ ...data, order: index, updatedAt: serverTimestamp() }), { merge: true });
  });
  previous.forEach((item) => {
    if (!keep.has(item.id)) batch.delete(doc(db, name, item.id));
  });
  await batch.commit();
};

// ---------- Site documents ----------
export const saveWeddingDetails = (db, details) =>
  setDoc(doc(db, COL.site, SITE_DOCS.details), sanitize({ ...details, updatedAt: serverTimestamp() }));

export const addTeamBonus = (db, side, points) =>
  setDoc(
    doc(db, COL.site, SITE_DOCS.teamBonuses),
    { [side]: increment(Number(points) || 0), updatedAt: serverTimestamp() },
    { merge: true }
  );

// ---------- Players / games ----------
export const ensureGuestPlayer = async (db, member) => {
  const ref = doc(db, COL.players, member.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return { id: snap.id, ...snap.data() };
  const side = member.side === "bride" ? "bride" : "groom";
  const player = {
    ownerUid: member.uid,
    name: member.name || member.username || "Guest",
    side,
    team: side === "bride" ? "Team Forest (Bride)" : "Team Coastal (Groom)",
    city: member.city || (side === "bride" ? "Dandeli" : "Kundapura"),
    score: 0,
    completedRounds: [],
    registeredAt: new Date().toISOString()
  };
  await setDoc(ref, player);
  return { id: member.uid, ...player };
};

// Points for an on-site game, given by a game master or admin. Each player can
// be scored once per game (enforced by rules for game masters).
export const awardPlayerPoints = (db, playerId, points, roundId) =>
  updateDoc(doc(db, COL.players, playerId), {
    score: increment(Math.max(1, Math.round(Number(points) || 0))),
    ...(roundId ? { awardedRounds: arrayUnion(roundId), lastAward: roundId } : {}),
    updatedAt: serverTimestamp()
  });

// Guests record one quiz result per round for themselves (enforced by rules:
// at most the round's questions × its points per correct answer).
export const submitQuizResult = (db, uid, roundId, points) =>
  updateDoc(doc(db, COL.players, uid), {
    score: increment(Math.max(0, Math.round(Number(points) || 0))),
    completedRounds: arrayUnion(roundId),
    lastRound: roundId,
    updatedAt: serverTimestamp()
  });

/** Game settings shared by everyone (admins edit): points per new person met. */
export const saveGameSettings = (db, settings) =>
  setDoc(doc(db, COL.site, SITE_DOCS.games), { ...sanitize(settings), updatedAt: serverTimestamp() }, { merge: true });

// ---------- Members ----------
export const getMember = async (db, uid) => {
  const snap = await getDoc(doc(db, COL.members, uid));
  return snap.exists() ? { id: snap.id, uid: snap.id, ...snap.data() } : null;
};

export const findMemberByUsername = async (db, username) => {
  const snap = await getDocs(
    query(collection(db, COL.members), where("username", "==", String(username).toLowerCase()), limit(1))
  );
  return snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() };
};

export const isSiteSeeded = async (db) => {
  const snap = await getDoc(doc(db, COL.site, SITE_DOCS.meta));
  return snap.exists() && Boolean(snap.data().seededAt);
};

// Writes many documents in chunks (Firestore batches max out at 500 ops).
export const writeInChunks = async (db, operations, chunkSize = 400) => {
  for (let i = 0; i < operations.length; i += chunkSize) {
    const batch = writeBatch(db);
    operations.slice(i, i + chunkSize).forEach(({ name, id, data, merge }) => {
      batch.set(doc(db, name, id), sanitize(data), merge ? { merge: true } : undefined);
    });
    await batch.commit();
  }
};

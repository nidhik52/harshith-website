// Guest / admin account management.
// Firebase Auth users can only be created for *other* people from the client by
// using a secondary app instance, so the admin's own session is untouched.
// Authorisation is NOT granted by having an Auth account: a user can only read
// the portal once an admin has written their `members/{uid}` document, and
// Security Rules enforce this server-side.
import { initializeApp, deleteApp } from "firebase/app";
import {
  getAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  signOut
} from "firebase/auth";
import { doc, setDoc, deleteDoc, serverTimestamp, writeBatch } from "firebase/firestore";
import { FIREBASE_CONFIG, USE_EMULATORS, toAuthEmail } from "./firebase";
import { COL, sanitize } from "./weddingData";

export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,39}$/;

export const normalizeUsername = (value) => String(value || "").trim().toLowerCase();

export const validateNewAccount = ({ username, password, name }) => {
  const clean = normalizeUsername(username);
  if (!name || !String(name).trim()) return "Please enter the guest's name.";
  if (!USERNAME_PATTERN.test(clean)) {
    return "Usernames need 3–40 characters: lowercase letters, numbers, dots, dashes or underscores.";
  }
  if (String(password || "").trim().length < 6) return "Passwords need at least 6 characters.";
  return null;
};

export const generatePassword = () => {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return `vivah${100000 + (bytes[0] % 900000)}`;
};

export const avatarFor = (role, side) => (role === "admin" ? "👑" : role === "gamemaster" ? "🏆" : side === "bride" ? "🌿" : "🌊");

const friendlyAuthError = (error) => {
  switch (error?.code) {
    case "auth/email-already-in-use":
      return "That username is already taken.";
    case "auth/weak-password":
      return "That password is too weak (minimum 6 characters).";
    case "auth/operation-not-allowed":
      return "Email/password sign-in is disabled in the Firebase console.";
    case "auth/too-many-requests":
      return "Firebase's limit on creating new accounts was reached – wait about an hour, then run it again.";
    case "auth/network-request-failed":
      return "Network error – please check your connection and try again.";
    default:
      return error?.message || "Could not create the account.";
  }
};

/** Creates the Firebase Auth user (secondary app) and its member records. */
export const createMemberAccount = async (db, input, createdBy) => {
  const problem = validateNewAccount(input);
  if (problem) throw new Error(problem);

  const username = normalizeUsername(input.username);
  const password = String(input.password).trim();
  const role = ["admin", "gamemaster"].includes(input.role) ? input.role : "guest";
  const side = ["bride", "groom", "both"].includes(input.side) ? input.side : "both";

  const secondary = initializeApp(FIREBASE_CONFIG, `account-creator-${Date.now()}-${Math.random()}`);
  let uid;
  try {
    const secondaryAuth = getAuth(secondary);
    if (USE_EMULATORS) {
      const host = import.meta.env.VITE_FIREBASE_EMULATOR_HOST || "127.0.0.1";
      connectAuthEmulator(secondaryAuth, `http://${host}:9099`, { disableWarnings: true });
    }
    const credential = await createUserWithEmailAndPassword(secondaryAuth, toAuthEmail(username), password);
    uid = credential.user.uid;
    await signOut(secondaryAuth);
  } catch (error) {
    throw new Error(friendlyAuthError(error));
  } finally {
    deleteApp(secondary).catch(() => {});
  }

  const member = sanitize({
    username,
    email: toAuthEmail(username),
    name: String(input.name).trim().slice(0, 120),
    role,
    side,
    phone: String(input.phone || "").replace(/[^0-9+]/g, "").slice(0, 20),
    avatar: avatarFor(role, side),
    assignedRoom: String(input.assignedRoom || "Standard").slice(0, 120),
    inviteeId: input.inviteeId || null,
    createdBy: createdBy || null
  });

  const batch = writeBatch(db);
  batch.set(doc(db, COL.members, uid), { ...member, createdAt: serverTimestamp() });
  batch.set(doc(db, COL.memberSecrets, uid), { username, password, createdAt: serverTimestamp() });
  await batch.commit();
  return { id: uid, uid, ...member, password };
};

// Records the signed-in bootstrap administrator's own member profile.
export const ensureBootstrapAdminProfile = (db, user) =>
  setDoc(
    doc(db, COL.members, user.uid),
    {
      username: String(user.email || "").toLowerCase(),
      email: String(user.email || "").toLowerCase(),
      name: user.displayName || "Wedding Administrator",
      role: "admin",
      side: "both",
      avatar: "👑",
      assignedRoom: "Host",
      createdAt: serverTimestamp()
    },
    { merge: true }
  );

export const updateMemberProfile = (db, uid, fields) => {
  const allowed = ["name", "side", "phone", "assignedRoom", "role"];
  const update = {};
  allowed.forEach((key) => {
    if (fields[key] !== undefined) update[key] = fields[key];
  });
  if (update.role || update.side) update.avatar = avatarFor(update.role, update.side);
  return setDoc(doc(db, COL.members, uid), sanitize({ ...update, updatedAt: serverTimestamp() }), { merge: true });
};

/**
 * Revokes portal access. The Auth user itself can only be deleted from the
 * Firebase console (or with the Admin SDK), but without a member document the
 * Security Rules deny every read and write.
 */
export const revokeMember = async (db, uid) => {
  await deleteDoc(doc(db, COL.memberSecrets, uid)).catch(() => {});
  await deleteDoc(doc(db, COL.members, uid));
};

// ---------- Guest self-registration ----------
export const INVITE_DOC = ["config", "invite"];

export const generateInviteCode = () => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I confusion
  const bytes = new Uint32Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
};

export const normalizeInviteCode = (value) => String(value || "").trim().toUpperCase().replace(/\s+/g, "");

export const saveInviteSettings = (db, { enabled, code }) =>
  setDoc(doc(db, ...INVITE_DOC), {
    enabled: Boolean(enabled),
    code: normalizeInviteCode(code),
    updatedAt: serverTimestamp()
  });

/**
 * Writes the signed-in user's own guest profile. Security Rules only allow it
 * while self-registration is enabled and the invitation code matches.
 */
export const writeSelfRegisteredMember = (db, user, input) => {
  const side = ["bride", "groom", "both"].includes(input.side) ? input.side : "both";
  return setDoc(doc(db, COL.members, user.uid), {
    username: normalizeUsername(input.username),
    email: String(user.email || "").toLowerCase(),
    name: String(input.name || "").trim().slice(0, 120),
    role: "guest",
    side,
    phone: String(input.phone || "").replace(/[^0-9+]/g, "").slice(0, 20),
    avatar: avatarFor("guest", side),
    assignedRoom: "To be allocated",
    selfRegistered: true,
    inviteCode: normalizeInviteCode(input.inviteCode),
    createdAt: serverTimestamp()
  });
};

// Integration tests: real service modules against the Firebase emulators.
// Run with `npm run test:rules` (shares the emulator session).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteApp } from "firebase/app";
import { signInWithEmailAndPassword, signOut, createUserWithEmailAndPassword } from "firebase/auth";
import { collection, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { ref, getBytes, getMetadata } from "firebase/storage";
import { getFirebase, toAuthEmail } from "../../src/services/firebase";
import {
  uploadPhoto,
  addLinkPhoto,
  deletePhotoRecord,
  DuplicatePhotoError
} from "../../src/services/photoService";
import { createMemberAccount, ensureBootstrapAdminProfile, revokeMember } from "../../src/services/accounts";
import { ensureMemberClaims, syncMemberClaimsFor } from "../../src/services/claims";
import { ensureGuestPlayer, submitQuizResult, saveWeddingDetails, getMember } from "../../src/services/weddingData";
import { migrateLegacyData, seedDefaults, planDocuments, defaultContent } from "../../src/services/migration";

const PROJECT = "demo-wedding-rules";
const AUTH = "http://127.0.0.1:9099";
const ADMIN_EMAIL = "bootstrap-admin@example.com";
const ADMIN_PASSWORD = "admin-pass-123";

let fb;

const resetEmulators = async () => {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });
  await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" });
};

const verifyEmail = async (localId) => {
  const res = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer owner" },
    body: JSON.stringify({ localId, emailVerified: true })
  });
  if (!res.ok) throw new Error(`verify failed ${res.status}`);
};

const pngFile = (seed, name = "photo.png") => {
  const bytes = new Uint8Array(64).map((_, i) => (i * 31 + seed) % 256);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  return new File([bytes], name, { type: "image/png", lastModified: 1 });
};

const signInAdmin = async () => {
  await signInWithEmailAndPassword(fb.auth, ADMIN_EMAIL, ADMIN_PASSWORD);
  await fb.auth.currentUser.getIdToken(true);
  await ensureBootstrapAdminProfile(fb.db, fb.auth.currentUser);
};

beforeAll(async () => {
  await resetEmulators();
  fb = getFirebase();
  const cred = await createUserWithEmailAndPassword(fb.auth, ADMIN_EMAIL, ADMIN_PASSWORD);
  await verifyEmail(cred.user.uid);
  await signOut(fb.auth);
  await signInAdmin();
});

afterAll(async () => {
  await signOut(fb.auth).catch(() => {});
  await deleteApp(fb.app).catch(() => {});
});

describe("admin bootstrap", () => {
  it("creates the administrator member profile", async () => {
    const member = await getMember(fb.db, fb.auth.currentUser.uid);
    expect(member.role).toBe("admin");
  });
});

describe("photo storage", () => {
  let uploaded;

  it("uploads to Storage with progress and stores metadata in Firestore", async () => {
    const progress = [];
    uploaded = await uploadPhoto(fb, { file: pngFile(1, "Haldi Moment.png"), title: "Haldi moment", category: "Haldi", caption: "Turmeric!" }, { onProgress: (p) => progress.push(p) });
    expect(uploaded.storagePath).toMatch(/^gallery\/[A-Za-z0-9]+\/Haldi-Moment\.png$/);
    expect(progress.at(-1)).toBe(1);
    const snap = await getDoc(doc(fb.db, "photos", uploaded.id));
    expect(snap.data()).toMatchObject({ title: "Haldi moment", category: "Haldi", source: "storage", contentType: "image/png" });
    const meta = await getMetadata(ref(fb.storage, uploaded.storagePath));
    expect(meta.contentDisposition).toContain("attachment");
  });

  it("serves the stored bytes back (download)", async () => {
    const bytes = new Uint8Array(await getBytes(ref(fb.storage, uploaded.storagePath)));
    expect(bytes.length).toBe(64);
    expect(Array.from(bytes.slice(0, 4))).toEqual([137, 80, 78, 71]);
    const res = await fetch(uploaded.url);
    expect(res.status).toBe(200);
  });

  it("rejects duplicate uploads of the same file", async () => {
    await expect(uploadPhoto(fb, { file: pngFile(1, "again.png"), title: "dup" })).rejects.toBeInstanceOf(DuplicatePhotoError);
  });

  it("rejects invalid files before uploading", async () => {
    const txt = new File(["hello"], "notes.txt", { type: "text/plain" });
    await expect(uploadPhoto(fb, { file: txt })).rejects.toThrow(/not a supported image/);
  });

  it("stores Google Drive links as Drive photos", async () => {
    const photo = await addLinkPhoto(fb.db, { url: "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing", title: "Drive pic" });
    expect(photo).toMatchObject({ source: "drive", driveId: "1AbCdEfGhIjKlMnOp" });
  });

  it("deletes the Storage object and the metadata together", async () => {
    await deletePhotoRecord(fb, uploaded);
    expect((await getDoc(doc(fb.db, "photos", uploaded.id))).exists()).toBe(false);
    await expect(getBytes(ref(fb.storage, uploaded.storagePath))).rejects.toMatchObject({ code: "storage/object-not-found" });
    // Deleting again (file already gone) is safe.
    await expect(deletePhotoRecord(fb, uploaded)).resolves.toBeUndefined();
  });
});

describe("accounts and guests", () => {
  let guestUid;

  it("admin creates a guest login without losing the admin session", async () => {
    const adminUid = fb.auth.currentUser.uid;
    const guest = await createMemberAccount(fb.db, { username: "guest_test", password: "vivah123456", name: "Test Guest", side: "bride" }, adminUid);
    guestUid = guest.uid;
    expect(fb.auth.currentUser.uid).toBe(adminUid);
    const secret = await getDoc(doc(fb.db, "memberSecrets", guestUid));
    expect(secret.data().password).toBe("vivah123456");
  });

  it("rejects duplicate usernames", async () => {
    await expect(createMemberAccount(fb.db, { username: "guest_test", password: "another123", name: "X" })).rejects.toThrow(/already taken/);
  });

  it("guest can sign in, gets a player profile and can score a quiz once", async () => {
    await seedDefaults(fb.db, fb.auth.currentUser.uid);
    await signOut(fb.auth);
    await signInWithEmailAndPassword(fb.auth, toAuthEmail("guest_test"), "vivah123456");
    const member = await getMember(fb.db, guestUid);
    const player = await ensureGuestPlayer(fb.db, { ...member, uid: guestUid });
    expect(player).toMatchObject({ score: 0, side: "bride" });
    await submitQuizResult(fb.db, guestUid, "gm-trivia", 30);
    const after = (await getDoc(doc(fb.db, "players", guestUid))).data();
    expect(after.score).toBe(30);
    await expect(submitQuizResult(fb.db, guestUid, "gm-trivia", 30)).rejects.toMatchObject({ code: "permission-denied" });
    // Guests can read shared content but not change it.
    expect((await getDocs(collection(fb.db, "events"))).size).toBeGreaterThan(0);
    await expect(saveWeddingDetails(fb.db, { couple: "nope" })).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("revoked guests lose access", async () => {
    await signOut(fb.auth);
    await signInAdmin();
    await revokeMember(fb.db, guestUid);
    await signOut(fb.auth);
    await signInWithEmailAndPassword(fb.auth, toAuthEmail("guest_test"), "vivah123456");
    await expect(getDocs(collection(fb.db, "events"))).rejects.toMatchObject({ code: "permission-denied" });
    await signOut(fb.auth);
    await signInAdmin();
  });
});

describe("migration", () => {
  const legacy = {
    details: { couple: "Harshith & Nidhi (from browser)" },
    events: [{ id: "evt-muhurtham", time: "11:11 AM (edited locally)" }, { id: "evt-custom", name: "Custom Event" }],
    photos: [{ id: "ph-local-1", title: "Local photo", category: "Haldi", url: "https://example.com/x.jpg" }],
    invitees: [{ id: "inv-local", name: "Local Aunt", phone: "123" }],
    rsvps: [{ id: "rsvp-local", name: "Old RSVP" }],
    users: [
      { id: "u1", username: "admin", password: "wedding2026", role: "admin", name: "Admin" },
      { id: "u2", username: "legacy_guest", password: "coastal2026", role: "user", name: "Legacy Guest", side: "groom" }
    ]
  };

  it("does not overwrite existing documents, writes new ones and verifies", async () => {
    const createAccount = (input) => createMemberAccount(fb.db, input, fb.auth.currentUser.uid);
    const result = await migrateLegacyData({ db: fb.db, uid: fb.auth.currentUser.uid, legacy, createAccount });
    expect(result.verified).toBe(true);
    // details + muhurtham already existed after seeding -> kept
    expect(result.stats.site.skipped).toBe(1);
    expect(result.stats.events.written).toBe(1); // evt-custom
    expect(result.stats.rsvps.written).toBe(1);
    expect(result.accounts).toMatchObject({ created: 1, skipped: 1, failed: 0 });
    const muhurtham = (await getDoc(doc(fb.db, "events", "evt-muhurtham"))).data();
    expect(muhurtham.time).not.toContain("edited locally");
  });

  it("is idempotent when run again", async () => {
    const result = await migrateLegacyData({ db: fb.db, uid: fb.auth.currentUser.uid, legacy });
    expect(Object.values(result.stats).every((s) => s.written === 0 && s.failed === 0)).toBe(true);
    expect(result.verified).toBe(true);
  });

  it("overwrites only when explicitly asked", async () => {
    const result = await migrateLegacyData({ db: fb.db, uid: fb.auth.currentUser.uid, legacy, overwrite: true });
    expect(result.stats.events.written).toBeGreaterThan(0);
    const muhurtham = (await getDoc(doc(fb.db, "events", "evt-muhurtham"))).data();
    expect(muhurtham.time).toContain("edited locally");
  });

  it("plans every bundled default document", () => {
    const plan = planDocuments(defaultContent());
    expect(plan.filter((p) => p.name === "events").length).toBeGreaterThan(3);
    expect(plan.every((p) => p.id && p.name)).toBe(true);
  });

  it("records the migration run for auditing", async () => {
    const runs = await getDocs(collection(fb.db, "migrations"));
    expect(runs.size).toBeGreaterThanOrEqual(3);
    await setDoc(doc(fb.db, "migrations", "probe"), { ok: true });
  });
});

describe("membership claims for photo uploads (syncMemberClaims function)", () => {
  // These run against the Functions emulator: Storage rules trust only the
  // { member, role } claims that the function puts on the sign-in token.
  const signInAs = async (username, password) => {
    await signOut(fb.auth);
    await signInWithEmailAndPassword(fb.auth, toAuthEmail(username), password);
  };
  let memberUid;

  it("a guest on the guest list gets member claims and can upload", async () => {
    await signInAdmin();
    const member = await createMemberAccount(fb.db, { username: "claims_guest", password: "vivah222222", name: "Claims Guest" }, fb.auth.currentUser.uid);
    memberUid = member.uid;
    await signInAs("claims_guest", "vivah222222");
    const claims = await ensureMemberClaims(fb, { expectedRole: "guest" });
    expect(claims.member).toBe(true);
    expect(claims.role).toBe("guest");
    const photo = await uploadPhoto(fb, { file: pngFile(201, "claims.png"), category: "Pre Wedding", uploadedBy: memberUid, uploaderName: "Claims Guest" });
    expect(photo.id).toBeTruthy();
  });

  it("a guest cannot change anyone else's claims", async () => {
    await expect(syncMemberClaimsFor(fb, "someone-else")).rejects.toMatchObject({ code: "functions/permission-denied" });
  });

  it("an account on the guest domain that is not on the guest list gets no claims and cannot upload", async () => {
    await signOut(fb.auth);
    const cred = await createUserWithEmailAndPassword(fb.auth, toAuthEmail("not_invited"), "outsider123");
    const claims = await ensureMemberClaims(fb);
    expect(claims.member).toBeUndefined();
    await expect(
      uploadPhoto(fb, { file: pngFile(202, "outsider.png"), category: "Pre Wedding", uploadedBy: cred.user.uid, uploaderName: "Outsider" })
    ).rejects.toBeTruthy();
  });

  it("an admin removing a guest withdraws their claims", async () => {
    await signInAdmin();
    await ensureMemberClaims(fb, { expectedRole: "admin" });
    await revokeMember(fb.db, memberUid);
    const result = await syncMemberClaimsFor(fb, memberUid);
    expect(result.data).toMatchObject({ member: false, changed: true });
  });
});

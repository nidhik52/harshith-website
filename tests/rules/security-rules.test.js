// Security Rules tests – run with `npm run test:rules` (starts the emulators).
import { readFileSync } from "node:fs";
import "firebase/compat/storage";
import { afterAll, beforeAll, beforeEach, describe, it, expect } from "vitest";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, increment, arrayUnion } from "firebase/firestore";
import { ref, uploadBytes, getBytes, deleteObject } from "firebase/storage";

const PROJECT_ID = "demo-wedding-rules";
const BOOTSTRAP_EMAIL = "bootstrap-admin@example.com";

let env;

const bootstrapAdmin = () =>
  env.authenticatedContext("boot", { email: BOOTSTRAP_EMAIL, email_verified: true });
const unverifiedBootstrap = () =>
  env.authenticatedContext("boot-unverified", { email: BOOTSTRAP_EMAIL, email_verified: false });
const memberAdmin = () => env.authenticatedContext("admin2", { email: "admin2@example.com", email_verified: true, member: true, role: "admin" });
const guest = () => env.authenticatedContext("guest1", { email: "guest1@guests.example", member: true, role: "guest" });
const otherGuest = () => env.authenticatedContext("guest2", { email: "guest2@guests.example", member: true, role: "guest" });
const stranger = () => env.authenticatedContext("stranger", { email: "stranger@example.com", email_verified: true });
const anon = () => env.unauthenticatedContext();

const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync("firebase/generated/firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
    storage: { rules: readFileSync("firebase/generated/storage.rules", "utf8"), host: "127.0.0.1", port: 9199 }
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.clearStorage();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "members/admin2"), { name: "Second Admin", role: "admin", username: "admin2" });
    await setDoc(doc(db, "members/guest1"), { name: "Guest One", role: "guest", username: "guest1", side: "groom" });
    await setDoc(doc(db, "members/guest2"), { name: "Guest Two", role: "guest", username: "guest2", side: "bride" });
    await setDoc(doc(db, "memberSecrets/guest1"), { username: "guest1", password: "secret1" });
    await setDoc(doc(db, "site/details"), { couple: "Harshith & Nidhi" });
    await setDoc(doc(db, "events/evt-1"), { name: "Muhurtham", order: 0 });
    await setDoc(doc(db, "photos/ph-1"), { title: "Sunset", url: "/marvanthe.jpeg", source: "url" });
    await setDoc(doc(db, "invitees/inv-1"), { name: "Aunt", phone: "9999999999" });
    await setDoc(doc(db, "finances/fin-1"), { vendorName: "Caterer", agreedAmount: 1000 });
    await setDoc(doc(db, "rsvps/rsvp-1"), { name: "Old RSVP" });
    await setDoc(doc(db, "players/guest1"), { ownerUid: "guest1", name: "Guest One", side: "groom", score: 10, completedRounds: [] });
    await setDoc(doc(db, "players/guest2"), { ownerUid: "guest2", name: "Guest Two", side: "bride", score: 0, completedRounds: [] });
    await uploadBytes(ref(ctx.storage(), "gallery/ph-9/seed.png"), PNG, { contentType: "image/png" });
  });
});

describe("unauthenticated visitors", () => {
  it("cannot read any portal data", async () => {
    const db = anon().firestore();
    await assertFails(getDoc(doc(db, "site/details")));
    await assertFails(getDocs(collection(db, "events")));
    await assertFails(getDocs(collection(db, "photos")));
    await assertFails(getDoc(doc(db, "members/guest1")));
  });

  it("cannot read or write gallery files", async () => {
    const storage = anon().storage();
    await assertFails(getBytes(ref(storage, "gallery/ph-9/seed.png")));
    await assertFails(uploadBytes(ref(storage, "gallery/x/evil.png"), PNG, { contentType: "image/png" }));
  });
});

describe("signed-in users who are not on the guest list", () => {
  it("are denied everything, even with a verified e-mail", async () => {
    const db = stranger().firestore();
    await assertFails(getDoc(doc(db, "site/details")));
    await assertFails(getDocs(collection(db, "photos")));
    await assertFails(setDoc(doc(db, "members/stranger"), { name: "Me", role: "admin" }));
    await assertFails(getBytes(ref(stranger().storage(), "gallery/ph-9/seed.png")));
  });
});

describe("guests", () => {
  it("can read shared content and their own member profile", async () => {
    const db = guest().firestore();
    await assertSucceeds(getDoc(doc(db, "site/details")));
    await assertSucceeds(getDocs(collection(db, "events")));
    await assertSucceeds(getDocs(collection(db, "photos")));
    await assertSucceeds(getDocs(collection(db, "players")));
    await assertSucceeds(getDoc(doc(db, "members/guest1")));
    await assertSucceeds(getBytes(ref(guest().storage(), "gallery/ph-9/seed.png")));
  });

  it("cannot read other members, secrets or admin-only collections", async () => {
    const db = guest().firestore();
    await assertFails(getDoc(doc(db, "members/guest2")));
    await assertFails(getDocs(collection(db, "members")));
    await assertFails(getDoc(doc(db, "memberSecrets/guest1")));
    await assertFails(getDocs(collection(db, "invitees")));
    await assertFails(getDocs(collection(db, "finances")));
    await assertFails(getDocs(collection(db, "rsvps")));
  });

  it("cannot modify protected content", async () => {
    const db = guest().firestore();
    await assertFails(setDoc(doc(db, "site/details"), { couple: "Hacked" }));
    await assertFails(setDoc(doc(db, "events/evt-1"), { name: "Changed" }));
    await assertFails(setDoc(doc(db, "photos/ph-x"), { title: "x", url: "https://evil.example/x.png" }));
    await assertFails(deleteDoc(doc(db, "photos/ph-1")));
    await assertFails(updateDoc(doc(db, "members/guest1"), { role: "admin" }));
    await assertFails(setDoc(doc(db, "members/guest1"), { name: "Guest One", role: "admin" }));
  });

  it("can upload their own photos, tagged with their uid, but not as someone else", async () => {
    const storage = guest().storage();
    const mine = { contentType: "image/png", customMetadata: { uploadedBy: "guest1" } };
    await assertSucceeds(uploadBytes(ref(storage, "gallery/g1photo/a.png"), PNG, mine));
    await assertFails(uploadBytes(ref(storage, "gallery/g1photo2/a.png"), PNG, { contentType: "image/png" }));
    await assertFails(uploadBytes(ref(storage, "gallery/g1photo3/a.png"), PNG, { contentType: "image/png", customMetadata: { uploadedBy: "guest2" } }));
    await assertFails(uploadBytes(ref(storage, "gallery/g1photo4/a.html"), PNG, { contentType: "text/html", customMetadata: { uploadedBy: "guest1" } }));
    await assertFails(uploadBytes(ref(storage, "gallery/g1photo5/big.png"), new Uint8Array(50 * 1024 * 1024 + 1), mine));
    // Strangers who are not on the guest list still cannot upload.
    await assertFails(uploadBytes(ref(stranger().storage(), "gallery/s/a.png"), PNG, { contentType: "image/png", customMetadata: { uploadedBy: "stranger" } }));
  });

  it("Storage trusts only the membership claims, not the e-mail domain", async () => {
    // An account on the guest domain that is not on the guest list (no claims) is refused.
    const outsider = env.authenticatedContext("outsider", { email: "outsider@guests.example" }).storage();
    await assertFails(
      uploadBytes(ref(outsider, "gallery/out1/a.png"), PNG, { contentType: "image/png", customMetadata: { uploadedBy: "outsider" } })
    );
    await assertFails(getBytes(ref(outsider, "gallery/ph-9/seed.png")));
    // Forged-looking claims of the wrong type are refused too.
    const forged = env.authenticatedContext("forged", { email: "f@guests.example", member: "true", role: "admin" }).storage();
    await assertFails(uploadBytes(ref(forged, "gallery/f1/a.png"), PNG, { contentType: "image/png", customMetadata: { uploadedBy: "forged" } }));
    // A guest-list member admin with their own e-mail can manage any photo.
    const adminStorage = memberAdmin().storage();
    await assertSucceeds(uploadBytes(ref(adminStorage, "gallery/adm1/a.png"), PNG, { contentType: "image/png" }));
    await assertSucceeds(deleteObject(ref(adminStorage, "gallery/ph-9/seed.png")));
    // 50 MB is the limit.
    await assertSucceeds(
      uploadBytes(ref(guest().storage(), "gallery/g50/max.png"), new Uint8Array(50 * 1024 * 1024), { contentType: "image/png", customMetadata: { uploadedBy: "guest1" } })
    );
  });

  it("can upload videos (larger than the photo limit) and audio, but not other files", async () => {
    const storage = guest().storage();
    const tag = (contentType) => ({ contentType, customMetadata: { uploadedBy: "guest1" } });
    await assertSucceeds(uploadBytes(ref(storage, "gallery/v1/clip.mp4"), new Uint8Array(51 * 1024 * 1024), tag("video/mp4")));
    await assertSucceeds(uploadBytes(ref(storage, "gallery/v2/clip.mov"), PNG, tag("video/quicktime")));
    await assertSucceeds(uploadBytes(ref(storage, "gallery/a1/song.mp3"), PNG, tag("audio/mpeg")));
    await assertSucceeds(uploadBytes(ref(storage, "gallery/a2/voice.m4a"), PNG, tag("audio/x-m4a")));
    // Photos keep their own 50 MB limit even when a video may be bigger.
    await assertFails(uploadBytes(ref(storage, "gallery/p51/big.png"), new Uint8Array(51 * 1024 * 1024), tag("image/png")));
    await assertFails(uploadBytes(ref(storage, "gallery/x1/movie.avi"), PNG, tag("video/x-msvideo")));
    await assertFails(uploadBytes(ref(storage, "gallery/x2/page.html"), PNG, tag("text/html")));
    await assertFails(uploadBytes(ref(storage, "gallery/x3/app.js"), PNG, tag("application/javascript")));
  });

  it("can record video and audio items up to 3 GB in the gallery", async () => {
    const db = guest().firestore();
    const base = { title: "Clip", url: "https://example.com/clip.mp4", source: "storage", uploadedBy: "guest1", uploaderName: "Guest One" };
    await assertSucceeds(setDoc(doc(db, "photos/vid-ok"), { ...base, storagePath: "gallery/vid-ok/clip.mp4", mediaType: "video", contentType: "video/mp4", size: 3 * 1024 * 1024 * 1024 }));
    await assertSucceeds(setDoc(doc(db, "photos/aud-ok"), { ...base, storagePath: "gallery/aud-ok/a.mp3", mediaType: "audio", contentType: "audio/mpeg", size: 1000 }));
    await assertFails(setDoc(doc(db, "photos/vid-big"), { ...base, storagePath: "gallery/vid-big/clip.mp4", mediaType: "video", contentType: "video/mp4", size: 3 * 1024 * 1024 * 1024 + 1 }));
    await assertFails(setDoc(doc(db, "photos/vid-bad"), { ...base, storagePath: "gallery/vid-bad/x", mediaType: "document", size: 10 }));
    await assertFails(setDoc(doc(db, "photos/vid-type"), { ...base, storagePath: "gallery/vid-type/x", contentType: "text/html", size: 10 }));
  });

  it("can delete only the gallery files they uploaded", async () => {
    await uploadBytes(ref(guest().storage(), "gallery/g1own/a.png"), PNG, { contentType: "image/png", customMetadata: { uploadedBy: "guest1" } });
    await assertFails(deleteObject(ref(otherGuest().storage(), "gallery/g1own/a.png")));
    await assertFails(deleteObject(ref(guest().storage(), "gallery/ph-9/seed.png"))); // admin's file
    await assertSucceeds(deleteObject(ref(guest().storage(), "gallery/g1own/a.png")));
  });

  it("can share photo records credited to themselves and remove only their own", async () => {
    const db = guest().firestore();
    const photo = { title: "Haldi fun", url: "https://example.com/h.jpg", source: "url", uploadedBy: "guest1", uploaderName: "Guest One" };
    await assertSucceeds(setDoc(doc(db, "photos/g1-photo"), photo));
    await assertFails(setDoc(doc(db, "photos/g1-fake"), { ...photo, uploadedBy: "guest2" }));
    await assertFails(setDoc(doc(db, "photos/g1-anon"), { title: "x", url: "https://example.com/x.jpg" }));
    await assertFails(setDoc(doc(db, "photos/g1-path"), { ...photo, source: "storage", storagePath: "gallery/other-id/a.png" }));
    await assertSucceeds(setDoc(doc(db, "photos/g1-stored"), { ...photo, source: "storage", storagePath: "gallery/g1-stored/a.png" }));
    // No editing after sharing, and no deleting other people's photos.
    await assertFails(updateDoc(doc(db, "photos/g1-photo"), { title: "renamed" }));
    await assertFails(deleteDoc(doc(otherGuest().firestore(), "photos/g1-photo")));
    await assertFails(deleteDoc(doc(db, "photos/ph-1")));
    await assertSucceeds(deleteDoc(doc(db, "photos/g1-photo")));
  });

  it("can record one quiz result per game for themselves, capped by the game's points", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const q = { q: "?", options: ["a", "b"], correct: 0 };
      await setDoc(doc(ctx.firestore(), "gameRounds/gm-trivia"), { title: "Trivia", questions: [q, q, q] }); // 3 × 10 default
      await setDoc(doc(ctx.firestore(), "gameRounds/gm-rich"), { title: "Rich", questions: [q, q], pointsPerCorrect: 50 });
    });
    const db = guest().firestore();
    const mine = doc(db, "players/guest1");
    await assertSucceeds(updateDoc(mine, { score: increment(30), completedRounds: arrayUnion("gm-trivia"), lastRound: "gm-trivia" }));
    // The same game again: played once only.
    await assertFails(updateDoc(mine, { score: increment(10), completedRounds: arrayUnion("gm-trivia"), lastRound: "gm-trivia" }));
    // More than questions × points per correct answer.
    await assertFails(updateDoc(mine, { score: increment(101), completedRounds: arrayUnion("gm-rich"), lastRound: "gm-rich" }));
    // A game that doesn't exist, or no game named.
    await assertFails(updateDoc(mine, { score: increment(5), completedRounds: arrayUnion("gm-none"), lastRound: "gm-none" }));
    await assertFails(updateDoc(mine, { score: increment(5), completedRounds: arrayUnion("gm-rich") }));
    // Custom points per correct answer are honoured.
    await assertSucceeds(updateDoc(mine, { score: increment(100), completedRounds: arrayUnion("gm-rich"), lastRound: "gm-rich" }));
    // Lowering the score / editing other fields / awarding on-site games.
    await assertFails(updateDoc(mine, { name: "Renamed" }));
    await assertFails(updateDoc(mine, { score: increment(50), awardedRounds: arrayUnion("gm-trivia"), lastAward: "gm-trivia" }));
    // Someone else's player.
    await assertFails(updateDoc(doc(db, "players/guest2"), { score: increment(10), completedRounds: arrayUnion("gm-trivia"), lastRound: "gm-trivia" }));
  });

  it("can never touch Meet & Greet codes or meets (Cloud Functions only)", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "meetCodes/ABCDEFGHJK"), { uid: "guest2" });
      await setDoc(doc(ctx.firestore(), "meets/guest1_guest2"), { scanner: "guest1", met: "guest2" });
    });
    const db = guest().firestore();
    await assertFails(getDoc(doc(db, "meetCodes/ABCDEFGHJK")));
    await assertFails(getDocs(collection(db, "meetCodes")));
    await assertFails(setDoc(doc(db, "meetCodes/ZZZZZZZZZZ"), { uid: "guest1" }));
    await assertFails(getDoc(doc(db, "meets/guest1_guest2")));
    await assertFails(setDoc(doc(db, "meets/guest1_guest3"), { scanner: "guest1", met: "guest3" }));
    await assertFails(setDoc(doc(db, "site/games"), { meetPoints: 100 }));
  });

  it("can create only their own zero-score player profile", async () => {
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), "players/guest1")));
    const db = guest().firestore();
    const base = { ownerUid: "guest1", name: "Guest One", side: "groom", team: "Team Coastal (Groom)", city: "Udupi", score: 0, completedRounds: [], registeredAt: "2026-01-01" };
    await assertFails(setDoc(doc(db, "players/guest1"), { ...base, score: 999 }));
    await assertFails(setDoc(doc(db, "players/someone-else"), { ...base }));
    await assertSucceeds(setDoc(doc(db, "players/guest1"), base));
  });
});

describe("game masters", () => {
  const gameMaster = () => env.authenticatedContext("gm1", { email: "gm1@guests.example", member: true, role: "guest" });
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "members/gm1"), { name: "Game Master", role: "gamemaster", username: "gm1" });
      await setDoc(doc(ctx.firestore(), "gameRounds/gm-tug"), { title: "Tug of War", pointsPerWin: 50 });
      await setDoc(doc(ctx.firestore(), "site/teamBonuses"), { bride: 40, groom: 50 });
    });
  });

  it("award points for an on-site game once per player", async () => {
    const db = gameMaster().firestore();
    const p = doc(db, "players/guest2");
    await assertSucceeds(updateDoc(p, { score: increment(50), awardedRounds: arrayUnion("gm-tug"), lastAward: "gm-tug" }));
    await assertFails(updateDoc(p, { score: increment(50), awardedRounds: arrayUnion("gm-tug"), lastAward: "gm-tug" }));
    // Only real games, only adding points, nothing else.
    await assertFails(updateDoc(doc(db, "players/guest1"), { score: increment(5), awardedRounds: arrayUnion("gm-none"), lastAward: "gm-none" }));
    await assertFails(updateDoc(doc(db, "players/guest1"), { score: increment(-5), awardedRounds: arrayUnion("gm-tug"), lastAward: "gm-tug" }));
    await assertFails(updateDoc(doc(db, "players/guest1"), { name: "Renamed" }));
    await assertFails(deleteDoc(doc(db, "players/guest1")));
  });

  it("add team points but cannot take them away", async () => {
    const db = gameMaster().firestore();
    await assertSucceeds(updateDoc(doc(db, "site/teamBonuses"), { bride: increment(25) }));
    await assertFails(updateDoc(doc(db, "site/teamBonuses"), { groom: 0 }));
  });

  it("cannot change content, accounts or private data", async () => {
    const db = gameMaster().firestore();
    await assertFails(setDoc(doc(db, "site/details"), { couple: "Hacked" }));
    await assertFails(setDoc(doc(db, "gameRounds/gm-tug"), { title: "Mine", pointsPerWin: 500 }));
    await assertFails(getDoc(doc(db, "memberSecrets/guest1")));
    await assertFails(getDocs(collection(db, "invitees")));
    await assertFails(setDoc(doc(db, "members/gm1"), { name: "GM", role: "admin" }));
    await assertFails(setDoc(doc(db, "members/new"), { name: "New", role: "guest" }));
  });
});

describe("administrators", () => {
  it("bootstrap admin needs a verified e-mail", async () => {
    const db = unverifiedBootstrap().firestore();
    await assertFails(setDoc(doc(db, "members/boot-unverified"), { name: "Boot", role: "admin" }));
    await assertFails(getDoc(doc(db, "site/details")));
  });

  it("bootstrap admin can create their own profile and manage everything", async () => {
    const db = bootstrapAdmin().firestore();
    await assertSucceeds(setDoc(doc(db, "members/boot"), { name: "Boot", role: "admin" }));
    await assertSucceeds(setDoc(doc(db, "site/details"), { couple: "Updated" }));
    await assertSucceeds(getDocs(collection(db, "invitees")));
    await assertSucceeds(getDoc(doc(db, "memberSecrets/guest1")));
  });

  it("member admins can manage content, accounts, photos and private data", async () => {
    const db = memberAdmin().firestore();
    await assertSucceeds(setDoc(doc(db, "events/evt-2"), { name: "Reception", order: 1 }));
    await assertSucceeds(setDoc(doc(db, "photos/ph-2"), { title: "Haldi", url: "https://example.com/h.jpg", source: "url" }));
    await assertSucceeds(deleteDoc(doc(db, "photos/ph-1")));
    await assertSucceeds(setDoc(doc(db, "members/new"), { name: "New Guest", role: "guest" }));
    await assertSucceeds(updateDoc(doc(db, "players/guest2"), { score: increment(50) }));
    await assertSucceeds(getDocs(collection(db, "finances")));
    await assertSucceeds(getDocs(collection(db, "rsvps")));
  });

  it("cannot write invalid photo metadata or arbitrary site documents", async () => {
    const db = memberAdmin().firestore();
    await assertFails(setDoc(doc(db, "photos/bad"), { title: 42, url: "x" }));
    await assertFails(setDoc(doc(db, "photos/bad2"), { title: "ok", url: "x", source: "ftp" }));
    await assertFails(setDoc(doc(db, "photos/bad3"), { title: "ok", url: "x", storagePath: "../../etc" }));
    await assertFails(setDoc(doc(db, "site/anything"), { a: 1 }));
    await assertFails(setDoc(doc(db, "members/x"), { name: "X", role: "superuser" }));
  });

  it("cannot revoke their own access or edit historical RSVPs", async () => {
    const db = memberAdmin().firestore();
    await assertFails(deleteDoc(doc(db, "members/admin2")));
    await assertFails(updateDoc(doc(db, "rsvps/rsvp-1"), { name: "edited" }));
    await assertFails(deleteDoc(doc(db, "rsvps/rsvp-1")));
  });

  it("can upload valid images and delete them; invalid uploads are rejected", async () => {
    const storage = memberAdmin().storage();
    await assertSucceeds(uploadBytes(ref(storage, "gallery/ph-3/photo.png"), PNG, { contentType: "image/png" }));
    await assertFails(uploadBytes(ref(storage, "gallery/ph-3/photo.png"), PNG, { contentType: "image/png" })); // immutable
    await assertFails(uploadBytes(ref(storage, "gallery/ph-4/evil.html"), PNG, { contentType: "text/html" }));
    await assertFails(uploadBytes(ref(storage, "gallery/ph-5/big.png"), new Uint8Array(50 * 1024 * 1024 + 1), { contentType: "image/png" }));
    await assertFails(uploadBytes(ref(storage, "other/place.png"), PNG, { contentType: "image/png" }));
    await assertSucceeds(deleteObject(ref(storage, "gallery/ph-3/photo.png")));
  });

  it("unknown collections are closed to everyone", async () => {
    await assertFails(setDoc(doc(memberAdmin().firestore(), "random/x"), { a: 1 }));
    await assertFails(getDoc(doc(guest().firestore(), "random/x")));
  });
});

describe("guest self-registration", () => {
  const newbie = () => env.authenticatedContext("newbie", { email: "newbie@guests.example" });
  const profile = {
    username: "newbie",
    email: "newbie@guests.example",
    name: "New Guest",
    role: "guest",
    side: "groom",
    phone: "9999999999",
    avatar: "🌊",
    assignedRoom: "To be allocated",
    selfRegistered: true,
    inviteCode: "VIVAH26"
  };
  const openRegistration = (enabled = true) =>
    env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "config/invite"), { enabled, code: "VIVAH26" }));

  it("is impossible until an admin opens registration", async () => {
    await assertFails(setDoc(doc(newbie().firestore(), "members/newbie"), profile));
  });

  it("works with the right invitation code and grants guest access", async () => {
    await openRegistration();
    const db = newbie().firestore();
    await assertSucceeds(setDoc(doc(db, "members/newbie"), profile));
    await assertSucceeds(getDocs(collection(db, "events")));
    await assertFails(getDocs(collection(db, "invitees")));
  });

  it("rejects wrong codes, closed registration, admin roles and other people's ids", async () => {
    await openRegistration();
    const db = newbie().firestore();
    await assertFails(setDoc(doc(db, "members/newbie"), { ...profile, inviteCode: "WRONG1" }));
    await assertFails(setDoc(doc(db, "members/newbie"), { ...profile, role: "admin" }));
    await assertFails(setDoc(doc(db, "members/newbie"), { ...profile, email: "someone@else.com" }));
    await assertFails(setDoc(doc(db, "members/newbie"), { ...profile, extra: "field" }));
    await assertFails(setDoc(doc(db, "members/someone-else"), profile));
    await openRegistration(false);
    await assertFails(setDoc(doc(db, "members/newbie"), profile));
  });

  it("keeps the invitation code private and admin-managed", async () => {
    await openRegistration();
    await assertFails(getDoc(doc(guest().firestore(), "config/invite")));
    await assertFails(getDoc(doc(newbie().firestore(), "config/invite")));
    await assertFails(setDoc(doc(guest().firestore(), "config/invite"), { enabled: true, code: "MINE" }));
    await assertSucceeds(setDoc(doc(memberAdmin().firestore(), "config/invite"), { enabled: true, code: "NEW123" }));
    await assertSucceeds(getDoc(doc(memberAdmin().firestore(), "config/invite")));
  });

  it("does not let a registered guest edit their own role later", async () => {
    await openRegistration();
    const db = newbie().firestore();
    await setDoc(doc(db, "members/newbie"), profile);
    await assertFails(updateDoc(doc(db, "members/newbie"), { role: "admin" }));
  });
});

describe("guest-to-guest isolation", () => {
  it("one guest cannot read another guest's profile", async () => {
    const result = await getDoc(doc(otherGuest().firestore(), "members/guest2"));
    expect(result.exists()).toBe(true);
    await assertFails(getDoc(doc(otherGuest().firestore(), "members/guest1")));
  });
});

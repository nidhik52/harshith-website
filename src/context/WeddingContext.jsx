import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendEmailVerification
} from "firebase/auth";
import {
  WEDDING_DETAILS,
  THEMES_DATA,
  INITIAL_EVENTS,
  INITIAL_GAME_ROUNDS,
  INITIAL_PHOTOS,
  WEDDING_TRIVIA_ROUND
} from "../data/mockData";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { getFirebase, isFirebaseConfigured, toAuthEmail, usernameFromEmail } from "../services/firebase";
import { ensureMemberClaims, syncMemberClaimsFor } from "../services/claims";
import { uniqueUsername, usernameFromName } from "../services/guestImport";
import {
  COL,
  SITE_DOCS,
  subscribeCollection,
  subscribePhotos,
  subscribeSite,
  subscribeDoc,
  upsertDoc,
  createDoc,
  patchDoc,
  removeDoc,
  saveOrderedCollection,
  saveWeddingDetails,
  addTeamBonus,
  awardPlayerPoints as awardPlayerPointsDb,
  submitQuizResult,
  saveGameSettings as saveGameSettingsDb,
  ensureGuestPlayer,
  getMember,
  writeInChunks
} from "../services/weddingData";
import {
  createMemberAccount,
  ensureBootstrapAdminProfile,
  updateMemberProfile,
  revokeMember,
  generatePassword,
  validateNewAccount,
  normalizeUsername,
  normalizeInviteCode,
  writeSelfRegisteredMember,
  saveInviteSettings as saveInviteSettingsDb,
  INVITE_DOC
} from "../services/accounts";
import {
  uploadPhoto as uploadPhotoToStorage,
  addLinkPhoto,
  deletePhotoRecord
} from "../services/photoService";
import { readLegacyData, seedDefaults } from "../services/migration";
import { fetchMyMeetCode, claimMeetCode, meetPointsFrom } from "../services/meet";

const WeddingContext = createContext(null);

const THEME_KEY = "wedding_active_theme"; // per-device display preference only

const readTheme = () => {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    return THEMES_DATA[saved] ? saved : "coastal";
  } catch {
    return "coastal";
  }
};

const friendlyError = (error) => {
  const code = error?.code || "";
  if (code.includes("permission-denied")) return "You don't have permission to do that.";
  if (code.includes("unavailable") || code.includes("network")) return "Network problem – the change will retry when you're back online.";
  if (code.includes("unauthenticated")) return "Your session has expired. Please sign in again.";
  if (code.includes("quota") || code.includes("resource-exhausted")) return "The service is busy right now. Please try again shortly.";
  return error?.message || "Something went wrong.";
};

const loginErrorMessage = (error) => {
  switch (error?.code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
    case "auth/invalid-email":
      return "Invalid username or password. Please verify credentials.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a few minutes and try again.";
    case "auth/network-request-failed":
      return "Network error – please check your connection.";
    case "auth/user-disabled":
      return "This account has been disabled.";
    default:
      return error?.message || "Sign-in failed. Please try again.";
  }
};

const financeStatus = (agreed, paid) => (paid >= agreed ? "Paid in Full" : paid > 0 ? "Partially Paid" : "Unpaid");

const COLLECTION_KEYS = ["site", "events", "photos", "gameRounds", "players"];

export const WeddingProvider = ({ children }) => {
  const configured = isFirebaseConfigured();
  const fb = useMemo(() => {
    if (!configured) return null;
    try {
      return getFirebase();
    } catch (error) {
      console.error(error);
      return null;
    }
  }, [configured]);

  // ---------- UI state ----------
  const [activeTheme, setActiveTheme] = useState(readTheme);
  const [viewMode, setViewMode] = useState("guest");
  const [adminTab, setAdminTab] = useState("overview");
  const [activeMobileTab, setActiveMobileTab] = useState("home");
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const notificationId = useRef(0);

  // ---------- Auth state ----------
  // authStatus: loading | signedOut | ready | needsVerification | unauthorized | error
  const [authStatus, setAuthStatus] = useState(fb ? "loading" : "signedOut");
  const [authUser, setAuthUser] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [authError, setAuthError] = useState("");

  // ---------- Data ----------
  const [site, setSite] = useState({});
  const [dbEvents, setDbEvents] = useState([]);
  const [dbPhotos, setDbPhotos] = useState([]);
  const [dbRounds, setDbRounds] = useState([]);
  const [players, setPlayers] = useState([]);
  const [invitees, setInvitees] = useState([]);
  const [finances, setFinances] = useState([]);
  const [members, setMembers] = useState([]);
  const [memberSecrets, setMemberSecrets] = useState([]);
  const [inviteSettings, setInviteSettings] = useState(null);
  const [loaded, setLoaded] = useState({});
  const [dataError, setDataError] = useState("");
  const [isOffline, setIsOffline] = useState(typeof navigator !== "undefined" ? !navigator.onLine : false);

  const isAdmin = currentUser?.role === "admin";
  const isGameMaster = currentUser?.role === "gamemaster";

  // ---------- Notifications ----------
  // Evanesco: mark as leaving so the toast can dissolve before it's removed.
  const dismissNotification = useCallback((id) => {
    setNotifications((list) => list.map((n) => (n.id === id ? { ...n, leaving: true } : n)));
    setTimeout(() => setNotifications((list) => list.filter((n) => n.id !== id)), 360);
  }, []);

  const notify = useCallback(
    (message, type = "info", timeout = 4500) => {
      const id = ++notificationId.current;
      setNotifications((list) => [...list.slice(-3), { id, message, type }]);
      if (timeout) setTimeout(() => dismissNotification(id), timeout);
      return id;
    },
    [dismissNotification]
  );

  // Runs a write; surfaces failures instead of failing silently.
  const guard = useCallback(
    async (operation, { success, rethrow = false } = {}) => {
      try {
        const result = await operation();
        if (success) notify(success, "success");
        return result;
      } catch (error) {
        console.error(error);
        notify(friendlyError(error), "error", 7000);
        if (rethrow) throw error;
        return undefined;
      }
    },
    [notify]
  );

  useEffect(() => {
    const online = () => setIsOffline(false);
    const offline = () => setIsOffline(true);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_KEY, activeTheme);
    } catch {
      /* preference only */
    }
  }, [activeTheme]);

  // ---------- Authentication ----------
  const resolveMember = useCallback(
    async (user) => {
      if (!fb) return;
      if (!user) {
        setAuthUser(null);
        setCurrentUser(null);
        setAuthStatus("signedOut");
        return;
      }
      setAuthUser(user);
      setAuthStatus("loading");
      try {
        let member = await getMember(fb.db, user.uid);
        if (!member) {
          // Possibly a bootstrap administrator (deploy-time allowlist). Rules decide.
          try {
            await ensureBootstrapAdminProfile(fb.db, user);
            member = await getMember(fb.db, user.uid);
          } catch {
            setCurrentUser(null);
            const isGuestLogin = usernameFromEmail(user.email) !== String(user.email || "").toLowerCase();
            setAuthStatus(user.emailVerified || isGuestLogin ? "unauthorized" : "needsVerification");
            return;
          }
        }
        const profile = { ...member, id: user.uid, uid: user.uid, email: user.email };
        setCurrentUser(profile);
        setViewMode(profile.role === "admin" ? "admin" : "guest");
        if (profile.side === "groom") setActiveTheme("coastal");
        if (profile.side === "bride") setActiveTheme("forest");
        setAuthStatus("ready");
        // Warm up photo-upload permissions in the background (see services/claims.js).
        ensureMemberClaims(fb, { expectedRole: profile.role }).catch((error) => console.warn("Membership claims not synced", error));
        if (profile.role === "guest" || !profile.role) {
          ensureGuestPlayer(fb.db, profile).catch((error) => console.warn("Player profile not created", error));
        }
      } catch (error) {
        console.error(error);
        setAuthError(friendlyError(error));
        setAuthStatus("error");
      }
    },
    [fb]
  );

  // While a guest is registering, the auth listener waits until their
  // member profile has been written (or the attempt rolled back).
  const registeringRef = useRef(false);

  useEffect(() => {
    if (!fb) return undefined;
    return onAuthStateChanged(fb.auth, (user) => {
      if (registeringRef.current) return;
      resolveMember(user);
    });
  }, [fb, resolveMember]);

  /** Guest self-registration with an invitation code. */
  const registerGuest = useCallback(
    async (input) => {
      if (!fb) return { success: false, message: "The wedding portal backend is not configured yet." };
      const problem = validateNewAccount(input);
      if (problem) return { success: false, message: problem };
      if (!normalizeInviteCode(input.inviteCode)) return { success: false, message: "Please enter the invitation code shared with you." };
      registeringRef.current = true;
      let credential;
      try {
        credential = await createUserWithEmailAndPassword(
          fb.auth,
          toAuthEmail(normalizeUsername(input.username)),
          String(input.password).trim()
        );
      } catch (error) {
        registeringRef.current = false;
        const message =
          error?.code === "auth/email-already-in-use"
            ? "That username is already taken. Please choose another one."
            : error?.code === "auth/weak-password"
              ? "Please choose a password with at least 6 characters."
              : loginErrorMessage(error);
        return { success: false, message };
      }
      try {
        await writeSelfRegisteredMember(fb.db, credential.user, input);
      } catch {
        // Wrong code or registration closed: remove the half-created login.
        await credential.user.delete().catch(() => signOut(fb.auth).catch(() => {}));
        registeringRef.current = false;
        return {
          success: false,
          message: "That invitation code isn't valid, or registration is closed. Please check with the family."
        };
      }
      registeringRef.current = false;
      await resolveMember(credential.user);
      return { success: true };
    },
    [fb, resolveMember]
  );

  const login = useCallback(
    async (username, password) => {
      if (!fb) return { success: false, message: "The wedding portal backend is not configured yet." };
      try {
        setAuthError("");
        await signInWithEmailAndPassword(fb.auth, toAuthEmail(username), String(password).trim());
        return { success: true };
      } catch (error) {
        return { success: false, message: loginErrorMessage(error) };
      }
    },
    [fb]
  );

  const logout = useCallback(async () => {
    setViewMode("guest");
    setAdminTab("overview");
    if (fb) await signOut(fb.auth).catch(() => {});
  }, [fb]);

  const resendVerification = useCallback(async () => {
    if (!fb?.auth.currentUser) return;
    await guard(() => sendEmailVerification(fb.auth.currentUser), {
      success: "Verification e-mail sent. Open the link, then press “I've verified”."
    });
  }, [fb, guard]);

  const recheckAuthorization = useCallback(async () => {
    const user = fb?.auth.currentUser;
    if (!user) return;
    await user.reload();
    await user.getIdToken(true); // pick up email_verified in the token
    await resolveMember(fb.auth.currentUser);
  }, [fb, resolveMember]);

  // ---------- Live data subscriptions ----------
  useEffect(() => {
    if (!fb || authStatus !== "ready" || !currentUser) return undefined;
    setLoaded({});
    setDataError("");
    const markLoaded = (key) => setLoaded((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
    const onError = (key) => (error) => {
      console.error(`Subscription "${key}" failed`, error);
      markLoaded(key);
      setDataError(friendlyError(error));
    };

    const unsubs = [
      subscribeSite(fb.db, (data) => { setSite(data); markLoaded("site"); }, onError("site")),
      subscribeCollection(fb.db, COL.events, (list) => { setDbEvents(list); markLoaded("events"); }, onError("events")),
      subscribePhotos(fb.db, (list) => { setDbPhotos(list); markLoaded("photos"); }, onError("photos")),
      subscribeCollection(fb.db, COL.gameRounds, (list) => { setDbRounds(list); markLoaded("gameRounds"); }, onError("gameRounds")),
      subscribeCollection(fb.db, COL.players, (list) => { setPlayers(list); markLoaded("players"); }, onError("players"))
    ];

    if (currentUser.role === "admin") {
      unsubs.push(
        subscribeCollection(fb.db, COL.invitees, setInvitees, onError("invitees"), (a, b) => b.createdAtMs - a.createdAtMs),
        subscribeCollection(fb.db, COL.finances, setFinances, onError("finances"), (a, b) => b.createdAtMs - a.createdAtMs),
        subscribeCollection(fb.db, COL.members, setMembers, onError("members"), (a, b) => b.createdAtMs - a.createdAtMs),
        subscribeCollection(fb.db, COL.memberSecrets, setMemberSecrets, onError("memberSecrets")),
        subscribeDoc(fb.db, INVITE_DOC, setInviteSettings, onError("invite"))
      );
    }
    return () => unsubs.forEach((unsub) => unsub());
  }, [fb, authStatus, currentUser]);

  const dataLoading = authStatus === "ready" && COLLECTION_KEYS.some((key) => !loaded[key]);
  const isSeeded = Boolean(site[SITE_DOCS.meta]?.seededAt);

  // First admin sign-in: publish the bundled default content, unless this browser
  // holds legacy data (then the admin is asked to migrate it instead).
  const seedingRef = useRef(false);
  const [hasLegacyData] = useState(() => Boolean(readLegacyData()));
  useEffect(() => {
    if (!fb || !isAdmin || dataLoading || isSeeded || hasLegacyData || seedingRef.current) return;
    seedingRef.current = true;
    guard(() => seedDefaults(fb.db, currentUser.uid), { success: "Wedding content published to the shared database." });
  }, [fb, isAdmin, dataLoading, isSeeded, hasLegacyData, currentUser, guard]);

  // Until the database is seeded, show the bundled content read-only.
  const weddingDetails = useMemo(() => {
    const merged = { ...WEDDING_DETAILS, ...(site[SITE_DOCS.details] || {}) };
    // Content published before the Muhurtham time was corrected to 12:21 PM.
    if (merged.displayDates === "Sunday, 13 December 2026 • 12:30 PM") merged.displayDates = WEDDING_DETAILS.displayDates;
    if (merged.weddingDate === "2026-12-13T12:30:00") merged.weddingDate = WEDDING_DETAILS.weddingDate;
    return merged;
  }, [site]);
  const events = isSeeded || dbEvents.length ? dbEvents : INITIAL_EVENTS;
  const photos = isSeeded || dbPhotos.length ? dbPhotos : INITIAL_PHOTOS;
  const gameRounds = isSeeded || dbRounds.length ? dbRounds : INITIAL_GAME_ROUNDS;
  const teamBonuses = site[SITE_DOCS.teamBonuses] || { groom: 50, bride: 40 };

  const registeredUser = useMemo(
    () => (currentUser && !isAdmin && !isGameMaster ? players.find((p) => p.id === currentUser.uid) || null : null),
    [players, currentUser, isAdmin, isGameMaster]
  );
  const gameSettings = useMemo(() => ({ meetPoints: meetPointsFrom(site[SITE_DOCS.games]) }), [site]);

  const users = useMemo(() => {
    const secrets = new Map(memberSecrets.map((s) => [s.id, s]));
    return members.map((m) => ({ ...m, uid: m.id, password: secrets.get(m.id)?.password || "" }));
  }, [members, memberSecrets]);

  // ---------- Scores ----------
  const sumSide = (side) => players.filter((p) => p.side === side).reduce((acc, p) => acc + (Number(p.score) || 0), 0);
  const totalTeamBrideScore = sumSide("bride") + (Number(teamBonuses.bride) || 0);
  const totalTeamGroomScore = sumSide("groom") + (Number(teamBonuses.groom) || 0);

  const db = fb?.db;

  // ---------- Content mutations (admin) ----------
  const updateWeddingDetails = (updates) =>
    guard(() => saveWeddingDetails(db, { ...weddingDetails, ...updates }), { success: "Changes saved for all guests." });

  const setEvents = (update) => {
    const next = typeof update === "function" ? update(events) : update;
    return guard(() => saveOrderedCollection(db, COL.events, next, dbEvents));
  };

  // One-time content fix: the Grand Reception starts at 11:00 AM, but older
  // copies of the default content label it "Evening Gala" / "Day 6 - Evening".
  // When an admin is signed in, replace exactly those stale defaults (anything
  // an admin typed themselves is left alone).
  const receptionFixed = useRef(false);
  useEffect(() => {
    if (receptionFixed.current || currentUser?.role !== "admin" || !db) return;
    const stale = dbEvents.find((e) => e.id === "evt-reception" && (e.badge === "Evening Gala" || e.day === "Day 6 - Evening"));
    if (!stale) return;
    receptionFixed.current = true;
    const patch = {};
    if (stale.badge === "Evening Gala") patch.badge = "Grand Celebration";
    if (stale.day === "Day 6 - Evening") patch.day = "Day 6 - Morning";
    upsertDoc(db, COL.events, stale.id, patch).catch((error) => console.warn("Reception labels not updated", error));
  }, [currentUser?.role, db, dbEvents]);

  // One-time content addition: the Mehendi and Reception ceremony artwork also
  // belongs in Visual Memories. Added once when an admin is signed in, using
  // the events' current names and pictures; a marker in site/meta stops it
  // from coming back if an admin later removes these photos.
  const ceremonyPhotosAdded = useRef(false);
  useEffect(() => {
    if (ceremonyPhotosAdded.current || currentUser?.role !== "admin" || !db || dataLoading || !isSeeded) return;
    if (site[SITE_DOCS.meta]?.ceremonyPhotosAdded) return;
    ceremonyPhotosAdded.current = true;
    const wanted = INITIAL_PHOTOS.filter((p) => p.categoryKey);
    (async () => {
      for (const photo of wanted) {
        const covered = dbPhotos.some((p) => p.id === photo.id || p.categoryKey === photo.categoryKey);
        if (covered) continue;
        const event = dbEvents.find((e) => e.id === photo.categoryKey);
        const name = String(event?.name || photo.category).trim();
        const { id, ...fields } = photo;
        await upsertDoc(db, COL.photos, id, {
          ...fields,
          title: name,
          category: name,
          url: event?.coverImage || photo.url,
          source: "url",
          uploadedBy: currentUser.uid,
          uploaderName: "",
          createdAt: serverTimestamp()
        });
      }
      await setDoc(doc(db, COL.site, SITE_DOCS.meta), { ceremonyPhotosAdded: true }, { merge: true });
    })().catch((error) => {
      ceremonyPhotosAdded.current = false;
      console.warn("Ceremony photos not added", error);
    });
  }, [currentUser?.role, currentUser?.uid, db, dataLoading, isSeeded, site, dbPhotos, dbEvents]);

  // One-time content addition: the 10-question wedding trivia game. Added once
  // when an admin is signed in; the marker stops it returning if deleted.
  const triviaAdded = useRef(false);
  useEffect(() => {
    if (triviaAdded.current || currentUser?.role !== "admin" || !db || dataLoading || !isSeeded) return;
    if (site[SITE_DOCS.meta]?.weddingTriviaAdded) return;
    triviaAdded.current = true;
    (async () => {
      if (!dbRounds.some((r) => r.id === WEDDING_TRIVIA_ROUND.id)) {
        const { id, ...fields } = WEDDING_TRIVIA_ROUND;
        await upsertDoc(db, COL.gameRounds, id, { ...fields, qrCodeData: `${window.location.origin}/#fun-and-joy`, order: Date.now() });
      }
      await setDoc(doc(db, COL.site, SITE_DOCS.meta), { weddingTriviaAdded: true }, { merge: true });
    })().catch((error) => {
      triviaAdded.current = false;
      console.warn("Trivia game not added", error);
    });
  }, [currentUser?.role, db, dataLoading, isSeeded, site, dbRounds]);

  // Every guest is on the scoreboard, even before their first sign-in, so game
  // masters can score anyone. Done in the background when an admin is signed in.
  const playersEnsured = useRef(false);
  useEffect(() => {
    if (playersEnsured.current || currentUser?.role !== "admin" || !db || dataLoading || !members.length) return;
    const have = new Set(players.map((p) => p.id));
    const missing = members.filter((m) => (m.role === "guest" || !m.role) && !have.has(m.id));
    playersEnsured.current = true;
    if (!missing.length) return;
    (async () => {
      for (const m of missing) await ensureGuestPlayer(db, { ...m, uid: m.id });
    })().catch((error) => {
      playersEnsured.current = false;
      console.warn("Scoreboard entries not created", error);
    });
  }, [currentUser?.role, db, dataLoading, members, players]);

  const updateEvent = (id, fields) => {
    const { id: _id, createdAtMs: _c, ...rest } = fields;
    return guard(() => upsertDoc(db, COL.events, id, rest), { success: "Event updated." });
  };

  // ---------- Photos ----------
  // Storage rules authorise by the membership claims on the sign-in token.
  const readyForStorage = () => ensureMemberClaims(fb, { expectedRole: currentUser?.role }).catch(() => null);

  const uploadPhoto = async (file, meta, callbacks) => {
    await readyForStorage();
    return uploadPhotoToStorage(
      fb,
      { ...meta, file, uploadedBy: currentUser?.uid, uploaderName: currentUser?.name || currentUser?.username || "" },
      callbacks
    );
  };

  const addPhoto = (photo) =>
    guard(() => addLinkPhoto(db, photo, currentUser?.uid, currentUser?.name || currentUser?.username || ""), {
      success: "Photo added to the gallery.",
      rethrow: true
    });

  const deletePhoto = (idOrPhoto) => {
    const photo = typeof idOrPhoto === "string" ? photos.find((p) => p.id === idOrPhoto) : idOrPhoto;
    if (!photo) return Promise.resolve();
    return guard(
      async () => {
        await readyForStorage();
        await deletePhotoRecord(fb, photo);
        return true;
      },
      { success: "Photo removed." }
    );
  };

  // ---------- Games ----------
  // On-site games: a game master (or admin) scores each player once per game.
  const awardPlayerPoints = (playerId, points, roundId) => {
    const player = players.find((p) => p.id === playerId);
    if (roundId && (player?.awardedRounds || []).includes(roundId)) {
      notify(`${player?.name || "This player"} has already played this game.`, "info");
      return Promise.resolve(false);
    }
    return guard(
      async () => {
        await awardPlayerPointsDb(db, playerId, points, roundId);
        return true;
      },
      { rethrow: false }
    );
  };

  // Quizzes: each guest plays each game once; their first result counts.
  const submitQuizScore = (roundId, points) => {
    if (!registeredUser) return Promise.resolve();
    if ((registeredUser.completedRounds || []).includes(roundId)) {
      notify("You've already played this game.", "info");
      return Promise.resolve();
    }
    return guard(() => submitQuizResult(db, currentUser.uid, roundId, points), { success: `+${points} points recorded!` });
  };

  // Meet & Greet QR codes (scored by Cloud Functions).
  const getMyMeetCode = () => fetchMyMeetCode(fb);
  const claimMeet = (code) => claimMeetCode(fb, code);
  const saveGameSettings = (settings) =>
    guard(() => saveGameSettingsDb(db, { meetPoints: meetPointsFrom(settings) }), { success: "Game settings saved." });

  const awardTeamPoints = (side, points) => guard(() => addTeamBonus(db, side, points));

  // Games are shared documents: every guest's portal updates live when they change.
  const normalizeQuestions = (questions) =>
    (Array.isArray(questions) ? questions : [])
      .map((q) => {
        const options = (q.options || []).map((o) => String(o || "").trim().slice(0, 200));
        return {
          q: String(q.q || "").trim().slice(0, 300),
          options,
          correct: Math.min(Math.max(0, Number(q.correct) || 0), Math.max(0, options.length - 1))
        };
      })
      .filter((q) => q.q && q.options.filter(Boolean).length >= 2);

  const gameFields = (round) => ({
    title: String(round.title || "").trim().slice(0, 140),
    category: round.category || "Interactive Challenge",
    desc: String(round.desc || "").trim().slice(0, 1000),
    pointsPerWin: Math.min(500, Math.max(1, Math.round(Number(round.pointsPerWin)) || 20)),
    pointsPerCorrect: Math.min(100, Math.max(1, Math.round(Number(round.pointsPerCorrect)) || 10)),
    status: ["Active", "Upcoming", "Completed"].includes(round.status) ? round.status : "Upcoming",
    questions: normalizeQuestions(round.questions)
  });

  const addGameRound = async (round) => {
    const id = `gm-${Date.now()}`;
    const item = {
      id,
      ...gameFields(round),
      winnerSide: null,
      qrCodeData: `${window.location.origin}/#fun-and-joy`,
      order: Date.now()
    };
    await guard(() => createDoc(db, COL.gameRounds, id, item), { success: `"${item.title}" is live for all guests.`, rethrow: true });
    return item;
  };

  const updateGameRound = (id, fields) => {
    const { id: _id, createdAtMs: _c, ...rest } = fields;
    const data = "title" in rest ? { ...rest, ...gameFields(rest) } : rest;
    return guard(() => upsertDoc(db, COL.gameRounds, id, data), { success: "Game updated for all guests.", rethrow: true });
  };
  const deleteGameRound = (id) => guard(() => removeDoc(db, COL.gameRounds, id));

  // ---------- Invitees ----------
  const toggleInvited = (id) => {
    const invitee = invitees.find((i) => i.id === id);
    if (!invitee) return Promise.resolve();
    return guard(() =>
      patchDoc(db, COL.invitees, id, {
        isInvited: !invitee.isInvited,
        invitedAt: !invitee.isInvited ? new Date().toISOString() : null
      })
    );
  };

  const buildInvitee = (input, index = 0, defaultGuests = 1) => ({
    id: `inv-${Date.now() + index}-${Math.floor(Math.random() * 1000)}`,
    name: String(input.name || "").trim(),
    phone: String(input.phone || "").replace(/[^0-9]/g, ""),
    category: input.category || "Friends",
    side: input.side || "Both Sides",
    guestsCount: Number(input.guestsCount) || defaultGuests,
    isInvited: Boolean(input.isInvited),
    city: input.city || "Kundapura",
    accommodation: input.accommodation || "Not Required",
    invitedAt: input.isInvited ? new Date().toISOString() : null
  });

  const addInvitee = (input) => {
    const { id, ...item } = buildInvitee(input);
    guard(() => createDoc(db, COL.invitees, id, item), { success: `${item.name} added to the guest list.` });
    return { id, ...item };
  };

  const bulkAddInvitees = (list) => {
    const items = list.map((input, index) => buildInvitee({ category: "Guest", ...input }, index, 2));
    return guard(
      () =>
        writeInChunks(
          db,
          items.map(({ id, ...data }) => ({ name: COL.invitees, id, data: { ...data, createdAt: new Date() } }))
        ),
      { success: `${items.length} guests imported.` }
    );
  };

  const deleteInvitee = (id) => guard(() => removeDoc(db, COL.invitees, id));

  // ---------- Finances ----------
  const addExpense = (input) => {
    const agreed = Number(input.agreedAmount) || 0;
    const paid = Number(input.paidAmount) || 0;
    const id = `fin-${Date.now()}`;
    const item = {
      vendorName: input.vendorName,
      serviceCategory: input.serviceCategory || "General",
      agreedAmount: agreed,
      paidAmount: paid,
      paymentMethod: input.paymentMethod || "UPI (Google Pay)",
      lastPaymentDate: input.lastPaymentDate || new Date().toISOString().split("T")[0],
      status: financeStatus(agreed, paid),
      phone: input.phone || "",
      notes: input.notes || ""
    };
    guard(() => createDoc(db, COL.finances, id, item), { success: "Expense saved." });
    return { id, ...item };
  };

  const updateExpense = (id, fields) => {
    const existing = finances.find((f) => f.id === id) || {};
    const agreed = fields.agreedAmount !== undefined ? Number(fields.agreedAmount) : Number(existing.agreedAmount) || 0;
    const paid = fields.paidAmount !== undefined ? Number(fields.paidAmount) : Number(existing.paidAmount) || 0;
    const { id: _id, createdAtMs: _c, ...rest } = fields;
    return guard(() =>
      patchDoc(db, COL.finances, id, { ...rest, agreedAmount: agreed, paidAmount: paid, status: financeStatus(agreed, paid) })
    );
  };

  const deleteExpense = (id) => guard(() => removeDoc(db, COL.finances, id));

  // ---------- Accounts (User Master) ----------
  const addUser = (input) =>
    guard(() => createMemberAccount(db, input, currentUser?.uid), {
      success: `Login created for ${input.name}.`,
      rethrow: true
    });

  const updateUser = (id, fields) => {
    const existing = members.find((m) => m.id === id) || {};
    return guard(async () => {
      await updateMemberProfile(db, id, { role: existing.role, side: existing.side, ...fields });
      // Keep their upload permissions in step with a role change.
      if (fields.role && fields.role !== existing.role) await syncMemberClaimsFor(fb, id).catch(() => {});
    });
  };

  const deleteUser = (id) => {
    if (id === currentUser?.uid) {
      notify("You can't remove your own administrator access.", "error");
      return Promise.resolve();
    }
    return guard(
      async () => {
        await revokeMember(db, id);
        // Also withdraw their photo upload permission and end their sessions.
        await syncMemberClaimsFor(fb, id).catch(() => {});
      },
      { success: "Access revoked." }
    );
  };

  const saveInviteSettings = (settings) =>
    guard(() => saveInviteSettingsDb(db, settings), { success: settings.enabled ? "Guest registration is open." : "Guest registration is closed.", rethrow: true });

  const createAccountRaw = (input) => createMemberAccount(db, input, currentUser?.uid);

  /**
   * Creates a login for every guest-list entry that has none yet. Usernames are
   * made from names ("Nitin P" → nitin_p) and never clash with existing logins
   * (asha, asha_2, …). Stops early – keeping what was created – if Firebase's
   * limit on new accounts is reached; running it again continues where it left off.
   */
  const autoGenerateUsersFromInvitees = async (onProgress) => {
    let created = 0;
    const failures = [];
    const taken = new Set(members.map((u) => String(u.username || "").toLowerCase()).filter(Boolean));
    const pending = invitees.filter(
      (inv) =>
        !members.some(
          (u) => u.inviteeId === inv.id || (inv.phone && u.phone === inv.phone) || (u.name && u.name === inv.name)
        )
    );
    for (const [index, inv] of pending.entries()) {
      onProgress?.(index + 1, pending.length);
      const sideText = String(inv.side || "").toLowerCase();
      let username = uniqueUsername(usernameFromName(inv.name), taken);
      let done = false;
      for (let attempt = 0; attempt < 5 && !done; attempt += 1) {
        try {
          await createMemberAccount(
            db,
            {
              username,
              password: generatePassword(),
              name: inv.name,
              role: "guest",
              side: sideText.includes("bride") ? "bride" : sideText.includes("groom") ? "groom" : "both",
              phone: inv.phone,
              assignedRoom: inv.accommodation || "To be allocated",
              inviteeId: inv.id
            },
            currentUser?.uid
          );
          taken.add(username);
          created += 1;
          done = true;
        } catch (error) {
          if (/already taken/i.test(error.message)) {
            // A login with that name exists outside the list (e.g. a removed guest): try the next one.
            taken.add(username);
            username = uniqueUsername(usernameFromName(inv.name), taken);
            continue;
          }
          failures.push(`${inv.name}: ${error.message}`);
          if (/limit on creating new accounts/i.test(error.message)) {
            notify(`Created ${created} login(s). ${error.message}`, "error", 12000);
            return created;
          }
          break;
        }
      }
    }
    if (failures.length) notify(`${failures.length} login(s) could not be created. ${failures[0]}`, "error", 9000);
    return created;
  };

  const value = {
    // backend / status
    firebase: fb,
    isBackendConfigured: Boolean(fb),
    authStatus,
    authUser,
    authError,
    dataLoading,
    dataError,
    isOffline,
    isSeeded,
    hasLegacyData,
    notifications,
    notify,
    dismissNotification,
    resendVerification,
    recheckAuthorization,
    createAccountRaw,

    weddingDetails,
    updateWeddingDetails,
    activeTheme,
    switchTheme: setActiveTheme,
    themeData: THEMES_DATA[activeTheme] || THEMES_DATA.coastal,
    currentUser,
    isAdmin,
    isGameMaster,
    login,
    logout,
    registerGuest,
    inviteSettings,
    saveInviteSettings,
    registeredUser,
    players,
    gameRounds,
    teamBonuses,
    totalTeamBrideScore,
    totalTeamGroomScore,
    awardPlayerPoints,
    submitQuizScore,
    awardTeamPoints,
    gameSettings,
    saveGameSettings,
    getMyMeetCode,
    claimMeet,
    events,
    setEvents,
    updateEvent,
    invitees,
    toggleInvited,
    addInvitee,
    bulkAddInvitees,
    deleteInvitee,
    finances,
    addExpense,
    updateExpense,
    deleteExpense,
    users,
    addUser,
    updateUser,
    deleteUser,
    autoGenerateUsersFromInvitees,
    addGameRound,
    updateGameRound,
    deleteGameRound,
    photos,
    uploadPhoto,
    addPhoto,
    deletePhoto,
    viewMode,
    setViewMode,
    adminTab,
    setAdminTab,
    activeMobileTab,
    setActiveMobileTab,
    isMusicPlaying,
    setIsMusicPlaying
  };

  return <WeddingContext.Provider value={value}>{children}</WeddingContext.Provider>;
};

export const useWedding = () => {
  const context = useContext(WeddingContext);
  if (!context) {
    throw new Error("useWedding must be used within a WeddingProvider");
  }
  return context;
};

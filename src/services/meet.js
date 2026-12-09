// Meet & Greet: every guest has a personal QR code; scanning someone else's
// code earns points once per person. Codes are created and scans are scored by
// the myMeetCode / claimMeet Cloud Functions, never in the browser.
import { httpsCallable } from "firebase/functions";

export const MEET_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const MEET_CODE_LENGTH = 10;
export const DEFAULT_MEET_POINTS = 5;
const CODE_RE = new RegExp(`^[${MEET_CODE_ALPHABET}]{${MEET_CODE_LENGTH}}$`);

/** The link a guest's QR code holds: opening it (e.g. with the phone camera) claims the meet. */
export const meetLink = (origin, code) => `${String(origin || "").replace(/\/$/, "")}/?meet=${code}`;

/** Pulls the code out of what a QR held: a portal link (?meet=CODE) or the bare code. */
export const parseMeetCode = (value) => {
  const text = String(value || "").trim();
  const match = /[?&]meet=([A-Za-z0-9]+)/.exec(text);
  const code = (match ? match[1] : text).toUpperCase();
  return CODE_RE.test(code) ? code : null;
};

export const fetchMyMeetCode = async (fb) => (await httpsCallable(fb.functions, "myMeetCode")({})).data.code;

export const claimMeetCode = async (fb, code) => (await httpsCallable(fb.functions, "claimMeet")({ code })).data;

/** What to tell the guest after a scan. */
export const meetResultMessage = (result) => {
  switch (result?.status) {
    case "awarded":
      return { tone: "success", title: `You met ${result.name}!`, body: `+${result.points} points added to your score.` };
    case "already":
      return { tone: "info", title: `You've already met ${result.name}.`, body: "Please get to know more people!" };
    case "self":
      return { tone: "info", title: "That's your own QR code.", body: "Scan another guest's code to earn points." };
    case "not-player":
      return { tone: "info", title: "Only guests collect points.", body: "Admins and game masters don't take part in Meet & Greet." };
    default:
      return { tone: "error", title: "This QR code isn't recognised.", body: "Ask the guest to open their QR code on the wedding website." };
  }
};

/** Settings for the games (admin-editable): points for each new person met. */
export const meetPointsFrom = (settings) => {
  const n = Math.round(Number(settings?.meetPoints));
  return Number.isFinite(n) && n >= 1 && n <= 100 ? n : DEFAULT_MEET_POINTS;
};

export const OPEN_MEET_EVENT = "wedding-open-meet";
/** Opens the Meet & Greet window from anywhere: openMeet("qr" | "scan"). */
export const openMeet = (tab = "qr") => window.dispatchEvent(new CustomEvent(OPEN_MEET_EVENT, { detail: tab }));

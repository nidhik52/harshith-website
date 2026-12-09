// Guest-list membership is mirrored into each user's sign-in token (custom
// claims { member, role }) by the syncMemberClaims Cloud Function. Cloud
// Storage rules read those claims, because they cannot read the portal's named
// Firestore database.
import { httpsCallable } from "firebase/functions";

const callSync = (fb, data) => httpsCallable(fb.functions, "syncMemberClaims")(data);

/**
 * Makes sure the signed-in user's token carries their membership. Cheap when
 * it already does; otherwise asks the function to stamp it and refreshes the
 * token. `expectedRole` re-syncs when the role on the token is out of date.
 */
export const ensureMemberClaims = async (fb, { expectedRole } = {}) => {
  const user = fb?.auth?.currentUser;
  if (!user || !fb.functions) return null;
  const before = await user.getIdTokenResult();
  // Tokens only know "admin" and "guest"; game masters carry "guest".
  const tokenRole = expectedRole ? (expectedRole === "admin" ? "admin" : "guest") : null;
  if (before.claims.member === true && (!tokenRole || before.claims.role === tokenRole)) return before.claims;
  await callSync(fb, {});
  const after = await user.getIdTokenResult(true);
  return after.claims;
};

/** Admins: refresh another account's claims after changing its role or removing it. */
export const syncMemberClaimsFor = (fb, uid) => callSync(fb, { uid });

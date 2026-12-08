import { describe, expect, it } from "vitest";
import { uniqueNames, parseBulkGuests, usernameFromName, uniqueUsername } from "./guestImport";
import { USERNAME_PATTERN } from "./accounts";

describe("bulk guest import", () => {
  it("makes repeated names unique, also against the existing guest list", () => {
    expect(uniqueNames(["Ditvi", "Asha", "Ditvi", "Ditvi"])).toEqual(["Ditvi", "Asha", "Ditvi 2", "Ditvi 3"]);
    expect(uniqueNames(["Preethi"], ["preethi"])).toEqual(["Preethi 2"]);
    expect(uniqueNames(["  Nirbhay  "])).toEqual(["Nirbhay"]);
  });
  it("reads all seven columns, skipping blank lines", () => {
    const rows = parseBulkGuests("Asha, 915394906688, Groom Side, 1, Nagoor, Family, yes\n\nGanesh\nGanesh, , , , , , no");
    expect(rows).toEqual([
      { name: "Asha", phone: "915394906688", side: "Groom Side", guestsCount: 1, city: "Nagoor", category: "Family", isInvited: true },
      { name: "Ganesh", phone: "", side: "Both Sides", guestsCount: 1, city: "Karnataka", category: "Guest", isInvited: false },
      { name: "Ganesh 2", phone: "", side: "Both Sides", guestsCount: 1, city: "Karnataka", category: "Guest", isInvited: false }
    ]);
  });
});

describe("generated usernames", () => {
  it("are readable and valid", () => {
    expect(usernameFromName("Nitin P")).toBe("nitin_p");
    expect(usernameFromName("Ditvi 2")).toBe("ditvi_2");
    expect(usernameFromName("Mari")).toBe("mari");
    expect(usernameFromName("Al")).toBe("al_guest");
    for (const n of ["Nitin P", "Ditvi 2", "Al", "Smitha P", "Gopalkrishna"]) expect(USERNAME_PATTERN.test(usernameFromName(n))).toBe(true);
  });
  it("never clash with existing logins", () => {
    const taken = new Set(["asha", "asha_2"]);
    expect(uniqueUsername("asha", taken)).toBe("asha_3");
    expect(uniqueUsername("riya", taken)).toBe("riya");
  });
});

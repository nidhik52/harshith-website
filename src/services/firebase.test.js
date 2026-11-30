import { describe, expect, it } from "vitest";
import { toAuthEmail, usernameFromEmail, GUEST_EMAIL_DOMAIN } from "./firebase";
import { validateNewAccount, normalizeUsername } from "./accounts";

describe("guest usernames", () => {
  it("maps usernames to synthetic auth e-mails and back", () => {
    expect(toAuthEmail(" Guest_Harshith ")).toBe(`guest_harshith@${GUEST_EMAIL_DOMAIN}`);
    expect(toAuthEmail("Admin@Example.com")).toBe("admin@example.com");
    expect(usernameFromEmail(`guest_x@${GUEST_EMAIL_DOMAIN}`)).toBe("guest_x");
  });
  it("validates new accounts", () => {
    expect(validateNewAccount({ username: "ok_user", password: "secret1", name: "N" })).toBeNull();
    expect(validateNewAccount({ username: "a", password: "secret1", name: "N" })).toMatch(/3–40/);
    expect(validateNewAccount({ username: "bad user", password: "secret1", name: "N" })).toMatch(/3–40/);
    expect(validateNewAccount({ username: "ok_user", password: "123", name: "N" })).toMatch(/6 characters/);
    expect(validateNewAccount({ username: "ok_user", password: "secret1", name: "" })).toMatch(/name/);
    expect(normalizeUsername(" ABC ")).toBe("abc");
  });
});

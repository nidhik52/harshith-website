import { describe, expect, it } from "vitest";
import { buildLoginsCsv, loginMessage } from "./loginExport";

const users = [
  { name: "Nidhi", username: "nidhi", password: "", role: "admin" },
  { name: "Ditvi 2", username: "ditvi_2", password: "vivah123456", role: "guest", side: "groom", phone: "915079819331" },
  { name: "Asha", username: "asha", password: "vivah654321", role: "guest", side: "groom", phone: "" },
  { name: "=HYPERLINK(\"x\")", username: "tricky", password: "p\"q", role: "guest" },
  { name: "Self", username: "self_guest", password: "", role: "guest" }
];

describe("login export", () => {
  const { csv, count } = buildLoginsCsv(users, { portalUrl: "https://example.web.app", couple: "Harshith & Nidhi" });
  const lines = csv.replace(/^﻿/, "").split("\r\n").filter(Boolean);

  it("lists guests only, sorted by name, with a header", () => {
    expect(count).toBe(4);
    expect(lines[0]).toBe('"Name","Username","Password","Side","Phone","Website","Message"');
    expect(csv).not.toContain('"nidhi"');
    expect(lines[1].startsWith('"\'=HYPERLINK')).toBe(true); // formula neutralised
  });
  it("keeps passwords and quotes intact", () => {
    expect(csv).toContain('"ditvi_2","vivah123456","groom","915079819331"');
    expect(csv).toContain('"p""q"');
    expect(csv).toContain("(chosen by guest)");
  });
  it("builds a ready-to-send message", () => {
    expect(loginMessage(users[1], "https://example.web.app", "Harshith & Nidhi")).toContain("Username: ditvi_2\nPassword: vivah123456");
  });
});

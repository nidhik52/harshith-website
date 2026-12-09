import { describe, expect, it } from "vitest";
import { meetLink, parseMeetCode, meetResultMessage, meetPointsFrom } from "./meet";

describe("meet & greet", () => {
  it("builds and parses the QR link", () => {
    const link = meetLink("https://harshith-nidhi-wedding.web.app/", "ABCDEFGHJK");
    expect(link).toBe("https://harshith-nidhi-wedding.web.app/?meet=ABCDEFGHJK");
    expect(parseMeetCode(link)).toBe("ABCDEFGHJK");
    expect(parseMeetCode("abcdefghjk")).toBe("ABCDEFGHJK");
    expect(parseMeetCode("https://example.com/?x=1&meet=QRSTUVWXYZ#top")).toBe("QRSTUVWXYZ");
  });

  it("rejects anything that isn't a meet code", () => {
    expect(parseMeetCode("")).toBeNull();
    expect(parseMeetCode("ABCDEFGHJ0")).toBeNull(); // 0 is never used
    expect(parseMeetCode("https://example.com/")).toBeNull();
  });

  it("says who was met, and asks to meet more people on a repeat scan", () => {
    expect(meetResultMessage({ status: "awarded", name: "Asha", points: 5 })).toMatchObject({ title: "You met Asha!", body: "+5 points added to your score." });
    expect(meetResultMessage({ status: "already", name: "Asha" }).body).toBe("Please get to know more people!");
    expect(meetResultMessage({ status: "already", name: "Asha" }).title).toContain("Asha");
    expect(meetResultMessage({ status: "unknown" }).tone).toBe("error");
  });

  it("uses 5 points unless the admins chose another amount", () => {
    expect(meetPointsFrom(undefined)).toBe(5);
    expect(meetPointsFrom({ meetPoints: 10 })).toBe(10);
    expect(meetPointsFrom({ meetPoints: 0 })).toBe(5);
  });
});

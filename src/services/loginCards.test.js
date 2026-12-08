import { describe, expect, it } from "vitest";
import { cardGuests, guestsWithOwnPassword, loginSheets, sheetLayout, ROWS_PER_SHEET } from "./loginCards";

// A stand-in canvas context: each character is 0.6 × the font size wide.
const fakeCtx = () => {
  const ctx = {
    font: "10px sans",
    measureText: (t) => ({ width: String(t).length * 0.6 * Number(/(\d+)px/.exec(ctx.font)[1]) })
  };
  return ctx;
};

const users = [
  { name: "Zara", username: "zara", password: "vivah1", role: "guest" },
  { name: "Admin", username: "admin", password: "x", role: "admin" },
  { name: "Asha", username: "asha", password: "vivah2", role: "guest" },
  { name: "Self Signup", username: "self", password: "", role: "guest" }
];

describe("login cards", () => {
  it("lists guests with a known password, never admins, sorted by name", () => {
    expect(cardGuests(users).map((u) => u.name)).toEqual(["Asha", "Zara"]);
    expect(guestsWithOwnPassword(users).map((u) => u.name)).toEqual(["Self Signup"]);
  });

  it("splits guests into sheets", () => {
    const many = Array.from({ length: 25 }, (_, i) => ({ name: `G${i}`, username: `g${i}`, password: "p", role: "guest" }));
    expect(loginSheets(many).map((s) => s.length)).toEqual([ROWS_PER_SHEET, ROWS_PER_SHEET, 1]);
  });

  it("keeps the full size for short entries", () => {
    const layout = sheetLayout(fakeCtx(), [{ name: "Asha", username: "asha", password: "vivah123456" }], { left: 0, right: 900 });
    expect(layout.size).toBe(32);
  });

  it("shrinks the text so long names and usernames fit in full, without overlapping", () => {
    const ctx = fakeCtx();
    const guests = [{ name: "Lakshmi Narayana Venkatesh", username: "lakshmi_narayana_venkatesh_2", password: "vivah123456" }];
    const { size, cols, widths } = sheetLayout(ctx, guests, { left: 96, right: 988 });
    expect(size).toBeLessThan(32);
    const sizes = guests[0];
    // every column is at least as wide as its text and the columns stay inside the row
    expect(widths[0]).toBeGreaterThanOrEqual(sizes.name.length * 0.6 * size);
    expect(widths[1]).toBeGreaterThanOrEqual(sizes.username.length * 0.6 * size);
    expect(cols[0] + widths[0]).toBeLessThan(cols[1]);
    expect(cols[1] + widths[1]).toBeLessThan(cols[2]);
    expect(cols[2] + widths[2]).toBeLessThanOrEqual(988 + 0.001);
  });
});

import { describe, expect, it } from "vitest";
import { parseWeddingDate, splitRemaining } from "./countdown";
import { validateGameDraft } from "../components/admin/GameEditorModal";

describe("countdown", () => {
  it("treats zone-less wedding dates as India time", () => {
    expect(parseWeddingDate("2026-12-13T12:30:00")).toBe(Date.parse("2026-12-13T07:00:00Z"));
    expect(parseWeddingDate("2026-12-13T12:30:00Z")).toBe(Date.parse("2026-12-13T12:30:00Z"));
    expect(Number.isNaN(parseWeddingDate(""))).toBe(true);
  });
  it("splits milliseconds into days/hours/minutes/seconds and never goes negative", () => {
    const ms = ((3 * 24 + 4) * 3600 + 5 * 60 + 6) * 1000 + 999;
    expect(splitRemaining(ms)).toEqual({ days: 3, hours: 4, minutes: 5, seconds: 6 });
    expect(splitRemaining(-5000)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });
});

describe("game editor validation", () => {
  const base = { title: "Trivia", pointsPerWin: 25, questions: [] };
  it("accepts a game without questions", () => {
    expect(validateGameDraft(base)).toBeNull();
  });
  it("requires a title and sensible points", () => {
    expect(validateGameDraft({ ...base, title: " " })).toMatch(/title/);
    expect(validateGameDraft({ ...base, pointsPerWin: 500 })).toBeNull();
    expect(validateGameDraft({ ...base, pointsPerWin: 501 })).toMatch(/between 1 and 500/);
    expect(validateGameDraft({ ...base, pointsPerWin: 0 })).toMatch(/between 1 and 500/);
  });
  it("checks each question has text, two answers and a valid correct answer", () => {
    const q = { q: "Where did they meet?", options: ["Bengaluru", "Mumbai", "", ""], correct: 0 };
    expect(validateGameDraft({ ...base, questions: [q] })).toBeNull();
    expect(validateGameDraft({ ...base, questions: [{ ...q, q: "" }] })).toMatch(/Question 1 needs some text/);
    expect(validateGameDraft({ ...base, questions: [{ ...q, options: ["Only one", "", "", ""] }] })).toMatch(/two answers/);
    expect(validateGameDraft({ ...base, questions: [{ ...q, correct: 3 }] })).toMatch(/correct/);
    // Custom points per correct answer: 1 to 100.
    expect(validateGameDraft({ ...base, pointsPerCorrect: 25, questions: [q] })).toBeNull();
    expect(validateGameDraft({ ...base, pointsPerCorrect: 0, questions: [q] })).toMatch(/per correct answer/);
    expect(validateGameDraft({ ...base, pointsPerCorrect: 101, questions: [q] })).toMatch(/per correct answer/);
  });
});

import { describe, expect, it } from "vitest";
import { readLegacyData, summarizeLegacyData, parseLegacyJson, exportLegacyJson, planDocuments, clearLegacyData, LEGACY_KEYS } from "./migration";

const memoryStorage = (initial = {}) => {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    keys: () => [...map.keys()]
  };
};

describe("legacy data detection", () => {
  it("returns null when the browser has no old data", () => {
    expect(readLegacyData(memoryStorage())).toBeNull();
  });
  it("reads valid keys and ignores corrupt or wrongly-typed ones", () => {
    const storage = memoryStorage({
      wedding_events: JSON.stringify([{ id: "evt-a" }]),
      wedding_photos: "{not json",
      wedding_details_v3: JSON.stringify(["wrong type"]),
      wedding_invitees: JSON.stringify([{ id: "inv-1", name: "A" }, { id: "inv-2", name: "B" }])
    });
    const data = readLegacyData(storage);
    expect(Object.keys(data).sort()).toEqual(["events", "invitees"]);
    expect(summarizeLegacyData(data)).toEqual({ events: 1, invitees: 2 });
  });
  it("clears only portal keys", () => {
    const storage = memoryStorage({ [LEGACY_KEYS.events]: "[]", other_app: "keep" });
    clearLegacyData(storage);
    expect(storage.keys()).toEqual(["other_app"]);
  });
});

describe("export / import", () => {
  it("round-trips exported data", () => {
    const data = { events: [{ id: "e" }], users: [{ username: "x" }] };
    expect(parseLegacyJson(exportLegacyJson(data))).toEqual(data);
  });
  it("rejects unrelated files", () => {
    expect(() => parseLegacyJson(JSON.stringify({ hello: 1 }))).toThrow(/No recognised/);
    expect(() => parseLegacyJson("nope")).toThrow();
  });
});

describe("planDocuments", () => {
  it("drops records with unsafe ids and normalises photos and players", () => {
    const plan = planDocuments({
      photos: [{ id: "ph-1", title: "A", url: "https://drive.google.com/file/d/1AbCdEfGhIjKl/view" }, { id: "../bad", title: "B", url: "x" }],
      players: [{ id: "G1", name: "P", side: "groom", score: "12" }]
    });
    expect(plan.map((p) => `${p.name}/${p.id}`)).toEqual(["photos/ph-1", "players/G1"]);
    expect(plan[0].data).toMatchObject({ source: "drive", driveId: "1AbCdEfGhIjKl" });
    expect(plan[1].data).toMatchObject({ score: 12, completedRounds: [] });
  });
});

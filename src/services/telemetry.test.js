import { describe, expect, it } from "vitest";
import { telemetryEnabled, track } from "./telemetry";

describe("telemetry", () => {
  it("is on only with a measurement ID and never against the emulators", () => {
    expect(telemetryEnabled({ measurementId: "G-TEST123" }, false)).toBe(true);
    expect(telemetryEnabled({ measurementId: "G-TEST123" }, true)).toBe(false);
    expect(telemetryEnabled({}, false)).toBe(false);
    expect(telemetryEnabled(undefined, false)).toBe(false);
  });
  it("track() is a harmless no-op while telemetry is off", () => {
    expect(() => track("lumos")).not.toThrow();
    expect(() => track("media_play", { media_type: "video" })).not.toThrow();
  });
});

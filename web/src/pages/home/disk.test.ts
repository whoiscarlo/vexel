import { describe, expect, it } from "vitest";
import { toDiskWarning } from "./disk";

describe("toDiskWarning", () => {
  it("says nothing when there is room", () => {
    expect(toDiskWarning({ freeBytes: 50e9, low: false, full: false })).toEqual({ level: "fine", text: "" });
  });

  it("warns when low", () => {
    expect(toDiskWarning({ freeBytes: 8.04e9, low: true, full: false })).toEqual({
      level: "low",
      text: "The Mac's disk is getting full (8.0 GB free).",
    });
  });

  it("full wins over low", () => {
    const warning = toDiskWarning({ freeBytes: 1.5e9, low: true, full: true });
    expect(warning.level).toBe("full");
    expect(warning.text).toContain("calls can't be recorded");
  });
});

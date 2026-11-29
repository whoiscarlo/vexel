import { describe, expect, it } from "vitest";
import { toPersonRows } from "./people";

describe("toPersonRows", () => {
  it("puts you first and marks muted and speaking", () => {
    const local = { identity: "darknyte", name: "Darknyte", isSpeaking: false, isMicrophoneEnabled: false };
    const remote = { identity: "k007", name: "K007", isSpeaking: true, isMicrophoneEnabled: true };
    expect(toPersonRows(local, [remote])).toEqual([
      { key: "darknyte", label: "Darknyte (you)", isSpeaking: false, isMuted: true },
      { key: "k007", label: "K007", isSpeaking: true, isMuted: false },
    ]);
  });

  it("falls back to the identity when there is no name", () => {
    const local = { identity: "darknyte", name: "", isSpeaking: false, isMicrophoneEnabled: true };
    expect(toPersonRows(local, [])[0].label).toBe("darknyte (you)");
  });
});

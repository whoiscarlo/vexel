import { describe, expect, it } from "vitest";
import type { PastCall } from "../../../models/api.model";
import { getRefreshMs, toCallStatus, toPastCallRow } from "./rows";

const getPastCall = (status: string, files: string[] = []): PastCall => {
  return { id: "2026-10-23_0809", status, startedAt: "2026-10-23T08:09:01+02:00", minutes: 16, files, notesError: "" };
};

describe("toCallStatus", () => {
  it("keeps known statuses and marks anything new as unknown", () => {
    expect(toCallStatus("notes-done")).toBe("notes-done");
    expect(toCallStatus("archived")).toBe("unknown");
    expect(toCallStatus("")).toBe("unknown");
  });
});

describe("toPastCallRow", () => {
  it("labels, tones and links a finished call", () => {
    const row = toPastCallRow(getPastCall("notes-done", ["darknyte.m4a", "note.md"]));
    expect(row.statusLabel).toBe("Notes ready");
    expect(row.statusTone).toBe("good");
    expect(row.minutesText).toBe("16 min");
    expect(row.canRetryNotes).toBe(false);
    expect(row.files).toEqual([
      { name: "darknyte.m4a", url: "/api/calls/2026-10-23_0809/files/darknyte.m4a" },
      { name: "note.md", url: "/api/calls/2026-10-23_0809/files/note.md" },
    ]);
  });

  it("offers a retry only for failed notes", () => {
    expect(toPastCallRow(getPastCall("notes-failed")).canRetryNotes).toBe(true);
    expect(toPastCallRow(getPastCall("notes-failed")).statusTone).toBe("bad");
  });

  it("shows a dash for an unknown status and a bad date", () => {
    const row = toPastCallRow({ ...getPastCall("archived"), startedAt: "not a date" });
    expect(row.statusLabel).toBe("-");
    expect(row.dateText).toBe("-");
  });

  it("encodes file names in links", () => {
    const row = toPastCallRow(getPastCall("notes-done", ["a b.m4a"]));
    expect(row.files[0].url).toBe("/api/calls/2026-10-23_0809/files/a%20b.m4a");
  });
});

describe("getRefreshMs", () => {
  it("refreshes while a call is still changing", () => {
    expect(getRefreshMs([getPastCall("notes-done"), getPastCall("notes-running")], false)).toBe(15_000);
  });

  it("stops once every call is settled", () => {
    expect(getRefreshMs([getPastCall("notes-done"), getPastCall("notes-failed")], false)).toBe(false);
    expect(getRefreshMs([], false)).toBe(false);
    expect(getRefreshMs(undefined, false)).toBe(false);
  });

  it("tries again after a failed load", () => {
    expect(getRefreshMs(undefined, true)).toBe(15_000);
  });
});

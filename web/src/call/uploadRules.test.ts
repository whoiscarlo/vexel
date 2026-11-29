import { describe, expect, it } from "vitest";
import { getDropReason, getNextRetryMs, getUploadOutcome, getUploadStatusText } from "./uploadRules";

describe("getUploadOutcome", () => {
  it("saves on any 2xx", () => {
    expect(getUploadOutcome(200)).toBe("saved");
    expect(getUploadOutcome(201)).toBe("saved");
    expect(getUploadOutcome(204)).toBe("saved");
  });

  it("drops what can never succeed", () => {
    for (const status of [400, 404, 409, 410, 413]) {
      expect(getUploadOutcome(status)).toBe("dropped");
    }
  });

  it("keeps the upload when logged out", () => {
    expect(getUploadOutcome(401)).toBe("loggedOut");
  });

  it("retries everything else", () => {
    for (const status of [403, 429, 500, 502, 507]) {
      expect(getUploadOutcome(status)).toBe("retry");
    }
  });
});

describe("getDropReason", () => {
  it("names the reason for each dropped status", () => {
    expect(getDropReason(410)).toBe("the call had already ended");
    expect(getDropReason(500)).toBe("the server answered 500");
  });
});

describe("getUploadStatusText", () => {
  it("is empty with nothing waiting and no problem", () => {
    expect(getUploadStatusText(0, "")).toBe("");
  });

  it("uses one chunk and many chunks", () => {
    expect(getUploadStatusText(1, "")).toBe("Uploading 1 chunk…");
    expect(getUploadStatusText(3, "Can't reach the server, retrying.")).toBe(
      "Uploading 3 chunks… Can't reach the server, retrying.",
    );
  });

  it("still shows a problem once the queue is empty", () => {
    expect(getUploadStatusText(0, "A voice chunk (4) was not saved: it was too large.")).toBe(
      "A voice chunk (4) was not saved: it was too large.",
    );
  });
});

describe("getNextRetryMs", () => {
  it("doubles up to the limit", () => {
    expect(getNextRetryMs(1000, 30_000)).toBe(2000);
    expect(getNextRetryMs(16_000, 30_000)).toBe(30_000);
  });
});

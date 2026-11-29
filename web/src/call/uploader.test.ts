import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SegmentKey } from "../models/api.model";

const putChunk = vi.fn();
const putSegmentStart = vi.fn();
vi.mock("./api", () => ({ putChunk, putSegmentStart }));

const SEGMENT: SegmentKey = { callId: "2026-10-23_0809", kind: "audio", segmentId: "1792735742547" };

const getAnswer = (status: number): Response => {
  return new Response(null, { status });
};

// A fresh copy each test: the queue lives in the module.
const loadUploader = async (): Promise<typeof import("./uploader")> => {
  vi.resetModules();
  return import("./uploader");
};

describe("uploader", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    putChunk.mockReset();
    putSegmentStart.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends the start before the chunks, in order, and empties", async () => {
    const uploader = await loadUploader();
    const sent: string[] = [];
    putSegmentStart.mockImplementation(async () => {
      sent.push("start");
      return getAnswer(200);
    });
    putChunk.mockImplementation(async (_segment: SegmentKey, chunkNumber: number) => {
      sent.push(`chunk ${chunkNumber}`);
      return getAnswer(200);
    });
    uploader.enqueueSegmentStart(SEGMENT, 1792735742547, "audio/webm");
    uploader.enqueueChunk(SEGMENT, 1, new Blob(["a"]));
    uploader.enqueueChunk(SEGMENT, 2, new Blob(["b"]));
    await vi.runAllTimersAsync();
    expect(sent).toEqual(["start", "chunk 1", "chunk 2"]);
    expect(uploader.totalWaitingUploads()).toBe(0);
    expect(uploader.lastUploadProblem()).toBe("");
  });

  it("retries a server error after a second, then clears the problem", async () => {
    const uploader = await loadUploader();
    putChunk.mockResolvedValueOnce(getAnswer(500)).mockResolvedValueOnce(getAnswer(200));
    uploader.enqueueChunk(SEGMENT, 1, new Blob(["a"]));
    await vi.advanceTimersByTimeAsync(10);
    expect(uploader.lastUploadProblem()).toBe("The server answered 500, retrying.");
    expect(uploader.totalWaitingUploads()).toBe(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(putChunk).toHaveBeenCalledTimes(2);
    expect(uploader.totalWaitingUploads()).toBe(0);
    expect(uploader.lastUploadProblem()).toBe("");
  });

  it("drops a chunk the server can never take, says so, and moves on", async () => {
    const uploader = await loadUploader();
    putChunk.mockResolvedValueOnce(getAnswer(409)).mockResolvedValueOnce(getAnswer(200));
    uploader.enqueueChunk(SEGMENT, 1, new Blob(["a"]));
    uploader.enqueueChunk(SEGMENT, 2, new Blob(["b"]));
    await vi.runAllTimersAsync();
    expect(putChunk).toHaveBeenCalledTimes(2);
    expect(uploader.totalWaitingUploads()).toBe(0);
  });

  it("keeps a chunk while logged out, and says why", async () => {
    const uploader = await loadUploader();
    putChunk.mockResolvedValue(getAnswer(401));
    uploader.enqueueChunk(SEGMENT, 1, new Blob(["a"]));
    await vi.advanceTimersByTimeAsync(10);
    expect(uploader.totalWaitingUploads()).toBe(1);
    expect(uploader.lastUploadProblem()).toBe("Logged out, so uploads are waiting. Log in again in another tab.");
  });

  it("keeps a chunk when the server can't be reached", async () => {
    const uploader = await loadUploader();
    putChunk.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(getAnswer(200));
    uploader.enqueueChunk(SEGMENT, 1, new Blob(["a"]));
    await vi.advanceTimersByTimeAsync(10);
    expect(uploader.lastUploadProblem()).toBe("Can't reach the server, retrying.");
    await vi.runAllTimersAsync();
    expect(uploader.totalWaitingUploads()).toBe(0);
  });

  it("counts only chunk bytes as queued, and waitForUploads ends when empty", async () => {
    const uploader = await loadUploader();
    let answerNow: (response: Response) => void = () => undefined;
    putChunk.mockImplementation(() => new Promise<Response>((resolve) => (answerNow = resolve)));
    putSegmentStart.mockResolvedValue(getAnswer(200));
    uploader.enqueueChunk(SEGMENT, 1, new Blob(["12345"]));
    expect(uploader.getQueuedBytes()).toBe(5);
    let isDone = false;
    void uploader.waitForUploads().then(() => (isDone = true));
    await vi.advanceTimersByTimeAsync(500);
    expect(isDone).toBe(false);
    answerNow(getAnswer(200));
    await vi.advanceTimersByTimeAsync(500);
    expect(isDone).toBe(true);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

const enqueueChunk = vi.fn();
const enqueueSegmentStart = vi.fn();
const getQueuedBytes = vi.fn(() => 0);
vi.mock("./uploader", () => ({ enqueueChunk, enqueueSegmentStart, getQueuedBytes }));
vi.mock("./clock", () => ({ getServerNowMs: () => 1_792_735_742_547 }));

// A MediaRecorder stand-in the test drives by hand: it hands over pieces and
// stops when told to.
class FakeRecorder extends EventTarget {
  static all: FakeRecorder[] = [];
  static isTypeSupported = (): boolean => {
    return true;
  };
  state: "inactive" | "recording" = "inactive";

  constructor() {
    super();
    FakeRecorder.all.push(this);
  }

  start(): void {
    this.state = "recording";
  }

  stop(): void {
    this.state = "inactive";
  }

  handOver(size: number): void {
    const event = new Event("dataavailable");
    Object.defineProperty(event, "data", { value: new Blob(["x".repeat(size)]) });
    this.dispatchEvent(event);
  }

  finishStopping(): void {
    this.dispatchEvent(new Event("stop"));
  }
}

class FakeStream {}

const loadRecorder = async (): Promise<typeof import("./recorder")> => {
  vi.resetModules();
  return import("./recorder");
};

const getTrack = (): MediaStreamTrack => {
  const track: unknown = { id: crypto.randomUUID() };
  return track as MediaStreamTrack;
};

describe("recorder", () => {
  beforeEach(() => {
    FakeRecorder.all = [];
    enqueueChunk.mockReset();
    enqueueSegmentStart.mockReset();
    getQueuedBytes.mockReturnValue(0);
    vi.stubGlobal("MediaRecorder", FakeRecorder);
    vi.stubGlobal("MediaStream", FakeStream);
  });

  it("numbers chunks without gaps, skipping empty pieces", async () => {
    const recorder = await loadRecorder();
    recorder.startSegment("2026-10-23_0809", "audio", getTrack());
    const fake = FakeRecorder.all[0];
    fake.handOver(3);
    fake.handOver(0);
    fake.handOver(5);
    const chunkNumbers = enqueueChunk.mock.calls.map((call) => call[1]);
    expect(chunkNumbers).toEqual([1, 2]);
  });

  it("queues the segment start before any chunk", async () => {
    const recorder = await loadRecorder();
    recorder.startSegment("2026-10-23_0809", "audio", getTrack());
    expect(enqueueSegmentStart).toHaveBeenCalledWith(
      { callId: "2026-10-23_0809", kind: "audio", segmentId: "1792735742547" },
      1_792_735_742_547,
      "audio/webm;codecs=opus",
    );
  });

  it("gives two segments started in the same millisecond different ids", async () => {
    const recorder = await loadRecorder();
    recorder.startSegment("2026-10-23_0809", "audio", getTrack());
    recorder.startSegment("2026-10-23_0809", "audio", getTrack());
    const segmentIds = enqueueSegmentStart.mock.calls.map((call) => call[0].segmentId);
    expect(segmentIds).toEqual(["1792735742547", "1792735742548"]);
  });

  it("waits for a stopped recorder's last piece", async () => {
    const recorder = await loadRecorder();
    const track = getTrack();
    recorder.startSegment("2026-10-23_0809", "audio", track);
    expect(recorder.isRecording()).toBe(true);
    recorder.stopSegment(track);
    expect(recorder.isRecording()).toBe(false);
    let isStopped = false;
    void recorder.waitForRecordersToStop().then(() => (isStopped = true));
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(isStopped).toBe(false);
    FakeRecorder.all[0].finishStopping();
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(isStopped).toBe(true);
  });

  it("refuses to start the screen when uploads are 200 MB behind", async () => {
    const recorder = await loadRecorder();
    getQueuedBytes.mockReturnValue(201 * 1024 * 1024);
    expect(() => recorder.startSegment("2026-10-23_0809", "screen", getTrack())).toThrow("uploads are too far behind");
    expect(() => recorder.startSegment("2026-10-23_0809", "audio", getTrack())).not.toThrow();
  });

  it("pauses the screen once uploads fall 200 MB behind, and says so", async () => {
    const recorder = await loadRecorder();
    recorder.startSegment("2026-10-23_0809", "screen", getTrack());
    getQueuedBytes.mockReturnValue(201 * 1024 * 1024);
    FakeRecorder.all[0].handOver(10);
    expect(recorder.isScreenPausedForBacklog()).toBe(true);
    expect(recorder.getRecordingLightText(true)).toContain("screen is paused");
  });
});

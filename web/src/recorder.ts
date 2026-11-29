// Records this browser's own tracks: the mic, and the screen while sharing.
// The other person's audio is never recorded here; their browser does that.
// Every recording is a new segment, because only a recording's first chunk
// holds the WebM header.

import type { RecordingKind, SegmentKey } from "./api.ts";
import { getServerNowMs } from "./clock.ts";
import { enqueueChunk, enqueueSegmentStart, getQueuedBytes } from "./uploader.ts";

const audioMimeTypes = ["audio/webm;codecs=opus", "audio/webm"];
const screenMimeTypes = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
const chunkMs = 5000;
const audioBitsPerSecond = 128_000;
const screenBitsPerSecond = 2_500_000;
// Past this much waiting to upload, the screen stops being recorded so the tab
// can't run out of memory in a long outage. Voice (about 60 MB an hour) keeps going.
const screenBacklogLimitBytes = 200 * 1024 * 1024;

type Recording = { recorder: MediaRecorder; segment: SegmentKey; kind: RecordingKind };

const recordings = new Map<MediaStreamTrack, Recording>();
// Recorders told to stop that haven't handed over their last chunk yet.
const stoppingRecorders = new Set<MediaRecorder>();
// The last start time used per call and kind, so two segments never share an id.
const lastStartedAtMs = new Map<string, number>();
let recordingLight: HTMLElement | null = null;
let isScreenPausedForBacklog = false;

export function startSegment(callId: string, kind: RecordingKind, track: MediaStreamTrack): void {
  if (recordings.has(track)) {
    return;
  }
  if (kind === "screen" && getQueuedBytes() > screenBacklogLimitBytes) {
    throw new Error("uploads are too far behind to record the screen; voice is still recorded");
  }
  const mimeType = getMimeType(kind);
  const startedAtMs = getUniqueStartMs(callId, kind);
  const segment: SegmentKey = { callId, kind, segmentId: String(startedAtMs) };
  const recorder = createRecorder(kind, track, mimeType, segment);

  // The start goes in the queue first, so the server has it before chunk 1.
  enqueueSegmentStart(segment, startedAtMs, mimeType);
  recorder.start(chunkMs);
  recordings.set(track, { recorder, segment, kind });
  if (kind === "screen") {
    isScreenPausedForBacklog = false;
  }
  renderRecordingLight();
}

// recorder.stop() hands over the last few seconds as one more chunk.
export function stopSegment(track: MediaStreamTrack): void {
  const recording = recordings.get(track);
  if (recording === undefined) {
    return;
  }
  recordings.delete(track);
  if (recording.recorder.state !== "inactive") {
    stoppingRecorders.add(recording.recorder);
    recording.recorder.stop();
  }
  renderRecordingLight();
}

export function stopAllSegments(): void {
  isScreenPausedForBacklog = false;
  for (const track of [...recordings.keys()]) {
    stopSegment(track);
  }
}

export function isRecording(): boolean {
  return recordings.size > 0;
}

// Resolves once every stopped recorder has handed over its last chunk, so the
// upload queue is complete. Polls, because MediaRecorder has no promise to await.
export async function waitForRecordersToStop(): Promise<void> {
  while (stoppingRecorders.size > 0) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

export function setRecordingLight(element: HTMLElement | null): void {
  recordingLight = element;
  renderRecordingLight();
}

function createRecorder(kind: RecordingKind, track: MediaStreamTrack, mimeType: string, segment: SegmentKey): MediaRecorder {
  const stream = new MediaStream([track]);
  const options: MediaRecorderOptions =
    kind === "audio" ? { mimeType, audioBitsPerSecond } : { mimeType, videoBitsPerSecond: screenBitsPerSecond };
  const recorder = new MediaRecorder(stream, options);

  // Numbers stay gapless: the notes worker stops joining at the first missing
  // number, so an empty piece (Chrome sends one on stop sometimes) uses none.
  let nextChunkNumber = 1;
  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size === 0) {
      return;
    }
    enqueueChunk(segment, nextChunkNumber, event.data);
    nextChunkNumber++;
    if (kind === "screen" && getQueuedBytes() > screenBacklogLimitBytes) {
      pauseScreenForBacklog(track);
    }
  });
  // Also fires when the track ends by itself (a device unplugged), which the
  // room may never hear about; the light must not stay on for a dead recording.
  recorder.addEventListener("stop", () => {
    stoppingRecorders.delete(recorder);
    if (recordings.get(track)?.recorder === recorder) {
      recordings.delete(track);
    }
    renderRecordingLight();
  });
  return recorder;
}

function pauseScreenForBacklog(track: MediaStreamTrack): void {
  isScreenPausedForBacklog = true;
  stopSegment(track);
}

function getUniqueStartMs(callId: string, kind: RecordingKind): number {
  const key = `${callId}/${kind}`;
  const previousMs = lastStartedAtMs.get(key) ?? 0;
  const startedAtMs = Math.max(getServerNowMs(), previousMs + 1);
  lastStartedAtMs.set(key, startedAtMs);
  return startedAtMs;
}

function renderRecordingLight(): void {
  if (recordingLight === null) {
    return;
  }
  recordingLight.hidden = !isRecording();
  recordingLight.textContent = isScreenPausedForBacklog
    ? "Recording voice only: the screen is paused because uploads are behind"
    : "Recording";
}

function getMimeType(kind: RecordingKind): string {
  const candidates = kind === "audio" ? audioMimeTypes : screenMimeTypes;
  const supported = candidates.find((mimeType) => MediaRecorder.isTypeSupported(mimeType));
  if (supported === undefined) {
    throw new Error(`This browser can't record ${kind} as WebM`);
  }
  return supported;
}

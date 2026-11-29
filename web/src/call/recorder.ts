/* Records this browser's own tracks: the mic, and the screen while sharing.
 * The other person's audio is never recorded here; their browser does that.
 * Every recording is a new segment, because only a recording's first chunk
 * holds the WebM header. */

import { createSignal, type Accessor } from "solid-js";
import type { RecordingKind, SegmentKey } from "../models/api.model";
import { getServerNowMs } from "./clock";
import { enqueueChunk, enqueueSegmentStart, getQueuedBytes } from "./uploader";

const AUDIO_MIME_TYPES = ["audio/webm;codecs=opus", "audio/webm"];
const SCREEN_MIME_TYPES = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
const CHUNK_MS = 5000;
const AUDIO_BITS_PER_SECOND = 128_000;
const SCREEN_BITS_PER_SECOND = 2_500_000;
const STOP_POLL_MS = 100;
// Past this much waiting to upload, the screen stops being recorded so the tab
// can't run out of memory in a long outage. Voice (about 60 MB an hour) keeps going.
const SCREEN_BACKLOG_LIMIT_BYTES = 200 * 1024 * 1024;

interface Recording {
  recorder: MediaRecorder;
  segment: SegmentKey;
  kind: RecordingKind;
}

const recordings = new Map<MediaStreamTrack, Recording>();
// Recorders told to stop that haven't handed over their last chunk yet.
const stoppingRecorders = new Set<MediaRecorder>();
// The last start time used per call and kind, so two segments never share an id.
const lastStartedAtMs = new Map<string, number>();

const [isRecordingNow, setIsRecordingNow] = createSignal(false);
const [isScreenPaused, setIsScreenPaused] = createSignal(false);

// For the Recording light.
export const isRecording: Accessor<boolean> = isRecordingNow;
export const isScreenPausedForBacklog: Accessor<boolean> = isScreenPaused;

export const getRecordingLightText = (isPaused: boolean): string => {
  if (isPaused) {
    return "Recording voice only: the screen is paused because uploads are behind";
  }
  return "Recording";
};

const refreshIsRecording = (): void => {
  setIsRecordingNow(recordings.size > 0);
};

const getMimeType = (kind: RecordingKind): string => {
  const candidates = kind === "audio" ? AUDIO_MIME_TYPES : SCREEN_MIME_TYPES;
  const supported = candidates.find((mimeType) => MediaRecorder.isTypeSupported(mimeType));
  if (supported === undefined) {
    throw new Error(`This browser can't record ${kind} as WebM`);
  }
  return supported;
};

const getUniqueStartMs = (callId: string, kind: RecordingKind): number => {
  const key = `${callId}/${kind}`;
  const previousMs = lastStartedAtMs.get(key) ?? 0;
  const startedAtMs = Math.max(getServerNowMs(), previousMs + 1);
  lastStartedAtMs.set(key, startedAtMs);
  return startedAtMs;
};

const getRecorderOptions = (kind: RecordingKind, mimeType: string): MediaRecorderOptions => {
  if (kind === "audio") {
    return { mimeType, audioBitsPerSecond: AUDIO_BITS_PER_SECOND };
  }
  return { mimeType, videoBitsPerSecond: SCREEN_BITS_PER_SECOND };
};

// recorder.stop() hands over the last few seconds as one more chunk.
export const stopSegment = (track: MediaStreamTrack): void => {
  const recording = recordings.get(track);
  if (recording === undefined) {
    return;
  }
  recordings.delete(track);
  if (recording.recorder.state !== "inactive") {
    stoppingRecorders.add(recording.recorder);
    recording.recorder.stop();
  }
  refreshIsRecording();
};

const pauseScreenForBacklog = (track: MediaStreamTrack): void => {
  setIsScreenPaused(true);
  stopSegment(track);
};

const createRecorder = (kind: RecordingKind, track: MediaStreamTrack, mimeType: string, segment: SegmentKey): MediaRecorder => {
  const stream = new MediaStream([track]);
  const options = getRecorderOptions(kind, mimeType);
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
    if (kind === "screen" && getQueuedBytes() > SCREEN_BACKLOG_LIMIT_BYTES) {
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
    refreshIsRecording();
  });
  return recorder;
};

export const startSegment = (callId: string, kind: RecordingKind, track: MediaStreamTrack): void => {
  if (recordings.has(track)) {
    return;
  }
  if (kind === "screen" && getQueuedBytes() > SCREEN_BACKLOG_LIMIT_BYTES) {
    throw new Error("uploads are too far behind to record the screen; voice is still recorded");
  }
  const mimeType = getMimeType(kind);
  const startedAtMs = getUniqueStartMs(callId, kind);
  const segment: SegmentKey = { callId, kind, segmentId: String(startedAtMs) };
  const recorder = createRecorder(kind, track, mimeType, segment);

  // The start goes in the queue first, so the server has it before chunk 1.
  enqueueSegmentStart(segment, startedAtMs, mimeType);
  recorder.start(CHUNK_MS);
  recordings.set(track, { recorder, segment, kind });
  if (kind === "screen") {
    setIsScreenPaused(false);
  }
  refreshIsRecording();
};

export const stopAllSegments = (): void => {
  setIsScreenPaused(false);
  for (const track of [...recordings.keys()]) {
    stopSegment(track);
  }
};

// Resolves once every stopped recorder has handed over its last chunk, so the
// upload queue is complete. Polls, because MediaRecorder has no promise to await.
export const waitForRecordersToStop = async (): Promise<void> => {
  while (stoppingRecorders.size > 0) {
    await new Promise((resolve) => setTimeout(resolve, STOP_POLL_MS));
  }
};

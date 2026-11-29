/* One queue of uploads, sent in order, one at a time. A chunk stays in memory
 * until the server answers 2xx, so a dropped connection loses nothing. Sending
 * the same chunk twice is safe: the server accepts identical bytes again. */

import { createSignal, type Accessor } from "solid-js";
import type { SegmentKey } from "../models/api.model";
import { putChunk, putSegmentStart } from "./api";
import { getDropReason, getNextRetryMs, getUploadOutcome } from "./uploadRules";

type Upload =
  | { type: "start"; segment: SegmentKey; startedAtMs: number; mimeType: string }
  | { type: "chunk"; segment: SegmentKey; chunkNumber: number; body: Blob };

const FIRST_RETRY_MS = 1000;
const MAX_RETRY_MS = 30_000;
const WAIT_POLL_MS = 250;

// shortcut: a plain array, mutated in place; the queue can hold hundreds of MB
// of chunks, and copying it on every push would cost more than it protects.
const queue: Upload[] = [];
let isSending = false;
let retryMs = FIRST_RETRY_MS;

const [totalWaiting, setTotalWaiting] = createSignal(0);
const [lastProblem, setLastProblem] = createSignal("");

// Read-only views of the queue, for the status line.
export const totalWaitingUploads: Accessor<number> = totalWaiting;
export const lastUploadProblem: Accessor<string> = lastProblem;

const waitMs = (durationMs: number): Promise<void> => {
  return new Promise((resolve) => setTimeout(resolve, durationMs));
};

const refreshTotalWaiting = (): void => {
  setTotalWaiting(queue.length);
};

const getUploadName = (upload: Upload): string => {
  const kindName = upload.segment.kind === "audio" ? "voice" : "screen";
  if (upload.type === "start") {
    return `${kindName} recording start`;
  }
  return `${kindName} chunk (${upload.chunkNumber})`;
};

const getUploadResponse = async (upload: Upload): Promise<Response> => {
  if (upload.type === "start") {
    return putSegmentStart(upload.segment, upload.startedAtMs, upload.mimeType);
  }
  return putChunk(upload.segment, upload.chunkNumber, upload.body);
};

// True when the upload is finished with: saved, or refused for good.
const sendUpload = async (upload: Upload): Promise<boolean> => {
  let response: Response;
  try {
    response = await getUploadResponse(upload);
  } catch {
    // Also a timed out attempt (each upload gets 30 s).
    setLastProblem("Can't reach the server, retrying.");
    return false;
  }
  const outcome = getUploadOutcome(response.status);
  if (outcome === "saved") {
    setLastProblem("");
    return true;
  }
  if (outcome === "dropped") {
    setLastProblem(`A ${getUploadName(upload)} was not saved: ${getDropReason(response.status)}.`);
    return true;
  }
  if (outcome === "loggedOut") {
    setLastProblem("Logged out, so uploads are waiting. Log in again in another tab.");
    return false;
  }
  setLastProblem(`The server answered ${response.status}, retrying.`);
  return false;
};

const sendQueue = async (): Promise<void> => {
  if (isSending) {
    return;
  }
  isSending = true;
  refreshTotalWaiting();
  while (queue.length > 0) {
    const isDone = await sendUpload(queue[0]);
    if (isDone) {
      queue.shift();
      retryMs = FIRST_RETRY_MS;
    } else {
      await waitMs(retryMs);
      retryMs = getNextRetryMs(retryMs, MAX_RETRY_MS);
    }
    refreshTotalWaiting();
  }
  isSending = false;
  refreshTotalWaiting();
};

export const enqueueSegmentStart = (segment: SegmentKey, startedAtMs: number, mimeType: string): void => {
  queue.push({ type: "start", segment, startedAtMs, mimeType });
  refreshTotalWaiting();
  void sendQueue();
};

export const enqueueChunk = (segment: SegmentKey, chunkNumber: number, body: Blob): void => {
  queue.push({ type: "chunk", segment, chunkNumber, body });
  refreshTotalWaiting();
  void sendQueue();
};

export const getQueuedBytes = (): number => {
  let totalBytes = 0;
  for (const upload of queue) {
    if (upload.type === "chunk") {
      totalBytes += upload.body.size;
    }
  }
  return totalBytes;
};

// Resolves when nothing is left to send. Log out waits on this, because after
// logging out every queued chunk would be refused as 401 until it was too late.
export const waitForUploads = async (): Promise<void> => {
  while (queue.length > 0) {
    await waitMs(WAIT_POLL_MS);
  }
};

// Warns before closing the tab while chunks are still waiting. Called once from
// index.tsx, so loading this file (in a test) touches no window.
export const watchForUnsavedUploads = (): void => {
  window.addEventListener("beforeunload", (event) => {
    if (queue.length > 0) {
      event.preventDefault();
    }
  });
};

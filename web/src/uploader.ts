// One queue of uploads, sent in order, one at a time. A chunk stays in memory
// until the server answers 2xx, so a dropped connection loses nothing. Sending
// the same chunk twice is safe: the server accepts identical bytes again.

import { putChunk, putSegmentStart, type SegmentKey } from "./api.ts";

type Upload =
  | { type: "start"; segment: SegmentKey; startedAtMs: number; mimeType: string }
  | { type: "chunk"; segment: SegmentKey; chunkNumber: number; body: Blob };

const firstRetryMs = 1000;
const maxRetryMs = 30_000;

// Statuses where sending again can never work, so the upload is dropped and shown.
const droppedStatuses = new Map<number, string>([
  [400, "the server refused it as malformed"],
  [404, "the call no longer exists"],
  [409, "a different copy was already saved"],
  [410, "the call had already ended"],
  [413, "it was too large"],
]);

const queue: Upload[] = [];
let isSending = false;
let retryMs = firstRetryMs;
let lastProblem = "";

window.addEventListener("beforeunload", (event) => {
  if (getTotalWaiting() > 0) {
    event.preventDefault();
  }
});

export function enqueueSegmentStart(segment: SegmentKey, startedAtMs: number, mimeType: string): void {
  queue.push({ type: "start", segment, startedAtMs, mimeType });
  void sendQueue();
}

export function enqueueChunk(segment: SegmentKey, chunkNumber: number, body: Blob): void {
  queue.push({ type: "chunk", segment, chunkNumber, body });
  void sendQueue();
}

export function getTotalWaiting(): number {
  return queue.length;
}

export function getQueuedBytes(): number {
  let totalBytes = 0;
  for (const upload of queue) {
    if (upload.type === "chunk") {
      totalBytes += upload.body.size;
    }
  }
  return totalBytes;
}

// Resolves when nothing is left to send. Log out waits on this, because after
// logging out every queued chunk would be refused as 401 until it was too late.
export async function waitForUploads(): Promise<void> {
  while (queue.length > 0) {
    await waitMs(250);
  }
}

async function sendQueue(): Promise<void> {
  if (isSending) {
    return;
  }
  isSending = true;
  renderUploadStatus();
  while (queue.length > 0) {
    const upload = queue[0];
    const isDone = await sendUpload(upload);
    if (isDone) {
      queue.shift();
      retryMs = firstRetryMs;
    } else {
      await waitMs(retryMs);
      retryMs = Math.min(retryMs * 2, maxRetryMs);
    }
    renderUploadStatus();
  }
  isSending = false;
  renderUploadStatus();
}

// True when the upload is finished with: saved, or refused for good.
async function sendUpload(upload: Upload): Promise<boolean> {
  let response: Response;
  try {
    response = await getUploadResponse(upload);
  } catch {
    // Also a timed out attempt (api.ts gives each upload 30 s).
    lastProblem = "Can't reach the server, retrying.";
    return false;
  }
  if (response.ok) {
    lastProblem = "";
    return true;
  }
  const dropReason = droppedStatuses.get(response.status);
  if (dropReason !== undefined) {
    lastProblem = `A ${getUploadName(upload)} was not saved: ${dropReason}.`;
    return true;
  }
  if (response.status === 401) {
    lastProblem = "Logged out, so uploads are waiting. Log in again in another tab.";
    return false;
  }
  lastProblem = `The server answered ${response.status}, retrying.`;
  return false;
}

async function getUploadResponse(upload: Upload): Promise<Response> {
  if (upload.type === "start") {
    return putSegmentStart(upload.segment, upload.startedAtMs, upload.mimeType);
  }
  return putChunk(upload.segment, upload.chunkNumber, upload.body);
}

function getUploadName(upload: Upload): string {
  const kindName = upload.segment.kind === "audio" ? "voice" : "screen";
  if (upload.type === "start") {
    return `${kindName} recording start`;
  }
  return `${kindName} chunk (${upload.chunkNumber})`;
}

// The status line lives in index.html, outside #app, so it stays visible after
// leaving a call while the last chunks are still going up.
function renderUploadStatus(): void {
  const status = document.querySelector<HTMLElement>("#upload-status");
  if (status === null) {
    return;
  }
  const totalWaiting = getTotalWaiting();
  const waitingText = totalWaiting > 0 ? `Uploading ${totalWaiting} ${totalWaiting === 1 ? "chunk" : "chunks"}…` : "";
  const text = [waitingText, lastProblem].filter((part) => part !== "").join(" ");
  status.textContent = text;
  status.hidden = text === "";
}

function waitMs(durationMs: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, durationMs));
}

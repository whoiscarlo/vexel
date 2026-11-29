// What each upload answer means. Pure, so the rules have a test.

import { UNAUTHORIZED_STATUS } from "../api/fetch";

export type UploadOutcome = "saved" | "dropped" | "loggedOut" | "retry";

type DroppedStatus = 400 | 404 | 409 | 410 | 413;

// Statuses where sending again can never work, so the upload is dropped and shown.
const DROP_REASON: Record<DroppedStatus, string> = {
  400: "the server refused it as malformed",
  404: "the call no longer exists",
  409: "a different copy was already saved",
  410: "the call had already ended",
  413: "it was too large",
};

const isDroppedStatus = (status: number): status is DroppedStatus => {
  return status in DROP_REASON;
};

export const getUploadOutcome = (status: number): UploadOutcome => {
  if (status >= 200 && status < 300) {
    return "saved";
  }
  if (isDroppedStatus(status)) {
    return "dropped";
  }
  if (status === UNAUTHORIZED_STATUS) {
    return "loggedOut";
  }
  return "retry";
};

export const getDropReason = (status: number): string => {
  if (isDroppedStatus(status)) {
    return DROP_REASON[status];
  }
  return `the server answered ${status}`;
};

export const getUploadStatusText = (totalWaiting: number, problem: string): string => {
  const chunkWord = totalWaiting === 1 ? "chunk" : "chunks";
  const waitingText = totalWaiting > 0 ? `Uploading ${totalWaiting} ${chunkWord}…` : "";
  const parts = [waitingText, problem].filter((part) => part !== "");
  return parts.join(" ");
};

// Each failed try waits twice as long as the last, up to a limit.
export const getNextRetryMs = (retryMs: number, maxRetryMs: number): number => {
  return Math.min(retryMs * 2, maxRetryMs);
};

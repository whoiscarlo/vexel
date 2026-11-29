import type { PastCall } from "../../../models/api.model";
import type { CallStatus, FileLink, PastCallRow, StatusTone } from "../../../models/ui.model";
import { getFileUrl } from "./api";

const REFRESH_MS = 15_000;

const KNOWN_STATUSES: readonly CallStatus[] = ["recording", "complete", "notes-running", "notes-done", "notes-failed"];

const STATUS_LABEL: Record<CallStatus, string> = {
  recording: "Recording",
  complete: "Waiting for notes",
  "notes-running": "Making notes",
  "notes-done": "Notes ready",
  "notes-failed": "Notes failed",
  unknown: "-",
};

const STATUS_TONE: Record<CallStatus, StatusTone> = {
  recording: "normal",
  complete: "normal",
  "notes-running": "normal",
  "notes-done": "good",
  "notes-failed": "bad",
  unknown: "normal",
};

// The statuses that change by themselves, so the list is worth refreshing.
const IS_CHANGING: Record<CallStatus, boolean> = {
  recording: true,
  complete: true,
  "notes-running": true,
  "notes-done": false,
  "notes-failed": false,
  unknown: false,
};

const isKnownStatus = (status: string): status is Exclude<CallStatus, "unknown"> => {
  return KNOWN_STATUSES.some((knownStatus) => knownStatus === status);
};

export const toCallStatus = (status: string): CallStatus => {
  if (isKnownStatus(status)) {
    return status;
  }
  return "unknown";
};

const toFileLink = (callId: string, fileName: string): FileLink => {
  return { name: fileName, url: getFileUrl(callId, fileName) };
};

const toDateText = (startedAt: string): string => {
  const started = new Date(startedAt);
  if (Number.isNaN(started.getTime())) {
    return "-";
  }
  return started.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
};

export const toPastCallRow = (pastCall: PastCall): PastCallRow => {
  const status = toCallStatus(pastCall.status);
  const files = pastCall.files.map((fileName) => toFileLink(pastCall.id, fileName));
  return {
    id: pastCall.id,
    dateText: toDateText(pastCall.startedAt),
    minutesText: `${pastCall.minutes} min`,
    statusLabel: STATUS_LABEL[status],
    statusTone: STATUS_TONE[status],
    files,
    notesError: pastCall.notesError,
    canRetryNotes: status === "notes-failed",
  };
};

const isCallChanging = (pastCall: PastCall): boolean => {
  const status = toCallStatus(pastCall.status);
  return IS_CHANGING[status];
};

/* How long until the list refreshes, or false for not at all. A failed load
 * says nothing about whether calls are still changing, so it tries again. */
export const getRefreshMs = (pastCalls: PastCall[] | undefined, isError: boolean): number | false => {
  if (isError) {
    return REFRESH_MS;
  }
  const isAnyChanging = (pastCalls ?? []).some((pastCall) => isCallChanging(pastCall));
  return isAnyChanging ? REFRESH_MS : false;
};

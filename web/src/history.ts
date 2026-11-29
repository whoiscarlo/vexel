// Past calls: one row per call with its date, length, status, downloads, and
// "Retry notes" when the notes worker failed. Refreshes while notes are being made.

import { getErrorText, getFileUrl, getPastCalls, retryNotes, type PastCall } from "./api.ts";
import { createButton, createElement } from "./dom.ts";

const refreshMs = 15_000;
// The statuses that change on their own, so the list is worth refreshing.
const changingStatuses = new Set(["recording", "complete", "notes-running"]);
// One pending refresh per list, so a "Retry notes" click doesn't start a second one.
const refreshTimers = new WeakMap<HTMLElement, number>();
// The newest request per list. An older answer arriving late doesn't draw.
const requestNumbers = new WeakMap<HTMLElement, number>();
const statusNames = new Map<string, string>([
  ["recording", "Recording"],
  ["complete", "Waiting for notes"],
  ["notes-running", "Making notes"],
  ["notes-done", "Notes ready"],
  ["notes-failed", "Notes failed"],
]);

export async function renderPastCalls(container: HTMLElement): Promise<void> {
  clearTimeout(refreshTimers.get(container));
  const requestNumber = (requestNumbers.get(container) ?? 0) + 1;
  requestNumbers.set(container, requestNumber);
  let pastCalls: PastCall[];
  try {
    pastCalls = await getPastCalls();
  } catch (error: unknown) {
    if (requestNumbers.get(container) !== requestNumber) {
      return;
    }
    const errorText = createElement("p", "error", `Can't load past calls: ${getErrorText(error)}`);
    container.replaceChildren(createElement("h2", "", "Past calls"), errorText);
    // A failure says nothing about whether calls are still changing, so try again.
    scheduleRefresh(container);
    return;
  }
  if (requestNumbers.get(container) !== requestNumber) {
    return;
  }

  const title = createElement("h2", "", "Past calls");
  if (pastCalls.length === 0) {
    container.replaceChildren(title, createElement("p", "empty", "No calls yet."));
    return;
  }
  const rows = pastCalls.map((pastCall) => createCallRow(pastCall, container));
  const list = createElement("ul", "past-calls");
  list.append(...rows);
  container.replaceChildren(title, list);

  const isChanging = pastCalls.some((pastCall) => changingStatuses.has(pastCall.status));
  if (isChanging) {
    scheduleRefresh(container);
  }
}

// Stops by itself once the list has left the page (a new screen replaced it).
function scheduleRefresh(container: HTMLElement): void {
  const timer = window.setTimeout(() => {
    if (container.isConnected) {
      void renderPastCalls(container);
    }
  }, refreshMs);
  refreshTimers.set(container, timer);
}

function createCallRow(pastCall: PastCall, container: HTMLElement): HTMLLIElement {
  const row = createElement("li", "past-call");
  const summary = createElement("div", "past-call-summary");
  const date = createElement("span", "past-call-date", getDateText(pastCall.startedAt));
  const minutes = createElement("span", "past-call-minutes", `${pastCall.minutes} min`);
  const statusName = statusNames.get(pastCall.status) ?? pastCall.status;
  const status = createElement("span", `past-call-status ${pastCall.status}`, statusName);
  summary.append(date, minutes, status);
  row.append(summary);

  if (pastCall.files.length > 0) {
    row.append(createFileLinks(pastCall));
  }
  if (pastCall.status === "notes-failed") {
    row.append(createRetry(pastCall, container));
  }
  return row;
}

function createFileLinks(pastCall: PastCall): HTMLElement {
  const links = createElement("div", "past-call-files");
  for (const fileName of pastCall.files) {
    const link = createElement("a", "file-link", fileName);
    link.href = getFileUrl(pastCall.id, fileName);
    link.download = fileName;
    links.append(link);
  }
  return links;
}

function createRetry(pastCall: PastCall, container: HTMLElement): HTMLElement {
  const retry = createElement("div", "past-call-retry");
  const reason = createElement("p", "error", pastCall.notesError);
  const retryButton = createButton("Retry notes");
  retryButton.addEventListener("click", () => void retryCallNotes(pastCall.id, retryButton, reason, container));
  retry.append(reason, retryButton);
  return retry;
}

async function retryCallNotes(callId: string, retryButton: HTMLButtonElement, reason: HTMLElement, container: HTMLElement): Promise<void> {
  retryButton.disabled = true;
  try {
    await retryNotes(callId);
    await renderPastCalls(container);
  } catch (error: unknown) {
    reason.textContent = getErrorText(error);
    retryButton.disabled = false;
  }
}

function getDateText(startedAt: string): string {
  const started = new Date(startedAt);
  return started.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

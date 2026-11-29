// Picks the screen: login when logged out, home (Join, disk warning) when logged in.

import "./style.css";
import { getErrorText, getMe, join, logout, type Me } from "./api.ts";
import { syncClock } from "./clock.ts";
import { createButton, createElement, getApp } from "./dom.ts";
import { renderPastCalls } from "./history.ts";
import { renderLogin } from "./login.ts";
import { waitForRecordersToStop } from "./recorder.ts";
import { isInCall, leaveCall, startCall } from "./room.ts";
import { waitForUploads } from "./uploader.ts";

const app = getApp();

// Counts screen changes. An async render that started before the latest change
// (a call ending while you log out) gives up instead of drawing over it.
let screenNumber = 0;

void showFirstScreen();

async function showFirstScreen(): Promise<void> {
  const startedOnScreen = ++screenNumber;
  try {
    await syncClock();
    const me = await getMe();
    if (startedOnScreen !== screenNumber) {
      return;
    }
    if (me === null) {
      showLogin();
      return;
    }
    showHome(me);
  } catch (error: unknown) {
    if (startedOnScreen === screenNumber) {
      showServerDown(error);
    }
  }
}

function showLogin(): void {
  screenNumber++;
  renderLogin(app, () => void showHomeAfterLogin());
}

async function showHomeAfterLogin(): Promise<void> {
  const startedOnScreen = ++screenNumber;
  try {
    const me = await getMe();
    if (startedOnScreen !== screenNumber) {
      return;
    }
    if (me === null) {
      showLogin();
      return;
    }
    showHome(me);
  } catch (error: unknown) {
    if (startedOnScreen === screenNumber) {
      showServerDown(error);
    }
  }
}

function showHome(me: Me): void {
  const header = createElement("header", "header");
  const title = createElement("h1", "", "Vexel");
  const who = createElement("span", "who", me.displayName);
  const logoutButton = createButton("Log out", "button quiet");
  header.append(title, who, logoutButton);

  const diskWarning = createDiskWarning(me);
  const callArea = createElement("div", "call-area");
  const joinButton = createButton("Join", "button big primary");
  joinButton.disabled = me.disk.full;
  const errorText = createElement("p", "error");
  callArea.append(joinButton, errorText);

  const pastCalls = createElement("section", "card history");
  app.replaceChildren(header, diskWarning, callArea, pastCalls);
  void renderPastCalls(pastCalls);

  joinButton.addEventListener("click", () => void joinCall(me, callArea, joinButton, errorText));
  logoutButton.addEventListener("click", () => void logOut(logoutButton));
}

async function joinCall(me: Me, callArea: HTMLElement, joinButton: HTMLButtonElement, errorText: HTMLElement): Promise<void> {
  joinButton.disabled = true;
  errorText.textContent = "";
  try {
    const pass = await join();
    await startCall(pass, me, callArea, () => void showHomeAfterLogin());
  } catch (error: unknown) {
    callArea.replaceChildren(joinButton, errorText);
    errorText.textContent = getErrorText(error);
    joinButton.disabled = false;
  }
}

// Recordings finish uploading first: once logged out, the server refuses every
// queued chunk, and by the next login the call may be past its 2 minute window.
async function logOut(logoutButton: HTMLButtonElement): Promise<void> {
  logoutButton.disabled = true;
  if (isInCall()) {
    await leaveCall();
  }
  logoutButton.textContent = "Finishing uploads…";
  await waitForRecordersToStop();
  await waitForUploads();
  try {
    await logout();
  } finally {
    showLogin();
  }
}

// The server refuses to start a call when the disk is full, so say why up front.
function createDiskWarning(me: Me): HTMLElement {
  const warning = createElement("p", "disk-warning");
  const freeGigabytes = (me.disk.freeBytes / 1e9).toFixed(1);
  if (me.disk.full) {
    warning.textContent = `The Mac's disk is full (${freeGigabytes} GB free), so calls can't be recorded. Free some space first.`;
  } else if (me.disk.low) {
    warning.textContent = `The Mac's disk is getting full (${freeGigabytes} GB free).`;
  }
  warning.hidden = !me.disk.full && !me.disk.low;
  return warning;
}

function showServerDown(error: unknown): void {
  const card = createElement("section", "card");
  const title = createElement("h1", "", "Vexel");
  const message = createElement("p", "error", `Can't reach the Vexel server: ${getErrorText(error)}`);
  const retryButton = createButton("Try again", "button primary");
  retryButton.addEventListener("click", () => void showFirstScreen());
  card.append(title, message, retryButton);
  app.replaceChildren(card);
}

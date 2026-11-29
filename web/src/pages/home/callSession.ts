/* The home screen's call, in one place: idle, joining, in a call (possibly
 * rejoining after a drop), or logging out. Every action that changes it starts
 * a new attempt; an answer that arrives for an older attempt (Back pressed
 * while Rejoin was loading, Log out while Join was loading) is dropped. Each
 * call has its own AbortController, and aborting it is how the call ends. */

import { createSignal, type Accessor } from "solid-js";
import { getErrorText } from "../../api/fetch";
import { createCallView, type CallView } from "../../call/callView";
import { stopAllSegments } from "../../call/recorder";
import { startCall, type CallHandle } from "../../call/room";
import type { JoinPass } from "../../models/api.model";
import { join } from "./api";

export type CallState =
  | { kind: "idle"; errorText: string }
  | { kind: "joining" }
  | { kind: "inCall"; view: CallView; handle: CallHandle | null; isRejoining: boolean }
  | { kind: "loggingOut" };

export type InCallState = Extract<CallState, { kind: "inCall" }>;

export interface CallSession {
  state: Accessor<CallState>;
  joinCall: () => Promise<void>;
  rejoinCall: () => Promise<void>;
  // Leave a live call, or Back from a dropped one: both end at the home screen.
  endCall: () => void;
  // Stops everything and blocks new calls; the caller then waits for uploads.
  stopForLogout: () => void;
  stopForUnmount: () => void;
}

const IDLE: CallState = { kind: "idle", errorText: "" };

export const createCallSession = (): CallSession => {
  const [state, setState] = createSignal<CallState>(IDLE);
  let attempt = 0;
  let controller: AbortController | null = null;

  const abortCall = (): void => {
    controller?.abort();
    controller = null;
  };

  // Moves on to a new attempt; anything still running for the old one gives up.
  const startAttempt = (): number => {
    attempt++;
    return attempt;
  };

  const isCurrent = (myAttempt: number): boolean => {
    return myAttempt === attempt;
  };

  const connect = async (pass: JoinPass, myAttempt: number, previous: InCallState | null): Promise<void> => {
    abortCall();
    const callController = new AbortController();
    controller = callController;
    const view = createCallView();
    setState({ kind: "inCall", view, handle: null, isRejoining: false });
    try {
      const handle = await startCall(pass, view, callController.signal);
      if (handle !== null && isCurrent(myAttempt)) {
        setState({ kind: "inCall", view, handle, isRejoining: false });
      }
    } catch (error: unknown) {
      if (!isCurrent(myAttempt) || callController.signal.aborted) {
        return;
      }
      // A failed rejoin keeps the dropped call on screen, so Rejoin can be tried again.
      if (previous !== null) {
        previous.view.setErrorText(getErrorText(error));
        setState({ ...previous, isRejoining: false });
        return;
      }
      setState({ kind: "idle", errorText: getErrorText(error) });
    }
  };

  const joinCall = async (): Promise<void> => {
    if (state().kind !== "idle") {
      return;
    }
    const myAttempt = startAttempt();
    setState({ kind: "joining" });
    let pass: JoinPass;
    try {
      pass = await join();
    } catch (error: unknown) {
      if (isCurrent(myAttempt)) {
        setState({ kind: "idle", errorText: getErrorText(error) });
      }
      return;
    }
    if (isCurrent(myAttempt)) {
      await connect(pass, myAttempt, null);
    }
  };

  // A rejoin asks the server again: the call may have ended while we were gone,
  // in which case join() starts a new one.
  const rejoinCall = async (): Promise<void> => {
    const current = state();
    if (current.kind !== "inCall" || current.isRejoining) {
      return;
    }
    const myAttempt = startAttempt();
    const rejoining: InCallState = { ...current, isRejoining: true };
    setState(rejoining);
    let pass: JoinPass;
    try {
      pass = await join();
    } catch (error: unknown) {
      if (isCurrent(myAttempt)) {
        current.view.setErrorText(getErrorText(error));
        setState({ ...current, isRejoining: false });
      }
      return;
    }
    if (isCurrent(myAttempt)) {
      await connect(pass, myAttempt, current);
    }
  };

  const endCall = (): void => {
    startAttempt();
    abortCall();
    setState(IDLE);
  };

  const stopForLogout = (): void => {
    startAttempt();
    abortCall();
    // Also catches a recording whose call never got as far as a controller.
    stopAllSegments();
    setState({ kind: "loggingOut" });
  };

  const stopForUnmount = (): void => {
    startAttempt();
    abortCall();
  };

  return { state, joinCall, rejoinCall, endCall, stopForLogout, stopForUnmount };
};

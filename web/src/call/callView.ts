import { createSignal, type Accessor, type Setter } from "solid-js";
import type { CallPhase, PersonRow } from "../models/ui.model";

/* Everything the call panel draws, as signals. room.ts writes them as LiveKit
 * events arrive; CallPanel only reads. One view per joined call. */
export interface CallView {
  phase: Accessor<CallPhase>;
  setPhase: Setter<CallPhase>;
  people: Accessor<PersonRow[]>;
  setPeople: Setter<PersonRow[]>;
  isMuted: Accessor<boolean>;
  setIsMuted: Setter<boolean>;
  isSharing: Accessor<boolean>;
  setIsSharing: Setter<boolean>;
  isSoundBlocked: Accessor<boolean>;
  setIsSoundBlocked: Setter<boolean>;
  errorText: Accessor<string>;
  setErrorText: Setter<string>;
  // The other person's audio elements, and their shared screen if any.
  remoteAudio: Accessor<HTMLMediaElement[]>;
  setRemoteAudio: Setter<HTMLMediaElement[]>;
  remoteScreen: Accessor<HTMLMediaElement | null>;
  setRemoteScreen: Setter<HTMLMediaElement | null>;
}

export const PHASE_LABEL: Record<CallPhase, string> = {
  connecting: "Connecting…",
  connected: "In the call",
  reconnecting: "Connection lost, reconnecting…",
  disconnected: "Disconnected",
};

export const createCallView = (): CallView => {
  const [phase, setPhase] = createSignal<CallPhase>("connecting");
  const [people, setPeople] = createSignal<PersonRow[]>([]);
  const [isMuted, setIsMuted] = createSignal(false);
  const [isSharing, setIsSharing] = createSignal(false);
  const [isSoundBlocked, setIsSoundBlocked] = createSignal(false);
  const [errorText, setErrorText] = createSignal("");
  const [remoteAudio, setRemoteAudio] = createSignal<HTMLMediaElement[]>([]);
  const [remoteScreen, setRemoteScreen] = createSignal<HTMLMediaElement | null>(null);
  return {
    phase,
    setPhase,
    people,
    setPeople,
    isMuted,
    setIsMuted,
    isSharing,
    setIsSharing,
    isSoundBlocked,
    setIsSoundBlocked,
    errorText,
    setErrorText,
    remoteAudio,
    setRemoteAudio,
    remoteScreen,
    setRemoteScreen,
  };
};

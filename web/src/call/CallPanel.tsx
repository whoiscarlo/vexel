import { Index, Show, type JSX } from "solid-js";
import Button from "../components/Button";
import Card from "../components/Card";
import ErrorText from "../components/ErrorText";
import type { PersonRow } from "../models/ui.model";
import { PHASE_LABEL, type CallView } from "./callView";
import { getRecordingLightText, isRecording, isScreenPausedForBacklog } from "./recorder";
import type { CallHandle } from "./room";

interface CallPanelProps {
  view: CallView;
  // Null while connecting: the call buttons wait for it.
  handle: CallHandle | null;
  isRejoining: boolean;
  onLeave: () => void;
  onRejoin: () => void;
}

const RecordingLight = (): JSX.Element => {
  return (
    <Show when={isRecording()}>
      <p class="m-0 ml-auto flex items-center gap-1.5 font-semibold text-danger">
        <span class="inline-block size-2.5 animate-blink rounded-full bg-danger" />
        {getRecordingLightText(isScreenPausedForBacklog())}
      </p>
    </Show>
  );
};

// One border class at a time: two border colors on one element is decided by
// stylesheet order, not by which one was added last.
const PersonItem = (props: { person: PersonRow }): JSX.Element => {
  const borderClass = (): string => {
    return props.person.isSpeaking ? "border-speaking" : "border-transparent";
  };
  return (
    <li class={`rounded-lg border-2 bg-page px-4 py-3 text-lg text-strong ${borderClass()}`}>
      {props.person.label}
      <Show when={props.person.isMuted}>
        <span class="text-muted"> (muted)</span>
      </Show>
    </li>
  );
};

const CallPanel = (props: CallPanelProps): JSX.Element => {
  const view = (): CallView => {
    return props.view;
  };
  const isDisconnected = (): boolean => {
    return view().phase() === "disconnected";
  };
  const isLive = (): boolean => {
    return view().phase() === "connected" || view().phase() === "reconnecting";
  };
  const hasOtherPerson = (): boolean => {
    return view().people().length > 1;
  };
  const isButtonsOff = (): boolean => {
    return isDisconnected() || props.handle === null;
  };

  return (
    <Card>
      <div class="flex items-center gap-3">
        <p class="m-0 text-muted">{PHASE_LABEL[view().phase()]}</p>
        <RecordingLight />
      </div>

      <ul class="m-0 flex list-none flex-col gap-2 p-0">
        {/* By position: rows change every time someone speaks, and there are only two. */}
        <Index each={view().people()}>{(person) => <PersonItem person={person()} />}</Index>
        <Show when={isLive() && !hasOtherPerson()}>
          <li class="rounded-lg bg-page px-4 py-3 text-lg text-muted">Waiting for the other person…</li>
        </Show>
      </ul>

      <Show when={view().isSoundBlocked()}>
        <Button variant="primary" onClick={() => void props.handle?.turnOnSound()}>
          Turn on sound
        </Button>
      </Show>
      <Show when={isDisconnected()}>
        <Button variant="primary" isDisabled={props.isRejoining} onClick={() => props.onRejoin()}>
          {props.isRejoining ? "Rejoining…" : "Rejoin"}
        </Button>
      </Show>

      <div class="flex flex-wrap gap-3">
        <Button size="big" isDisabled={isButtonsOff()} isActive={view().isMuted()} onClick={() => void props.handle?.toggleMute()}>
          {view().isMuted() ? "Unmute" : "Mute"}
        </Button>
        <Button
          size="big"
          isDisabled={isButtonsOff()}
          isActive={view().isSharing()}
          onClick={() => void props.handle?.toggleScreenShare()}
        >
          {view().isSharing() ? "Stop sharing" : "Share screen"}
        </Button>
        {/* Back also cancels a rejoin still loading. */}
        <Button size="big" variant="danger" onClick={() => props.onLeave()}>
          {isDisconnected() ? "Back" : "Leave"}
        </Button>
      </div>

      <Show when={view().isSharing()}>
        <p class="m-0 text-warning">You are sharing your screen.</p>
      </Show>
      <Show when={view().remoteScreen()} keyed>
        {(screen) => screen}
      </Show>
      <div hidden>
        <Index each={view().remoteAudio()}>{(audio) => audio()}</Index>
      </div>
      <ErrorText text={view().errorText()} />
    </Card>
  );
};

export default CallPanel;

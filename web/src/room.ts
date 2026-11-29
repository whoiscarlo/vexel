// The live call: joining the LiveKit room, hearing and seeing the other person,
// the mute, share and leave buttons, and recording our own mic and screen
// (recorder.ts) whenever LiveKit publishes them.

import {
  DisconnectReason,
  type LocalTrack,
  type LocalTrackPublication,
  type Participant,
  type RemoteTrack,
  Room,
  RoomEvent,
  Track,
  TrackEvent,
} from "livekit-client";
import { getErrorText, join, type JoinPass, type Me } from "./api.ts";
import { createButton, createElement } from "./dom.ts";
import { setRecordingLight, startSegment, stopAllSegments, stopSegment } from "./recorder.ts";

type CallView = {
  status: HTMLElement;
  recordingLight: HTMLElement;
  people: HTMLElement;
  screen: HTMLElement;
  sharingNote: HTMLElement;
  remoteAudio: HTMLElement;
  muteButton: HTMLButtonElement;
  shareButton: HTMLButtonElement;
  leaveButton: HTMLButtonElement;
  soundButton: HTMLButtonElement;
  rejoinButton: HTMLButtonElement;
  errorText: HTMLElement;
};

type RecordedTrack = {
  mediaStreamTrack: MediaStreamTrack;
  onRestarted: () => void;
};

type ActiveCall = {
  callId: string;
  room: Room;
  me: Me;
  view: CallView;
  onCallEnded: () => void;
  // The element made for each remote track. livekit-client detaches a track
  // itself before TrackUnsubscribed, so track.detach() can't find it by then.
  remoteElements: Map<RemoteTrack, HTMLMediaElement>;
  // Our published tracks being recorded, and the browser track each is recording now.
  recordedTracks: Map<LocalTrack, RecordedTrack>;
};

let activeCall: ActiveCall | null = null;

// The container being on the page is what says this call is still wanted: any
// screen change (log out, Back) replaces it. A join that finishes after that
// leaves the room at once instead of recording behind a screen nobody sees.
export async function startCall(pass: JoinPass, me: Me, container: HTMLElement, onCallEnded: () => void): Promise<void> {
  if (!container.isConnected) {
    return;
  }
  const view = renderCallView(container);
  const room = new Room({ adaptiveStream: true, dynacast: true });
  const call: ActiveCall = {
    callId: pass.callId,
    room,
    me,
    view,
    onCallEnded,
    remoteElements: new Map(),
    recordedTracks: new Map(),
  };
  activeCall = call;
  setRecordingLight(view.recordingLight);

  addRoomEvents(call);
  addButtonEvents(call, container);

  view.status.textContent = "Connecting…";
  try {
    await room.connect(pass.livekitUrl, pass.token);
  } catch (error: unknown) {
    room.removeAllListeners();
    clearActiveCall(call);
    throw error;
  }
  if (!container.isConnected || activeCall !== call) {
    room.removeAllListeners();
    clearActiveCall(call);
    await room.disconnect();
    return;
  }
  view.status.textContent = "In the call";
  renderPeople(call);
  await turnOnMicrophone(call);
  renderControls(call);
  renderPeople(call);
}

// A blocked microphone keeps you in the call, listening, with the reason shown.
async function turnOnMicrophone(call: ActiveCall): Promise<void> {
  try {
    await call.room.localParticipant.setMicrophoneEnabled(true);
  } catch (error: unknown) {
    call.view.errorText.textContent = `Microphone is off: ${getErrorText(error)}`;
  }
}

export async function leaveCall(): Promise<void> {
  if (activeCall === null) {
    return;
  }
  await activeCall.room.disconnect();
}

export async function toggleMute(): Promise<void> {
  if (activeCall === null) {
    return;
  }
  const participant = activeCall.room.localParticipant;
  await participant.setMicrophoneEnabled(!participant.isMicrophoneEnabled);
  renderControls(activeCall);
  renderPeople(activeCall);
}

export async function toggleScreenShare(): Promise<void> {
  if (activeCall === null) {
    return;
  }
  const participant = activeCall.room.localParticipant;
  const isSharing = participant.isScreenShareEnabled;
  try {
    // Screen audio is off: only the picture is shared and recorded.
    await participant.setScreenShareEnabled(!isSharing, { audio: false });
  } catch (error: unknown) {
    // Closing Chrome's screen picker without choosing is not an error worth showing.
    if (!isPickerCancelled(error)) {
      activeCall.view.errorText.textContent = getErrorText(error);
    }
  }
  renderControls(activeCall);
}

export function isInCall(): boolean {
  return activeCall !== null;
}

function addRoomEvents(call: ActiveCall): void {
  const room = call.room;
  room.on(RoomEvent.TrackSubscribed, (track) => attachRemoteTrack(call, track));
  room.on(RoomEvent.TrackUnsubscribed, (track) => detachRemoteTrack(call, track));
  room.on(RoomEvent.ParticipantConnected, () => renderPeople(call));
  room.on(RoomEvent.ParticipantDisconnected, () => renderPeople(call));
  room.on(RoomEvent.TrackMuted, () => renderPeople(call));
  room.on(RoomEvent.TrackUnmuted, () => renderPeople(call));
  room.on(RoomEvent.ActiveSpeakersChanged, () => renderPeople(call));
  room.on(RoomEvent.LocalTrackPublished, (publication) => startRecordingTrack(call, publication));
  room.on(RoomEvent.LocalTrackUnpublished, (publication) => stopRecordingTrack(call, publication));
  room.on(RoomEvent.AudioPlaybackStatusChanged, () => renderSoundButton(call));
  room.on(RoomEvent.Reconnecting, () => (call.view.status.textContent = "Connection lost, reconnecting…"));
  room.on(RoomEvent.Reconnected, () => (call.view.status.textContent = "In the call"));
  room.on(RoomEvent.Disconnected, (reason) => handleDisconnected(call, reason));
}

function addButtonEvents(call: ActiveCall, container: HTMLElement): void {
  const view = call.view;
  view.muteButton.addEventListener("click", () => void toggleMute());
  view.shareButton.addEventListener("click", () => void toggleScreenShare());
  view.leaveButton.addEventListener("click", () => void leaveCall());
  view.soundButton.addEventListener("click", () => void call.room.startAudio());
  view.rejoinButton.addEventListener("click", () => void rejoinCall(call, container));
}

// Our mic and screen are recorded from the same track LiveKit sends. A muted
// mic keeps recording silence, so both people's recordings stay in step.
function startRecordingTrack(call: ActiveCall, publication: LocalTrackPublication): void {
  const kind = getRecordingKind(publication);
  const track = publication.track;
  if (kind !== null && track !== undefined) {
    const onRestarted = () => restartRecordingTrack(call, kind, track);
    track.on(TrackEvent.Restarted, onRestarted);
    recordTrack(call, kind, track, onRestarted);
  }
  renderControls(call);
}

// livekit-client swaps in a new browser track when the mic changes (a headset
// plugged in, the mic recovering on unmute) and only says Restarted. The old
// track is stopped, so its segment ends and the new track starts a new one.
function restartRecordingTrack(call: ActiveCall, kind: "audio" | "screen", track: LocalTrack): void {
  const recorded = call.recordedTracks.get(track);
  if (recorded === undefined || activeCall !== call) {
    return;
  }
  stopSegment(recorded.mediaStreamTrack);
  recordTrack(call, kind, track, recorded.onRestarted);
}

function recordTrack(call: ActiveCall, kind: "audio" | "screen", track: LocalTrack, onRestarted: () => void): void {
  const mediaStreamTrack = track.mediaStreamTrack;
  call.recordedTracks.set(track, { mediaStreamTrack, onRestarted });
  try {
    startSegment(call.callId, kind, mediaStreamTrack);
  } catch (error: unknown) {
    call.view.errorText.textContent = `Not recording: ${getErrorText(error)}`;
  }
}

function stopRecordingTrack(call: ActiveCall, publication: LocalTrackPublication): void {
  const track = publication.track;
  if (track !== undefined) {
    forgetRecordedTrack(call, track);
  }
  renderControls(call);
}

function forgetRecordedTrack(call: ActiveCall, track: LocalTrack): void {
  const recorded = call.recordedTracks.get(track);
  if (recorded === undefined) {
    return;
  }
  track.off(TrackEvent.Restarted, recorded.onRestarted);
  stopSegment(recorded.mediaStreamTrack);
  call.recordedTracks.delete(track);
}

function clearActiveCall(call: ActiveCall): void {
  if (activeCall === call) {
    activeCall = null;
  }
}

function getRecordingKind(publication: LocalTrackPublication): "audio" | "screen" | null {
  if (publication.source === Track.Source.Microphone) {
    return "audio";
  }
  if (publication.source === Track.Source.ScreenShare) {
    return "screen";
  }
  return null;
}

function attachRemoteTrack(call: ActiveCall, track: RemoteTrack): void {
  if (track.kind === Track.Kind.Audio) {
    const element = track.attach();
    call.remoteElements.set(track, element);
    call.view.remoteAudio.append(element);
    return;
  }
  if (track.source === Track.Source.ScreenShare) {
    const element = track.attach();
    element.className = "screen-video";
    call.remoteElements.set(track, element);
    call.view.screen.replaceChildren(element);
    call.view.screen.hidden = false;
  }
}

function detachRemoteTrack(call: ActiveCall, track: RemoteTrack): void {
  track.detach();
  const element = call.remoteElements.get(track);
  if (element === undefined) {
    return;
  }
  element.remove();
  call.remoteElements.delete(track);
  call.view.screen.hidden = call.view.screen.childElementCount === 0;
}

// A drop we didn't ask for (Wi-Fi, the Mac sleeping) offers Rejoin. Leaving on
// purpose goes back to the home screen.
function handleDisconnected(call: ActiveCall, reason?: DisconnectReason): void {
  clearActiveCall(call);
  // The recordings stop here; their last chunks keep uploading in the background.
  for (const track of [...call.recordedTracks.keys()]) {
    forgetRecordedTrack(call, track);
  }
  stopAllSegments();
  renderControls(call);
  if (reason === DisconnectReason.CLIENT_INITIATED) {
    call.onCallEnded();
    return;
  }
  call.view.status.textContent = "Disconnected";
  call.view.muteButton.disabled = true;
  call.view.shareButton.disabled = true;
  call.view.rejoinButton.hidden = false;
  call.view.leaveButton.textContent = "Back";
  call.view.leaveButton.onclick = () => call.onCallEnded();
}

// A rejoin asks the server again: the call may have ended while we were gone,
// in which case join() starts a new one.
async function rejoinCall(call: ActiveCall, container: HTMLElement): Promise<void> {
  call.view.rejoinButton.disabled = true;
  try {
    const pass = await join();
    await startCall(pass, call.me, container, call.onCallEnded);
  } catch (error: unknown) {
    call.view.errorText.textContent = getErrorText(error);
    call.view.rejoinButton.disabled = false;
  }
}

function renderPeople(call: ActiveCall): void {
  const room = call.room;
  const participants: Participant[] = [room.localParticipant, ...room.remoteParticipants.values()];
  const rows = participants.map((participant) => createPersonRow(call, participant));
  if (room.remoteParticipants.size === 0) {
    rows.push(createElement("li", "person waiting", "Waiting for the other person…"));
  }
  call.view.people.replaceChildren(...rows);
}

function createPersonRow(call: ActiveCall, participant: Participant): HTMLLIElement {
  const isLocal = participant === call.room.localParticipant;
  const name = participant.name || participant.identity;
  const label = isLocal ? `${name} (you)` : name;
  const row = createElement("li", "person", label);
  row.classList.toggle("speaking", participant.isSpeaking);
  row.classList.toggle("muted", !participant.isMicrophoneEnabled);
  return row;
}

function renderControls(call: ActiveCall): void {
  const participant = call.room.localParticipant;
  const isMuted = !participant.isMicrophoneEnabled;
  const isSharing = participant.isScreenShareEnabled;
  call.view.muteButton.textContent = isMuted ? "Unmute" : "Mute";
  call.view.muteButton.classList.toggle("active", isMuted);
  call.view.shareButton.textContent = isSharing ? "Stop sharing" : "Share screen";
  call.view.shareButton.classList.toggle("active", isSharing);
  call.view.sharingNote.hidden = !isSharing;
}

// Chrome blocks sound until the page has been clicked. Joining is a click, so
// this button only shows after a reload straight into a call.
function renderSoundButton(call: ActiveCall): void {
  call.view.soundButton.hidden = call.room.canPlaybackAudio;
}

function isPickerCancelled(error: unknown): boolean {
  return error instanceof DOMException && error.name === "NotAllowedError";
}

function renderCallView(container: HTMLElement): CallView {
  const view: CallView = {
    status: createElement("p", "status"),
    recordingLight: createElement("p", "recording-light", "Recording"),
    people: createElement("ul", "people"),
    screen: createElement("div", "screen"),
    sharingNote: createElement("p", "sharing-note", "You are sharing your screen."),
    remoteAudio: createElement("div", "remote-audio"),
    muteButton: createButton("Mute", "button big"),
    shareButton: createButton("Share screen", "button big"),
    leaveButton: createButton("Leave", "button big danger"),
    soundButton: createButton("Turn on sound", "button primary"),
    rejoinButton: createButton("Rejoin", "button primary"),
    errorText: createElement("p", "error"),
  };
  view.screen.hidden = true;
  view.recordingLight.hidden = true;
  view.sharingNote.hidden = true;
  view.remoteAudio.hidden = true;
  view.soundButton.hidden = true;
  view.rejoinButton.hidden = true;

  const controls = createElement("div", "controls");
  controls.append(view.muteButton, view.shareButton, view.leaveButton);
  const call = createElement("section", "card call");
  const statusRow = createElement("div", "status-row");
  statusRow.append(view.status, view.recordingLight);
  call.append(
    statusRow,
    view.people,
    view.soundButton,
    view.rejoinButton,
    controls,
    view.sharingNote,
    view.screen,
    view.remoteAudio,
    view.errorText,
  );
  container.replaceChildren(call);
  return view;
}

/* The live call: joining the LiveKit room, hearing and seeing the other person,
 * and recording our own mic and screen (recorder.ts) whenever LiveKit publishes
 * them. Writes what the panel shows into a CallView; touches no DOM itself
 * except the media elements LiveKit hands over.
 *
 * Whoever starts a call owns an AbortController for it. Aborting is the one
 * way a call ends on purpose: Leave, Back, Log out, or the page going away. */

import {
  DisconnectReason,
  type LocalTrack,
  type LocalTrackPublication,
  type RemoteTrack,
  Room,
  RoomEvent,
  Track,
  TrackEvent,
} from "livekit-client";
import { getErrorText } from "../api/fetch";
import type { JoinPass, RecordingKind } from "../models/api.model";
import type { CallView } from "./callView";
import { toPersonRows } from "./people";
import { startSegment, stopAllSegments, stopSegment } from "./recorder";

interface RecordedTrack {
  mediaStreamTrack: MediaStreamTrack;
  onRestarted: () => void;
}

interface Call {
  callId: string;
  room: Room;
  view: CallView;
  stopSignal: AbortSignal;
  // The element made for each remote track. livekit-client detaches a track
  // itself before TrackUnsubscribed, so track.detach() can't find it by then.
  remoteElements: Map<RemoteTrack, HTMLMediaElement>;
  // Our published tracks being recorded, and the browser track each is recording now.
  recordedTracks: Map<LocalTrack, RecordedTrack>;
  // One mute change at a time: two fast clicks would both read the same state.
  isChangingMute: boolean;
}

// What the call buttons can do. Ending the call is not here: that is the abort.
export interface CallHandle {
  toggleMute: () => Promise<void>;
  toggleScreenShare: () => Promise<void>;
  turnOnSound: () => Promise<void>;
}

const SCREEN_VIDEO_CLASS = "w-full rounded-lg bg-black";

const refreshPeople = (call: Call): void => {
  const room = call.room;
  const remotes = [...room.remoteParticipants.values()];
  call.view.setPeople(toPersonRows(room.localParticipant, remotes));
};

const refreshControls = (call: Call): void => {
  const participant = call.room.localParticipant;
  call.view.setIsMuted(!participant.isMicrophoneEnabled);
  call.view.setIsSharing(participant.isScreenShareEnabled);
};

// Chrome blocks sound until the page has been clicked. Joining is a click, so
// this only happens after a reload straight into a call.
const refreshSoundBlocked = (call: Call): void => {
  call.view.setIsSoundBlocked(!call.room.canPlaybackAudio);
};

const getRecordingKind = (publication: LocalTrackPublication): RecordingKind | null => {
  if (publication.source === Track.Source.Microphone) {
    return "audio";
  }
  if (publication.source === Track.Source.ScreenShare) {
    return "screen";
  }
  return null;
};

const recordTrack = (call: Call, kind: RecordingKind, track: LocalTrack, onRestarted: () => void): void => {
  const mediaStreamTrack = track.mediaStreamTrack;
  call.recordedTracks.set(track, { mediaStreamTrack, onRestarted });
  try {
    startSegment(call.callId, kind, mediaStreamTrack);
  } catch (error: unknown) {
    call.view.setErrorText(`Not recording: ${getErrorText(error)}`);
  }
};

// livekit-client swaps in a new browser track when the mic changes (a headset
// plugged in, the mic recovering on unmute) and only says Restarted. The old
// track is stopped, so its segment ends and the new track starts a new one.
const restartRecordingTrack = (call: Call, kind: RecordingKind, track: LocalTrack): void => {
  const recorded = call.recordedTracks.get(track);
  if (recorded === undefined || call.stopSignal.aborted) {
    return;
  }
  stopSegment(recorded.mediaStreamTrack);
  recordTrack(call, kind, track, recorded.onRestarted);
};

/* Our mic and screen are recorded from the same track LiveKit sends. A muted
 * mic keeps recording silence, so both people's recordings stay in step. A
 * track published after the call was stopped (the mic finishing its start
 * while Log out runs) is never recorded. */
const startRecordingTrack = (call: Call, publication: LocalTrackPublication): void => {
  const kind = getRecordingKind(publication);
  const track = publication.track;
  if (kind !== null && track !== undefined && !call.stopSignal.aborted) {
    // A LiveKit event listener: the platform calls it, so it has to be a function.
    const onRestarted = (): void => {
      restartRecordingTrack(call, kind, track);
    };
    track.on(TrackEvent.Restarted, onRestarted);
    recordTrack(call, kind, track, onRestarted);
  }
  refreshControls(call);
};

const forgetRecordedTrack = (call: Call, track: LocalTrack): void => {
  const recorded = call.recordedTracks.get(track);
  if (recorded === undefined) {
    return;
  }
  // Only our own handler: livekit-client listens for Restarted itself.
  track.off(TrackEvent.Restarted, recorded.onRestarted);
  stopSegment(recorded.mediaStreamTrack);
  call.recordedTracks.delete(track);
};

const stopRecordingTrack = (call: Call, publication: LocalTrackPublication): void => {
  const track = publication.track;
  if (track !== undefined) {
    forgetRecordedTrack(call, track);
  }
  refreshControls(call);
};

const attachRemoteTrack = (call: Call, track: RemoteTrack): void => {
  if (track.kind === Track.Kind.Audio) {
    const element = track.attach();
    call.remoteElements.set(track, element);
    call.view.setRemoteAudio((elements) => [...elements, element]);
    return;
  }
  if (track.source === Track.Source.ScreenShare) {
    const element = track.attach();
    element.className = SCREEN_VIDEO_CLASS;
    call.remoteElements.set(track, element);
    call.view.setRemoteScreen(element);
  }
};

const detachRemoteTrack = (call: Call, track: RemoteTrack): void => {
  track.detach();
  const element = call.remoteElements.get(track);
  if (element === undefined) {
    return;
  }
  call.remoteElements.delete(track);
  call.view.setRemoteAudio((elements) => elements.filter((audioElement) => audioElement !== element));
  if (call.view.remoteScreen() === element) {
    call.view.setRemoteScreen(null);
  }
};

// A drop we didn't ask for (Wi-Fi, the Mac sleeping) shows Disconnected, with
// Rejoin and Back. Leaving on purpose needs nothing more: the screen has moved on.
const handleDisconnected = (call: Call, reason?: DisconnectReason): void => {
  // The recordings stop here; their last chunks keep uploading in the background.
  for (const track of [...call.recordedTracks.keys()]) {
    forgetRecordedTrack(call, track);
  }
  stopAllSegments();
  refreshControls(call);
  if (reason !== DisconnectReason.CLIENT_INITIATED && !call.stopSignal.aborted) {
    call.view.setPhase("disconnected");
  }
};

const addRoomEvents = (call: Call): void => {
  const room = call.room;
  room.on(RoomEvent.TrackSubscribed, (track) => attachRemoteTrack(call, track));
  room.on(RoomEvent.TrackUnsubscribed, (track) => detachRemoteTrack(call, track));
  room.on(RoomEvent.ParticipantConnected, () => refreshPeople(call));
  room.on(RoomEvent.ParticipantDisconnected, () => refreshPeople(call));
  room.on(RoomEvent.TrackMuted, () => refreshPeople(call));
  room.on(RoomEvent.TrackUnmuted, () => refreshPeople(call));
  room.on(RoomEvent.ActiveSpeakersChanged, () => refreshPeople(call));
  room.on(RoomEvent.LocalTrackPublished, (publication) => startRecordingTrack(call, publication));
  room.on(RoomEvent.LocalTrackUnpublished, (publication) => stopRecordingTrack(call, publication));
  room.on(RoomEvent.AudioPlaybackStatusChanged, () => refreshSoundBlocked(call));
  room.on(RoomEvent.Reconnecting, () => call.view.setPhase("reconnecting"));
  room.on(RoomEvent.Reconnected, () => call.view.setPhase("connected"));
  room.on(RoomEvent.Disconnected, (reason) => handleDisconnected(call, reason));
};

// A blocked microphone keeps you in the call, listening, with the reason shown.
const turnOnMicrophone = async (call: Call): Promise<void> => {
  try {
    await call.room.localParticipant.setMicrophoneEnabled(true);
  } catch (error: unknown) {
    call.view.setErrorText(`Microphone is off: ${getErrorText(error)}`);
  }
};

const toggleMute = async (call: Call): Promise<void> => {
  if (call.isChangingMute) {
    return;
  }
  call.isChangingMute = true;
  const participant = call.room.localParticipant;
  try {
    await participant.setMicrophoneEnabled(!participant.isMicrophoneEnabled);
  } catch (error: unknown) {
    call.view.setErrorText(`Microphone: ${getErrorText(error)}`);
  } finally {
    call.isChangingMute = false;
  }
  refreshControls(call);
  refreshPeople(call);
};

// Closing Chrome's screen picker without choosing is not an error worth showing.
const isPickerCancelled = (error: unknown): boolean => {
  return error instanceof DOMException && error.name === "NotAllowedError";
};

const toggleScreenShare = async (call: Call): Promise<void> => {
  const participant = call.room.localParticipant;
  const isSharing = participant.isScreenShareEnabled;
  try {
    // Screen audio is off: only the picture is shared and recorded.
    await participant.setScreenShareEnabled(!isSharing, { audio: false });
  } catch (error: unknown) {
    if (!isPickerCancelled(error)) {
      call.view.setErrorText(getErrorText(error));
    }
  }
  refreshControls(call);
};

const turnOnSound = async (call: Call): Promise<void> => {
  try {
    await call.room.startAudio();
  } catch (error: unknown) {
    call.view.setErrorText(`Sound: ${getErrorText(error)}`);
  }
};

const getCallHandle = (call: Call): CallHandle => {
  return {
    toggleMute: async (): Promise<void> => {
      await toggleMute(call);
    },
    toggleScreenShare: async (): Promise<void> => {
      await toggleScreenShare(call);
    },
    turnOnSound: async (): Promise<void> => {
      await turnOnSound(call);
    },
  };
};

const leaveRoom = async (call: Call): Promise<void> => {
  // Stop recording at once; disconnect() only reports back later.
  stopAllSegments();
  await call.room.disconnect();
};

/* Connects and turns on the mic. Returns null when stopSignal fired before the
 * call was up (Back, Log out, the page going away): the room is left at once
 * instead of recording behind a screen nobody sees. Throws when connecting fails. */
export const startCall = async (pass: JoinPass, view: CallView, stopSignal: AbortSignal): Promise<CallHandle | null> => {
  if (stopSignal.aborted) {
    return null;
  }
  const room = new Room({ adaptiveStream: true, dynacast: true });
  const call: Call = {
    callId: pass.callId,
    room,
    view,
    stopSignal,
    remoteElements: new Map(),
    recordedTracks: new Map(),
    isChangingMute: false,
  };
  addRoomEvents(call);
  stopSignal.addEventListener("abort", () => void leaveRoom(call), { once: true });
  view.setPhase("connecting");
  try {
    await room.connect(pass.livekitUrl, pass.token);
  } catch (error: unknown) {
    room.removeAllListeners();
    throw error;
  }
  if (stopSignal.aborted) {
    await leaveRoom(call);
    return null;
  }
  view.setPhase("connected");
  refreshPeople(call);
  await turnOnMicrophone(call);
  refreshControls(call);
  refreshPeople(call);
  return getCallHandle(call);
};

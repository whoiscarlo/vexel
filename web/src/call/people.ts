import type { PersonRow } from "../models/ui.model";

// The parts of a LiveKit participant the list shows. A plain shape, so the
// rows can be tested without a room.
export interface ParticipantInfo {
  identity: string;
  name?: string;
  isSpeaking: boolean;
  isMicrophoneEnabled: boolean;
}

export const toPersonRow = (participant: ParticipantInfo, isLocal: boolean): PersonRow => {
  const name = participant.name !== undefined && participant.name !== "" ? participant.name : participant.identity;
  const label = isLocal ? `${name} (you)` : name;
  return {
    key: participant.identity,
    label,
    isSpeaking: participant.isSpeaking,
    isMuted: !participant.isMicrophoneEnabled,
  };
};

// You first, then everyone else.
export const toPersonRows = (local: ParticipantInfo, remotes: ParticipantInfo[]): PersonRow[] => {
  const localRow = toPersonRow(local, true);
  const remoteRows = remotes.map((remote) => toPersonRow(remote, false));
  return [localRow, ...remoteRows];
};

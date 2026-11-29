// What the screens show. Pages only see these; the to* functions make them.

export type CallStatus = "recording" | "complete" | "notes-running" | "notes-done" | "notes-failed" | "unknown";

export type StatusTone = "normal" | "good" | "bad";

export interface FileLink {
  name: string;
  url: string;
}

export interface PastCallRow {
  id: string;
  dateText: string;
  minutesText: string;
  statusLabel: string;
  statusTone: StatusTone;
  files: FileLink[];
  notesError: string;
  canRetryNotes: boolean;
}

export type DiskLevel = "fine" | "low" | "full";

export interface DiskWarning {
  level: DiskLevel;
  text: string;
}

export interface PersonRow {
  key: string;
  label: string;
  isSpeaking: boolean;
  isMuted: boolean;
}

export type CallPhase = "connecting" | "connected" | "reconnecting" | "disconnected";

// The Go server's JSON, exactly as it is sent. Field names are never renamed here.

export interface DiskSpace {
  freeBytes: number;
  low: boolean;
  full: boolean;
}

export interface Session {
  person: string;
  displayName: string;
}

export interface Me extends Session {
  disk: DiskSpace;
}

export interface JoinPass {
  callId: string;
  token: string;
  livekitUrl: string;
}

export interface PastCall {
  id: string;
  status: string;
  startedAt: string;
  minutes: number;
  files: string[];
  notesError: string;
}

export type RecordingKind = "audio" | "screen";

export interface SegmentKey {
  callId: string;
  kind: RecordingKind;
  segmentId: string;
}

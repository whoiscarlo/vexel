import { readJson, sendBlob, sendJson } from "../api/fetch";
import { readNumber, readObject } from "../api/parse";
import type { SegmentKey } from "../models/api.model";

// One upload attempt may take this long. A stuck request would otherwise hold
// up the whole queue until the server's 2 minute late window had passed.
const UPLOAD_TIMEOUT_MS = 30_000;

const getSegmentPath = (segment: SegmentKey): string => {
  const callId = encodeURIComponent(segment.callId);
  const segmentId = encodeURIComponent(segment.segmentId);
  return `/api/calls/${callId}/${segment.kind}/${segmentId}`;
};

export const getServerTimeMs = async (): Promise<number> => {
  const response = await sendJson("/api/clock", { method: "GET" });
  const reply = await readJson(response);
  const fields = readObject(reply, "clock");
  return readNumber(fields, "serverTimeMs");
};

// The uploader decides what each status means (retry, drop, show), so these
// two hand back the raw Response instead of throwing.
export const putSegmentStart = async (segment: SegmentKey, startedAtMs: number, mimeType: string): Promise<Response> => {
  const path = `${getSegmentPath(segment)}/start`;
  return sendJson(path, { method: "PUT", body: { startedAtMs, mimeType }, timeoutMs: UPLOAD_TIMEOUT_MS });
};

export const putChunk = async (segment: SegmentKey, chunkNumber: number, body: Blob): Promise<Response> => {
  const path = `${getSegmentPath(segment)}/${chunkNumber}`;
  return sendBlob(path, { method: "PUT", body, timeoutMs: UPLOAD_TIMEOUT_MS });
};

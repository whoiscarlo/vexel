// Every request the page makes to the Go server. The session cookie goes along
// on each one (credentials: "same-origin"); the page never sees the token.

export type DiskSpace = { freeBytes: number; low: boolean; full: boolean };
export type Session = { person: string; displayName: string };
export type Me = Session & { disk: DiskSpace };
export type JoinPass = { callId: string; token: string; livekitUrl: string };
export type PastCall = {
  id: string;
  status: string;
  startedAt: string;
  minutes: number;
  files: string[];
  notesError: string;
};
export type RecordingKind = "audio" | "screen";
export type SegmentKey = { callId: string; kind: RecordingKind; segmentId: string };

// ApiError carries the HTTP status so callers can tell a 401 from a 409 from a 410.
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const unauthorizedStatus = 401;
// One upload attempt may take this long. A stuck request would otherwise hold
// up the whole queue until the server's 2 minute late window had passed.
const uploadTimeoutMs = 30_000;

export async function login(name: string, passphrase: string): Promise<Session> {
  const response = await sendJson("POST", "/api/login", { name, passphrase });
  return readJson<Session>(response);
}

export async function logout(): Promise<void> {
  const response = await sendJson("POST", "/api/logout");
  await getCheckedResponse(response);
}

export async function getMe(): Promise<Me | null> {
  const response = await sendJson("GET", "/api/me");
  if (response.status === unauthorizedStatus) {
    return null;
  }
  return readJson<Me>(response);
}

export async function join(): Promise<JoinPass> {
  const response = await sendJson("POST", "/api/join");
  return readJson<JoinPass>(response);
}

export async function getPastCalls(): Promise<PastCall[]> {
  const response = await sendJson("GET", "/api/calls");
  return readJson<PastCall[]>(response);
}

export async function retryNotes(callId: string): Promise<void> {
  const path = `/api/calls/${encodeURIComponent(callId)}/notes/retry`;
  const response = await sendJson("POST", path);
  await getCheckedResponse(response);
}

export async function getServerTimeMs(): Promise<number> {
  const response = await sendJson("GET", "/api/clock");
  const reply = await readJson<{ serverTimeMs: number }>(response);
  return reply.serverTimeMs;
}

// The uploader decides what each status means (retry, drop, show), so these two
// hand back the raw Response instead of throwing.
export async function putSegmentStart(segment: SegmentKey, startedAtMs: number, mimeType: string): Promise<Response> {
  const path = `${getSegmentPath(segment)}/start`;
  return fetch(path, {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ startedAtMs, mimeType }),
    signal: AbortSignal.timeout(uploadTimeoutMs),
  });
}

export async function putChunk(segment: SegmentKey, chunkNumber: number, body: Blob): Promise<Response> {
  const path = `${getSegmentPath(segment)}/${chunkNumber}`;
  return fetch(path, {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/octet-stream" },
    body,
    signal: AbortSignal.timeout(uploadTimeoutMs),
  });
}

export function getFileUrl(callId: string, fileName: string): string {
  return `/api/calls/${encodeURIComponent(callId)}/files/${encodeURIComponent(fileName)}`;
}

export function getErrorText(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

function getSegmentPath(segment: SegmentKey): string {
  const callId = encodeURIComponent(segment.callId);
  const segmentId = encodeURIComponent(segment.segmentId);
  return `/api/calls/${callId}/${segment.kind}/${segmentId}`;
}

async function sendJson(method: string, path: string, body?: unknown): Promise<Response> {
  const init: RequestInit = { method, credentials: "same-origin", headers: {} };
  if (body !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(body);
  }
  return fetch(path, init);
}

async function readJson<T>(response: Response): Promise<T> {
  const checked = await getCheckedResponse(response);
  return (await checked.json()) as T;
}

async function getCheckedResponse(response: Response): Promise<Response> {
  if (response.ok) {
    return response;
  }
  const message = await getServerMessage(response);
  throw new ApiError(response.status, message);
}

// The server answers errors as {"error": "..."}; anything else (a proxy page, an
// empty body) falls back to the status text.
async function getServerMessage(response: Response): Promise<string> {
  const fallback = `${response.status} ${response.statusText}`.trim();
  try {
    const reply = (await response.json()) as { error?: unknown };
    if (typeof reply.error === "string" && reply.error !== "") {
      return reply.error;
    }
  } catch {
    // Not JSON: use the status line.
  }
  return fallback;
}

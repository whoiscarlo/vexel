/* The one place requests are made. The session cookie goes along on each one
 * (credentials: "same-origin"), so no caller ever handles a token. Errors carry
 * the server's message or the status line, never a request body: a passphrase
 * is a body. */

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export type HttpMethod = "GET" | "POST" | "PUT";

export const UNAUTHORIZED_STATUS = 401;

interface SendOptions {
  method: HttpMethod;
  body?: unknown;
  // Gives up after this long. Uploads set it so one stuck request can't hold the queue.
  timeoutMs?: number;
}

interface BlobOptions {
  method: HttpMethod;
  body: Blob;
  timeoutMs: number;
}

const getTimeoutSignal = (timeoutMs: number | undefined): AbortSignal | undefined => {
  if (timeoutMs === undefined) {
    return undefined;
  }
  return AbortSignal.timeout(timeoutMs);
};

const getJsonInit = (options: SendOptions): RequestInit => {
  const base: RequestInit = { method: options.method, credentials: "same-origin", signal: getTimeoutSignal(options.timeoutMs) };
  if (options.body === undefined) {
    return base;
  }
  return { ...base, headers: { "Content-Type": "application/json" }, body: JSON.stringify(options.body) };
};

export const sendJson = async (path: string, options: SendOptions): Promise<Response> => {
  const init = getJsonInit(options);
  return fetch(path, init);
};

export const sendBlob = async (path: string, options: BlobOptions): Promise<Response> => {
  return fetch(path, {
    method: options.method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/octet-stream" },
    body: options.body,
    signal: getTimeoutSignal(options.timeoutMs),
  });
};

// The server answers errors as {"error": "..."}; anything else (a proxy page,
// an empty body) falls back to the status line.
const getServerMessage = async (response: Response): Promise<string> => {
  const fallback = `${response.status} ${response.statusText}`.trim();
  try {
    const reply: unknown = await response.json();
    if (typeof reply === "object" && reply !== null && "error" in reply && typeof reply.error === "string" && reply.error !== "") {
      return reply.error;
    }
  } catch {
    // Not JSON: the status line is all there is.
  }
  return fallback;
};

export const getCheckedResponse = async (response: Response): Promise<Response> => {
  if (response.ok) {
    return response;
  }
  const message = await getServerMessage(response);
  throw new ApiError(response.status, message);
};

// Hands back the body unchecked. Every caller passes it through a to* parse
// function (api/parse.ts), so a wrong shape fails inside the request, where a
// query turns it into an error, instead of later while drawing the page.
export const readJson = async (response: Response): Promise<unknown> => {
  const checked = await getCheckedResponse(response);
  const reply: unknown = await checked.json();
  return reply;
};

export const getErrorText = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
};

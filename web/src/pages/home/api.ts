import { readJson, sendJson, UNAUTHORIZED_STATUS } from "../../api/fetch";
import { readBoolean, readNumber, readObject, readString } from "../../api/parse";
import type { DiskSpace, JoinPass, Me } from "../../models/api.model";
import { toSession } from "../login/api";

const toDiskSpace = (reply: unknown): DiskSpace => {
  const fields = readObject(reply, "disk");
  return { freeBytes: readNumber(fields, "freeBytes"), low: readBoolean(fields, "low"), full: readBoolean(fields, "full") };
};

export const toMe = (reply: unknown): Me => {
  const session = toSession(reply);
  const fields = readObject(reply, "me");
  const disk = toDiskSpace(fields.disk);
  return { ...session, disk };
};

export const toJoinPass = (reply: unknown): JoinPass => {
  const fields = readObject(reply, "join pass");
  return {
    callId: readString(fields, "callId"),
    token: readString(fields, "token"),
    livekitUrl: readString(fields, "livekitUrl"),
  };
};

// Logged out is a normal answer, not an error: null.
export const getMe = async (): Promise<Me | null> => {
  const response = await sendJson("/api/me", { method: "GET" });
  if (response.status === UNAUTHORIZED_STATUS) {
    return null;
  }
  const reply = await readJson(response);
  return toMe(reply);
};

export const join = async (): Promise<JoinPass> => {
  const response = await sendJson("/api/join", { method: "POST" });
  const reply = await readJson(response);
  return toJoinPass(reply);
};

import { getCheckedResponse, readJson, sendJson } from "../../../api/fetch";
import { readList, readNumber, readObject, readString, readStringList } from "../../../api/parse";
import type { PastCall } from "../../../models/api.model";

const toPastCall = (reply: unknown): PastCall => {
  const fields = readObject(reply, "past call");
  return {
    id: readString(fields, "id"),
    status: readString(fields, "status"),
    startedAt: readString(fields, "startedAt"),
    minutes: readNumber(fields, "minutes"),
    files: readStringList(fields, "files"),
    notesError: readString(fields, "notesError"),
  };
};

export const toPastCalls = (reply: unknown): PastCall[] => {
  const entries = readList(reply, "past calls");
  return entries.map((entry) => toPastCall(entry));
};

export const getPastCalls = async (): Promise<PastCall[]> => {
  const response = await sendJson("/api/calls", { method: "GET" });
  const reply = await readJson(response);
  return toPastCalls(reply);
};

export const retryNotes = async (callId: string): Promise<void> => {
  const path = `/api/calls/${encodeURIComponent(callId)}/notes/retry`;
  const response = await sendJson(path, { method: "POST" });
  await getCheckedResponse(response);
};

export const getFileUrl = (callId: string, fileName: string): string => {
  return `/api/calls/${encodeURIComponent(callId)}/files/${encodeURIComponent(fileName)}`;
};

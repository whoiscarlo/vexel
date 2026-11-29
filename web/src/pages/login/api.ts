import { getCheckedResponse, readJson, sendJson } from "../../api/fetch";
import { readObject, readString } from "../../api/parse";
import type { Session } from "../../models/api.model";

export const toSession = (reply: unknown): Session => {
  const fields = readObject(reply, "session");
  return { person: readString(fields, "person"), displayName: readString(fields, "displayName") };
};

export const login = async (name: string, passphrase: string): Promise<Session> => {
  const response = await sendJson("/api/login", { method: "POST", body: { name, passphrase } });
  const reply = await readJson(response);
  return toSession(reply);
};

export const logout = async (): Promise<void> => {
  const response = await sendJson("/api/logout", { method: "POST" });
  await getCheckedResponse(response);
};

// The server matches names in lowercase; a stray space or capital still logs in.
export const toLoginName = (typedName: string): string => {
  return typedName.trim().toLowerCase();
};

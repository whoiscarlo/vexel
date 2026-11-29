import { beforeEach, describe, expect, it, vi } from "vitest";
import type { JoinPass } from "../../models/api.model";

const join = vi.fn();
const startCall = vi.fn();
const stopAllSegments = vi.fn();
vi.mock("./api", () => ({ join }));
vi.mock("../../call/room", () => ({ startCall }));
vi.mock("../../call/recorder", () => ({ stopAllSegments }));

const PASS: JoinPass = { callId: "2026-10-23_0809", token: "token", livekitUrl: "wss://example" };
const HANDLE = { toggleMute: vi.fn(), toggleScreenShare: vi.fn(), turnOnSound: vi.fn() };

// A join the test answers later, to stand for a slow server.
const getSlowJoin = (): { answer: () => void } => {
  let answer: () => void = () => undefined;
  join.mockImplementationOnce(() => new Promise<JoinPass>((resolve) => (answer = () => resolve(PASS))));
  return {
    answer: () => {
      answer();
    },
  };
};

const loadSession = async () => {
  const { createCallSession } = await import("./callSession");
  return createCallSession();
};

const settle = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
};

describe("call session", () => {
  beforeEach(() => {
    join.mockReset();
    startCall.mockReset();
    stopAllSegments.mockReset();
    startCall.mockResolvedValue(HANDLE);
  });

  it("joins and holds the call handle", async () => {
    const session = await loadSession();
    join.mockResolvedValue(PASS);
    await session.joinCall();
    const state = session.state();
    expect(state.kind).toBe("inCall");
    expect(state.kind === "inCall" && state.handle).toBe(HANDLE);
  });

  it("Back while Rejoin is loading cancels the rejoin", async () => {
    const session = await loadSession();
    join.mockResolvedValueOnce(PASS);
    await session.joinCall();
    const slowJoin = getSlowJoin();
    const rejoining = session.rejoinCall();
    session.endCall();
    slowJoin.answer();
    await rejoining;
    expect(session.state().kind).toBe("idle");
    expect(startCall).toHaveBeenCalledTimes(1);
  });

  it("Log out while Join is loading never starts the call", async () => {
    const session = await loadSession();
    const slowJoin = getSlowJoin();
    const joining = session.joinCall();
    session.stopForLogout();
    slowJoin.answer();
    await joining;
    expect(session.state().kind).toBe("loggingOut");
    expect(startCall).not.toHaveBeenCalled();
    expect(stopAllSegments).toHaveBeenCalled();
  });

  it("Join does nothing while logging out", async () => {
    const session = await loadSession();
    session.stopForLogout();
    await session.joinCall();
    expect(join).not.toHaveBeenCalled();
  });

  it("aborts the call it started when the call ends", async () => {
    const session = await loadSession();
    join.mockResolvedValue(PASS);
    await session.joinCall();
    const stopSignal: AbortSignal = startCall.mock.calls[0][2];
    expect(stopSignal.aborted).toBe(false);
    session.endCall();
    expect(stopSignal.aborted).toBe(true);
  });

  it("a failed rejoin keeps the dropped call with the reason", async () => {
    const session = await loadSession();
    join.mockResolvedValueOnce(PASS);
    await session.joinCall();
    const dropped = session.state();
    join.mockResolvedValueOnce(PASS);
    startCall.mockRejectedValueOnce(new Error("could not connect"));
    await session.rejoinCall();
    await settle();
    const state = session.state();
    expect(state.kind).toBe("inCall");
    expect(dropped.kind === "inCall" && dropped.view.errorText()).toBe("could not connect");
  });

  it("a failed first join goes back to Join with the reason", async () => {
    const session = await loadSession();
    join.mockRejectedValueOnce(new Error("disk is nearly full"));
    await session.joinCall();
    expect(session.state()).toEqual({ kind: "idle", errorText: "disk is nearly full" });
  });
});

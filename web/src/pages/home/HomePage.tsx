import { useQueryClient } from "@tanstack/solid-query";
import { createMemo, createSignal, Show, onCleanup, type JSX } from "solid-js";
import { getErrorText } from "../../api/fetch";
import CallPanel from "../../call/CallPanel";
import { waitForRecordersToStop } from "../../call/recorder";
import { waitForUploads } from "../../call/uploader";
import Button from "../../components/Button";
import ErrorText from "../../components/ErrorText";
import type { Me } from "../../models/api.model";
import { logout } from "../login/api";
import { createCallSession, type CallState, type InCallState } from "./callSession";
import { toDiskWarning } from "./disk";
import { meKeys } from "./keys";
import { pastCallKeys } from "./pastCalls/keys";
import PastCalls from "./pastCalls/PastCalls";

const getJoinErrorText = (state: CallState): string => {
  return state.kind === "idle" ? state.errorText : "";
};

const getInCallState = (state: CallState): InCallState | null => {
  return state.kind === "inCall" ? state : null;
};

const HomePage = (props: { me: Me }): JSX.Element => {
  const queryClient = useQueryClient();
  const session = createCallSession();
  const [logoutError, setLogoutError] = createSignal("");
  const diskWarning = createMemo(() => toDiskWarning(props.me.disk));
  const inCallState = createMemo(() => getInCallState(session.state()));

  const isLoggingOut = (): boolean => {
    return session.state().kind === "loggingOut";
  };
  const isJoinDisabled = (): boolean => {
    return session.state().kind !== "idle" || diskWarning().level === "full";
  };

  // Back on the home screen: the disk and the past calls may have changed.
  const endCall = (): void => {
    session.endCall();
    void queryClient.invalidateQueries({ queryKey: meKeys.me() });
    void queryClient.invalidateQueries({ queryKey: pastCallKeys.list() });
  };

  /* Recordings finish uploading first: once logged out, the server refuses
   * every queued chunk, and by the next login the call may be past its 2
   * minute window. A "who am I" request still running is cancelled, so its
   * late answer can't put this screen back after logging out. */
  const logOut = async (): Promise<void> => {
    session.stopForLogout();
    await waitForRecordersToStop();
    await waitForUploads();
    await queryClient.cancelQueries({ queryKey: meKeys.me() });
    try {
      await logout();
    } catch (error: unknown) {
      setLogoutError(getErrorText(error));
    } finally {
      queryClient.setQueryData(meKeys.me(), null);
      queryClient.removeQueries({ queryKey: pastCallKeys.list() });
    }
  };

  // The screen can go away without Log out (the session expired); the call goes with it.
  onCleanup(() => {
    session.stopForUnmount();
  });

  return (
    <>
      <header class="mb-6 flex items-center gap-3">
        <h1 class="m-0 text-[28px] font-semibold text-strong">Vexel</h1>
        <span class="ml-auto text-muted">{props.me.displayName}</span>
        <Button variant="quiet" isDisabled={isLoggingOut()} onClick={() => void logOut()}>
          {isLoggingOut() ? "Finishing uploads…" : "Log out"}
        </Button>
      </header>
      <ErrorText text={logoutError()} />

      <Show when={diskWarning().level !== "fine"}>
        <p class="m-0 mb-4 rounded-lg bg-warning px-4 py-3 text-page">{diskWarning().text}</p>
      </Show>

      <div class="flex flex-col gap-3">
        <Show
          when={inCallState()}
          fallback={
            <>
              <Button size="big" variant="primary" isDisabled={isJoinDisabled()} onClick={() => void session.joinCall()}>
                {session.state().kind === "joining" ? "Joining…" : "Join"}
              </Button>
              <ErrorText text={getJoinErrorText(session.state())} />
            </>
          }
        >
          {(inCall) => (
              <CallPanel
                view={inCall().view}
                handle={inCall().handle}
                isRejoining={inCall().isRejoining}
                onLeave={endCall}
                onRejoin={() => void session.rejoinCall()}
              />
            )}
        </Show>
      </div>

      <PastCalls />
    </>
  );
};

export default HomePage;

import { useQuery } from "@tanstack/solid-query";
import { ErrorBoundary, For, Match, Show, Switch, type JSX } from "solid-js";
import { getErrorText } from "../../../api/fetch";
import Card from "../../../components/Card";
import type { PastCall } from "../../../models/api.model";
import { getPastCalls } from "./api";
import { pastCallKeys } from "./keys";
import PastCallItem from "./PastCallItem";
import { getRefreshMs } from "./rows";

/* Past calls: date, length, status, downloads, and "Retry notes" when the notes
 * worker failed. Refreshes by itself while notes are being made. reconcile by
 * id keeps each call the same object across refreshes, so its item stays put. */
const PastCallList = (): JSX.Element => {
  const pastCallsQuery = useQuery(() => ({
    queryKey: pastCallKeys.list(),
    queryFn: getPastCalls,
    reconcile: "id",
    refetchInterval: (query) => getRefreshMs(query.state.data, query.state.status === "error"),
  }));

  const pastCalls = (): PastCall[] => {
    return pastCallsQuery.data ?? [];
  };

  return (
    <>
      {/* Shown above an older list too: a stale list with no message looks current. */}
      <Show when={pastCallsQuery.isError}>
        <p class="m-0 text-danger">Can't load past calls: {getErrorText(pastCallsQuery.error)}</p>
      </Show>
      <Switch>
        <Match when={pastCallsQuery.isPending && !pastCallsQuery.isError}>
          <p class="m-0 text-muted">Loading…</p>
        </Match>
        <Match when={pastCallsQuery.isSuccess && pastCalls().length === 0}>
          <p class="m-0 text-muted">No calls yet.</p>
        </Match>
        <Match when={pastCalls().length > 0}>
          <ul class="m-0 flex list-none flex-col gap-3 p-0">
            <For each={pastCalls()}>{(pastCall) => <PastCallItem pastCall={pastCall} />}</For>
          </ul>
        </Match>
      </Switch>
    </>
  );
};

// A crash in the list stays in the list: the call above it keeps going.
const PastCalls = (): JSX.Element => {
  return (
    <Card class="mt-6">
      <h2 class="m-0 text-lg font-semibold text-strong">Past calls</h2>
      <ErrorBoundary fallback={(error) => <p class="m-0 text-danger">Can't show past calls: {getErrorText(error)}</p>}>
        <PastCallList />
      </ErrorBoundary>
    </Card>
  );
};

export default PastCalls;

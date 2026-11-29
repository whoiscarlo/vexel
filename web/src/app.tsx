import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/solid-query";
import { ErrorBoundary, Match, Switch, type JSX } from "solid-js";
import { getErrorText } from "./api/fetch";
import { syncClock } from "./call/clock";
import { clockKeys } from "./call/keys";
import UploadStatus from "./call/UploadStatus";
import { getMe } from "./pages/home/api";
import HomePage from "./pages/home/HomePage";
import { meKeys } from "./pages/home/keys";
import LoginPage from "./pages/login/LoginPage";
import ServerDownPage from "./pages/serverDown/ServerDownPage";

// No automatic retries: a down server should say so at once, and the past
// calls list retries on its own timer.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
  },
});

/* Picks the screen. What keeps a live call safe is the order: once "me" has
 * loaded, a failed refresh keeps the old answer and home stays up. "Me" and
 * the clock are only fetched again on purpose (login, the end of a call), not
 * on focus or reconnect: a 401 there mid-call would end the call. */
const Screens = (): JSX.Element => {
  const clockQuery = useQuery(() => ({
    queryKey: clockKeys.offset(),
    queryFn: syncClock,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  }));
  const meQuery = useQuery(() => ({
    queryKey: meKeys.me(),
    queryFn: getMe,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  }));

  const firstError = (): unknown => {
    return clockQuery.error ?? meQuery.error;
  };
  const hasError = (): boolean => {
    return firstError() !== null && firstError() !== undefined;
  };
  const retry = (): void => {
    void clockQuery.refetch();
    void meQuery.refetch();
  };

  return (
    <Switch fallback={<p class="m-0 text-muted">Loading…</p>}>
      <Match when={clockQuery.isSuccess && meQuery.data}>{(me) => <HomePage me={me()} />}</Match>
      {/* Before login: a "me" that failed to load right after logging in is a down server, not a logged-out one. */}
      <Match when={hasError()}>
        <ServerDownPage errorText={getErrorText(firstError())} onRetry={retry} />
      </Match>
      <Match when={clockQuery.isSuccess && meQuery.data === null}>
        <LoginPage />
      </Match>
    </Switch>
  );
};

// Anything that throws while drawing shows a message and a reload button
// instead of a blank page.
const PageCrashed = (props: { error: unknown }): JSX.Element => {
  return (
    <ServerDownPage
      errorText={`the page hit an error (${getErrorText(props.error)})`}
      onRetry={() => window.location.reload()}
    />
  );
};

const App = (): JSX.Element => {
  return (
    <QueryClientProvider client={queryClient}>
      <main class="mx-auto box-border max-w-[720px] px-4 py-6">
        <ErrorBoundary fallback={(error) => <PageCrashed error={error} />}>
          <Screens />
        </ErrorBoundary>
      </main>
      <UploadStatus />
    </QueryClientProvider>
  );
};

export default App;

import { useMutation, useQueryClient } from "@tanstack/solid-query";
import { createMemo, For, Show, type JSX } from "solid-js";
import { getErrorText } from "../../../api/fetch";
import Button from "../../../components/Button";
import type { PastCall } from "../../../models/api.model";
import type { PastCallRow, StatusTone } from "../../../models/ui.model";
import { retryNotes } from "./api";
import { pastCallKeys } from "./keys";
import { toPastCallRow } from "./rows";

const TONE_CLASS: Record<StatusTone, string> = {
  normal: "text-muted",
  good: "text-speaking",
  bad: "text-danger",
};

const RetryNotes = (props: { row: PastCallRow }): JSX.Element => {
  const queryClient = useQueryClient();
  const retryMutation = useMutation(() => ({
    mutationFn: async (): Promise<void> => {
      await retryNotes(props.row.id);
    },
    onSuccess: async (): Promise<void> => {
      await queryClient.invalidateQueries({ queryKey: pastCallKeys.list() });
    },
  }));
  // The failure reason from the notes worker, replaced by the retry's own error if that fails too.
  const reason = (): string => {
    return retryMutation.isError ? getErrorText(retryMutation.error) : props.row.notesError;
  };
  return (
    <div class="flex flex-col items-start gap-2">
      <Show when={reason() !== ""}>
        <p class="m-0 text-danger">{reason()}</p>
      </Show>
      <Button isDisabled={retryMutation.isPending} onClick={() => retryMutation.mutate()}>
        Retry notes
      </Button>
    </div>
  );
};

// Takes the server's call, not a row: the list keeps one item per call id
// across refreshes, so a retry in progress or its error survives a refresh.
const PastCallItem = (props: { pastCall: PastCall }): JSX.Element => {
  const row = createMemo(() => toPastCallRow(props.pastCall));
  return (
    <li class="flex flex-col gap-2 rounded-lg bg-page px-4 py-3">
      <div class="flex flex-wrap gap-3">
        <span class="text-strong">{row().dateText}</span>
        <span>{row().minutesText}</span>
        <span class={`ml-auto ${TONE_CLASS[row().statusTone]}`}>{row().statusLabel}</span>
      </div>
      <Show when={row().files.length > 0}>
        <div class="flex flex-wrap gap-x-4 gap-y-2">
          <For each={row().files}>
            {(file) => (
              <a class="text-accent [overflow-wrap:anywhere]" href={file.url} download={file.name}>
                {file.name}
              </a>
            )}
          </For>
        </div>
      </Show>
      <Show when={row().canRetryNotes}>
        <RetryNotes row={row()} />
      </Show>
    </li>
  );
};

export default PastCallItem;

import { Show, type JSX } from "solid-js";
import { getUploadStatusText } from "./uploadRules";
import { lastUploadProblem, totalWaitingUploads } from "./uploader";

// Outside every screen, so it stays visible after leaving a call while the last
// chunks are still going up.
const UploadStatus = (): JSX.Element => {
  const text = (): string => {
    return getUploadStatusText(totalWaitingUploads(), lastUploadProblem());
  };
  return (
    <Show when={text() !== ""}>
      <p
        role="status"
        class="fixed inset-x-4 bottom-4 m-0 mx-auto max-w-[688px] rounded-lg border border-warning bg-card px-3.5 py-2.5 text-strong"
      >
        {text()}
      </p>
    </Show>
  );
};

export default UploadStatus;

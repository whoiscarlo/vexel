import { Show, type JSX } from "solid-js";

// Takes no room when there is nothing to say.
const ErrorText = (props: { text: string }): JSX.Element => {
  return (
    <Show when={props.text !== ""}>
      <p class="m-0 text-danger">{props.text}</p>
    </Show>
  );
};

export default ErrorText;

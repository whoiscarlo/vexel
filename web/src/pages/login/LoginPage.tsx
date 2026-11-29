import { useMutation, useQueryClient } from "@tanstack/solid-query";
import { onMount, type JSX } from "solid-js";
import { getErrorText } from "../../api/fetch";
import Button from "../../components/Button";
import Card from "../../components/Card";
import ErrorText from "../../components/ErrorText";
import { meKeys } from "../home/keys";
import { login, toLoginName } from "./api";

const INPUT_CLASS =
  "rounded-lg border border-line bg-page px-3 py-2.5 font-[inherit] text-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

interface Credentials {
  name: string;
  passphrase: string;
}

const LoginPage = (): JSX.Element => {
  const queryClient = useQueryClient();
  let nameInput: HTMLInputElement | undefined;
  let passphraseInput: HTMLInputElement | undefined;

  // Logging in changes who "me" is; the app shows home once it has reloaded.
  const loginMutation = useMutation(() => ({
    mutationFn: async (credentials: Credentials): Promise<void> => {
      await login(toLoginName(credentials.name), credentials.passphrase);
    },
    onSuccess: async (): Promise<void> => {
      await queryClient.invalidateQueries({ queryKey: meKeys.me() });
    },
  }));

  const errorText = (): string => {
    return loginMutation.isError ? getErrorText(loginMutation.error) : "";
  };

  // Read at submit time, not from typing events: a password manager's autofill
  // doesn't always send them.
  const submit = (event: SubmitEvent): void => {
    event.preventDefault();
    const name = nameInput?.value ?? "";
    const passphrase = passphraseInput?.value ?? "";
    loginMutation.mutate({ name, passphrase });
  };

  onMount(() => {
    nameInput?.focus();
  });

  return (
    <form onSubmit={submit}>
      <Card class="mx-auto mt-[10vh] max-w-[360px]">
        <h1 class="m-0 text-[28px] font-semibold text-strong">Vexel</h1>
        <p class="m-0 text-muted">Calls in Vexel are recorded and turned into notes.</p>
        <input ref={nameInput} class={INPUT_CLASS} type="text" autocomplete="username" placeholder="Name" aria-label="Name" required />
        <input
          ref={passphraseInput}
          class={INPUT_CLASS}
          type="password"
          autocomplete="current-password"
          placeholder="Passphrase"
          aria-label="Passphrase"
          required
        />
        <Button type="submit" variant="primary" isDisabled={loginMutation.isPending}>
          Log in
        </Button>
        <ErrorText text={errorText()} />
      </Card>
    </form>
  );
};

export default LoginPage;

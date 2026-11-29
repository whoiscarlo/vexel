// The login screen: name, passphrase, and the line saying calls are recorded.

import { getErrorText, login, type Session } from "./api.ts";
import { createButton, createElement } from "./dom.ts";

export function renderLogin(container: HTMLElement, onLoggedIn: (session: Session) => void): void {
  const form = createElement("form", "card login");
  const title = createElement("h1", "", "Vexel");
  const notice = createElement("p", "notice", "Calls in Vexel are recorded and turned into notes.");

  const nameInput = createInput("text", "username", "Name");
  const passphraseInput = createInput("password", "current-password", "Passphrase");
  const errorText = createElement("p", "error");
  const submitButton = createButton("Log in", "button primary");
  submitButton.type = "submit";

  form.append(title, notice, nameInput, passphraseInput, submitButton, errorText);
  container.replaceChildren(form);
  nameInput.focus();

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = nameInput.value.trim().toLowerCase();
    const passphrase = passphraseInput.value;
    void submitLogin(name, passphrase, submitButton, errorText, onLoggedIn);
  });
}

async function submitLogin(
  name: string,
  passphrase: string,
  submitButton: HTMLButtonElement,
  errorText: HTMLElement,
  onLoggedIn: (session: Session) => void,
): Promise<void> {
  submitButton.disabled = true;
  errorText.textContent = "";
  try {
    const session = await login(name, passphrase);
    onLoggedIn(session);
  } catch (error: unknown) {
    errorText.textContent = getErrorText(error);
    submitButton.disabled = false;
  }
}

function createInput(type: string, autocomplete: AutoFill, placeholder: string): HTMLInputElement {
  const input = createElement("input", "input");
  input.type = type;
  input.autocomplete = autocomplete;
  input.placeholder = placeholder;
  input.required = true;
  input.setAttribute("aria-label", placeholder);
  return input;
}

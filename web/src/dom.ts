// Small helpers for building the page without a framework. Text always goes in
// through textContent, so a name or a server message can never become HTML.

export function createElement<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  className = "",
  text = "",
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tagName);
  if (className !== "") {
    element.className = className;
  }
  if (text !== "") {
    element.textContent = text;
  }
  return element;
}

export function createButton(text: string, className = "button"): HTMLButtonElement {
  const button = createElement("button", className, text);
  button.type = "button";
  return button;
}

export function getApp(): HTMLElement {
  const app = document.querySelector<HTMLElement>("#app");
  if (app === null) {
    throw new Error("index.html has no #app element");
  }
  return app;
}

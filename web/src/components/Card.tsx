import type { JSX } from "solid-js";

const Card = (props: { children: JSX.Element; class?: string }): JSX.Element => {
  return (
    <section class={`flex flex-col gap-4 rounded-xl border border-line bg-card p-6 ${props.class ?? ""}`}>{props.children}</section>
  );
};

export default Card;

import type { JSX } from "solid-js";

export type ButtonVariant = "plain" | "primary" | "danger" | "quiet";
export type ButtonSize = "normal" | "big";

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  plain: "bg-line text-strong",
  primary: "bg-accent text-strong",
  danger: "bg-danger text-strong",
  quiet: "bg-transparent text-muted",
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  normal: "px-4 py-2.5",
  big: "min-w-[140px] px-6 py-4 text-lg",
};

interface ButtonProps {
  children: JSX.Element;
  onClick?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  type?: "button" | "submit";
  isDisabled?: boolean;
  // Mute and Share screen get an outline while they are on.
  isActive?: boolean;
}

const Button = (props: ButtonProps): JSX.Element => {
  const variantClass = (): string => {
    return VARIANT_CLASS[props.variant ?? "plain"];
  };
  const sizeClass = (): string => {
    return SIZE_CLASS[props.size ?? "normal"];
  };
  return (
    <button
      type={props.type ?? "button"}
      class={`cursor-pointer rounded-lg border-none font-[inherit] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-50 ${variantClass()} ${sizeClass()}`}
      classList={{ "outline-2 outline-warning": props.isActive === true }}
      disabled={props.isDisabled === true}
      onClick={() => props.onClick?.()}
    >
      {props.children}
    </button>
  );
};

export default Button;

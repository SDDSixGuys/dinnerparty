import type { ButtonHTMLAttributes, ReactNode } from "react";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Required: icon-only buttons need an accessible name. */
  label: string;
  children: ReactNode;
  tone?: "plain" | "filled" | "overlay";
}

const TONES = {
  plain: "text-fg hover:bg-fg/8",
  filled: "bg-card text-fg border border-line hover:border-accent",
  overlay: "bg-bg/80 text-fg backdrop-blur-md shadow-sm",
};

/** 44×44 minimum hit area, per touch guidelines, whatever the icon size. */
export default function IconButton({
  label,
  children,
  tone = "plain",
  className = "",
  type = "button",
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full transition-colors active:scale-95 disabled:opacity-40 ${TONES[tone]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

import type { ButtonHTMLAttributes, ReactNode } from "react";

interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  icon?: ReactNode;
}

/** Toggleable pill used for filters and multi-selects. */
export default function Chip({
  selected = false,
  icon,
  className = "",
  children,
  type = "button",
  ...rest
}: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-[0.9375rem] font-medium transition-colors ${
        selected
          ? "border-transparent bg-btn text-btn-fg"
          : "border-line bg-card text-fg hover:border-accent"
      } ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

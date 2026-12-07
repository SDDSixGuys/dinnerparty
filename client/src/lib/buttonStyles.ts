export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "md" | "lg";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-xl font-semibold select-none " +
  "transition-[background-color,border-color,opacity,transform] duration-150 active:scale-[0.98] " +
  "disabled:opacity-50 disabled:active:scale-100 whitespace-nowrap";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-btn text-btn-fg hover:opacity-90",
  secondary: "bg-card text-fg border border-line hover:border-accent",
  ghost: "text-fg hover:bg-fg/8",
  danger: "bg-danger text-bg hover:opacity-90",
};

const SIZES: Record<ButtonSize, string> = {
  md: "min-h-11 px-4 text-[0.9375rem]",
  lg: "min-h-13 px-6 text-base",
};

/** Shared by <Button> and links styled as buttons, so both look identical. */
export function buttonClass(
  variant: ButtonVariant = "secondary",
  size: ButtonSize = "md",
  extra = ""
): string {
  return `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${extra}`.trim();
}

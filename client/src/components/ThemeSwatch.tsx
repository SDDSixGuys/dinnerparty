import { Check } from "lucide-react";
import type { ColorScheme } from "../ThemeContext";

interface ThemeSwatchProps {
  preset: ColorScheme;
  selected: boolean;
  onSelect: () => void;
}

/** A miniature of the app in this preset's colours, so the choice is visible before picking. */
export default function ThemeSwatch({ preset, selected, onSelect }: ThemeSwatchProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`group rounded-2xl p-1.5 text-left transition-shadow ${
        selected ? "ring-2 ring-accent" : "ring-1 ring-line hover:ring-accent/60"
      }`}
    >
      <span
        aria-hidden
        className="flex h-20 overflow-hidden rounded-xl"
        style={{ background: preset.bg, border: `1px solid ${preset.border}` }}
      >
        <span className="w-5 shrink-0" style={{ background: preset.sidebar }} />
        <span className="flex flex-1 flex-col justify-between p-2">
          <span className="block h-2 w-3/4 rounded-full" style={{ background: preset.text }} />
          <span
            className="block h-1.5 w-1/2 rounded-full"
            style={{ background: preset.textMuted }}
          />
          <span className="flex items-center gap-1.5">
            <span className="block h-4 w-9 rounded-md" style={{ background: preset.buttonBg }} />
            <span className="block size-3 rounded-full" style={{ background: preset.accent }} />
          </span>
        </span>
      </span>
      <span className="flex min-h-9 items-center justify-between gap-1 px-1.5 pt-1">
        <span className="truncate text-sm font-semibold">{preset.name}</span>
        {selected && <Check className="size-4 shrink-0 text-accent" aria-hidden />}
      </span>
    </button>
  );
}

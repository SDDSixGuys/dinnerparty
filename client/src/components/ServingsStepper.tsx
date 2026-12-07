import { Minus, Plus } from "lucide-react";

interface ServingsStepperProps {
  value: number;
  onChange: (value: number) => void;
  base: number;
}

export default function ServingsStepper({ value, onChange, base }: ServingsStepperProps) {
  const step = value <= 1 ? 0.5 : 1;
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => onChange(Math.max(0.5, value - step))}
        disabled={value <= 0.5}
        aria-label="Fewer servings"
        className="grid size-11 place-items-center rounded-full border border-line bg-card disabled:opacity-40"
      >
        <Minus className="size-4.5" />
      </button>
      <output aria-live="polite" className="min-w-24 text-center">
        <span className="font-display text-xl font-bold tabular-nums">{value}</span>{" "}
        <span className="text-sm text-muted">{value === 1 ? "serving" : "servings"}</span>
      </output>
      <button
        type="button"
        onClick={() => onChange(Math.min(100, value + (value < 1 ? 0.5 : 1)))}
        aria-label="More servings"
        className="grid size-11 place-items-center rounded-full border border-line bg-card"
      >
        <Plus className="size-4.5" />
      </button>
      {value !== base && (
        <button
          type="button"
          onClick={() => onChange(base)}
          className="ml-1 min-h-11 rounded-xl px-2 text-sm font-semibold text-accent"
        >
          Reset
        </button>
      )}
    </div>
  );
}

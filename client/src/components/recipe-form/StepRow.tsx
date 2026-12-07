import { ArrowDown, ArrowUp, Timer, X } from "lucide-react";
import PhotoField from "./PhotoField";
import type { StepDraft } from "./formModel";

interface StepRowProps {
  step: StepDraft;
  index: number;
  count: number;
  autoFocus: boolean;
  onChange: (patch: Partial<StepDraft>) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
  onPickPhoto: (file: File) => void;
  onRemovePhoto: () => void;
}

const ICON_BTN =
  "grid size-11 place-items-center rounded-full text-muted hover:bg-fg/8 hover:text-fg disabled:opacity-30";

export default function StepRow({
  step,
  index,
  count,
  autoFocus,
  onChange,
  onMove,
  onRemove,
  onPickPhoto,
  onRemovePhoto,
}: StepRowProps) {
  const n = index + 1;
  return (
    <li className="rounded-2xl border border-line bg-card p-3 sm:p-4">
      <div className="flex items-center gap-1">
        <span className="mr-auto pl-1 font-display text-2xl font-bold text-accent tabular-nums">
          {n}
        </span>
        <button
          type="button"
          className={ICON_BTN}
          onClick={() => onMove(-1)}
          disabled={index === 0}
          aria-label={`Move step ${n} up`}
        >
          <ArrowUp className="size-5" />
        </button>
        <button
          type="button"
          className={ICON_BTN}
          onClick={() => onMove(1)}
          disabled={index === count - 1}
          aria-label={`Move step ${n} down`}
        >
          <ArrowDown className="size-5" />
        </button>
        <button
          type="button"
          className={`${ICON_BTN} hover:text-danger`}
          onClick={onRemove}
          disabled={count === 1}
          aria-label={`Remove step ${n}`}
        >
          <X className="size-5" />
        </button>
      </div>

      {step.stepName && (
        <input
          aria-label={`Name of step ${n}`}
          value={step.stepName}
          onChange={(e) => onChange({ stepName: e.target.value })}
          className="mt-2 h-11 w-full rounded-xl border border-line bg-bg px-3 font-semibold outline-none focus:border-accent"
        />
      )}
      <textarea
        aria-label={`Step ${n} instructions`}
        placeholder="What to do in this step"
        rows={3}
        autoFocus={autoFocus}
        value={step.text}
        onChange={(e) => onChange({ text: e.target.value })}
        className="mt-2 w-full resize-y rounded-xl border border-line bg-bg px-3 py-2.5 leading-relaxed outline-none placeholder:text-muted/70 focus:border-accent"
      />

      <div className="mt-2 flex flex-wrap items-start gap-3">
        <label className="flex h-12 items-center gap-2 rounded-xl border border-line bg-bg pr-3 pl-3 focus-within:border-accent">
          <Timer className="size-5 text-muted" aria-hidden />
          <span className="sr-only">Timer for step {n}, in minutes</span>
          <input
            inputMode="numeric"
            placeholder="Timer"
            value={step.timerMinutes}
            onChange={(e) => onChange({ timerMinutes: e.target.value.replace(/[^\d.]/g, "") })}
            className="w-16 bg-transparent outline-none placeholder:text-muted/70"
          />
          <span className="text-sm text-muted">min</span>
        </label>
        <div className="min-w-0 flex-1">
          <PhotoField
            variant="step"
            label="Add photo"
            photo={step.photo}
            onPick={onPickPhoto}
            onRemove={onRemovePhoto}
          />
        </div>
      </div>
    </li>
  );
}

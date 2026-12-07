import { X } from "lucide-react";
import type { IngredientDraft } from "./formModel";

const CELL =
  "h-12 w-full min-w-0 rounded-xl border border-line bg-bg px-3 text-fg placeholder:text-muted/70 outline-none focus:border-accent";

interface IngredientRowProps {
  row: IngredientDraft;
  index: number;
  autoFocus: boolean;
  canRemove: boolean;
  onChange: (patch: Partial<IngredientDraft>) => void;
  onRemove: () => void;
  onEnter: () => void;
  unitListId: string;
}

export default function IngredientRow({
  row,
  index,
  autoFocus,
  canRemove,
  onChange,
  onRemove,
  onEnter,
  unitListId,
}: IngredientRowProps) {
  const n = index + 1;
  return (
    <li className="grid grid-cols-[4.25rem_5.25rem_minmax(0,1fr)_2.75rem] items-start gap-2 sm:grid-cols-[5rem_6.5rem_minmax(0,1fr)_2.75rem]">
      <input
        aria-label={`Amount for ingredient ${n}`}
        inputMode="decimal"
        placeholder="1½"
        value={row.quantity}
        onChange={(e) => onChange({ quantity: e.target.value })}
        className={`${CELL} text-center`}
      />
      <input
        aria-label={`Unit for ingredient ${n}`}
        list={unitListId}
        placeholder="cup"
        autoCapitalize="off"
        value={row.unit}
        onChange={(e) => onChange({ unit: e.target.value })}
        className={CELL}
      />
      <div className="min-w-0">
        <input
          aria-label={`Ingredient ${n}`}
          placeholder="Ingredient"
          autoFocus={autoFocus}
          enterKeyHint="next"
          value={row.name}
          onChange={(e) => onChange({ name: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onEnter();
            }
          }}
          className={CELL}
        />
        {row.notes && (
          <input
            aria-label={`Notes for ingredient ${n}`}
            placeholder="Notes"
            value={row.notes}
            onChange={(e) => onChange({ notes: e.target.value })}
            className={`${CELL} mt-1.5 h-10 text-sm`}
          />
        )}
      </div>
      <button
        type="button"
        onClick={onRemove}
        disabled={!canRemove}
        aria-label={`Remove ingredient ${n}`}
        className="grid size-11 place-items-center rounded-full text-muted hover:text-danger disabled:opacity-30"
      >
        <X className="size-5" />
      </button>
    </li>
  );
}

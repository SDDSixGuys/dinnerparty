import { Check } from "lucide-react";
import type { Ingredient } from "../api/recipes";
import { groupRuns } from "../lib/groups";
import { formatQuantity, scaleQuantity } from "../lib/quantity";

interface IngredientListProps {
  ingredients: Ingredient[];
  factor: number;
  checked: Set<string>;
  onToggle: (id: string) => void;
  large?: boolean;
}

/** Tap an ingredient to tick it off as it goes into the bowl. */
export default function IngredientList({
  ingredients,
  factor,
  checked,
  onToggle,
  large = false,
}: IngredientListProps) {
  if (!ingredients.length) return <p className="text-muted">No ingredients listed.</p>;

  return (
    <div className="space-y-5">
      {groupRuns(ingredients).map((group, gi) => (
        <div key={gi}>
          {group.name && <h3 className="mb-1 text-lg font-semibold">{group.name}</h3>}
          <ul>
            {group.items.map(({ item, index }) => {
              const id = String(index);
              const done = checked.has(id);
              const qty = formatQuantity(scaleQuantity(item.quantity, factor));
              return (
                <li key={index}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={done}
                    onClick={() => onToggle(id)}
                    className={`flex min-h-12 w-full items-start gap-3 border-b border-line/60 py-2.5 text-left transition-opacity ${
                      large ? "text-xl" : "text-[1.0625rem]"
                    } ${done ? "opacity-45" : ""}`}
                  >
                    <span
                      aria-hidden
                      className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2 transition-colors ${
                        done ? "border-accent bg-accent text-bg" : "border-line"
                      }`}
                    >
                      {done && <Check className="size-3.5" strokeWidth={3.5} />}
                    </span>
                    <span className={`leading-snug ${done ? "line-through decoration-2" : ""}`}>
                      {(qty || item.unit) && (
                        <strong className="font-bold">
                          {qty}
                          {item.unit ? ` ${item.unit}` : ""}{" "}
                        </strong>
                      )}
                      {item.name}
                      {item.notes && <span className="text-muted">, {item.notes}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

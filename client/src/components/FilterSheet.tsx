import { useState } from "react";
import {
  COURSE_OPTIONS,
  CUISINE_OPTIONS,
  DIFFICULTY_OPTIONS,
  TIME_OPTIONS,
  countFilters,
  toggleIn,
  type RecipeFilters,
} from "../lib/recipeFilters";
import Button from "./Button";
import Chip from "./Chip";
import Sheet from "./Sheet";

interface FilterSheetProps {
  open: boolean;
  onClose: () => void;
  value: RecipeFilters;
  onApply: (filters: RecipeFilters) => void;
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="mt-5 first:mt-1">
      <legend className="mb-2.5 font-display text-lg font-semibold">{title}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function FilterForm({
  initial,
  onApply,
  onClose,
}: {
  initial: RecipeFilters;
  onApply: (f: RecipeFilters) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const empty: RecipeFilters = { difficulty: [], course: [], cuisine: [] };

  return (
    <>
      <Group title="Total time">
        {TIME_OPTIONS.map((m) => (
          <Chip
            key={m}
            selected={draft.maxTime === m}
            onClick={() => setDraft({ ...draft, maxTime: draft.maxTime === m ? undefined : m })}
          >
            {m < 60 ? `${m} min` : `${m / 60} hr`} or less
          </Chip>
        ))}
      </Group>
      <Group title="Difficulty">
        {DIFFICULTY_OPTIONS.map((d) => (
          <Chip
            key={d.value}
            selected={draft.difficulty.includes(d.value)}
            onClick={() => setDraft({ ...draft, difficulty: toggleIn(draft.difficulty, d.value) })}
          >
            {d.label}
          </Chip>
        ))}
      </Group>
      <Group title="Meal">
        {COURSE_OPTIONS.map((c) => (
          <Chip
            key={c}
            selected={draft.course.includes(c)}
            onClick={() => setDraft({ ...draft, course: toggleIn(draft.course, c) })}
          >
            {c}
          </Chip>
        ))}
      </Group>
      <Group title="Cuisine">
        {CUISINE_OPTIONS.map((c) => (
          <Chip
            key={c}
            selected={draft.cuisine.includes(c)}
            onClick={() => setDraft({ ...draft, cuisine: toggleIn(draft.cuisine, c) })}
          >
            {c}
          </Chip>
        ))}
      </Group>

      <div className="sticky bottom-0 -mx-5 mt-6 flex gap-3 border-t border-line bg-card px-5 pt-3">
        <Button
          className="flex-1"
          onClick={() => setDraft(empty)}
          disabled={countFilters(draft) === 0}
        >
          Clear all
        </Button>
        <Button
          variant="primary"
          className="flex-1"
          onClick={() => {
            onApply(draft);
            onClose();
          }}
        >
          Show recipes
        </Button>
      </div>
    </>
  );
}

export default function FilterSheet({ open, onClose, value, onApply }: FilterSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Filter recipes">
      <FilterForm initial={value} onApply={onApply} onClose={onClose} />
    </Sheet>
  );
}

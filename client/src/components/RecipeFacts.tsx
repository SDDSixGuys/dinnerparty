import type { RecipeDetail } from "../api/recipes";
import { formatMinutes } from "../lib/format";

const DIFFICULTY: Record<string, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };

export default function RecipeFacts({ recipe }: { recipe: RecipeDetail }) {
  const facts = [
    { label: "Total", value: formatMinutes(recipe.totalTimeMinutes) },
    { label: "Prep", value: formatMinutes(recipe.prepTimeMinutes) },
    { label: "Cook", value: formatMinutes(recipe.cookTimeMinutes) },
    { label: "Serves", value: recipe.servings > 0 ? String(recipe.servings) : "" },
    { label: "Difficulty", value: DIFFICULTY[recipe.difficulty] ?? recipe.difficulty },
    { label: "Cuisine", value: recipe.cuisine ?? "" },
    { label: "Meal", value: recipe.course ?? "" },
  ].filter((f) => f.value);

  return (
    <dl className="flex flex-wrap gap-x-7 gap-y-3">
      {facts.map((f) => (
        <div key={f.label}>
          <dt className="text-sm text-muted">{f.label}</dt>
          <dd className="font-display text-lg font-semibold">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

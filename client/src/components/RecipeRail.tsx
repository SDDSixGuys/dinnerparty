import type { RecipeListItem } from "../api/recipes";
import RecipeCard from "./RecipeCard";
import RecipeCardSkeleton from "./RecipeCardSkeleton";

/** Horizontally scrolling row of cards (snap-scrolls on touch), used on the home screen. */
export default function RecipeRail({
  recipes,
  loading = false,
}: {
  recipes?: RecipeListItem[];
  loading?: boolean;
}) {
  const items = loading && !recipes ? null : (recipes ?? []);
  return (
    <ul className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 md:-mx-8 md:scroll-px-8 md:px-8">
      {items
        ? items.map((r, i) => (
            <li key={r.id} className="w-[44vw] max-w-64 min-w-40 shrink-0 snap-start">
              <RecipeCard recipe={r} eager={i < 3} />
            </li>
          ))
        : Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="w-[44vw] max-w-64 min-w-40 shrink-0">
              <RecipeCardSkeleton />
            </li>
          ))}
    </ul>
  );
}

import type { RecipeListItem } from "../api/recipes";
import RecipeCard from "./RecipeCard";
import RecipeCardSkeleton from "./RecipeCardSkeleton";

const GRID = "grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4";

interface RecipeGridProps {
  recipes?: RecipeListItem[];
  loading?: boolean;
  skeletonCount?: number;
}

export default function RecipeGrid({
  recipes,
  loading = false,
  skeletonCount = 6,
}: RecipeGridProps) {
  if (loading && !recipes) {
    return (
      <div className={GRID} aria-busy="true" aria-label="Loading recipes">
        {Array.from({ length: skeletonCount }, (_, i) => (
          <RecipeCardSkeleton key={i} />
        ))}
      </div>
    );
  }
  return (
    <ul className={GRID}>
      {recipes?.map((r, i) => (
        <li key={r.id}>
          <RecipeCard recipe={r} eager={i < 4} />
        </li>
      ))}
    </ul>
  );
}

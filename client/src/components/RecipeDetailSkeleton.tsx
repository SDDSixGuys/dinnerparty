import Skeleton from "./Skeleton";

export default function RecipeDetailSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-safe md:px-8" aria-busy="true" aria-label="Loading recipe">
      <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
        <Skeleton className="aspect-[4/3] rounded-3xl" />
        <div>
          <Skeleton className="h-12 w-11/12" />
          <Skeleton className="mt-3 h-12 w-2/3" />
          <Skeleton className="mt-6 h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-4/5" />
          <div className="mt-6 flex gap-6">
            <Skeleton className="h-10 w-20" />
            <Skeleton className="h-10 w-20" />
            <Skeleton className="h-10 w-20" />
          </div>
        </div>
      </div>
      <div className="mt-10 space-y-4">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-6 w-full max-w-lg" />
        ))}
      </div>
    </div>
  );
}

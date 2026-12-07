import Skeleton from "./Skeleton";

/** Shown while a route's code chunk loads; mirrors the usual page header + grid shape. */
export default function PageSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-safe pt-safe md:px-8" aria-busy="true">
      <Skeleton className="mt-6 h-9 w-48" />
      <Skeleton className="mt-6 h-12 w-full max-w-xl rounded-xl" />
      <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i}>
            <Skeleton className="aspect-[4/3] rounded-2xl" />
            <Skeleton className="mt-3 h-5 w-3/4" />
          </div>
        ))}
      </div>
    </div>
  );
}

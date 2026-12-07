import { useState } from "react";
import type { ImageView } from "../api/types";

interface RecipeImageProps {
  image: ImageView | null;
  title: string;
  /** "thumb" for cards and lists, "full" on the recipe page. */
  variant?: "thumb" | "full";
  className?: string;
  eager?: boolean;
}

/**
 * Fills its (aspect-ratio-sized) parent, so there's no layout shift while loading.
 * Recipes without a photo get a typographic tile instead of a broken image.
 */
export default function RecipeImage({
  image,
  title,
  variant = "thumb",
  className = "",
  eager = false,
}: RecipeImageProps) {
  const [failed, setFailed] = useState(false);
  const src = image ? (variant === "thumb" ? image.thumbUrl || image.url : image.url) : "";

  if (!src || failed) {
    return (
      <div
        aria-hidden
        className={`grid size-full place-items-center bg-accent/12 font-display text-[clamp(2rem,12cqi,5rem)] font-bold text-accent/70 [container-type:inline-size] ${className}`}
      >
        {title.trim().charAt(0).toUpperCase() || "·"}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt=""
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={eager ? "high" : "auto"}
      onError={() => setFailed(true)}
      className={`size-full object-cover ${className}`}
    />
  );
}

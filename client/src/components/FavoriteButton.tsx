import { Heart } from "lucide-react";
import toast from "react-hot-toast";
import { useToggleFavorite } from "../hooks/useRecipes";
import { errorMessage } from "../lib/errors";
import IconButton from "./IconButton";

interface FavoriteButtonProps {
  recipeId: string;
  isFavorite: boolean;
  tone?: "plain" | "overlay";
  className?: string;
}

export default function FavoriteButton({
  recipeId,
  isFavorite,
  tone = "plain",
  className = "",
}: FavoriteButtonProps) {
  const toggle = useToggleFavorite();
  return (
    <IconButton
      tone={tone}
      className={className}
      label={isFavorite ? "Remove from favourites" : "Add to favourites"}
      aria-pressed={isFavorite}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle.mutate(
          { id: recipeId, isFavorite: !isFavorite },
          { onError: (err) => toast.error(errorMessage(err, "Couldn't update favourites")) }
        );
      }}
    >
      <Heart
        className={`size-5 transition-transform ${isFavorite ? "scale-110 fill-accent text-accent" : ""}`}
      />
    </IconButton>
  );
}

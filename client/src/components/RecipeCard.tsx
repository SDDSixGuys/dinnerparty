import { Link } from "react-router-dom";
import type { RecipeListItem } from "../api/recipes";
import { usePrefetchRecipe } from "../hooks/useRecipes";
import FavoriteButton from "./FavoriteButton";
import RecipeImage from "./RecipeImage";
import RecipeMeta from "./RecipeMeta";

interface RecipeCardProps {
  recipe: RecipeListItem;
  /** Load the image eagerly (first row above the fold). */
  eager?: boolean;
}

export default function RecipeCard({ recipe, eager = false }: RecipeCardProps) {
  const prefetch = usePrefetchRecipe();
  const warm = () => prefetch(recipe.id);

  return (
    <article className="group relative">
      <Link
        to={`/recipes/${recipe.id}`}
        onPointerEnter={warm}
        onTouchStart={warm}
        onFocus={warm}
        className="block rounded-2xl outline-offset-4"
      >
        <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-card">
          <RecipeImage
            image={recipe.image}
            title={recipe.title}
            eager={eager}
            className="transition-transform duration-500 group-hover:scale-[1.03]"
          />
        </div>
        <h3 className="mt-2.5 line-clamp-2 text-[1.0625rem] font-semibold leading-snug md:text-lg">
          {recipe.title}
        </h3>
        <RecipeMeta
          className="mt-1"
          totalTimeMinutes={recipe.totalTimeMinutes}
          difficulty={recipe.difficulty}
        />
      </Link>
      <FavoriteButton
        recipeId={recipe.id}
        isFavorite={recipe.isFavorite}
        tone="overlay"
        className="absolute top-2 right-2"
      />
    </article>
  );
}

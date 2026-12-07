import { SearchX } from "lucide-react";
import { useParams } from "react-router-dom";
import { ApiError } from "../api/http";
import Button from "../components/Button";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import RecipeDetailSkeleton from "../components/RecipeDetailSkeleton";
import RecipeView from "../components/RecipeView";
import { useBack } from "../hooks/useBack";
import { useRecipe } from "../hooks/useRecipes";

export default function RecipeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const back = useBack("/recipes");
  const { data: recipe, isPending, isError, error, refetch } = useRecipe(id);

  if (recipe) return <RecipeView key={recipe.id} recipe={recipe} onBack={back} />;

  return (
    <>
      <PageHeader title="Recipe" hideTitle onBack={back} backLabel="Back to recipes" />
      {isPending && <RecipeDetailSkeleton />}
      {isError &&
        (error instanceof ApiError && error.status === 404 ? (
          <EmptyState
            icon={<SearchX className="size-7" />}
            title="Recipe not found"
            body="It may have been deleted, or the link is wrong."
            actions={<Button onClick={back}>Back to recipes</Button>}
          />
        ) : (
          <EmptyState
            icon={<SearchX className="size-7" />}
            title="Couldn't load this recipe"
            body="Check your connection and try again."
            actions={<Button onClick={() => void refetch()}>Try again</Button>}
          />
        ))}
    </>
  );
}

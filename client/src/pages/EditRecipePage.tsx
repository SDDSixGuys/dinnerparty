import { SearchX } from "lucide-react";
import toast from "react-hot-toast";
import { useParams } from "react-router-dom";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import Button from "../components/Button";
import RecipeDetailSkeleton from "../components/RecipeDetailSkeleton";
import RecipeForm from "../components/recipe-form/RecipeForm";
import { draftFromRecipe } from "../components/recipe-form/formModel";
import { useBack } from "../hooks/useBack";
import { useRecipe, useUpdateRecipe } from "../hooks/useRecipes";
import { errorMessage } from "../lib/errors";

export default function EditRecipePage() {
  const { id = "" } = useParams<{ id: string }>();
  const back = useBack(`/recipes/${id}`);
  // Always edit the latest saved version, not a possibly stale cache entry.
  const { data: recipe, isError, refetch, isFetchedAfterMount } = useRecipe(id, { fresh: true });
  const update = useUpdateRecipe();

  if (!recipe || !isFetchedAfterMount) {
    return (
      <>
        <PageHeader title="Edit recipe" onBack={back} backLabel="Cancel" />
        {isError ? (
          <EmptyState
            icon={<SearchX className="size-7" />}
            title="Couldn't load this recipe"
            body="Check your connection and try again."
            actions={<Button onClick={() => void refetch()}>Try again</Button>}
          />
        ) : (
          <RecipeDetailSkeleton />
        )}
      </>
    );
  }

  return (
    <RecipeForm
      key={recipe.id}
      title="Edit recipe"
      mode="update"
      initial={draftFromRecipe(recipe)}
      saving={update.isPending}
      submitLabel="Save changes"
      onCancel={back}
      onSubmit={(input) =>
        update.mutate(
          { id: recipe.id, input },
          {
            onSuccess: () => {
              toast.success("Changes saved");
              back();
            },
            onError: (err) => toast.error(errorMessage(err, "Couldn't save your changes")),
          }
        )
      }
    />
  );
}

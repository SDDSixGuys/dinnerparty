import { useState } from "react";
import toast from "react-hot-toast";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import RecipeForm from "../components/recipe-form/RecipeForm";
import { emptyDraft } from "../components/recipe-form/formModel";
import { useBack } from "../hooks/useBack";
import { useCreateRecipe } from "../hooks/useRecipes";
import { errorMessage } from "../lib/errors";

export default function CreateRecipePage() {
  const navigate = useNavigate();
  const back = useBack("/recipes");
  const { user } = useAuth();
  const [params] = useSearchParams();
  const folderId = params.get("folder");
  const [initial] = useState(() =>
    emptyDraft(user?.preferences.defaultServings ?? 4, folderId ? [folderId] : [])
  );
  const create = useCreateRecipe();

  return (
    <RecipeForm
      title="New recipe"
      mode="create"
      initial={initial}
      saving={create.isPending}
      submitLabel="Save recipe"
      onCancel={back}
      onSubmit={(input) =>
        create.mutate(input, {
          onSuccess: (recipe) => {
            toast.success("Recipe saved");
            navigate(`/recipes/${recipe.id}`, { replace: true });
          },
          onError: (err) => toast.error(errorMessage(err, "Couldn't save the recipe")),
        })
      }
    />
  );
}

import { useCallback } from "react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import { recipeApiClient, type RecipeDetail } from "../api/recipes";

/** After any import: file it into the current folder (best effort), then open the recipe. */
export function useFinishImport(folderId: string | undefined, onDone: () => void) {
  const navigate = useNavigate();
  return useCallback(
    async (recipe: RecipeDetail) => {
      if (folderId) {
        await recipeApiClient
          .update(recipe.id, { folderIds: [...new Set([...recipe.folderIds, folderId])] })
          .catch(() => undefined);
      }
      toast.success("Recipe imported");
      onDone();
      navigate(`/recipes/${recipe.id}`);
    },
    [folderId, onDone, navigate]
  );
}

import { useState } from "react";
import toast from "react-hot-toast";
import type { RecipeDetail } from "../api/recipes";
import { useFolders } from "../hooks/useFolders";
import { useUpdateRecipe } from "../hooks/useRecipes";
import { errorMessage } from "../lib/errors";
import { toggleIn } from "../lib/recipeFilters";
import FolderChecklist from "./FolderChecklist";
import Sheet from "./Sheet";

function AssignBody({ recipe }: { recipe: RecipeDetail }) {
  const { flat, isPending } = useFolders();
  const update = useUpdateRecipe();
  const [selected, setSelected] = useState(recipe.folderIds);

  const toggle = (folderId: string) => {
    const previous = selected;
    const next = toggleIn(selected, folderId);
    setSelected(next);
    update.mutate(
      { id: recipe.id, input: { folderIds: next } },
      {
        onError: (err) => {
          setSelected(previous);
          toast.error(errorMessage(err, "Couldn't update folders"));
        },
      }
    );
  };

  if (isPending) return <p className="py-2 text-muted">Loading folders…</p>;
  return <FolderChecklist folders={flat} selected={selected} onToggle={toggle} />;
}

export default function FolderAssignSheet({
  open,
  onClose,
  recipe,
}: {
  open: boolean;
  onClose: () => void;
  recipe: RecipeDetail;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Folders"
      description="A recipe can live in more than one folder."
    >
      <AssignBody recipe={recipe} />
    </Sheet>
  );
}

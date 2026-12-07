import { FileDown, FolderInput, Pencil, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import Sheet from "./Sheet";

interface RecipeActionsSheetProps {
  open: boolean;
  onClose: () => void;
  recipeId: string;
  folderCount: number;
  onFolders: () => void;
  onExport: () => void;
  onDelete: () => void;
}

const ROW =
  "flex min-h-13 w-full items-center gap-3 rounded-xl px-3 text-left font-medium transition-colors hover:bg-fg/6";

export default function RecipeActionsSheet({
  open,
  onClose,
  recipeId,
  folderCount,
  onFolders,
  onExport,
  onDelete,
}: RecipeActionsSheetProps) {
  const then = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Recipe options">
      <div className="-mx-1">
        <Link to={`/recipes/${recipeId}/edit`} className={ROW} onClick={onClose}>
          <Pencil className="size-5 text-muted" aria-hidden /> Edit recipe
        </Link>
        <button type="button" className={ROW} onClick={then(onFolders)}>
          <FolderInput className="size-5 text-muted" aria-hidden />
          <span className="flex-1">Folders</span>
          {folderCount > 0 && <span className="text-sm text-muted">In {folderCount}</span>}
        </button>
        <button type="button" className={ROW} onClick={then(onExport)}>
          <FileDown className="size-5 text-muted" aria-hidden /> Download as PDF
        </button>
        <button type="button" className={`${ROW} text-danger`} onClick={then(onDelete)}>
          <Trash2 className="size-5" aria-hidden /> Delete recipe
        </button>
      </div>
    </Sheet>
  );
}

import { Folder, MoreHorizontal } from "lucide-react";
import { Link } from "react-router-dom";
import type { FolderItem } from "../api/folders";

interface FolderTileProps {
  folder: FolderItem;
  subfolderCount: number;
  onMore: (folder: FolderItem) => void;
}

/** A folder you can open with one tap; its actions sit behind an explicit button (no
 * right-click or long-press needed on touch screens). */
export default function FolderTile({ folder, subfolderCount, onMore }: FolderTileProps) {
  return (
    <div className="flex min-h-14 items-center rounded-2xl border border-line bg-card transition-colors hover:border-accent">
      <Link
        to={`/recipes?folder=${folder.id}`}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl py-2 pl-3.5"
      >
        <Folder
          aria-hidden
          className="size-5 shrink-0 text-accent"
          style={folder.color ? { color: folder.color } : undefined}
        />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{folder.name}</span>
          {subfolderCount > 0 && (
            <span className="block text-xs text-muted">
              {subfolderCount} {subfolderCount === 1 ? "folder" : "folders"}
            </span>
          )}
        </span>
      </Link>
      <button
        type="button"
        onClick={() => onMore(folder)}
        aria-label={`Options for ${folder.name}`}
        className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-fg"
      >
        <MoreHorizontal className="size-5" />
      </button>
    </div>
  );
}

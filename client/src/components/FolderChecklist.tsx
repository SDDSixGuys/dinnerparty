import { Check, Folder } from "lucide-react";
import type { FlatFolder } from "../lib/folderTree";

interface FolderChecklistProps {
  folders: FlatFolder[];
  selected: string[];
  onToggle: (folderId: string) => void;
  disabled?: boolean;
}

/** Indented, tappable folder tree for choosing which folders a recipe lives in. */
export default function FolderChecklist({
  folders,
  selected,
  onToggle,
  disabled = false,
}: FolderChecklistProps) {
  if (!folders.length) {
    return <p className="py-2 text-muted">You don't have any folders yet.</p>;
  }
  return (
    <ul className="-mx-1">
      {folders.map(({ folder, level }) => {
        const checked = selected.includes(folder.id);
        return (
          <li key={folder.id}>
            <button
              type="button"
              role="checkbox"
              aria-checked={checked}
              disabled={disabled}
              onClick={() => onToggle(folder.id)}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl pr-3 text-left transition-colors hover:bg-fg/6 disabled:opacity-60"
              style={{ paddingLeft: `${0.75 + level * 1.25}rem` }}
            >
              <span
                aria-hidden
                className={`grid size-6 shrink-0 place-items-center rounded-md border-2 transition-colors ${
                  checked ? "border-accent bg-accent text-bg" : "border-line"
                }`}
              >
                {checked && <Check className="size-4" strokeWidth={3} />}
              </span>
              <Folder
                aria-hidden
                className="size-4.5 shrink-0 text-muted"
                style={folder.color ? { color: folder.color } : undefined}
              />
              <span className="flex-1 truncate font-medium">{folder.name}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

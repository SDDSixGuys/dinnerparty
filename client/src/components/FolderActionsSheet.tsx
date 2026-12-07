import { ArrowRightLeft, Check, Folder, Pencil, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import type { FolderItem } from "../api/folders";
import { useFolderMutations, useFolders } from "../hooks/useFolders";
import { errorMessage } from "../lib/errors";
import { descendantIds } from "../lib/folderTree";
import { INPUT_CLASS } from "../lib/inputStyles";
import Button from "./Button";
import Sheet from "./Sheet";

type Mode = "menu" | "rename" | "move" | "delete";

interface FolderActionsSheetProps {
  folder: FolderItem | null;
  onClose: () => void;
  /** Called after the folder is deleted (e.g. to leave a now-missing folder view). */
  onDeleted?: (folder: FolderItem) => void;
}

const ROW =
  "flex min-h-13 w-full items-center gap-3 rounded-xl px-3 text-left font-medium transition-colors hover:bg-fg/6";

function ActionsBody({
  folder,
  onClose,
  onDeleted,
}: {
  folder: FolderItem;
  onClose: () => void;
  onDeleted?: (folder: FolderItem) => void;
}) {
  const [mode, setMode] = useState<Mode>("menu");
  const [name, setName] = useState(folder.name);
  const { folders, flat, rootFolderId } = useFolders();
  const { rename, move, remove } = useFolderMutations();

  const blocked = useMemo(() => descendantIds(folders, folder.id), [folders, folder.id]);
  const nestedCount = blocked.size - 1;
  const currentParent = folder.parentId ?? rootFolderId;

  const fail = (fallback: string) => (err: unknown) => toast.error(errorMessage(err, fallback));

  if (mode === "rename") {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          rename.mutate(
            { id: folder.id, name: name.trim() },
            {
              onSuccess: () => {
                toast.success("Folder renamed");
                onClose();
              },
              onError: fail("Couldn't rename the folder"),
            }
          );
        }}
      >
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-muted">Folder name</span>
          <input
            autoFocus
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        <Button
          type="submit"
          variant="primary"
          className="mt-4 w-full"
          loading={rename.isPending}
          disabled={!name.trim() || name.trim() === folder.name}
        >
          Save name
        </Button>
      </form>
    );
  }

  if (mode === "move") {
    const targets = [
      { id: rootFolderId, name: "Top level", level: 0 },
      ...flat
        .filter((f) => !blocked.has(f.folder.id))
        .map((f) => ({ id: f.folder.id, name: f.folder.name, level: f.level + 1 })),
    ];
    return (
      <ul className="-mx-1">
        {targets.map((t) => {
          const current = t.id === currentParent;
          return (
            <li key={t.id}>
              <button
                type="button"
                disabled={current || move.isPending}
                onClick={() =>
                  move.mutate(
                    { id: folder.id, parentId: t.id },
                    {
                      onSuccess: () => {
                        toast.success(`Moved to ${t.name}`);
                        onClose();
                      },
                      onError: fail("Couldn't move the folder"),
                    }
                  )
                }
                className={`${ROW} disabled:opacity-60`}
                style={{ paddingLeft: `${0.75 + t.level * 1.25}rem` }}
              >
                <Folder className="size-4.5 shrink-0 text-muted" aria-hidden />
                <span className="flex-1 truncate">{t.name}</span>
                {current && (
                  <Check className="size-4.5 text-accent" aria-label="Current location" />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  if (mode === "delete") {
    return (
      <div>
        <p>
          {nestedCount > 0
            ? `“${folder.name}” and the ${nestedCount} ${nestedCount === 1 ? "folder" : "folders"} inside it will be deleted.`
            : `“${folder.name}” will be deleted.`}{" "}
          Recipes inside aren't deleted; they stay in your library.
        </p>
        <div className="mt-5 flex gap-3">
          <Button className="flex-1" onClick={() => setMode("menu")}>
            Cancel
          </Button>
          <Button
            variant="danger"
            className="flex-1"
            loading={remove.isPending}
            onClick={() =>
              remove.mutate(folder.id, {
                onSuccess: () => {
                  toast.success("Folder deleted");
                  onClose();
                  onDeleted?.(folder);
                },
                onError: fail("Couldn't delete the folder"),
              })
            }
          >
            Delete folder
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="-mx-1">
      <button type="button" className={ROW} onClick={() => setMode("rename")}>
        <Pencil className="size-5 text-muted" aria-hidden /> Rename
      </button>
      <button type="button" className={ROW} onClick={() => setMode("move")}>
        <ArrowRightLeft className="size-5 text-muted" aria-hidden /> Move to…
      </button>
      <button type="button" className={`${ROW} text-danger`} onClick={() => setMode("delete")}>
        <Trash2 className="size-5" aria-hidden /> Delete folder
      </button>
    </div>
  );
}

export default function FolderActionsSheet({
  folder,
  onClose,
  onDeleted,
}: FolderActionsSheetProps) {
  return (
    <Sheet open={!!folder} onClose={onClose} title={folder?.name ?? "Folder"}>
      {folder && (
        <ActionsBody key={folder.id} folder={folder} onClose={onClose} onDeleted={onDeleted} />
      )}
    </Sheet>
  );
}

import { useState } from "react";
import toast from "react-hot-toast";
import { useFolderMutations } from "../hooks/useFolders";
import { errorMessage } from "../lib/errors";
import { INPUT_CLASS } from "../lib/inputStyles";
import Button from "./Button";
import Sheet from "./Sheet";

interface NewFolderSheetProps {
  open: boolean;
  onClose: () => void;
  parentId: string;
  parentName?: string;
}

function NewFolderForm({ parentId, onDone }: { parentId: string; onDone: () => void }) {
  const { create } = useFolderMutations();
  const [name, setName] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate(
          { name: name.trim(), parentId },
          {
            onSuccess: (folder) => {
              toast.success(`Created “${folder.name}”`);
              onDone();
            },
            onError: (err) => toast.error(errorMessage(err, "Couldn't create the folder")),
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
          placeholder="Weeknight dinners"
          className={INPUT_CLASS}
        />
      </label>
      <Button
        type="submit"
        variant="primary"
        className="mt-4 w-full"
        loading={create.isPending}
        disabled={!name.trim()}
      >
        Create folder
      </Button>
    </form>
  );
}

export default function NewFolderSheet({
  open,
  onClose,
  parentId,
  parentName,
}: NewFolderSheetProps) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="New folder"
      description={parentName ? `Inside ${parentName}` : undefined}
    >
      <NewFolderForm parentId={parentId} onDone={onClose} />
    </Sheet>
  );
}

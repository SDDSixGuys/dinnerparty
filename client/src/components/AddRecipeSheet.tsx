import { ChevronRight, FileText, Link2, PencilLine, Share } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../api/http";
import { useFinishImport } from "../hooks/useFinishImport";
import { useImportRecipe } from "../hooks/useRecipes";
import { errorMessage } from "../lib/errors";
import { INPUT_CLASS } from "../lib/inputStyles";
import { isIOS } from "../lib/shortcut";
import Button from "./Button";
import PasteRecipeForm from "./PasteRecipeForm";
import PdfImportForm from "./PdfImportForm";
import Sheet from "./Sheet";

interface AddRecipeSheetProps {
  open: boolean;
  onClose: () => void;
  folderId?: string;
}

function ImportForm({ folderId, onDone }: { folderId?: string; onDone: () => void }) {
  const importRecipe = useImportRecipe();
  const [url, setUrl] = useState("");
  const [pasteMode, setPasteMode] = useState(false);

  const normalizedUrl = () => {
    const trimmed = url.trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  };

  const finish = useFinishImport(folderId, onDone);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    importRecipe.mutate(normalizedUrl(), { onSuccess: finish });
  };

  // The site refused our automated fetch: switch to pasting, keeping the link as the source.
  const siteBlocked =
    importRecipe.error instanceof ApiError && importRecipe.error.code === "SITE_BLOCKED";
  if (siteBlocked || pasteMode) {
    let sourceUrl: string | undefined;
    try {
      sourceUrl = url.trim() ? new URL(normalizedUrl()).toString() : undefined;
    } catch {
      sourceUrl = undefined;
    }
    return (
      <>
        {isIOS() && (
          <Link
            to="/shortcut"
            className="mt-3 flex items-center gap-3 rounded-xl bg-accent/10 p-3 text-sm"
          >
            <Share className="size-5 shrink-0 text-accent" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="font-semibold">Easier on iPhone:</span> save it straight from Safari
              with our Shortcut.
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
          </Link>
        )}
        <PasteRecipeForm
          sourceUrl={sourceUrl}
          reason={siteBlocked ? importRecipe.error?.message : undefined}
          onImported={finish}
        />
      </>
    );
  }

  return (
    <form onSubmit={submit} className="mt-3">
      <label className="block">
        <span className="sr-only">Recipe link</span>
        <input
          type="url"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          required
          placeholder="https://"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={importRecipe.isPending}
          className={INPUT_CLASS}
        />
      </label>
      <Button
        type="submit"
        variant="primary"
        size="lg"
        className="mt-3 w-full"
        loading={importRecipe.isPending}
        disabled={!url.trim()}
      >
        {importRecipe.isPending ? "Reading the recipe…" : "Import recipe"}
      </Button>
      {importRecipe.isError && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {errorMessage(importRecipe.error, "Couldn't import that recipe")}
        </p>
      )}
      {importRecipe.isPending && (
        <p className="mt-2 text-center text-sm text-muted" aria-live="polite">
          This can take up to a minute for long pages.
        </p>
      )}
      {!importRecipe.isPending && (
        <button
          type="button"
          onClick={() => setPasteMode(true)}
          className="mt-3 min-h-11 w-full text-center text-sm font-medium text-accent underline-offset-2 hover:underline"
        >
          Or paste the recipe text instead
        </button>
      )}
    </form>
  );
}

/** iPhone only: the fastest way in, so it leads the sheet. */
function ShortcutCard({ onClose }: { onClose: () => void }) {
  return (
    <Link
      to="/shortcut"
      onClick={onClose}
      className="mb-3 flex min-h-16 items-center gap-4 rounded-2xl border border-accent/40 bg-accent/10 p-4 transition-colors hover:border-accent"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-bg">
        <Share className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">Save from Safari</span>
        <span className="block text-sm text-muted">
          Works on any recipe site. Set up the iPhone Shortcut in a minute.
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
    </Link>
  );
}

export default function AddRecipeSheet({ open, onClose, folderId }: AddRecipeSheetProps) {
  const finish = useFinishImport(folderId, onClose);
  return (
    <Sheet open={open} onClose={onClose} title="Add a recipe">
      {isIOS() && <ShortcutCard onClose={onClose} />}
      <Link
        to={folderId ? `/recipes/new?folder=${folderId}` : "/recipes/new"}
        onClick={onClose}
        className="flex min-h-16 items-center gap-4 rounded-2xl border border-line bg-bg p-4 transition-colors hover:border-accent"
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
          <PencilLine className="size-5" aria-hidden />
        </span>
        <span>
          <span className="block font-semibold">Write it yourself</span>
          <span className="block text-sm text-muted">Ingredients, steps, photos and timers</span>
        </span>
      </Link>

      <div className="mt-3 rounded-2xl border border-line bg-bg p-4">
        <div className="flex items-center gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
            <Link2 className="size-5" aria-hidden />
          </span>
          <span>
            <span className="block font-semibold">Import from a link</span>
            <span className="block text-sm text-muted">Paste a recipe page from any site</span>
          </span>
        </div>
        <ImportForm folderId={folderId} onDone={onClose} />
      </div>

      <div className="mt-3 rounded-2xl border border-line bg-bg p-4">
        <div className="flex items-center gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
            <FileText className="size-5" aria-hidden />
          </span>
          <span>
            <span className="block font-semibold">Import from a PDF</span>
            <span className="block text-sm text-muted">Recipe cards, cookbook pages or scans</span>
          </span>
        </div>
        <PdfImportForm onImported={finish} />
      </div>
    </Sheet>
  );
}

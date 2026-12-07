import { useState } from "react";
import { useImportRecipeText } from "../hooks/useRecipes";
import { errorMessage } from "../lib/errors";
import { TEXTAREA_CLASS } from "../lib/inputStyles";
import Button from "./Button";
import type { RecipeDetail } from "../api/recipes";

interface PasteRecipeFormProps {
  /** Link the user tried to import, kept as the recipe's source. */
  sourceUrl?: string;
  /** Explains why we're asking (e.g. the site blocked the automatic import). */
  reason?: string;
  onImported: (recipe: RecipeDetail) => void;
}

const MIN_CHARS = 20;
const MAX_CHARS = 20_000;

/**
 * Fallback for sites that refuse automated imports: the user copies the recipe from the page
 * (which their own browser can see) and we turn the text into a structured recipe.
 */
export default function PasteRecipeForm({ sourceUrl, reason, onImported }: PasteRecipeFormProps) {
  const importText = useImportRecipeText();
  const [text, setText] = useState("");
  const trimmed = text.trim();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (trimmed.length < MIN_CHARS) return;
    importText.mutate({ text: trimmed, sourceUrl }, { onSuccess: onImported });
  };

  return (
    <form onSubmit={submit} className="mt-3">
      {reason && (
        <p role="status" className="mb-3 rounded-xl bg-accent/10 p-3 text-sm">
          {reason}
        </p>
      )}
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Recipe text</span>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={MAX_CHARS}
          rows={8}
          placeholder="Select the recipe on the page (title, ingredients and steps), copy it, and paste it here."
          disabled={importText.isPending}
          className={`${TEXTAREA_CLASS} min-h-40 leading-relaxed`}
        />
      </label>
      <Button
        type="submit"
        variant="primary"
        size="lg"
        className="mt-3 w-full"
        loading={importText.isPending}
        disabled={trimmed.length < MIN_CHARS}
      >
        {importText.isPending ? "Reading the recipe…" : "Import pasted recipe"}
      </Button>
      {importText.isError && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {errorMessage(importText.error, "Couldn't import that recipe")}
        </p>
      )}
    </form>
  );
}

import { FileText } from "lucide-react";
import { useRef, useState } from "react";
import type { RecipeDetail } from "../api/recipes";
import { useImportRecipePdf, type PdfImportStage } from "../hooks/useRecipes";
import { errorMessage } from "../lib/errors";
import Button from "./Button";

interface PdfImportFormProps {
  onImported: (recipe: RecipeDetail) => void;
}

const STAGE_LABEL: Record<PdfImportStage, string> = {
  reading: "Opening the PDF…",
  importing: "Reading the recipe…",
};

/**
 * Picks a PDF and imports it. The file is read on the device: only its text (or, for scans,
 * a few page images) is sent, and nothing about the PDF is stored.
 */
export default function PdfImportForm({ onImported }: PdfImportFormProps) {
  const importPdf = useImportRecipePdf();
  const inputRef = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<PdfImportStage>("reading");

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset so choosing the same file again (e.g. after an error) still fires onChange.
    e.target.value = "";
    if (!file) return;
    importPdf.mutate({ file, onStage: setStage }, { onSuccess: onImported });
  };

  return (
    <div className="mt-3">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={onPick}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
      />
      <Button
        variant="secondary"
        size="lg"
        className="w-full"
        icon={<FileText className="size-5" aria-hidden />}
        loading={importPdf.isPending}
        onClick={() => inputRef.current?.click()}
      >
        {importPdf.isPending ? STAGE_LABEL[stage] : "Choose a PDF"}
      </Button>
      {importPdf.isError && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {errorMessage(importPdf.error, "Couldn't import that PDF")}
        </p>
      )}
      <p className="mt-2 text-center text-sm text-muted" aria-live="polite">
        {importPdf.isPending
          ? "This can take up to a minute for scanned pages."
          : "Your PDF stays on your device. We only send the recipe text (or, for scans, the first few pages as images)."}
      </p>
    </div>
  );
}

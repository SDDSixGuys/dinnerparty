import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Button from "../components/Button";
import PageHeader from "../components/PageHeader";
import { useFinishImport } from "../hooks/useFinishImport";
import { useImportSharedPage } from "../hooks/useRecipes";
import { errorMessage } from "../lib/errors";
import { parseSharedPage } from "../lib/sharedPage";

/**
 * Landing page for the iOS Shortcut: Safari has already loaded the recipe (past any bot
 * protection), and the Shortcut passes its recipe data here in the URL fragment. Importing
 * needs a tap, so a link from some other site can't silently add recipes to an account.
 */
export default function ImportPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [page] = useState(() => parseSharedPage(location.hash));
  const importPage = useImportSharedPage();
  const finish = useFinishImport(undefined, () => undefined);

  // Drop the payload from the address bar and history once it's been read.
  useEffect(() => {
    if (location.hash) navigate(location.pathname, { replace: true });
  }, [location.hash, location.pathname, navigate]);

  const cancel = () => navigate("/dashboard", { replace: true });

  return (
    <>
      <PageHeader title="Import recipe" onBack={cancel} backLabel="Cancel" />
      <div className="mx-auto max-w-md px-safe pt-6 md:px-8">
        {page ? (
          <div className="rounded-2xl bg-card p-5">
            <p className="text-sm text-muted">From {page.host}</p>
            <h2 className="mt-1 text-xl font-semibold break-words">
              {page.title ?? "Recipe from this page"}
            </h2>
            {!page.recipeJson && (
              <p className="mt-2 text-sm text-muted">
                This page has no structured recipe data, so our AI importer will read it.
              </p>
            )}
            <Button
              variant="primary"
              size="lg"
              className="mt-5 w-full"
              icon={<Download className="size-5" aria-hidden />}
              loading={importPage.isPending}
              onClick={() =>
                importPage.mutate(
                  { sourceUrl: page.sourceUrl, recipeJson: page.recipeJson, text: page.text },
                  { onSuccess: (recipe) => void finish(recipe) }
                )
              }
            >
              {importPage.isPending ? "Importing…" : "Save to my recipes"}
            </Button>
            <Button variant="ghost" size="lg" className="mt-2 w-full" onClick={cancel}>
              Cancel
            </Button>
            {importPage.isError && (
              <p role="alert" className="mt-3 text-sm text-danger">
                {errorMessage(importPage.error, "Couldn't import that recipe")}
              </p>
            )}
          </div>
        ) : (
          <div className="rounded-2xl bg-card p-5">
            <h2 className="text-lg font-semibold">Nothing to import</h2>
            <p className="mt-2 text-sm text-muted">
              Open a recipe in Safari, tap Share, then choose Save to DinnerParty.{" "}
              <Link
                to="/shortcut"
                className="font-medium text-accent underline-offset-2 hover:underline"
              >
                How to set it up
              </Link>
            </p>
            <Button variant="secondary" size="lg" className="mt-5 w-full" onClick={cancel}>
              Go to dashboard
            </Button>
          </div>
        )}
      </div>
    </>
  );
}

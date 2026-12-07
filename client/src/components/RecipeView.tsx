import { ChefHat, ExternalLink, MoreHorizontal, Pencil, RotateCcw } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { Link, useNavigate } from "react-router-dom";
import type { RecipeDetail } from "../api/recipes";
import { useDeleteRecipe } from "../hooks/useRecipes";
import { useStoredSet } from "../hooks/useStoredSet";
import { useWakeLock } from "../hooks/useWakeLock";
import { buttonClass } from "../lib/buttonStyles";
import { errorMessage } from "../lib/errors";
import Button from "./Button";
import ConfirmDialog from "./ConfirmDialog";
import FavoriteButton from "./FavoriteButton";
import FolderAssignSheet from "./FolderAssignSheet";
import IconButton from "./IconButton";
import IngredientList from "./IngredientList";
import PageHeader from "./PageHeader";
import RecipeActionsSheet from "./RecipeActionsSheet";
import RecipeFacts from "./RecipeFacts";
import RecipeImage from "./RecipeImage";
import SegmentedControl from "./SegmentedControl";
import ServingsStepper from "./ServingsStepper";
import StepList from "./StepList";

type Tab = "ingredients" | "steps";
const TABS = [
  { value: "ingredients", label: "Ingredients" },
  { value: "steps", label: "Steps" },
] as const;

// Side-by-side columns on wide screens and on tablets held in landscape.
const SPLIT = "lg:block md:landscape:block";

export default function RecipeView({
  recipe,
  onBack,
}: {
  recipe: RecipeDetail;
  onBack: () => void;
}) {
  const navigate = useNavigate();
  const [servings, setServings] = useState(recipe.servings > 0 ? recipe.servings : 0);
  const [cooking, setCooking] = useState(false);
  const [tab, setTab] = useState<Tab>("ingredients");
  const [menuOpen, setMenuOpen] = useState(false);
  const [foldersOpen, setFoldersOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const ingredientsDone = useStoredSet(`dinnerparty-ing-${recipe.id}`);
  const stepsDone = useStoredSet(`dinnerparty-steps-${recipe.id}`);
  const wakeLock = useWakeLock(cooking);
  const deleteRecipe = useDeleteRecipe();

  const factor = recipe.servings > 0 && servings > 0 ? servings / recipe.servings : 1;
  const progress = ingredientsDone.items.size + stepsDone.items.size;

  const startCooking = () => {
    setCooking(true);
    setTab("steps");
  };

  const exportPdf = async () => {
    const id = toast.loading("Preparing PDF…");
    try {
      // pdfmake is large; only load it when someone actually exports.
      const { downloadRecipeAsPDF } = await import("../utils/pdfGenerator");
      downloadRecipeAsPDF(recipe);
      toast.success("PDF downloaded", { id });
    } catch {
      toast.error("Couldn't create the PDF", { id });
    }
  };

  return (
    <>
      <PageHeader
        title={recipe.title}
        hideTitle
        onBack={onBack}
        backLabel="Back to recipes"
        actions={
          <>
            <FavoriteButton recipeId={recipe.id} isFavorite={recipe.isFavorite} />
            <Link
              to={`/recipes/${recipe.id}/edit`}
              className={buttonClass("ghost", "md", "max-md:hidden")}
            >
              <Pencil className="size-4.5" aria-hidden /> Edit
            </Link>
            <IconButton label="Recipe options" onClick={() => setMenuOpen(true)}>
              <MoreHorizontal className="size-5" />
            </IconButton>
          </>
        }
      />

      <article className="mx-auto max-w-6xl px-safe md:px-8">
        <header
          className={`grid gap-6 ${recipe.image ? "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-end lg:gap-10" : ""}`}
        >
          {recipe.image && (
            <div className="-mx-4 aspect-[4/3] overflow-hidden bg-card sm:mx-0 sm:rounded-3xl md:aspect-[16/10] md:landscape:max-h-[50dvh] lg:landscape:max-h-none">
              <RecipeImage image={recipe.image} title={recipe.title} variant="full" eager />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="font-display text-[clamp(2.25rem,6.5vw,4rem)] leading-[1] font-bold tracking-[-0.03em]">
              {recipe.title}
            </h1>
            {recipe.description && (
              <p className="mt-4 max-w-[60ch] text-lg text-muted">{recipe.description}</p>
            )}
            <div className="mt-6">
              <RecipeFacts recipe={recipe} />
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              {cooking ? (
                <Button size="lg" onClick={() => setCooking(false)}>
                  Stop cooking
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  icon={<ChefHat className="size-5" />}
                  onClick={startCooking}
                >
                  Start cooking
                </Button>
              )}
              {cooking && (
                <p className="text-sm text-muted" aria-live="polite">
                  {wakeLock.active
                    ? "Your screen will stay on."
                    : wakeLock.supported
                      ? "Turning on keep-awake…"
                      : "Tip: set auto-lock to Never while you cook."}
                </p>
              )}
              {!cooking && progress > 0 && (
                <Button
                  variant="ghost"
                  icon={<RotateCcw className="size-4.5" />}
                  onClick={() => {
                    ingredientsDone.clear();
                    stepsDone.clear();
                  }}
                >
                  Start over
                </Button>
              )}
            </div>
          </div>
        </header>

        <div className="mt-10 lg:grid lg:grid-cols-[minmax(17rem,23rem)_minmax(0,1fr)] lg:items-start lg:gap-12 md:landscape:grid md:landscape:grid-cols-[minmax(15rem,21rem)_minmax(0,1fr)] md:landscape:items-start md:landscape:gap-8">
          <div
            className="sticky z-20 -mx-4 bg-bg/90 px-4 py-2 backdrop-blur-xl lg:hidden md:landscape:hidden"
            style={{ top: "calc(3.5rem + env(safe-area-inset-top))" }}
          >
            <SegmentedControl label="Show" value={tab} options={TABS} onChange={setTab} />
          </div>

          <section
            aria-labelledby="ingredients-heading"
            className={`${tab === "ingredients" ? "block" : "hidden"} ${SPLIT} mt-4 lg:sticky lg:top-20 lg:mt-0 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pr-2 md:landscape:sticky md:landscape:top-20 md:landscape:mt-0 md:landscape:max-h-[calc(100dvh-6rem)] md:landscape:overflow-y-auto`}
          >
            <h2 id="ingredients-heading" className="text-2xl font-semibold">
              Ingredients
            </h2>
            {recipe.servings > 0 && (
              <div className="mt-3 mb-2">
                <ServingsStepper value={servings} onChange={setServings} base={recipe.servings} />
              </div>
            )}
            <div className="mt-2">
              <IngredientList
                ingredients={recipe.ingredients}
                factor={factor}
                checked={ingredientsDone.items}
                onToggle={ingredientsDone.toggle}
                large={cooking}
              />
            </div>
          </section>

          <section
            aria-labelledby="steps-heading"
            className={`${tab === "steps" ? "block" : "hidden"} ${SPLIT} mt-4 lg:mt-0 md:landscape:mt-0`}
          >
            <h2 id="steps-heading" className="mb-3 text-2xl font-semibold">
              Steps
            </h2>
            <div className="-mx-4 md:mx-0">
              <StepList
                recipeId={recipe.id}
                recipeTitle={recipe.title}
                steps={recipe.instructions}
                done={stepsDone.items}
                onToggle={stepsDone.toggle}
                cooking={cooking}
              />
            </div>

            {(recipe.notes || recipe.sourceUrl || recipe.tags.length > 0) && (
              <div className="mt-10 space-y-5 border-t border-line pt-6">
                {recipe.notes && (
                  <div>
                    <h2 className="mb-1 text-xl font-semibold">Notes</h2>
                    <p className="whitespace-pre-line text-muted">{recipe.notes}</p>
                  </div>
                )}
                {recipe.tags.length > 0 && (
                  <ul className="flex flex-wrap gap-2" aria-label="Tags">
                    {recipe.tags.map((t) => (
                      <li key={t} className="rounded-full bg-fg/8 px-3 py-1 text-sm">
                        {t}
                      </li>
                    ))}
                  </ul>
                )}
                {recipe.sourceUrl && (
                  <a
                    href={recipe.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-2 font-semibold text-accent"
                  >
                    <ExternalLink className="size-4.5" aria-hidden />
                    Original recipe on {hostOf(recipe.sourceUrl)}
                  </a>
                )}
              </div>
            )}
          </section>
        </div>
      </article>

      <RecipeActionsSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        recipeId={recipe.id}
        folderCount={recipe.folderIds.length}
        onFolders={() => setFoldersOpen(true)}
        onExport={() => void exportPdf()}
        onDelete={() => setDeleteOpen(true)}
      />
      <FolderAssignSheet open={foldersOpen} onClose={() => setFoldersOpen(false)} recipe={recipe} />
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete this recipe?"
        description={`“${recipe.title}” and its photos will be permanently deleted.`}
        confirmLabel="Delete recipe"
        pending={deleteRecipe.isPending}
        onConfirm={() =>
          deleteRecipe.mutate(recipe.id, {
            onSuccess: () => {
              toast.success("Recipe deleted");
              navigate("/recipes", { replace: true });
            },
            onError: (err) => toast.error(errorMessage(err, "Couldn't delete the recipe")),
          })
        }
      />
    </>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "the web";
  }
}

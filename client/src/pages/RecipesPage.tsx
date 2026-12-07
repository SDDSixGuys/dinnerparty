import {
  BookOpen,
  ChevronRight,
  FolderPlus,
  MoreHorizontal,
  Plus,
  SearchX,
  SlidersHorizontal,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import type { FolderItem } from "../api/folders";
import Button from "../components/Button";
import Chip from "../components/Chip";
import EmptyState from "../components/EmptyState";
import FilterSheet from "../components/FilterSheet";
import FolderActionsSheet from "../components/FolderActionsSheet";
import FolderTile from "../components/FolderTile";
import IconButton from "../components/IconButton";
import NewFolderSheet from "../components/NewFolderSheet";
import PageHeader from "../components/PageHeader";
import RecipeGrid from "../components/RecipeGrid";
import SearchField from "../components/SearchField";
import { useDebouncedCallback } from "../hooks/useDebouncedCallback";
import { useFolders } from "../hooks/useFolders";
import { useRecipeList } from "../hooks/useRecipes";
import { useShell } from "../hooks/useShell";
import { childFolders, folderAncestors } from "../lib/folderTree";
import { countFilters, filtersFromParams, toListParams, writeFilters } from "../lib/recipeFilters";

export default function RecipesPage() {
  const navigate = useNavigate();
  const { openAddRecipe } = useShell();
  const [params, setParams] = useSearchParams();
  const folderId = params.get("folder") ?? undefined;
  const favorites = params.get("fav") === "1";
  const urlQuery = params.get("q") ?? "";
  const filters = useMemo(() => filtersFromParams(params), [params]);
  const filterCount = countFilters(filters);

  // The input updates instantly; the URL (which drives the search request) follows 250ms after
  // typing stops, so each keystroke doesn't hit the API or flood history.
  const [query, setQuery] = useState(urlQuery);
  const [lastWrittenQuery, setLastWrittenQuery] = useState(urlQuery);
  const [syncedUrlQuery, setSyncedUrlQuery] = useState(urlQuery);
  if (urlQuery !== syncedUrlQuery) {
    setSyncedUrlQuery(urlQuery);
    // Changed from outside (tab bar, back button): show it in the input.
    if (urlQuery !== lastWrittenQuery) {
      setQuery(urlQuery);
      setLastWrittenQuery(urlQuery);
    }
  }
  const writeQuery = useDebouncedCallback((value: string) => {
    setLastWrittenQuery(value);
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set("q", value);
        else next.delete("q");
        return next;
      },
      { replace: true }
    );
  }, 250);
  const onQueryChange = (value: string) => {
    setQuery(value);
    writeQuery(value.trim());
  };

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [folderMenu, setFolderMenu] = useState<FolderItem | null>(null);

  const { folders, rootFolderId, isPending: foldersPending } = useFolders();
  const currentFolder = folderId ? folders.find((f) => f.id === folderId) : undefined;
  const trail = folderId ? folderAncestors(folders, folderId, rootFolderId) : [];
  const parent = trail.length > 1 ? trail[trail.length - 2] : undefined;
  const subfolders = favorites ? [] : childFolders(folders, folderId ?? null, rootFolderId);

  const listParams = toListParams(filters, { q: urlQuery, folderId, favorites });
  const { data: recipes, isPending, isError, isFetching, refetch } = useRecipeList(listParams);

  const searching = !!urlQuery || filterCount > 0;
  const title = currentFolder?.name ?? (favorites ? "Favourites" : "Recipes");
  const goUp = () => navigate(parent ? `/recipes?folder=${parent.id}` : "/recipes");

  return (
    <>
      <PageHeader
        title={title}
        onBack={folderId ? goUp : undefined}
        backLabel={parent ? `Back to ${parent.name}` : "Back to all recipes"}
        actions={
          <>
            {currentFolder && (
              <IconButton label="Folder options" onClick={() => setFolderMenu(currentFolder)}>
                <MoreHorizontal className="size-5" />
              </IconButton>
            )}
            <Button
              variant="primary"
              className="max-md:hidden"
              icon={<Plus className="size-4.5" />}
              onClick={() => openAddRecipe(folderId)}
            >
              Add recipe
            </Button>
          </>
        }
      />

      <div className="mx-auto max-w-6xl px-safe md:px-8">
        {trail.length > 1 && (
          <nav aria-label="Folder path" className="-mt-1 mb-3 overflow-x-auto no-scrollbar">
            <ol className="flex items-center gap-1 text-sm whitespace-nowrap text-muted">
              <li>
                <Link to="/recipes" className="inline-flex min-h-9 items-center hover:text-fg">
                  All recipes
                </Link>
              </li>
              {trail.map((f, i) => (
                <li key={f.id} className="flex items-center gap-1">
                  <ChevronRight className="size-3.5" aria-hidden />
                  {i === trail.length - 1 ? (
                    <span aria-current="page" className="font-semibold text-fg">
                      {f.name}
                    </span>
                  ) : (
                    <Link
                      to={`/recipes?folder=${f.id}`}
                      className="inline-flex min-h-9 items-center hover:text-fg"
                    >
                      {f.name}
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}

        <div className="flex gap-2" role="search">
          <SearchField
            className="flex-1"
            label={currentFolder ? `Search ${currentFolder.name}` : "Search recipes"}
            placeholder={currentFolder ? `Search ${currentFolder.name}` : "Search recipes"}
            value={query}
            onChange={onQueryChange}
          />
          <Button
            onClick={() => setFiltersOpen(true)}
            aria-label={filterCount ? `Filters, ${filterCount} on` : "Filters"}
            className="relative min-h-12 rounded-2xl px-3.5"
            icon={<SlidersHorizontal className="size-5" />}
          >
            <span className="hidden sm:inline">Filters</span>
            {filterCount > 0 && (
              <span className="grid size-5 place-items-center rounded-full bg-accent text-xs font-bold text-bg">
                {filterCount}
              </span>
            )}
          </Button>
        </div>

        {!folderId && (
          <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
            <Chip selected={!favorites} onClick={() => navigate("/recipes")}>
              All
            </Chip>
            <Chip selected={favorites} onClick={() => navigate("/recipes?fav=1")}>
              Favourites
            </Chip>
          </div>
        )}

        {!favorites && (
          <section aria-label="Folders" className="mt-6">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                {currentFolder ? "Folders inside" : "Folders"}
              </h2>
              <Button
                variant="ghost"
                className="-mr-2 text-accent"
                icon={<FolderPlus className="size-4.5" />}
                onClick={() => setNewFolderOpen(true)}
              >
                New folder
              </Button>
            </div>
            {subfolders.length > 0 ? (
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {subfolders.map((f) => (
                  <li key={f.id}>
                    <FolderTile
                      folder={f}
                      subfolderCount={childFolders(folders, f.id, rootFolderId).length}
                      onMore={setFolderMenu}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              !foldersPending && (
                <p className="text-sm text-muted">
                  {currentFolder
                    ? "No folders in here."
                    : "Group recipes into folders like “Weeknights” or “Baking”."}
                </p>
              )
            )}
          </section>
        )}

        <section aria-labelledby="recipes-heading" className="mt-8">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 id="recipes-heading" className="text-lg font-semibold">
              {searching ? "Results" : currentFolder ? "In this folder" : "All recipes"}
            </h2>
            {recipes && (
              <span className="text-sm text-muted" aria-live="polite">
                {isFetching && !isPending
                  ? "Updating…"
                  : `${recipes.length} ${recipes.length === 1 ? "recipe" : "recipes"}`}
              </span>
            )}
          </div>

          {isError ? (
            <div role="alert" className="rounded-2xl border border-line bg-card p-5">
              <p>Couldn't load recipes.</p>
              <Button className="mt-3" onClick={() => void refetch()}>
                Try again
              </Button>
            </div>
          ) : recipes && recipes.length === 0 ? (
            searching ? (
              <EmptyState
                icon={<SearchX className="size-7" />}
                title="No matches"
                body={
                  urlQuery
                    ? `Nothing matches “${urlQuery}”${filterCount ? " with these filters" : ""}.`
                    : "No recipes match these filters."
                }
                actions={
                  <Button
                    onClick={() => {
                      setQuery("");
                      setLastWrittenQuery("");
                      setParams(
                        writeFilters(new URLSearchParams(folderId ? { folder: folderId } : {}), {
                          difficulty: [],
                          course: [],
                          cuisine: [],
                        })
                      );
                    }}
                  >
                    Clear search and filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<BookOpen className="size-7" />}
                title={
                  favorites
                    ? "No favourites yet"
                    : currentFolder
                      ? "This folder is empty"
                      : "No recipes yet"
                }
                body={
                  favorites
                    ? "Tap the heart on any recipe to keep it here."
                    : currentFolder
                      ? "Add a recipe here, or add existing recipes from their page."
                      : "Import one from a link or write your own."
                }
                actions={
                  !favorites && (
                    <Button
                      variant="primary"
                      icon={<Plus className="size-4.5" />}
                      onClick={() => openAddRecipe(folderId)}
                    >
                      Add a recipe
                    </Button>
                  )
                }
              />
            )
          ) : (
            <div className={isFetching && !isPending ? "opacity-70 transition-opacity" : ""}>
              <RecipeGrid recipes={recipes} loading={isPending} />
            </div>
          )}
        </section>
      </div>

      <FilterSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        value={filters}
        onApply={(f) => setParams(writeFilters(params, f), { replace: true })}
      />
      <NewFolderSheet
        open={newFolderOpen}
        onClose={() => setNewFolderOpen(false)}
        parentId={folderId ?? rootFolderId}
        parentName={currentFolder?.name}
      />
      <FolderActionsSheet
        folder={folderMenu}
        onClose={() => setFolderMenu(null)}
        onDeleted={(f) => {
          if (f.id === folderId || trail.some((t) => t.id === f.id)) {
            const up =
              f.parentId && f.parentId !== rootFolderId
                ? `/recipes?folder=${f.parentId}`
                : "/recipes";
            navigate(up, { replace: true });
          }
        }}
      />
    </>
  );
}

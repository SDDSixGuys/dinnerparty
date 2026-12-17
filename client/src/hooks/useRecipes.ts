import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useCallback } from "react";
import {
  recipeApiClient,
  type RecipeDetail,
  type RecipeInput,
  type RecipeListItem,
  type RecipeListParams,
} from "../api/recipes";
import { hasUsableText } from "../lib/pdf/textLines";
import { queryKeys } from "../lib/queryKeys";
import { loadRecipeDetailPage } from "../routes/lazyPages";

const fetchRecipe = (id: string) => recipeApiClient.get(id).then((r) => r.recipe);

export function useRecipeList(params: RecipeListParams = {}) {
  return useQuery({
    queryKey: queryKeys.recipeList(params),
    queryFn: () => recipeApiClient.list(params).then((r) => r.recipes),
    // Keep showing the previous results while a new search/filter loads (no flashing).
    placeholderData: keepPreviousData,
  });
}

/** `fresh`: always refetch on mount (the edit form must start from the latest version). */
export function useRecipe(id: string | undefined, { fresh = false } = {}) {
  return useQuery({
    queryKey: queryKeys.recipe(id ?? ""),
    queryFn: () => fetchRecipe(id!),
    enabled: !!id,
    refetchOnMount: fresh ? "always" : true,
  });
}

/** Warms the detail query and the detail page's JS chunk, e.g. on hover or touchstart. */
export function usePrefetchRecipe() {
  const qc = useQueryClient();
  return useCallback(
    (id: string) => {
      void loadRecipeDetailPage();
      void qc.prefetchQuery({
        queryKey: queryKeys.recipe(id),
        queryFn: () => fetchRecipe(id),
        staleTime: 60_000,
      });
    },
    [qc]
  );
}

function summaryOf(recipe: RecipeDetail): RecipeListItem {
  const { id, title, description, image, isFavorite, folderIds, cuisine, course } = recipe;
  const { difficulty, totalTimeMinutes, createdAt, updatedAt } = recipe;
  return {
    id,
    title,
    description,
    image,
    isFavorite,
    folderIds,
    cuisine,
    course,
    difficulty,
    totalTimeMinutes,
    createdAt,
    updatedAt,
  };
}

/** Writes a saved recipe into the cache so the detail page renders instantly. */
function storeRecipe(qc: QueryClient, recipe: RecipeDetail) {
  qc.setQueryData(queryKeys.recipe(recipe.id), recipe);
  qc.setQueriesData<RecipeListItem[]>({ queryKey: queryKeys.recipeLists }, (list) =>
    list?.map((r) => (r.id === recipe.id ? summaryOf(recipe) : r))
  );
  void qc.invalidateQueries({ queryKey: queryKeys.recipeLists });
}

export function useCreateRecipe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RecipeInput) => recipeApiClient.create(input).then((r) => r.recipe),
    onSuccess: (recipe) => storeRecipe(qc, recipe),
  });
}

export function useImportRecipe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (url: string) => recipeApiClient.import(url).then((r) => r.recipe),
    onSuccess: (recipe) => storeRecipe(qc, recipe),
  });
}

export function useImportRecipeText() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ text, sourceUrl }: { text: string; sourceUrl?: string }) =>
      recipeApiClient.importText(text, sourceUrl).then((r) => r.recipe),
    onSuccess: (recipe) => storeRecipe(qc, recipe),
  });
}

export function useImportSharedPage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (page: { sourceUrl: string; recipeJson?: string; text?: string }) =>
      recipeApiClient.importPage(page).then((r) => r.recipe),
    onSuccess: (recipe) => storeRecipe(qc, recipe),
  });
}

export type PdfImportStage = "reading" | "importing";

/**
 * Text PDFs: the text is extracted in the browser and sent like a pasted recipe. Scanned PDFs
 * (no usable text): a few pages are rendered to JPEG and read by the AI importer. Either way
 * the PDF itself is never uploaded or stored.
 */
export function useImportRecipePdf() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      file,
      onStage,
    }: {
      file: File;
      onStage?: (stage: PdfImportStage) => void;
    }) => {
      onStage?.("reading");
      // PDF.js is large; it's only downloaded once someone actually picks a PDF.
      const { openPdf } = await import("../lib/pdf/pdfReader");
      const pdf = await openPdf(file);
      try {
        if (hasUsableText(pdf.text)) {
          onStage?.("importing");
          return (await recipeApiClient.importText(pdf.text)).recipe;
        }
        const pages = await pdf.renderPages();
        onStage?.("importing");
        return (await recipeApiClient.importScannedPdf(pages)).recipe;
      } finally {
        void pdf.close();
      }
    },
    onSuccess: (recipe) => storeRecipe(qc, recipe),
  });
}

export function useUpdateRecipe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: RecipeInput }) =>
      recipeApiClient.update(id, input).then((r) => r.recipe),
    onSuccess: (recipe) => storeRecipe(qc, recipe),
  });
}

export function useDeleteRecipe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => recipeApiClient.delete(id),
    onSuccess: (_void, id) => {
      qc.setQueriesData<RecipeListItem[]>({ queryKey: queryKeys.recipeLists }, (list) =>
        list?.filter((r) => r.id !== id)
      );
      qc.removeQueries({ queryKey: queryKeys.recipe(id) });
      void qc.invalidateQueries({ queryKey: queryKeys.recipeLists });
    },
  });
}

interface FavoriteSnapshot {
  lists: Array<[readonly unknown[], RecipeListItem[] | undefined]>;
  detail: RecipeDetail | undefined;
}

/** Optimistic: the heart fills immediately and rolls back if the save fails. */
export function useToggleFavorite() {
  const qc = useQueryClient();
  return useMutation<RecipeDetail, Error, { id: string; isFavorite: boolean }, FavoriteSnapshot>({
    mutationFn: ({ id, isFavorite }) =>
      recipeApiClient.update(id, { isFavorite }).then((r) => r.recipe),
    onMutate: async ({ id, isFavorite }) => {
      await qc.cancelQueries({ queryKey: queryKeys.recipes });
      const snapshot: FavoriteSnapshot = {
        lists: qc.getQueriesData<RecipeListItem[]>({ queryKey: queryKeys.recipeLists }),
        detail: qc.getQueryData<RecipeDetail>(queryKeys.recipe(id)),
      };
      qc.setQueriesData<RecipeListItem[]>({ queryKey: queryKeys.recipeLists }, (list) =>
        list?.map((r) => (r.id === id ? { ...r, isFavorite } : r))
      );
      qc.setQueryData<RecipeDetail>(queryKeys.recipe(id), (r) => (r ? { ...r, isFavorite } : r));
      return snapshot;
    },
    onError: (_err, { id }, snapshot) => {
      if (!snapshot) return;
      for (const [key, data] of snapshot.lists) qc.setQueryData(key, data);
      qc.setQueryData(queryKeys.recipe(id), snapshot.detail);
    },
    onSuccess: (recipe) => qc.setQueryData(queryKeys.recipe(recipe.id), recipe),
    // Refresh lists so a "favourites only" view drops/gains the recipe.
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.recipeLists }),
  });
}

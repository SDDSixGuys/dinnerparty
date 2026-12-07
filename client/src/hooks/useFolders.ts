import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { folderApiClient } from "../api/folders";
import { useAuth } from "../auth/AuthContext";
import { buildFolderTree, flattenTree } from "../lib/folderTree";
import { queryKeys } from "../lib/queryKeys";

export function useFolders() {
  const { user } = useAuth();
  const rootFolderId = user?.rootFolderId ?? "";
  const query = useQuery({
    queryKey: queryKeys.folders,
    queryFn: () => folderApiClient.list().then((r) => r.folders),
    staleTime: 5 * 60_000,
  });
  const folders = useMemo(() => query.data ?? [], [query.data]);
  const tree = useMemo(() => buildFolderTree(folders, rootFolderId), [folders, rootFolderId]);
  const flat = useMemo(() => flattenTree(tree), [tree]);
  return { ...query, folders, tree, flat, rootFolderId };
}

export function useFolderMutations() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: queryKeys.folders });

  const create = useMutation({
    mutationFn: (input: { name: string; parentId: string | null }) =>
      folderApiClient.create(input).then((r) => r.folder),
    onSuccess: refresh,
  });
  const rename = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      folderApiClient.update(id, { name }).then((r) => r.folder),
    onSuccess: refresh,
  });
  const move = useMutation({
    mutationFn: ({ id, parentId }: { id: string; parentId: string | null }) =>
      folderApiClient.move(id, parentId).then((r) => r.folder),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => folderApiClient.delete(id),
    onSuccess: () => {
      void refresh();
      // Recipes are detached from deleted folders server-side.
      void qc.invalidateQueries({ queryKey: queryKeys.recipes });
    },
  });

  return { create, rename, move, remove };
}

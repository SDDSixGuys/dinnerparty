import type { FolderItem } from "../api/folders";

export interface FolderNode {
  folder: FolderItem;
  children: FolderNode[];
}

export interface FlatFolder {
  folder: FolderItem;
  /** 0 for top-level folders (children of the hidden root). */
  level: number;
}

function byOrder(a: FolderItem, b: FolderItem): number {
  return (
    a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );
}

/**
 * True when a folder belongs at the top level: a child of the account's root folder, or a
 * parentless folder that isn't the root itself (older data).
 */
function isTopLevel(folder: FolderItem, rootFolderId: string): boolean {
  if (folder.id === rootFolderId) return false;
  return folder.parentId === rootFolderId || folder.parentId === null;
}

/** Direct children of `parentId`; pass null for the top level. The root folder is never listed. */
export function childFolders(
  folders: FolderItem[],
  parentId: string | null,
  rootFolderId: string
): FolderItem[] {
  return folders
    .filter((f) =>
      parentId === null || parentId === rootFolderId
        ? isTopLevel(f, rootFolderId)
        : f.parentId === parentId && f.id !== rootFolderId
    )
    .sort(byOrder);
}

/** Builds the folder tree from the flat API list. The root folder is the invisible container. */
export function buildFolderTree(folders: FolderItem[], rootFolderId: string): FolderNode[] {
  const byParent = new Map<string, FolderItem[]>();
  for (const f of folders) {
    if (f.id === rootFolderId || isTopLevel(f, rootFolderId) || f.parentId === null) continue;
    const list = byParent.get(f.parentId) ?? [];
    list.push(f);
    byParent.set(f.parentId, list);
  }

  const seen = new Set<string>();
  const build = (folder: FolderItem): FolderNode => {
    seen.add(folder.id);
    const kids = (byParent.get(folder.id) ?? []).filter((k) => !seen.has(k.id)).sort(byOrder);
    return { folder, children: kids.map(build) };
  };

  return childFolders(folders, null, rootFolderId).map(build);
}

/** Depth-first list with indentation levels, for pickers. */
export function flattenTree(nodes: FolderNode[], level = 0): FlatFolder[] {
  return nodes.flatMap((n) => [{ folder: n.folder, level }, ...flattenTree(n.children, level + 1)]);
}

/** Breadcrumb trail from the top level down to `folderId` (inclusive). Excludes the root. */
export function folderAncestors(
  folders: FolderItem[],
  folderId: string,
  rootFolderId: string
): FolderItem[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const trail: FolderItem[] = [];
  const visited = new Set<string>();
  let current = byId.get(folderId);
  while (current && current.id !== rootFolderId && !visited.has(current.id)) {
    visited.add(current.id);
    trail.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return trail;
}

/** The folder and everything nested beneath it (a folder can't be moved into any of these). */
export function descendantIds(folders: FolderItem[], folderId: string): Set<string> {
  const ids = new Set([folderId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders) {
      if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
        ids.add(f.id);
        grew = true;
      }
    }
  }
  return ids;
}

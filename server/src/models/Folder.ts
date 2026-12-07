export interface Folder {
  id: string;
  userId: string;
  name: string;
  parentId: string | null;
  /** Materialized path of ancestor ids including self, e.g. "/rootId/parentId/thisId". */
  path: string;
  depth: number;
  sortOrder: number;
  color: string;
  icon: string;
  createdAt: string;
  updatedAt: string;
}

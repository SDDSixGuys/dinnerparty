import { HttpClient, httpClient } from "./http";

export interface FolderItem {
  id: string;
  name: string;
  parentId: string | null;
  path: string;
  depth: number;
  sortOrder: number;
  color: string;
  icon: string;
  createdAt: string;
  updatedAt: string;
}

export class FolderApiClient {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  /** `parentId: "root"` lists top-level folders; omit to list every folder. */
  list(params?: { parentId?: string }) {
    const qs = params?.parentId ? `?parentId=${encodeURIComponent(params.parentId)}` : "";
    return this.http.json<{ folders: FolderItem[] }>(`/api/folders${qs}`);
  }

  get(id: string) {
    return this.http.json<{ folder: FolderItem }>(`/api/folders/${encodeURIComponent(id)}`);
  }

  getChildren(id: string) {
    return this.http.json<{ folders: FolderItem[] }>(
      `/api/folders/${encodeURIComponent(id)}/children`
    );
  }

  create(payload: { name: string; parentId?: string | null; color?: string; icon?: string }) {
    return this.http.json<{ folder: FolderItem }>("/api/folders", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  update(id: string, data: Partial<Pick<FolderItem, "name" | "color" | "icon" | "sortOrder">>) {
    return this.http.json<{ folder: FolderItem }>(`/api/folders/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  move(id: string, newParentId: string | null) {
    return this.http.json<{ folder: FolderItem }>(`/api/folders/${encodeURIComponent(id)}/move`, {
      method: "PATCH",
      body: JSON.stringify({ newParentId }),
    });
  }

  delete(id: string) {
    return this.http.json<void>(`/api/folders/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
}

export const folderApiClient = new FolderApiClient(httpClient);

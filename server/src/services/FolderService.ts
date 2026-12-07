import { randomUUID } from "node:crypto";
import { NotFoundError, ValidationError } from "../errors/AppError";
import type { Folder } from "../models";
import type { FolderRepository } from "../repositories/FolderRepository";
import type { RecipeRepository } from "../repositories/RecipeRepository";

const MAX_FOLDERS_PER_USER = 500;
const MAX_DEPTH = 10;

export interface CreateFolderInput {
  name: string;
  parentId?: string | null;
  color?: string;
  icon?: string;
}

export type UpdateFolderInput = Partial<Pick<Folder, "name" | "color" | "icon" | "sortOrder">>;

export class FolderService {
  constructor(
    private readonly folders: FolderRepository,
    private readonly recipes: RecipeRepository
  ) {}

  async list(userId: string, parentId?: string | null): Promise<Folder[]> {
    const all = await this.folders.findAllByUser(userId);
    return parentId === undefined ? all : all.filter((f) => f.parentId === parentId);
  }

  async get(id: string, userId: string): Promise<Folder> {
    const folder = await this.folders.findOne(id, userId);
    if (!folder) throw new NotFoundError("Folder not found");
    return folder;
  }

  async getChildren(id: string, userId: string): Promise<Folder[]> {
    await this.get(id, userId);
    return this.list(userId, id);
  }

  async create(input: CreateFolderInput, userId: string): Promise<Folder> {
    const all = await this.folders.findAllByUser(userId);
    if (all.length >= MAX_FOLDERS_PER_USER) {
      throw new ValidationError(`You can have at most ${MAX_FOLDERS_PER_USER} folders`);
    }

    let parent: Folder | undefined;
    if (input.parentId) {
      parent = all.find((f) => f.id === input.parentId);
      if (!parent) throw new NotFoundError("Parent folder not found");
      if (parent.depth + 1 > MAX_DEPTH) throw new ValidationError("Folders are nested too deeply");
    }

    const id = randomUUID();
    const now = new Date().toISOString();
    return this.folders.create({
      id,
      userId,
      name: input.name.trim(),
      parentId: parent?.id ?? null,
      path: `${parent?.path ?? ""}/${id}`,
      depth: parent ? parent.depth + 1 : 0,
      sortOrder: 0,
      color: input.color ?? "",
      icon: input.icon ?? "",
      createdAt: now,
      updatedAt: now,
    });
  }

  async update(id: string, userId: string, updates: UpdateFolderInput): Promise<Folder> {
    const folder = await this.get(id, userId);
    return this.folders.save({
      ...folder,
      ...updates,
      ...(updates.name !== undefined && { name: updates.name.trim() }),
      updatedAt: new Date().toISOString(),
    });
  }

  async move(id: string, userId: string, newParentId: string | null): Promise<Folder> {
    const all = await this.folders.findAllByUser(userId);
    const folder = all.find((f) => f.id === id);
    if (!folder) throw new NotFoundError("Folder not found");

    let newParent: Folder | undefined;
    if (newParentId) {
      newParent = all.find((f) => f.id === newParentId);
      if (!newParent) throw new NotFoundError("Target folder not found");
      if (isSameOrDescendant(newParent, folder)) {
        throw new ValidationError("Cannot move a folder into itself or one of its subfolders");
      }
    }

    const oldPath = folder.path;
    const newPath = `${newParent?.path ?? ""}/${folder.id}`;
    const depthDiff = (newParent ? newParent.depth + 1 : 0) - folder.depth;
    const descendants = all.filter((f) => f.path.startsWith(`${oldPath}/`));

    if (descendants.some((d) => d.depth + depthDiff > MAX_DEPTH)) {
      throw new ValidationError("Folders would be nested too deeply");
    }

    const now = new Date().toISOString();
    const moved: Folder = {
      ...folder,
      parentId: newParent?.id ?? null,
      path: newPath,
      depth: folder.depth + depthDiff,
      updatedAt: now,
    };
    const updatedDescendants = descendants.map((d) => ({
      ...d,
      path: newPath + d.path.slice(oldPath.length),
      depth: d.depth + depthDiff,
      updatedAt: now,
    }));

    await this.folders.saveMany([moved, ...updatedDescendants]);
    return moved;
  }

  async delete(id: string, userId: string, rootFolderId: string): Promise<void> {
    if (id === rootFolderId) throw new ValidationError("The root folder can't be deleted");

    const all = await this.folders.findAllByUser(userId);
    const folder = all.find((f) => f.id === id);
    if (!folder) throw new NotFoundError("Folder not found");

    const removedIds = new Set(all.filter((f) => isSameOrDescendant(f, folder)).map((f) => f.id));

    // Detach recipes from the removed folders first so no recipe ever points at a missing folder.
    const recipes = await this.recipes.findAllByUser(userId);
    const affected = recipes
      .filter((r) => r.folderIds.some((fid) => removedIds.has(fid)))
      .map((r) => ({ ...r, folderIds: r.folderIds.filter((fid) => !removedIds.has(fid)) }));
    if (affected.length) await this.recipes.replaceMany(affected);

    await this.folders.deleteMany(userId, [...removedIds]);
  }
}

function isSameOrDescendant(candidate: Folder, ancestor: Folder): boolean {
  return candidate.id === ancestor.id || candidate.path.startsWith(`${ancestor.path}/`);
}

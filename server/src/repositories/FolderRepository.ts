import { DynamoTable, defaultTable, keys } from "./DynamoTable";
import type { Folder } from "../models";

export class FolderRepository {
  constructor(private readonly table: DynamoTable = defaultTable) {}

  async findAllByUser(userId: string): Promise<Folder[]> {
    const folders = await this.table.queryAll<Folder>(`USER#${userId}`, "FOLDER#");
    return folders.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }

  findOne(id: string, userId: string): Promise<Folder | null> {
    return this.table.get<Folder>(keys.folder(userId, id));
  }

  async create(folder: Folder): Promise<Folder> {
    await this.table.put(keys.folder(folder.userId, folder.id), folder, {
      condition: "attribute_not_exists(PK)",
    });
    return folder;
  }

  async save(folder: Folder): Promise<Folder> {
    await this.table.put(keys.folder(folder.userId, folder.id), folder, {
      condition: "attribute_exists(PK)",
    });
    return folder;
  }

  async saveMany(folders: Folder[]): Promise<void> {
    await this.table.batchWrite(
      folders.map((f) => ({ key: keys.folder(f.userId, f.id), data: f }))
    );
  }

  async deleteMany(userId: string, ids: string[]): Promise<void> {
    await this.table.batchWrite(
      [],
      ids.map((id) => keys.folder(userId, id))
    );
  }
}

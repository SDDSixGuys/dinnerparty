import type { ImageService } from "./ImageService";
import { NotFoundError } from "../errors/AppError";
import { DEFAULT_PREFERENCES, type User, type UserPreferences } from "../models";
import type { UserRepository } from "../repositories/UserRepository";

export class UserService {
  constructor(
    private readonly users: UserRepository,
    private readonly images: ImageService
  ) {}

  async get(userId: string): Promise<User> {
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundError("User not found");
    return user;
  }

  async updateProfile(userId: string, fields: { displayName?: string }): Promise<User> {
    const user = await this.users.updateProfile(userId, fields);
    if (!user) throw new NotFoundError("User not found");
    return user;
  }

  async updatePreferences(userId: string, patch: Partial<UserPreferences>): Promise<User> {
    const current = await this.get(userId);
    const preferences = { ...DEFAULT_PREFERENCES, ...current.preferences, ...patch };
    const user = await this.users.updatePreferences(userId, preferences);
    if (!user) throw new NotFoundError("User not found");
    return user;
  }

  /** Invalidates every session for the user, on every device. */
  async signOutEverywhere(userId: string): Promise<void> {
    await this.users.incrementSessionVersion(userId);
  }

  /** Permanently deletes the account, all recipes/folders and all stored images. */
  async deleteAccount(userId: string): Promise<void> {
    const user = await this.get(userId);
    await this.images.deleteAllForUser(userId);
    await this.users.deleteAll(user);
  }
}

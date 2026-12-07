import type { NextFunction, Request, Response } from "express";
import type { SessionService } from "../auth/SessionService";
import { invalidateUserCache } from "../middleware/auth.middleware";
import { toPublicUser } from "../models";
import type { UserService } from "../services/UserService";

export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly sessions: SessionService
  ) {}

  me = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.setHeader("Cache-Control", "no-store");
      res.json({ user: toPublicUser(await this.userService.get(req.user!.userId)) });
    } catch (err) {
      next(err);
    }
  };

  updateProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await this.userService.updateProfile(req.user!.userId, req.body);
      res.json({ user: toPublicUser(user) });
    } catch (err) {
      next(err);
    }
  };

  updatePreferences = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await this.userService.updatePreferences(req.user!.userId, req.body);
      res.json({ preferences: toPublicUser(user).preferences });
    } catch (err) {
      next(err);
    }
  };

  signOutEverywhere = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.userService.signOutEverywhere(req.user!.userId);
      invalidateUserCache(req.user!.userId);
      res.clearCookie(this.sessions.cookieName, this.sessions.cookieOptions(0));
      res.json({ message: "Signed out on all devices" });
    } catch (err) {
      next(err);
    }
  };

  deleteAccount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.userService.deleteAccount(req.user!.userId);
      invalidateUserCache(req.user!.userId);
      res.clearCookie(this.sessions.cookieName, this.sessions.cookieOptions(0));
      res.json({ message: "Account deleted" });
    } catch (err) {
      next(err);
    }
  };
}

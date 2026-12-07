import type { NextFunction, Request, Response } from "express";
import type { FolderService } from "../services/FolderService";

export class FolderController {
  constructor(private readonly folderService: FolderService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const raw = req.query.parentId;
      const parentId = raw === undefined ? undefined : raw === "root" ? null : String(raw);
      res.json({ folders: await this.folderService.list(req.user!.userId, parentId) });
    } catch (err) {
      next(err);
    }
  };

  get = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.json({ folder: await this.folderService.get(String(req.params.id), req.user!.userId) });
    } catch (err) {
      next(err);
    }
  };

  getChildren = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const folders = await this.folderService.getChildren(String(req.params.id), req.user!.userId);
      res.json({ folders });
    } catch (err) {
      next(err);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const folder = await this.folderService.create(req.body, req.user!.userId);
      res.status(201).json({ folder });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const folder = await this.folderService.update(
        String(req.params.id),
        req.user!.userId,
        req.body
      );
      res.json({ folder });
    } catch (err) {
      next(err);
    }
  };

  move = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const folder = await this.folderService.move(
        String(req.params.id),
        req.user!.userId,
        req.body.newParentId
      );
      res.json({ folder });
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.folderService.delete(
        String(req.params.id),
        req.user!.userId,
        req.user!.rootFolderId
      );
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  };
}

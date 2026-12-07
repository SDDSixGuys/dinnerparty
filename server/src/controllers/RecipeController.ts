import type { NextFunction, Request, Response } from "express";
import type { RecipeService } from "../services/RecipeService";

const csv = (val?: string) =>
  val
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);

export class RecipeController {
  constructor(private readonly recipeService: RecipeService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const q = req.query as Record<string, string | number | undefined>;
      const recipes = await this.recipeService.list(req.user!.userId, {
        q: q.q as string | undefined,
        folderId: q.folderId as string | undefined,
        isFavorite: q.isFavorite === undefined ? undefined : q.isFavorite === "true",
        difficulty: csv(q.difficulty as string | undefined),
        cuisine: csv(q.cuisine as string | undefined),
        course: csv(q.course as string | undefined),
        maxTotalTime: q.maxTotalTime as number | undefined,
      });
      res.json({ recipes });
    } catch (err) {
      next(err);
    }
  };

  get = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.json({ recipe: await this.recipeService.get(String(req.params.id), req.user!.userId) });
    } catch (err) {
      next(err);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const recipe = await this.recipeService.create(req.body, req.user!.userId);
      res.status(201).json({ recipe });
    } catch (err) {
      next(err);
    }
  };

  importFromUrl = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const recipe = await this.recipeService.importFromUrl(req.body.url, req.user!.userId);
      res.status(201).json({ recipe });
    } catch (err) {
      next(err);
    }
  };

  importFromText = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { text, sourceUrl } = req.body as { text: string; sourceUrl?: string };
      const recipe = await this.recipeService.importFromText(text, req.user!.userId, sourceUrl);
      res.status(201).json({ recipe });
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const recipe = await this.recipeService.update(
        String(req.params.id),
        req.user!.userId,
        req.body
      );
      res.json({ recipe });
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.recipeService.delete(String(req.params.id), req.user!.userId);
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  };
}

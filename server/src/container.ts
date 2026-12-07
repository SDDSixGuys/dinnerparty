import { identityProviders, sessionService } from "./auth";
import { env } from "./config/env";
import { AuthController } from "./controllers/AuthController";
import { FolderController } from "./controllers/FolderController";
import { RecipeController } from "./controllers/RecipeController";
import { UploadController } from "./controllers/UploadController";
import { UserController } from "./controllers/UserController";
import { FolderRepository } from "./repositories/FolderRepository";
import { QuotaRepository } from "./repositories/QuotaRepository";
import { RecipeRepository } from "./repositories/RecipeRepository";
import { UserRepository } from "./repositories/UserRepository";
import { AuthService } from "./services/AuthService";
import { FolderService } from "./services/FolderService";
import { imageService } from "./services/ImageService";
import { createRecipeImporter } from "./services/import";
import { RecipeService } from "./services/RecipeService";
import { UserService } from "./services/UserService";

/**
 * Composition root: the one place concrete classes are instantiated and wired together.
 * Everything else depends on constructor-injected collaborators, which keeps the layers
 * (controller -> service -> repository) testable in isolation.
 */
const userRepository = new UserRepository();
const recipeRepository = new RecipeRepository();
const folderRepository = new FolderRepository();
const quotaRepository = new QuotaRepository();

const authService = new AuthService(
  userRepository,
  identityProviders,
  sessionService,
  quotaRepository,
  {
    signupsPerDay: env.SIGNUP_DAILY_LIMIT_GLOBAL,
    signInsPerUserPerDay: env.SIGNIN_DAILY_LIMIT_PER_USER,
  }
);
const userService = new UserService(userRepository, imageService);
const folderService = new FolderService(folderRepository, recipeRepository);
const recipeService = new RecipeService(
  recipeRepository,
  folderRepository,
  imageService,
  createRecipeImporter(quotaRepository)
);

export const controllers = {
  auth: new AuthController(authService, sessionService, identityProviders),
  user: new UserController(userService, sessionService),
  recipe: new RecipeController(recipeService),
  folder: new FolderController(folderService),
  upload: new UploadController(imageService, quotaRepository),
};

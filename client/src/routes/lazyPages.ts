import { lazy } from "react";

/*
 * Route-level code splitting. The loaders are exported so navigation can warm a page's chunk
 * before the user taps (see usePrefetchRecipe).
 */
export const loadRecipeDetailPage = () => import("../pages/RecipeDetailPage");
export const loadRecipeFormPage = () => import("../pages/CreateRecipePage");

export const SignInPage = lazy(() => import("../pages/SignInPage"));
export const DashboardPage = lazy(() => import("../pages/DashboardPage"));
export const RecipesPage = lazy(() => import("../pages/RecipesPage"));
export const RecipeDetailPage = lazy(loadRecipeDetailPage);
export const CreateRecipePage = lazy(loadRecipeFormPage);
export const EditRecipePage = lazy(() => import("../pages/EditRecipePage"));
export const SettingsPage = lazy(() => import("../pages/SettingsPage"));
export const ImportPage = lazy(() => import("../pages/ImportPage"));
export const ShortcutGuidePage = lazy(() => import("../pages/ShortcutGuidePage"));
export const ProfilePage = lazy(() => import("../pages/ProfilePage"));
